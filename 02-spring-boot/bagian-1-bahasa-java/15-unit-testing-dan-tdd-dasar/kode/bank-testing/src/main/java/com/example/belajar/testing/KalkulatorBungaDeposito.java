// File: bank-testing/src/main/java/com/example/belajar/testing/KalkulatorBungaDeposito.java
package com.example.belajar.testing;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class KalkulatorBungaDeposito {
    private KalkulatorBungaDeposito() {}

    public static BigDecimal hitungImbalHasil(BigDecimal pokok, int tenorBulan) {
        if (pokok.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Pokok deposito harus positif.");
        }
        BigDecimal sukuTahunan = switch (tenorBulan) {
            case 3 -> new BigDecimal("0.04");
            case 6 -> new BigDecimal("0.05");
            case 12 -> new BigDecimal("0.06");
            default -> throw new IllegalArgumentException("Tenor tidak didukung: " + tenorBulan);
        };
        return pokok
                .multiply(sukuTahunan)
                .multiply(BigDecimal.valueOf(tenorBulan))
                .divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP);
    }
}
