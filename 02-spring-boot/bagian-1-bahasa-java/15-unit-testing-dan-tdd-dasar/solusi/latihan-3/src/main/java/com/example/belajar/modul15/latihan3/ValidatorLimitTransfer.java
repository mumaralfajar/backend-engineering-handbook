package com.example.belajar.modul15.latihan3;

import java.math.BigDecimal;

public final class ValidatorLimitTransfer {
    private ValidatorLimitTransfer() {}

    public static boolean diizinkan(String tier, BigDecimal nominal) {
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        BigDecimal batas = switch (tier) {
            case "SILVER" -> new BigDecimal("25000000.00");
            case "GOLD" -> new BigDecimal("100000000.00");
            case "PRIORITAS" -> new BigDecimal("500000000.00");
            default -> throw new IllegalArgumentException("Tier tidak dikenal: " + tier);
        };
        return nominal.compareTo(batas) <= 0;
    }
}
