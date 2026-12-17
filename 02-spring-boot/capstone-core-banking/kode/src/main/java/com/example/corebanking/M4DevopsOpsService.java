package com.example.corebanking;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Service;

@Service
public class M4DevopsOpsService {
    private final AtomicInteger postedTxCounter = new AtomicInteger(0);
    private final Set<String> eodShedLocks = ConcurrentHashMap.newKeySet();

    public Map<String, Object> traceTransfer(String traceparent, String nik, String channel) {
        String traceId = extractTraceId(traceparent);
        postedTxCounter.incrementAndGet();
        String maskedNik = maskNik(nik);
        return Map.of(
                "traceId", traceId,
                "channel", channel,
                "maskedNik", maskedNik,
                "logEntry", "{\"traceId\":\"" + traceId + "\",\"nik\":\"" + maskedNik + "\"}"
        );
    }

    public String formatPrometheusMetrics() {
        return """
                # HELP corebanking_transactions_total Total transaksi Bank Kenari
                # TYPE corebanking_transactions_total counter
                corebanking_transactions_total{type="TRANSFER",channel="TELLER",status="SUCCESS"} %d
                # HELP corebanking_eod_duration_seconds Durasi job EOD harian
                # TYPE corebanking_eod_duration_seconds gauge
                corebanking_eod_duration_seconds 42.5
                """.formatted(postedTxCounter.get());
    }

    public Map<String, Object> checkExpandContractSql(String sql) {
        boolean destructive = sql.matches("(?is).*\\b(DROP\\s+COLUMN|RENAME\\s+COLUMN)\\b.*");
        return Map.of("safe", !destructive);
    }

    public Map<String, Object> tryTriggerEodWithShedLock(String businessDate) {
        boolean acquired = eodShedLocks.add("eod:" + businessDate);
        return Map.of("businessDate", businessDate, "executed", acquired);
    }

    public Map<String, Object> verifyM4Artifacts() throws IOException {
        Path dockerfile = Path.of("Dockerfile");
        Path compose = Path.of("../m4-cloud-native/compose.yaml");
        Path helmLocal = Path.of("../deploy/helm/corebanking/values-local.yaml");
        Path helmEks = Path.of("../deploy/helm/corebanking/values-eks.yaml");
        Path tf = Path.of("../deploy/terraform/main.tf");
        Path grafana = Path.of("../docs/observability/grafana-corebanking-dashboard.json");
        Path runbook = Path.of("../docs/runbooks/m4-operasi-corebanking.md");

        boolean allExist = Files.exists(dockerfile) && Files.exists(compose) && Files.exists(helmLocal)
                && Files.exists(helmEks) && Files.exists(tf) && Files.exists(grafana) && Files.exists(runbook);

        String dfText = Files.exists(dockerfile) ? Files.readString(dockerfile) : "";
        String composeText = Files.exists(compose) ? Files.readString(compose) : "";
        String helmText = Files.exists(helmLocal) ? Files.readString(helmLocal) : "";

        return Map.of(
                "allExist", allExist,
                "dockerLayeredNonRoot", dfText.contains("-Djarmode=tools") && dfText.contains("USER 1001"),
                "composeCorebankingProfile", composeText.contains("corebanking"),
                "helmHasProbesAndHpa", helmText.contains("livenessPath") && helmText.contains("minReplicas: 2")
        );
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
