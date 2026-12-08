package com.example.belajar.modern.latihan3;

// Memakai --enable-preview --release 25 (JEP 507 Primitive Patterns)
public final class PrimitivePatternCek {
    public static void main(String[] args) {
        double d1 = 42.0;
        double d2 = 42.5;
        String cek1 = d1 instanceof int i ? "INT:" + i : "BUKAN";
        String cek2 = d2 instanceof int i ? "INT:" + i : "BUKAN";
        System.out.println("Cek1=" + cek1 + " | Cek2=" + cek2);
    }
}
