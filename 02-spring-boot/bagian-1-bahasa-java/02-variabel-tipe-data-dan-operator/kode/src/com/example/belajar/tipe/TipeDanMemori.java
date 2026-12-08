// File: src/com/example/belajar/tipe/TipeDanMemori.java
// Mendemonstrasikan 8 tipe primitif Java, final, wrapper class & jebakan cache Integer,
// stack vs heap, inferensi var, serta akurasi BigDecimal dari String vs double.

package com.example.belajar.tipe;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class TipeDanMemori {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    // Konstanta kelas di level domain Bank Rekaan Nusantara
    public static final BigDecimal BIAYA_BI_FAST = new BigDecimal("2500.00");
    public static final int BATAS_PIN_SALAH = 3;

    static final class RekeningMini {
        final String nomorRekening; // referensi final, tidak dapat menunjuk String lain
        BigDecimal saldo;

        RekeningMini(String nomorRekening, BigDecimal saldo) {
            this.nomorRekening = nomorRekening;
            this.saldo = saldo;
        }
    }

    public static void main(String[] args) {
        // 1. Delapan tipe primitif Java
        byte kodeCabang = 12;
        short kodeProduk = 1045;
        int limitHarian = 50_000_000;
        long mutasiTahunan = 12_500_000_000L;
        float bobotSkor = 0.75f;
        double sukuBungaEfektif = 4.25;
        boolean terverifikasiKyc = true;
        char kelasNasabah = 'A';

        IO.println("=== 8 Tipe Primitif Java (Bank Rekaan Nusantara) ===");
        System.out.printf(LOCALE_ID, "Cabang=%d, Produk=%d, Limit=%,d, Mutasi=%,d%n",
                kodeCabang, kodeProduk, limitHarian, mutasiTahunan);
        System.out.printf(LOCALE_ID, "Bobot=%.2f, Bunga=%.2f%%, KYC=%b, Kelas=%c%n",
                bobotSkor, sukuBungaEfektif, terverifikasiKyc, kelasNasabah);

        // 2. Stack vs Heap & final pada referensi vs primitif
        int pinAsli = 123456;
        int pinSalinan = pinAsli;
        pinSalinan = 999999; // Tidak mengubah pinAsli karena primitif menyalin nilai di stack
        IO.println("Primitif copy -> pinAsli=" + pinAsli + ", pinSalinan=" + pinSalinan);

        final List<String> daftarMutasi = new ArrayList<>();
        daftarMutasi.add("TRX-001"); // Boleh: mengubah isi objek di heap walaupun variabelnya final
        // daftarMutasi = new ArrayList<>(); // Dilarang compiler: referensi final tidak bisa diganti
        IO.println("final List isi=" + daftarMutasi);

        var rek1 = new RekeningMini("1001-0001-01", new BigDecimal("5000000.00"));
        var rek2 = rek1; // Menyalin alamat objek di heap, bukan menggandakan isi saldo
        rek2.saldo = rek2.saldo.add(new BigDecimal("250000.00"));
        IO.println("Reference copy -> rek1=" + rek1.saldo + ", rek2=" + rek2.saldo);

        // 3. Wrapper class, autoboxing, dan jebakan Integer cache (-128..127)
        Integer kodeKecilA = 100;
        Integer kodeKecilB = 100;
        Integer transaksiA = 1000;
        Integer transaksiB = 1000;
        IO.println("Integer 100 == 100     -> " + (kodeKecilA == kodeKecilB) + " (cache -128..127)");
        IO.println("Integer 1000 == 1000   -> " + (transaksiA == transaksiB) + " (SALAH bila pakai ==!)");
        IO.println("Integer 1000.equals    -> " + transaksiA.equals(transaksiB) + " (BENAR)");

        // 4. Jebakan float/double & BigDecimal(double) vs BigDecimal(String)
        BigDecimal dariDoubleSalah = new BigDecimal(0.1);
        BigDecimal dariStringBenar = new BigDecimal("0.1");
        IO.println("new BigDecimal(0.1)    = " + dariDoubleSalah);
        IO.println("new BigDecimal(\"0.1\")  = " + dariStringBenar);

        // 5. Casting, Math.addExact, & pembagian integer vs BigDecimal
        int bagiIntSalah = 5 / 2;
        BigDecimal bagiPresisi = new BigDecimal("5").divide(new BigDecimal("2"), 2, RoundingMode.HALF_UP);
        double dariInt = bagiIntSalah; // widening otomatis int -> double
        int sempitDariLong = (int) mutasiTahunan; // narrowing cast eksplisit berisiko overflow!
        IO.println("5/2 int=" + bagiIntSalah + ", BigDecimal=" + bagiPresisi + ", widening=" + dariInt + ", narrowing=" + sempitDariLong);

        try {
            int meledak = Math.addExact(Integer.MAX_VALUE, 1);
            IO.println(meledak);
        } catch (ArithmeticException ex) {
            IO.println("Math.addExact mendeteksi overflow integer (" + ex.getMessage() + ")");
        }
    }
}
