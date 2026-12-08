package com.example.belajar.dompet.cli;

import com.example.belajar.dompet.inti.DompetSaldo;
import java.math.BigDecimal;

public final class AppDompet {
    private AppDompet() {}

    public static void main(String[] args) {
        BigDecimal total = DompetSaldo.tambahBonus(new BigDecimal("100000.00"));
        System.out.println("DOMPET_JPMS_OK | Total=" + total);
    }
}
