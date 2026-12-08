// File: src/com/example/belajar/oop2/ProdukPerbankan.java
package com.example.belajar.oop2;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

public final class ProdukPerbankan {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");

    // 1. Abstract class + extends + Java 25 flexible constructor body sebelum super(...)
    public abstract static class ProdukSimpanan {
        private final String nomor;
        private final BigDecimal pokok;

        protected ProdukSimpanan(String nomor, BigDecimal pokok) {
            this.nomor = nomor;
            this.pokok = pokok;
        }

        public String getNomor() {
            return nomor;
        }

        public BigDecimal getPokok() {
            return pokok;
        }

        public abstract BigDecimal hitungBungaTahunan();

        public String ringkasLabel() {
            return nomor + " bunga/thn=" + hitungBungaTahunan().toPlainString();
        }
    }

    public static final class TabunganPlus extends ProdukSimpanan {
        private final BigDecimal rateTahunan;

        public TabunganPlus(String nomor, BigDecimal pokok, BigDecimal rateTahunan) {
            // Java 25 JEP 513: validasi argumen dapat dilakukan SEBELUM memanggil super(...)
            if (pokok == null || pokok.compareTo(new BigDecimal("100000")) < 0) {
                throw new IllegalArgumentException("Pokok TabunganPlus minimal 100000.");
            }
            super(nomor, pokok);
            this.rateTahunan = rateTahunan;
        }

        @Override
        public BigDecimal hitungBungaTahunan() {
            return getPokok().multiply(rateTahunan).setScale(2, RoundingMode.HALF_EVEN);
        }
    }

    public static final class GiroBisnis extends ProdukSimpanan {
        public GiroBisnis(String nomor, BigDecimal pokok) {
            super(nomor, pokok);
        }

        @Override
        public BigDecimal hitungBungaTahunan() {
            return getPokok().multiply(new BigDecimal("0.015")).setScale(2, RoundingMode.HALF_EVEN);
        }
    }

    // 2. Interface dengan default & static method + Composition over inheritance
    public interface StrategiBiayaAdmin {
        String kodeKanal();
        BigDecimal hitungBiaya(BigDecimal nominal);

        default String formatInfo(BigDecimal nominal) {
            return kodeKanal() + ": admin=" + hitungBiaya(nominal).toPlainString();
        }

        static StrategiBiayaAdmin biFastStandar() {
            return new BiayaBiFast();
        }
    }

    public static final class BiayaBiFast implements StrategiBiayaAdmin {
        @Override
        public String kodeKanal() {
            return "BI-FAST";
        }

        @Override
        public BigDecimal hitungBiaya(BigDecimal nominal) {
            return new BigDecimal("2500.00");
        }
    }

    public static final class LayananTransfer {
        private final StrategiBiayaAdmin strategi;
        private final List<String> auditLog = new ArrayList<>();

        public LayananTransfer(StrategiBiayaAdmin strategi) {
            this.strategi = Objects.requireNonNull(strategi);
        }

        public BigDecimal eksekusi(String ref, BigDecimal nominal) {
            BigDecimal biaya = strategi.hitungBiaya(nominal);
            auditLog.add(ref + "|" + strategi.kodeKanal() + "|" + biaya.toPlainString());
            return nominal.add(biaya);
        }

        public List<String> getAuditLog() {
            return List.copyOf(auditLog);
        }
    }

    // 3. Sealed interface + exhaustive switch expression (Java 21+/25)
    public sealed interface InstrumenTransfer permits TransferBiFast, TransferRtgs, TransferInternal {}

    public record TransferBiFast(String bankTujuan) implements InstrumenTransfer {}
    public record TransferRtgs(String sandiKliring) implements InstrumenTransfer {}
    public record TransferInternal(String cabang) implements InstrumenTransfer {}

    public static String deskripsiInstrumen(InstrumenTransfer instrumen) {
        return switch (instrumen) {
            case TransferBiFast(var bank) -> "BI-FAST ke " + bank;
            case TransferRtgs(var sandi) -> "RTGS sandi " + sandi;
            case TransferInternal(var cab) -> "Sesama BRN cabang " + cab;
        };
    }

    // 4. Class non-record meng-override Object equals, hashCode, toString
    public static final class KodeKliring {
        private final String wilayah;
        private final String nomor;

        public KodeKliring(String wilayah, String nomor) {
            this.wilayah = wilayah.toUpperCase(ID_LOCALE);
            this.nomor = nomor;
        }

        @Override
        public boolean equals(Object obj) {
            if (this == obj) return true;
            if (!(obj instanceof KodeKliring other)) return false;
            return Objects.equals(wilayah, other.wilayah) && Objects.equals(nomor, other.nomor);
        }

        @Override
        public int hashCode() {
            return Objects.hash(wilayah, nomor);
        }

        @Override
        public String toString() {
            return wilayah + "-" + nomor;
        }
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — OOP 2: Inheritance, Polymorphism & Sealed ===");

        // 1. Polymorphism + JEP 513 flexible constructor guard
        List<ProdukSimpanan> portofolio = List.of(
            new TabunganPlus("TAB-01", new BigDecimal("10000000"), new BigDecimal("0.03")),
            new GiroBisnis("GIR-02", new BigDecimal("10000000"))
        );
        for (ProdukSimpanan p : portofolio) {
            System.out.println("Produk " + p.ringkasLabel());
        }
        boolean guardSebelumSuperTolak = false;
        try {
            new TabunganPlus("TAB-ERR", new BigDecimal("50000"), new BigDecimal("0.03"));
        } catch (IllegalArgumentException ex) {
            guardSebelumSuperTolak = true;
        }
        System.out.println("Flexible constructor tolak <100rb sebelum super=" + guardSebelumSuperTolak);

        // 2. Interface default/static method + composition over inheritance
        StrategiBiayaAdmin strat = StrategiBiayaAdmin.biFastStandar();
        LayananTransfer layanan = new LayananTransfer(strat);
        BigDecimal totalDebit = layanan.eksekusi("TRF-01", new BigDecimal("500000.00"));
        System.out.println(
            "DefaultMethod=" + strat.formatInfo(new BigDecimal("500000.00"))
                + " | TotalDebit=" + totalDebit.toPlainString()
                + " | Audit=" + layanan.getAuditLog().getFirst());

        // 3. Sealed hierarchy + exhaustive switch
        InstrumenTransfer ins = new TransferRtgs("BRNIDJA");
        System.out.println("Sealed switch=" + deskripsiInstrumen(ins));

        // 4. Object equals/hashCode/toString
        KodeKliring k1 = new KodeKliring("jkt", "101");
        KodeKliring k2 = new KodeKliring("JKT", "101");
        System.out.println("KodeKliring equals=" + k1.equals(k2) + ", hashSame=" + (k1.hashCode() == k2.hashCode()) + ", toString=" + k1);
    }
}
