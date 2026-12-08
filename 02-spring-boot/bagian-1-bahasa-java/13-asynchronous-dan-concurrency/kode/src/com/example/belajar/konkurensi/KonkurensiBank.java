// File: src/com/example/belajar/konkurensi/KonkurensiBank.java
package com.example.belajar.konkurensi;

import java.lang.ScopedValue;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;

public final class KonkurensiBank {

    // Java 25 ScopedValue (JEP 506 — Final): konteks per-eksekusi yang aman & immutable
    private static final ScopedValue<String> KODE_CABANG = ScopedValue.newInstance();

    private KonkurensiBank() {}

    public static void main(String[] args) throws Exception {
        System.out.println("=== Bank Rekaan Nusantara — Concurrency & Virtual Threads Java 25 ===");

        // 1. Virtual Threads ExecutorService (AutoCloseable sejak Java 19) + Future + ScopedValue
        boolean semuaVirtual;
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Future<Boolean> cekVirtual = executor.submit(() -> Thread.currentThread().isVirtual());
            semuaVirtual = cekVirtual.get();

            // 2. CompletableFuture paralel non-blocking di atas Virtual Threads
            var fSaldo = CompletableFuture.supplyAsync(() -> new BigDecimal("2500000.00"), executor);
            var fLimit = CompletableFuture.supplyAsync(() -> new BigDecimal("500000.00"), executor);
            BigDecimal gabungan = fSaldo.thenCombine(fLimit, BigDecimal::add).join();

            // 3. Sinkronisasi thread-safe: ReentrantLock, AtomicLong, dan ConcurrentHashMap
            var kunci = new ReentrantLock();
            AtomicLong hitAtomic = new AtomicLong(0);
            int[] hitLock = {0};
            var rekapMap = new ConcurrentHashMap<String, Integer>();

            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < 30; i++) {
                futures.add(executor.submit(() -> {
                    hitAtomic.incrementAndGet();
                    kunci.lock();
                    try {
                        hitLock[0]++;
                    } finally {
                        kunci.unlock();
                    }
                    rekapMap.merge("JKT", 1, Integer::sum);
                }));
            }
            for (var f : futures) {
                f.get();
            }

            // 4. ScopedValue (JEP 506) di dalam scope terkendali
            String hasilScope = ScopedValue.where(KODE_CABANG, "CABANG-JKT-01")
                    .call(() -> KODE_CABANG.get() + "#OK");

            System.out.printf("VirtualThread=%b | CompletableCombine=%s%n", semuaVirtual, gabungan.toPlainString());
            System.out.printf("ThreadSafety: atomic=%d | lock=%d | map=%d | ScopedValue=%s%n",
                    hitAtomic.get(), hitLock[0], rekapMap.get("JKT"), hasilScope);
        }
    }
}
