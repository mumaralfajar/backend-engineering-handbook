package com.example.belajar.dompet.inti;

import java.math.BigDecimal;

public final class DompetSaldo {
    private DompetSaldo() {}

    public static BigDecimal tambahBonus(BigDecimal awal) {
        return awal.add(new BigDecimal("25000.00"));
    }
}
