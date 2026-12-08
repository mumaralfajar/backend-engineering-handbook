package com.example.belajar.method.latihan3;

import java.math.BigDecimal;
import java.util.Locale;

public class RekeningStaticVsInstance {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");
    private BigDecimal saldo;

    public RekeningStaticVsInstance(BigDecimal saldoAwal) {
        this.saldo = saldoAwal;
    }

    // static method: aturan umum biaya tidak memerlukan instance rekening tertentu
    public static BigDecimal hitungBiayaAdmin(String jenisKanal) {
        return "RTGS".equalsIgnoreCase(jenisKanal) ? new BigDecimal("30000.00") : new BigDecimal("2500.00");
    }

    // instance method: membaca & memperbarui this.saldo milik rekening konkret ini
    public boolean tarik(BigDecimal nominal, String kanal) {
        BigDecimal totalKeluar = nominal.add(hitungBiayaAdmin(kanal));
        if (nominal.compareTo(BigDecimal.ZERO) <= 0 || this.saldo.compareTo(totalKeluar) < 0) {
            return false;
        }
        this.saldo = this.saldo.subtract(totalKeluar);
        return true;
    }

    public BigDecimal lihatSaldo() {
        return this.saldo;
    }

    public static void main(String[] args) {
        var rekA = new RekeningStaticVsInstance(new BigDecimal("1000000.00"));
        var rekB = new RekeningStaticVsInstance(new BigDecimal("200000.00"));

        boolean suksesA = rekA.tarik(new BigDecimal("400000.00"), "BI_FAST");
        boolean suksesB = rekB.tarik(new BigDecimal("200000.00"), "BI_FAST"); // gagal karena kurang biaya admin

        System.out.printf(LOCALE_ID, "rekA sukses=%b | saldo=Rp %,.2f%n", suksesA, rekA.lihatSaldo());
        System.out.printf(LOCALE_ID, "rekB sukses=%b | saldo=Rp %,.2f%n", suksesB, rekB.lihatSaldo());
    }
}
