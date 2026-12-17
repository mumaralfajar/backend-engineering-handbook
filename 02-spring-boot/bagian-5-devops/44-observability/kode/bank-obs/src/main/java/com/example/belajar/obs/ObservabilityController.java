package com.example.belajar.obs;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ObservabilityController {
    private final AtomicInteger transferSuccessCount = new AtomicInteger(0);

    public record TraceTxRequest(String channel, String nik, long amount) {}

    @GetMapping("/actuator/health/liveness")
    public Map<String, String> liveness() {
        return Map.of("status", "UP");
    }

    @GetMapping("/actuator/health/readiness")
    public Map<String, String> readiness() {
        return Map.of("status", "UP");
    }

    @PostMapping("/api/v1/obs/transactions/trace")
    public Map<String, Object> traceTransaction(
            @RequestHeader(value = "traceparent", required = false) String traceparent,
            @RequestBody TraceTxRequest req
    ) {
        String traceId = extractTraceId(traceparent);
        transferSuccessCount.incrementAndGet();
        String maskedNik = maskNik(req.nik());
        return Map.of(
                "traceId", traceId,
                "channel", req.channel(),
                "maskedNik", maskedNik,
                "logLine", "{\"traceId\":\"" + traceId + "\",\"nik\":\"" + maskedNik + "\"}"
        );
    }

    @GetMapping(value = "/actuator/prometheus", produces = MediaType.TEXT_PLAIN_VALUE)
    public String prometheus() {
        return """
                # HELP corebanking_transactions_total Total transaksi core banking
                # TYPE corebanking_transactions_total counter
                corebanking_transactions_total{type="TRANSFER",channel="TELLER",status="SUCCESS"} %d
                """.formatted(transferSuccessCount.get());
    }

    @GetMapping("/api/v1/obs/slo")
    public Map<String, Object> checkSlo(
            @RequestParam(defaultValue = "99.8") double successRatePct,
            @RequestParam(defaultValue = "140") double p95Ms
    ) {
        boolean compliant = successRatePct >= 99.5 && p95Ms <= 300.0;
        return Map.of("successRatePct", successRatePct, "p95Ms", p95Ms, "sloMet", compliant);
    }

    private static String extractTraceId(String traceparent) {
        if (traceparent != null) {
            String[] parts = traceparent.split("-");
            if (parts.length >= 2 && parts[1].matches("[0-9a-fA-F]{32}")) {
                return parts[1];
            }
        }
        return UUID.randomUUID().toString().replace("-", "");
    }

    private static String maskNik(String nik) {
        if (nik == null || nik.length() < 4) {
            return "****";
        }
        return "*".repeat(nik.length() - 4) + nik.substring(nik.length() - 4);
    }
}
