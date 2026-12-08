// File: src/com/example/belajar/pola/PolaDesainBank.java
package com.example.belajar.pola;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class PolaDesainBank {

    // 1. SOLID + Strategy + Factory
    public interface StrategiBiayaTransfer {
        String kodeJalur();

        BigDecimal hitungBiaya(BigDecimal nominal);
    }

    public static final class BiayaBiFast implements StrategiBiayaTransfer {
        @Override
        public String kodeJalur() {
            return "BIFAST";
        }

        @Override
        public BigDecimal hitungBiaya(BigDecimal nominal) {
            return new BigDecimal("2500.00");
        }
    }

    public static final class BiayaRtgs implements StrategiBiayaTransfer {
        @Override
        public String kodeJalur() {
            return "RTGS";
        }

        @Override
        public BigDecimal hitungBiaya(BigDecimal nominal) {
            return nominal.multiply(new BigDecimal("0.0005")).max(new BigDecimal("30000.00"))
                    .setScale(2, RoundingMode.HALF_UP);
        }
    }

    public static StrategiBiayaTransfer buatStrategi(String jalur) {
        return switch (jalur.toUpperCase(Locale.ROOT)) {
            case "BIFAST" -> new BiayaBiFast();
            case "RTGS" -> new BiayaRtgs();
            default -> throw new IllegalArgumentException("Jalur transfer tidak dikenal: " + jalur);
        };
    }

    // 2. Builder untuk instruksi immutable
    public record InstruksiTransfer(String sumber, String tujuan, BigDecimal nominal, String berita) {}

    public static final class BuilderInstruksiTransfer {
        private String sumber = "";
        private String tujuan = "";
        private BigDecimal nominal = BigDecimal.ZERO;
        private String berita = "Kliring";

        public BuilderInstruksiTransfer dari(String rekening) {
            this.sumber = rekening;
            return this;
        }

        public BuilderInstruksiTransfer ke(String rekening) {
            this.tujuan = rekening;
            return this;
        }

        public BuilderInstruksiTransfer sejumlah(BigDecimal nominal) {
            this.nominal = nominal;
            return this;
        }

        public BuilderInstruksiTransfer denganBerita(String berita) {
            this.berita = berita;
            return this;
        }

        public InstruksiTransfer build() {
            if (sumber.isBlank() || tujuan.isBlank()) {
                throw new IllegalStateException("Rekening sumber dan tujuan wajib diisi.");
            }
            if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal transfer harus lebih dari nol.");
            }
            return new InstruksiTransfer(sumber, tujuan, nominal, berita);
        }
    }

    // 3. Adapter + Decorator + Facade + Observer
    public interface GatewayCoreBanking {
        String kirim(String ref, BigDecimal totalDebit);
    }

    public static final class SistemCoreLama {
        public String postLedger(String code, long cents) {
            return "CORE-" + code + "-" + cents;
        }
    }

    public static final class AdaptorCoreBank implements GatewayCoreBanking {
        private final SistemCoreLama coreLama;

        public AdaptorCoreBank(SistemCoreLama coreLama) {
            this.coreLama = coreLama;
        }

        @Override
        public String kirim(String ref, BigDecimal totalDebit) {
            long sen = totalDebit.multiply(new BigDecimal("100")).longValueExact();
            return coreLama.postLedger(ref, sen);
        }
    }

    public static final class DekoratorAuditTransfer implements GatewayCoreBanking {
        private final GatewayCoreBanking inti;
        private final List<String> logAudit;

        public DekoratorAuditTransfer(GatewayCoreBanking inti, List<String> logAudit) {
            this.inti = inti;
            this.logAudit = logAudit;
        }

        @Override
        public String kirim(String ref, BigDecimal totalDebit) {
            String kodeCore = inti.kirim(ref, totalDebit);
            logAudit.add("AUDIT_TRANSFER:" + kodeCore);
            return kodeCore;
        }
    }

    public interface PendengarTransfer {
        void saatTransferSukses(String kodeCore, BigDecimal totalDebit);
    }

    public static final class PenerbitEventTransfer {
        private final List<PendengarTransfer> pendengar = new ArrayList<>();

        public void daftar(PendengarTransfer listener) {
            pendengar.add(listener);
        }

        public void terbitkan(String kodeCore, BigDecimal totalDebit) {
            for (PendengarTransfer p : pendengar) {
                p.saatTransferSukses(kodeCore, totalDebit);
            }
        }
    }

    public static final class FasadTransferBank {
        private final GatewayCoreBanking gateway;
        private final PenerbitEventTransfer eventBus;

        public FasadTransferBank(GatewayCoreBanking gateway, PenerbitEventTransfer eventBus) {
            this.gateway = gateway;
            this.eventBus = eventBus;
        }

        public String eksekusi(InstruksiTransfer instruksi, StrategiBiayaTransfer strategi) {
            BigDecimal biaya = strategi.hitungBiaya(instruksi.nominal());
            BigDecimal totalDebit = instruksi.nominal().add(biaya);
            String kodeCore = gateway.kirim(instruksi.sumber() + "_" + instruksi.tujuan(), totalDebit);
            eventBus.terbitkan(kodeCore, totalDebit);
            return kodeCore;
        }
    }

    // 4. Template Method (ala Spring JdbcTemplate)
    public abstract static class TemplateEksekusiTransaksi {
        public final String jalankan() {
            return bukaSesi() + "->" + prosesInti() + "->" + tutupSesi();
        }

        protected String bukaSesi() {
            return "OPEN_TX";
        }

        protected abstract String prosesInti();

        protected String tutupSesi() {
            return "COMMIT_TX";
        }
    }

    // 5. Dynamic Proxy (ala Spring AOP)
    public interface LayananSaldo {
        BigDecimal cekSaldo(String nomorRekening);
    }

    // 6. Chain of Responsibility (Servlet Filter / Security Filter style)
    @FunctionalInterface
    public interface NextFilter {
        String teruskan();
    }

    @FunctionalInterface
    public interface FilterTransfer {
        String proses(String token, BigDecimal nominal, NextFilter next);
    }

    private PolaDesainBank() {}

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Clean Code, SOLID & Design Patterns ===");

        var instruksi = new BuilderInstruksiTransfer()
                .dari("1001")
                .ke("2002")
                .sejumlah(new BigDecimal("1000000.00"))
                .denganBerita("Pelunasan")
                .build();

        var logAudit = new ArrayList<String>();
        GatewayCoreBanking gateway =
                new DekoratorAuditTransfer(new AdaptorCoreBank(new SistemCoreLama()), logAudit);

        var notifikasi = new ArrayList<String>();
        var eventBus = new PenerbitEventTransfer();
        eventBus.daftar((kode, total) -> notifikasi.add("NOTIF:" + kode + ":" + total));

        var fasad = new FasadTransferBank(gateway, eventBus);
        String hasilCore = fasad.eksekusi(instruksi, buatStrategi("BIFAST"));

        var templateTx = new TemplateEksekusiTransaksi() {
            @Override
            protected String prosesInti() {
                return "INSERT_LEDGER";
            }
        };

        LayananSaldo asli = nomor -> new BigDecimal("7500000.00");
        var jejakAop = new ArrayList<String>();
        LayananSaldo proxyAop = (LayananSaldo) Proxy.newProxyInstance(
                LayananSaldo.class.getClassLoader(),
                new Class<?>[] {LayananSaldo.class},
                (proxy, method, params) -> {
                    jejakAop.add("AOP_BEFORE:" + method.getName());
                    return method.invoke(asli, params);
                });

        List<FilterTransfer> rantai = List.of(
                (tok, nom, next) -> tok.isBlank() ? "401_UNAUTHORIZED" : next.teruskan(),
                (tok, nom, next) -> nom.compareTo(new BigDecimal("50000000.00")) > 0 ? "403_OVER_LIMIT" : next.teruskan());
        String statusChain = jalankanChain(rantai, 0, "TOK-BANK", new BigDecimal("1000000.00"), () -> "200_OK");

        BigDecimal saldoProxy = proxyAop.cekSaldo("1001");
        System.out.println("Facade+Builder+Strategy | Core=" + hasilCore);
        System.out.println("Decorator=" + logAudit.getFirst() + " | Observer=" + notifikasi.getFirst());
        System.out.println("TemplateMethod=" + templateTx.jalankan()
                + " | AopProxy=" + jejakAop.size() + ":" + saldoProxy + " (after=" + jejakAop.getFirst() + ")");
        System.out.println("Chain=" + statusChain);
    }

    private static String jalankanChain(
            List<FilterTransfer> filters, int idx, String token, BigDecimal nominal, NextFilter terminal) {
        if (idx >= filters.size()) {
            return terminal.teruskan();
        }
        return filters.get(idx).proses(token, nominal, () -> jalankanChain(filters, idx + 1, token, nominal, terminal));
    }
}
