package com.example.belajar.fungsional.latihan3;

import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Gatherers;

public final class LazyDanGatherersDemo {
    public static void main(String[] args) {
        var angka = List.of(10, 20, 30, 40, 50);
        AtomicInteger hits = new AtomicInteger();
        var stream = angka.stream().peek(_ -> hits.incrementAndGet()).filter(x -> x >= 20);
        int sebelum = hits.get();
        int temu = stream.findFirst().orElse(-1);
        int sesudah = hits.get();

        var batch = List.of("A1", "A2", "B1", "B2", "C1").stream()
                .gather(Gatherers.windowFixed(2))
                .toList();

        var akumulasi = List.of(new BigDecimal("100"), new BigDecimal("50"), new BigDecimal("25")).stream()
                .gather(Gatherers.scan(() -> BigDecimal.ZERO, BigDecimal::add))
                .toList();

        System.out.printf("Lazy=%d->%d (temu=%d) | Windows=%d | ScanLast=%s%n",
                sebelum, sesudah, temu, batch.size(), akumulasi.getLast().toPlainString());
    }
}
