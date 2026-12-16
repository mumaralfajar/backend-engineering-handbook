package com.example.belajar.perf;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.locks.ReentrantLock;
import org.springframework.stereotype.Service;

@Service
public class PerfBenchmarkService {
    private static final int SHARD_COUNT = 8;
    private final BigDecimal[] merchantShards = new BigDecimal[SHARD_COUNT];
    private final ReentrantLock[] shardLocks = new ReentrantLock[SHARD_COUNT];

    public PerfBenchmarkService() {
        for (int i = 0; i < SHARD_COUNT; i++) {
            merchantShards[i] = BigDecimal.ZERO;
            shardLocks[i] = new ReentrantLock();
        }
    }

    public record BenchmarkSummary(int completedTasks, double p50Ms, double p95Ms, double p99Ms, boolean withinSla) {
    }

    public record HikariRecommendation(int cpuCores, int recommendedPoolSize, int maxAllowedCap) {
    }

    public BenchmarkSummary runVirtualThreadBenchmark(int taskCount) throws Exception {
        List<Long> durationsNs = Collections.synchronizedList(new ArrayList<>(taskCount));
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Callable<Void>> tasks = new ArrayList<>(taskCount);
            for (int i = 0; i < taskCount; i++) {
                tasks.add(() -> {
                    long start = System.nanoTime();
                    Thread.sleep(2);
                    durationsNs.add(System.nanoTime() - start);
                    return null;
                });
            }
            List<Future<Void>> futures = executor.invokeAll(tasks);
            for (Future<Void> future : futures) {
                future.get();
            }
        }
        List<Double> sortedMs = durationsNs.stream()
                .map(ns -> ns / 1_000_000.0)
                .sorted()
                .toList();
        double p50 = percentile(sortedMs, 50);
        double p95 = percentile(sortedMs, 95);
        double p99 = percentile(sortedMs, 99);
        return new BenchmarkSummary(sortedMs.size(), p50, p95, p99, p95 <= 150.0);
    }

    public BigDecimal creditHotAccountSharded(int shardHint, BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal harus positif");
        }
        int shard = Math.floorMod(shardHint, SHARD_COUNT);
        shardLocks[shard].lock();
        try {
            merchantShards[shard] = merchantShards[shard].add(amount);
        } finally {
            shardLocks[shard].unlock();
        }
        return totalMerchantBalance();
    }

    public BigDecimal totalMerchantBalance() {
        BigDecimal total = BigDecimal.ZERO;
        for (int i = 0; i < SHARD_COUNT; i++) {
            shardLocks[i].lock();
            try {
                total = total.add(merchantShards[i]);
            } finally {
                shardLocks[i].unlock();
            }
        }
        return total;
    }

    public HikariRecommendation recommendHikariPool(int cpuCores) {
        int raw = Math.max(4, cpuCores * 2 + 2);
        int capped = Math.min(raw, 20);
        return new HikariRecommendation(cpuCores, capped, 20);
    }

    private static double percentile(List<Double> sorted, int p) {
        if (sorted.isEmpty()) {
            return 0.0;
        }
        int index = (int) Math.ceil((p / 100.0) * sorted.size()) - 1;
        return sorted.get(Math.max(0, Math.min(index, sorted.size() - 1)));
    }
}
