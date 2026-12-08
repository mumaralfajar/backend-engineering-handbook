package com.example.belajar.konkurensi.latihan2;

import java.lang.ScopedValue;
import java.util.ArrayList;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

public final class LockAtomicDanScopedValue {
    private static final ScopedValue<String> TENANT = ScopedValue.newInstance();

    public static void main(String[] args) throws Exception {
        var lock = new ReentrantLock();
        AtomicInteger cntAtomic = new AtomicInteger();
        int[] cntLock = {0};
        var map = new ConcurrentHashMap<String, Integer>();

        try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
            var tugas = new ArrayList<Future<?>>();
            for (int i = 0; i < 40; i++) {
                tugas.add(exec.submit(() -> {
                    cntAtomic.incrementAndGet();
                    lock.lock();
                    try {
                        cntLock[0]++;
                    } finally {
                        lock.unlock();
                    }
                    map.merge("K", 1, Integer::sum);
                }));
            }
            for (var f : tugas) f.get();
        }

        String ctx = ScopedValue.where(TENANT, "BANK-REKAAN").call(TENANT::get);
        System.out.printf("Atomic=%d | Lock=%d | Map=%d | Scoped=%s%n",
                cntAtomic.get(), cntLock[0], map.get("K"), ctx);
    }
}
