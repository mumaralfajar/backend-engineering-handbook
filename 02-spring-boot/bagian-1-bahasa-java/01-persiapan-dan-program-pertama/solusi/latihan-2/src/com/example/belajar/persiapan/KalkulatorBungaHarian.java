// File: solusi/latihan-2/src/com/example/belajar/persiapan/KalkulatorBungaHarian.java
// Menghitung estimasi bunga tabungan harian berbasis argumen CLI dengan presisi BigDecimal.

package com.example.belajar.persiapan;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class KalkulatorBungaHarian {
    private static final BigDecimal HARI_SET_TAHUN = new BigDecimal("365");

    public static void main(String[] args) {
        if (args.length < 2) {
            System.err.println("Pemakaian: KalkulatorBungaHarian <saldo> <sukuBungaPersen>");
            System.exit(1);
        }

        try {
            BigDecimal saldo = new BigDecimal(args[0]);
            BigDecimal persen = new BigDecimal(args[1]);
            if (saldo.compareTo(BigDecimal.ZERO) < 0 || persen.compareTo(BigDecimal.ZERO) < 0) {
                System.err.println("Error: saldo dan suku bunga tidak boleh negatif.");
                System.exit(1);
            }

            BigDecimal rate = persen.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP);
            BigDecimal bungaHarian = saldo.multiply(rate)
                .divide(HARI_SET_TAHUN, 2, RoundingMode.HALF_UP);

            System.out.println("Saldo pokok   : Rp " + saldo.toPlainString());
            System.out.println("Suku bunga/th : " + persen.toPlainString() + "%");
            System.out.println("Bunga harian  : Rp " + bungaHarian.toPlainString());
        } catch (NumberFormatException ex) {
            System.err.println("Error: format angka tidak valid (" + ex.getMessage() + ")");
            System.exit(1);
        }
    }
}
