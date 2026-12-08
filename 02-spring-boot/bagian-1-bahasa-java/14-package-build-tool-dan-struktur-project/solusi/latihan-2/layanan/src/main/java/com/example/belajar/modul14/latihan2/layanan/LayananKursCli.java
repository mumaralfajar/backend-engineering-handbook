package com.example.belajar.modul14.latihan2.layanan;

import com.example.belajar.modul14.latihan2.inti.KursBank;
import java.math.BigDecimal;

public final class LayananKursCli {
    private LayananKursCli() {}

    public static void main(String[] args) {
        var kurs = new KursBank("USD", new BigDecimal("16200.00"));
        System.out.println("MULTI_MOD_OK | " + kurs.kodeMataUang() + "=" + kurs.nilaiRupiah());
    }
}
