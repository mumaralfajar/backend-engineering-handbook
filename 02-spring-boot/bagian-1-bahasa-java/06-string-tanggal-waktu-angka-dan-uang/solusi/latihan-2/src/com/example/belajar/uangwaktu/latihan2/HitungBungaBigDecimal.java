package com.example.belajar.uangwaktu.latihan2;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class HitungBungaBigDecimal {
    public static void main(String[] args) {
        BigDecimal halfEven = new BigDecimal("2.5").setScale(0, RoundingMode.HALF_EVEN);
        BigDecimal halfUp = new BigDecimal("2.5").setScale(0, RoundingMode.HALF_UP);
        BigDecimal cicilan = new BigDecimal("1000000").divide(new BigDecimal("3"), 2, RoundingMode.CEILING);

        BigDecimal n1 = new BigDecimal("500.0");
        BigDecimal n2 = new BigDecimal("500.00");
        boolean sama = n1.compareTo(n2) == 0;

        System.out.println("HALF_EVEN=" + halfEven + " | HALF_UP=" + halfUp + " | Cicilan=" + cicilan + " | compareToSama=" + sama);
    }
}
