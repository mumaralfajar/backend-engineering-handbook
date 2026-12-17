package com.example.corebanking;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/m5")
public class M5Controller {

    private final M5IntegrasiAiService integrasiAi;
    private final M5BatchHardeningService batchHardening;

    public M5Controller(M5IntegrasiAiService integrasiAi, M5BatchHardeningService batchHardening) {
        this.integrasiAi = integrasiAi;
        this.batchHardening = batchHardening;
    }

    @PostMapping("/qris")
    public Map<String, Object> createQris(@RequestBody Map<String, Object> req) {
        return integrasiAi.createDynamicQris(
                String.valueOf(req.getOrDefault("invoiceId", "QR-M5-1")),
                String.valueOf(req.getOrDefault("merchantName", "KOPI CONTOH")),
                ((Number) req.getOrDefault("amountIdr", 25000)).longValue());
    }

    @PostMapping("/cs/ask")
    public M5IntegrasiAiService.CsAnswer askCs(@RequestBody Map<String, Object> req) {
        String q = String.valueOf(req.getOrDefault("question", ""));
        @SuppressWarnings("unchecked")
        List<Number> vec = (List<Number>) req.getOrDefault("queryEmbedding", List.of(1.0, 0.0, 0.0));
        return integrasiAi.askCs(q, vec.stream().mapToDouble(Number::doubleValue).toArray());
    }

    @PostMapping("/eod/run")
    public Map<String, Object> runEod(@RequestBody Map<String, Object> req) {
        LocalDate date = LocalDate.parse(String.valueOf(req.getOrDefault("businessDate", "2026-12-17")));
        boolean crash = Boolean.TRUE.equals(req.get("crash"));
        BigDecimal gl2100 = new BigDecimal(String.valueOf(req.getOrDefault("gl2100", "1000000.00")));
        BigDecimal gl2110 = new BigDecimal(String.valueOf(req.getOrDefault("gl2110", "5000.00")));
        return batchHardening.runRestartableEod(
                date,
                List.of(new M5BatchHardeningService.EodAccount("1001", "JKT", new BigDecimal("1000000.00"), new BigDecimal("5000.009"))),
                gl2100,
                gl2110,
                crash);
    }

    @GetMapping("/hardening/jvm-owasp")
    public Map<String, Object> jvmOwasp() {
        return batchHardening.jvmAndOwaspHealth();
    }
}
