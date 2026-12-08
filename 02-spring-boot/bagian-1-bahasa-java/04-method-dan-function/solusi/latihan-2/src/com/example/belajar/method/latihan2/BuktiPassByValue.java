package com.example.belajar.method.latihan2;

import java.math.BigDecimal;

public class BuktiPassByValue {
    static final class Dompet {
        String label;
        BigDecimal saldo;

        Dompet(String label, BigDecimal saldo) {
            this.label = label;
            this.saldo = saldo;
        }
    }

    static void cobaUbahPrimitif(int nilai) {
        nilai = 999; // Hanya mengubah salinan nilai di frame stack method ini
    }

    static void mutasiDanReassignObjek(Dompet referensi) {
        referensi.saldo = referensi.saldo.add(new BigDecimal("100000.00"));
        referensi = new Dompet("DOMPET_PALSU", new BigDecimal("0.00"));
        IO.println("Dalam method setelah reassign -> " + referensi.label);
    }

    public static void main(String[] args) {
        int angka = 50;
        cobaUbahPrimitif(angka);
        IO.println("Primitif sesudah dipanggil -> " + angka);

        Dompet milikNasabah = new Dompet("DOMPET_ASLI", new BigDecimal("500000.00"));
        mutasiDanReassignObjek(milikNasabah);
        IO.println("Objek pemanggil -> label=" + milikNasabah.label + ", saldo=" + milikNasabah.saldo);
    }
}
