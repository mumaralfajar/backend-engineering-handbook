package com.example.belajar.perf;

import com.example.belajar.perf.PerfBenchmarkService.BenchmarkSummary;
import com.example.belajar.perf.PerfBenchmarkService.HikariRecommendation;
import java.math.BigDecimal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/perf")
public class PerfController {
    private final PerfBenchmarkService perfService;

    public PerfController(PerfBenchmarkService perfService) {
        this.perfService = perfService;
    }

    public record HotCreditRequest(int shardHint, BigDecimal amount) {
    }

    public record HotCreditResponse(BigDecimal totalMerchantBalance) {
    }

    @PostMapping("/virtual-threads/run")
    public BenchmarkSummary runVirtualThreads(@RequestParam(defaultValue = "100") int tasks) throws Exception {
        return perfService.runVirtualThreadBenchmark(tasks);
    }

    @PostMapping("/hot-account/credit")
    public HotCreditResponse creditHotAccount(@RequestBody HotCreditRequest req) {
        return new HotCreditResponse(perfService.creditHotAccountSharded(req.shardHint(), req.amount()));
    }

    @GetMapping("/hikari/recommendation")
    public HikariRecommendation getHikariRecommendation(@RequestParam(defaultValue = "8") int cpuCores) {
        return perfService.recommendHikariPool(cpuCores);
    }
}
