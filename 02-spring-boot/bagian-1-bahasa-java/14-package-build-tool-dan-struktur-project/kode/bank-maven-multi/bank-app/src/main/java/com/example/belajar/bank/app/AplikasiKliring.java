// File: bank-maven-multi/bank-app/src/main/java/com/example/belajar/bank/app/AplikasiKliring.java
package com.example.belajar.bank.app;

import com.example.belajar.bank.domain.TransaksiKliring;
import java.math.BigDecimal;

public final class AplikasiKliring {
    private AplikasiKliring() {}

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Multi-Module Maven Build ===");
        var trx = new TransaksiKliring("KLR-001", new BigDecimal("5000000.00"), new BigDecimal("0.25"));
        BigDecimal biaya = trx.hitungBiayaAdmin();
        System.out.println("Ref=" + trx.nomorReferensi() + " | BiayaAdmin=" + biaya);
    }
}
