// File: src/com/example/belajar/modern/PrimitivePatternPreview.java
package com.example.belajar.modern;

// Dijalankan dengan --enable-preview --release 25 (JEP 507 Primitive Types in Patterns — 3rd Preview JDK 25)
public final class PrimitivePatternPreview {

    public static String klasifikasiStatusHttp(int kode) {
        return switch (kode) {
            case 200 -> "SUKSES_200";
            case int c when c >= 400 && c < 500 -> "KESALAHAN_KLIEN:" + c;
            case int c when c >= 500 -> "GANGGUAN_SERVER:" + c;
            case int c -> "STATUS_LAIN:" + c;
        };
    }

    public static void main(String[] args) {
        long nominalKecil = 500_000L;
        long nominalRaksasa = 5_000_000_000L;
        boolean muatKecil = nominalKecil instanceof int;
        boolean muatBesar = nominalRaksasa instanceof int;
        System.out.printf("PrimitivePreview: status=%s | losslessMuatInt=(%b,%b)%n",
                klasifikasiStatusHttp(503), muatKecil, muatBesar);
    }
}
