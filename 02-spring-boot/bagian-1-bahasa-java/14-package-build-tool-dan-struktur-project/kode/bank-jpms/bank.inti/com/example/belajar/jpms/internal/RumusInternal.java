// File: bank-jpms/bank.inti/com/example/belajar/jpms/internal/RumusInternal.java
package com.example.belajar.jpms.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class RumusInternal {
    private RumusInternal() {}

    public static BigDecimal potongAdmin(BigDecimal nominal) {
        return nominal.multiply(new BigDecimal("0.005")).setScale(2, RoundingMode.HALF_UP);
    }
}
