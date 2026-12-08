// File: src/com/example/belajar/fungsional/FungsionalStreamBank.java
package com.example.belajar.fungsional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Gatherers;
import java.util.stream.Stream;

public final class FungsionalStreamBank {

    @FunctionalInterface
    public interface KalkulatorBiaya {
        BigDecimal hitung(BigDecimal nominal);
    }

    public record MutasiBank(String id, String kategori, BigDecimal nominal) {}

    // Record immutable dengan defensive copy List.copyOf di compact constructor
    public record RingkasanNasabah(String nomor, List<String> tag) {
        public RingkasanNasabah {
            tag = List.copyOf(tag);
        }
    }

    private FungsionalStreamBank() {}

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Functional & Stream Gatherers Java ===");

        // 1. Functional interface, Lambda, dan Method Reference
        KalkulatorBiaya biayaRtgs = nominal -> nominal.compareTo(new BigDecimal("1000000.00")) >= 0
                ? new BigDecimal("25000.00")
                : new BigDecimal("6500.00");
        Function<String, String> normalisasi = String::toUpperCase;
        Supplier<List<String>> pabrikDaftar = ArrayList::new;
        Predicate<MutasiBank> nominalBesar = m -> m.nominal().compareTo(new BigDecimal("100000.00")) > 0;
        List<String> auditBuffer = pabrikDaftar.get();
        Consumer<String> catat = auditBuffer::add;

        BigDecimal fee = biayaRtgs.hitung(new BigDecimal("1500000.00"));
        catat.accept(normalisasi.apply("biaya_rtgs=" + fee.toPlainString()));
        System.out.printf("LambdaMethodRef: %s%n", auditBuffer.getFirst());

        // 2. Stream API: filter, map, reduce, & Collectors.groupingBy
        var daftarMutasi = List.of(
                new MutasiBank("TRX-1", "KLIRING", new BigDecimal("250000.00")),
                new MutasiBank("TRX-2", "BIAYA", new BigDecimal("6500.00")),
                new MutasiBank("TRX-3", "KLIRING", new BigDecimal("400000.00")),
                new MutasiBank("TRX-4", "SETORAN", new BigDecimal("900000.00"))
        );

        BigDecimal totalBesar = daftarMutasi.stream()
                .filter(nominalBesar)
                .map(MutasiBank::nominal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        Map<String, BigDecimal> perKategori = daftarMutasi.stream()
                .collect(Collectors.groupingBy(
                        MutasiBank::kategori,
                        TreeMap::new,
                        Collectors.reducing(BigDecimal.ZERO, MutasiBank::nominal, BigDecimal::add)));

        System.out.printf(Locale.ROOT, "StreamReduce=%s | GroupingKliring=%s%n",
                totalBesar.toPlainString(), perKategori.get("KLIRING").toPlainString());

        // 3. Lazy evaluation + short-circuit + Stream Gatherers (JEP 485 — JDK 25)
        AtomicInteger intipCount = new AtomicInteger(0);
        Stream<String> streamMalas = daftarMutasi.stream()
                .peek(m -> intipCount.incrementAndGet())
                .filter(m -> m.kategori().equals("KLIRING"))
                .map(MutasiBank::id);

        int sebelumTerminal = intipCount.get();
        String pertama = streamMalas.findFirst().orElse("KOSONG");
        int sesudahShortCircuit = intipCount.get();

        // Stream Gatherers (windowFixed & scan saldo berjalan)
        List<List<String>> jendela = daftarMutasi.stream()
                .map(MutasiBank::id)
                .gather(Gatherers.windowFixed(2))
                .toList();

        List<BigDecimal> saldoBerjalan = daftarMutasi.stream()
                .map(MutasiBank::nominal)
                .gather(Gatherers.scan(() -> BigDecimal.ZERO, BigDecimal::add))
                .toList();

        System.out.printf("LazyShortCircuit: sebelum=%d | sesudah=%d (first=%s) | GatherersWindows=%d | SaldoAkhir=%s%n",
                sebelumTerminal, sesudahShortCircuit, pertama, jendela.size(), saldoBerjalan.getLast().toPlainString());

        // 4. Record immutability proof via List.copyOf
        var tagMutable = new ArrayList<>(List.of("PRIORITAS"));
        var ringkasan = new RingkasanNasabah("NSB-01", tagMutable);
        tagMutable.add("MANIPULASI_LUAR");
        boolean kebalMutasi = ringkasan.tag().size() == 1;
        System.out.printf("RecordImmutable: tag=%s | kebalMutasiLuar=%b%n", ringkasan.tag(), kebalMutasi);
    }
}
