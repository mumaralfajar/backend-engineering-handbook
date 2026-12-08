// File: bank-maven-multi/bank-domain/src/main/java/com/example/belajar/bank/domain/TransaksiKliring.java
package com.example.belajar.bank.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

public record TransaksiKliring(String nomorReferensi, BigDecimal nominal, BigDecimal tarifPersen) {
    public BigDecimal hitungBiayaAdmin() {
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal kliring harus lebih besar dari nol.");
        }
        return nominal
                .multiply(tarifPersen)
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
    }
}
