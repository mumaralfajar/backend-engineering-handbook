package com.example.belajar;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/batch/eod")
public class EodBatchController {

    private final EodBatchService service;

    public EodBatchController(EodBatchService service) {
        this.service = service;
    }

    @PostMapping("/run")
    public Map<String, Object> run(@RequestBody Map<String, Object> req) {
        LocalDate date = LocalDate.parse(String.valueOf(req.getOrDefault("businessDate", "2026-12-17")));
        boolean crash = Boolean.TRUE.equals(req.get("simulateCrash"));
        BigDecimal gl2100 = new BigDecimal(String.valueOf(req.getOrDefault("gl2100", "1000000.00")));
        BigDecimal gl2110 = new BigDecimal(String.valueOf(req.getOrDefault("gl2110", "5000.00")));
        List<EodBatchService.AccountItem> items = List.of(
                new EodBatchService.AccountItem("1001", "JKT", new BigDecimal("600000.00"), new BigDecimal("3000.009")),
                new EodBatchService.AccountItem("1002", "BDG", new BigDecimal("400000.00"), new BigDecimal("2000.000")));
        return service.runEodJob(date, items, gl2100, gl2110, crash);
    }
}
