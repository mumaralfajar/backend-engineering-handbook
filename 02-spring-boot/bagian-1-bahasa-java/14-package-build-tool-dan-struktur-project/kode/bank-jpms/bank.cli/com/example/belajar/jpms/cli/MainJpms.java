// File: bank-jpms/bank.cli/com/example/belajar/jpms/cli/MainJpms.java
package com.example.belajar.jpms.cli;

import com.example.belajar.jpms.inti.TarifKliring;
import java.math.BigDecimal;

public final class MainJpms {
    private MainJpms() {}

    public static void main(String[] args) {
        BigDecimal tarif = TarifKliring.hitungTarifResmi(new BigDecimal("2000000.00"));
        System.out.println("JPMS_OK | TarifResmi=" + tarif);
    }
}
