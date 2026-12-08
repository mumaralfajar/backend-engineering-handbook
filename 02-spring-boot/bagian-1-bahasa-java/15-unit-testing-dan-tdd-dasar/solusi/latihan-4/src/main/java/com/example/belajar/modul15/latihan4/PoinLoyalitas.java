package com.example.belajar.modul15.latihan4;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class PoinLoyalitas {
    private PoinLoyalitas() {}

    public static int hitungPoin(BigDecimal nilaiTransaksi, boolean akhirPekan) {
        if (nilaiTransaksi.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Nilai transaksi tidak boleh negatif.");
        }
        int dasar = nilaiTransaksi
                .divide(new BigDecimal("10000"), 0, RoundingMode.FLOOR)
                .intValueExact();
        return akhirPekan ? dasar * 2 : dasar;
    }
}
