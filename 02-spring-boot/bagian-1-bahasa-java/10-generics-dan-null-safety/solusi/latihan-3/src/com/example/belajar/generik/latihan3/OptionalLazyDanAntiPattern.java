package com.example.belajar.generik.latihan3;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

public final class OptionalLazyDanAntiPattern {
    static List<String> cariMutasiAman(boolean ada) {
        return ada ? List.of("DEBIT_50000") : List.of();
    }

    public static void main(String[] args) {
        AtomicInteger eagerHit = new AtomicInteger();
        AtomicInteger lazyHit = new AtomicInteger();

        Optional<String> terisi = Optional.of("NASABAH_PRIORITAS");
        String a = terisi.orElse(panggilCadangan(eagerHit));
        String b = terisi.orElseGet(() -> panggilCadangan(lazyHit));

        List<String> kosong = cariMutasiAman(false);
        System.out.println("A=" + a + " | B=" + b
                + " | Eager=" + eagerHit.get()
                + " | Lazy=" + lazyHit.get()
                + " | KosongSize=" + kosong.size());
    }

    private static String panggilCadangan(AtomicInteger hit) {
        hit.incrementAndGet();
        return "STANDAR";
    }
}
