package com.example.belajar.obs;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.opentelemetry.api.OpenTelemetry;
import io.opentelemetry.api.trace.Span;
import io.opentelemetry.api.trace.Tracer;
import io.opentelemetry.context.Context;
import io.opentelemetry.context.propagation.TextMapGetter;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ObservabilityController {
    private static final TextMapGetter<String> TRACEPARENT_GETTER = new TextMapGetter<>() {
        @Override
        public Iterable<String> keys(String carrier) {
            return java.util.List.of("traceparent");
        }

        @Override
        public String get(String carrier, String key) {
            return "traceparent".equals(key) ? carrier : null;
        }
    };

    private final OpenTelemetry openTelemetry;
    private final Tracer tracer;
    private final Counter transferSuccessCounter;

    public record TraceTxRequest(String channel, String nik, long amount) {}

    public ObservabilityController(OpenTelemetry openTelemetry, MeterRegistry meterRegistry) {
        this.openTelemetry = openTelemetry;
        this.tracer = openTelemetry.getTracer("com.example.belajar.obs", "1.0.0");
        this.transferSuccessCounter = Counter.builder("corebanking_transactions")
                .description("Total transaksi core banking")
                .tag("type", "TRANSFER")
                .tag("channel", "TELLER")
                .tag("status", "SUCCESS")
                .register(meterRegistry);
    }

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
        Context parent = Context.root();
        if (traceparent != null) {
            parent = openTelemetry.getPropagators().getTextMapPropagator()
                    .extract(Context.root(), traceparent, TRACEPARENT_GETTER);
        }

        String maskedNik = maskNik(req.nik());
        Span span = tracer.spanBuilder("corebanking.transaction.trace").setParent(parent).startSpan();
        try {
            // Hanya atribut non-PII: NIK mentah tidak pernah dilampirkan ke span.
            span.setAttribute("bank.channel", req.channel());
            span.setAttribute("bank.nik.masked", maskedNik);
            transferSuccessCounter.increment();

            String traceId = span.getSpanContext().isValid()
                    ? span.getSpanContext().getTraceId()
                    : UUID.randomUUID().toString().replace("-", "");
            return Map.of(
                    "traceId", traceId,
                    "channel", req.channel(),
                    "maskedNik", maskedNik,
                    "logLine", "{\"traceId\":\"" + traceId + "\",\"nik\":\"" + maskedNik + "\"}"
            );
        } finally {
            span.end();
        }
    }

    @GetMapping(value = "/actuator/prometheus", produces = MediaType.TEXT_PLAIN_VALUE)
    public String prometheus() {
        return """
                # HELP corebanking_transactions_total Total transaksi core banking
                # TYPE corebanking_transactions_total counter
                corebanking_transactions_total{type="TRANSFER",channel="TELLER",status="SUCCESS"} %d
                """.formatted((long) transferSuccessCounter.count());
    }

    @GetMapping("/api/v1/obs/slo")
    public Map<String, Object> checkSlo(
            @RequestParam(defaultValue = "99.8") double successRatePct,
            @RequestParam(defaultValue = "140") double p95Ms
    ) {
        boolean compliant = successRatePct >= 99.5 && p95Ms <= 300.0;
        return Map.of("successRatePct", successRatePct, "p95Ms", p95Ms, "sloMet", compliant);
    }

    private static String maskNik(String nik) {
        if (nik == null || nik.length() < 4) {
            return "****";
        }
        return "*".repeat(nik.length() - 4) + nik.substring(nik.length() - 4);
    }
}
