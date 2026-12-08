// File: src/com/example/belajar/oop/RekeningBank.java
package com.example.belajar.oop;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

public final class RekeningBank {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");
    private static int jumlahRekeningDibuat = 0;

    private final String nomor;
    private final String pemilik;
    private BigDecimal saldo;
    private final List<String> logMutasi;

    // Record dengan compact constructor untuk validasi invarian nilai ringkas
    public record RingkasanRekening(String nomor, BigDecimal saldoAkhir) {
        public RingkasanRekening {
            if (nomor == null || nomor.isBlank()) {
                throw new IllegalArgumentException("Nomor rekening wajib diisi.");
            }
            if (saldoAkhir == null || saldoAkhir.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Saldo akhir tidak boleh negatif.");
            }
        }
    }

    // Constructor utama dengan validasi + this(...) chaining dari constructor ringkas
    public RekeningBank(String nomor, String pemilik) {
        this(nomor, pemilik, AturanPembukaan.SETORAN_MINIMAL_IDR);
    }

    public RekeningBank(String nomor, String pemilik, BigDecimal saldoAwal) {
        this.nomor = Objects.requireNonNull(nomor, "Nomor wajib diisi").trim();
        this.pemilik = Objects.requireNonNull(pemilik, "Nama pemilik wajib diisi").trim();
        if (!AturanPembukaan.lolosSetoranMinimal(saldoAwal)) {
            throw new IllegalArgumentException("Setoran awal minimal Rp50.000,00.");
        }
        this.saldo = saldoAwal;
        this.logMutasi = new ArrayList<>();
        this.logMutasi.add("BUKA:" + saldoAwal.toPlainString());
        jumlahRekeningDibuat++;
    }

    public static RekeningBank bukaStandar(String nomor, String pemilik) {
        return new RekeningBank(nomor, pemilik);
    }

    public static int getJumlahRekeningDibuat() {
        return jumlahRekeningDibuat;
    }

    public String getNomor() {
        return nomor;
    }

    public String getPemilik() {
        return pemilik;
    }

    public BigDecimal getSaldo() {
        return saldo;
    }

    // Defensive copy mencegah pemanggil luar memutasi list internal secara diam-diam
    public List<String> getLogMutasi() {
        return List.copyOf(logMutasi);
    }

    public void setor(BigDecimal jumlah) {
        if (jumlah == null || jumlah.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal setor harus lebih dari nol.");
        }
        this.saldo = this.saldo.add(jumlah);
        this.logMutasi.add("SETOR:" + jumlah.toPlainString());
    }

    public boolean tarikJikaCukup(BigDecimal jumlah) {
        if (jumlah == null || jumlah.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        if (this.saldo.compareTo(jumlah) < 0) {
            return false;
        }
        this.saldo = this.saldo.subtract(jumlah);
        this.logMutasi.add("TARIK:" + jumlah.toPlainString());
        return true;
    }

    public RingkasanRekening buatRingkasan() {
        return new RingkasanRekening(this.nomor, this.saldo);
    }

    static String formatRupiah(BigDecimal nilai) {
        return NumberFormat.getCurrencyInstance(ID_LOCALE).format(nilai);
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — OOP 1: Class, Object & Encapsulation ===");

        // 1. Constructor chaining + static factory & package-private rule
        RekeningBank r1 = RekeningBank.bukaStandar("1001-0001", "Dina Rekaan");
        r1.setor(new BigDecimal("250000.00"));
        boolean tarikBesar = r1.tarikJikaCukup(new BigDecimal("999000.00"));
        boolean tarikSah = r1.tarikJikaCukup(new BigDecimal("100000.00"));
        System.out.println(
            "Rekening=" + r1.getNomor()
                + " saldo=" + formatRupiah(r1.getSaldo())
                + " | tarikOver=" + tarikBesar
                + ", tarikSah=" + tarikSah);

        // 2. Bukti enkapsulasi defensive copy List.copyOf
        List<String> snapshotLog = r1.getLogMutasi();
        boolean ditolakMutasiLuar = false;
        try {
            snapshotLog.add("PALSU");
        } catch (UnsupportedOperationException ex) {
            ditolakMutasiLuar = true;
        }
        System.out.println("Log mutasi size=" + snapshotLog.size() + " | Mutasi luar ditolak=" + ditolakMutasiLuar);

        // 3. Record equality & validasi compact constructor
        RingkasanRekening ringkas1 = r1.buatRingkasan();
        RingkasanRekening ringkas2 = new RingkasanRekening("1001-0001", new BigDecimal("200000.00"));
        boolean compactTolak = false;
        try {
            new RingkasanRekening("1001-0002", new BigDecimal("-1.00"));
        } catch (IllegalArgumentException ex) {
            compactTolak = true;
        }
        System.out.println(
            "Record sama=" + ringkas1.equals(ringkas2)
                + " | CompactConstructor tolak negatif=" + compactTolak);

        // 4. Object lifecycle & aliasing: satu referensi diputus, objek masih hidup di referensi lain
        RekeningBank alias = r1;
        r1 = null;
        alias.setor(new BigDecimal("50000.00"));
        System.out.println(
            "Setelah r1=null, alias tetap hidup -> saldo=" + formatRupiah(alias.getSaldo())
                + " | Total dibuat=" + RekeningBank.getJumlahRekeningDibuat());
    }
}
