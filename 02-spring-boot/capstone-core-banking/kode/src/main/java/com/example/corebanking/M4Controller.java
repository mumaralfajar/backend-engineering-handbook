package com.example.corebanking;

import java.io.IOException;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/m4")
public class M4Controller {
    private final M4DevopsOpsService m4Service;

    public M4Controller(M4DevopsOpsService m4Service) {
        this.m4Service = m4Service;
    }

    public record TraceTransferRequest(String nik, String channel) {}
    public record MigrationCheckRequest(String sql) {}

    @GetMapping("/health/liveness")
    public Map<String, String> liveness() {
        return Map.of("status", "UP");
    }

    @GetMapping("/health/readiness")
    public Map<String, String> readiness() {
        return Map.of("status", "UP");
    }

    @GetMapping(value = "/metrics", produces = MediaType.TEXT_PLAIN_VALUE)
    public String metrics() {
        return m4Service.formatPrometheusMetrics();
    }

    @PostMapping("/trace/transfer")
    public Map<String, Object> traceTransfer(
            @RequestHeader(value = "traceparent", required = false) String traceparent,
            @RequestBody TraceTransferRequest req
    ) {
        return m4Service.traceTransfer(traceparent, req.nik(), req.channel());
    }

    @GetMapping("/ops/verify-artifacts")
    public Map<String, Object> verifyArtifacts() throws IOException {
        return m4Service.verifyM4Artifacts();
    }

    @PostMapping("/ops/migrations/check")
    public Map<String, Object> checkMigration(@RequestBody MigrationCheckRequest req) {
        return m4Service.checkExpandContractSql(req.sql());
    }

    @PostMapping("/ops/eod/trigger")
    public Map<String, Object> triggerEod(@RequestParam String businessDate) {
        return m4Service.tryTriggerEodWithShedLock(businessDate);
    }
}
