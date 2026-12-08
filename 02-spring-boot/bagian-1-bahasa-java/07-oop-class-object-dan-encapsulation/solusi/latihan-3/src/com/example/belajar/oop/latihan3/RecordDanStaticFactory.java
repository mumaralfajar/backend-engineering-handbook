package com.example.belajar.oop.latihan3;

import java.math.BigDecimal;

public final class RecordDanStaticFactory {
    private static int hitung = 0;

    public record KartuProduk(String kode, BigDecimal biayaBulanan) {
        public KartuProduk {
            if (kode == null || kode.isBlank()) {
                throw new IllegalArgumentException("Kode wajib");
            }
        }
    }

    static KartuProduk buat(String kode, String biaya) {
        hitung++;
        return new KartuProduk(kode, new BigDecimal(biaya));
    }

    public static void main(String[] args) {
        KartuProduk k1 = buat("GOLD", "25000");
        KartuProduk k2 = buat("GOLD", "25000");
        boolean tolak = false;
        try {
            new KartuProduk("  ", new BigDecimal("1000"));
        } catch (IllegalArgumentException ex) {
            tolak = true;
        }
        System.out.println("Sama=" + k1.equals(k2) + " | TotalDibuat=" + hitung + " | TolakKosong=" + tolak);
    }
}
