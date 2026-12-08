package com.example.belajar.modul15.latihan1;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class TarifBiayaKliring {
    private TarifBiayaKliring() {}

    public static BigDecimal hitungBiaya(String jalur, BigDecimal nominal) {
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal harus positif.");
        }
        return switch (jalur) {
            case "BIFAST" -> new BigDecimal("2500.00");
            case "RTGS" -> new BigDecimal("30000.00");
            case "SKN" -> nominal.multiply(new BigDecimal("0.001")).setScale(2, RoundingMode.HALF_UP);
            default -> throw new IllegalArgumentException("Jalur tidak dikenal: " + jalur);
        };
    }
}
