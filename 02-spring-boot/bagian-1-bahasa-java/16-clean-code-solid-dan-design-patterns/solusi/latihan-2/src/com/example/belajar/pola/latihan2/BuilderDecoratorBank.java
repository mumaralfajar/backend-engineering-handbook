package com.example.belajar.pola.latihan2;

import java.math.BigDecimal;

public final class BuilderDecoratorBank {
    record Transaksi(String id, BigDecimal nominal) {}

    static final class BuilderTx {
        private String id = "";
        private BigDecimal nominal = BigDecimal.ZERO;
        BuilderTx id(String v) { this.id = v; return this; }
        BuilderTx nominal(BigDecimal v) { this.nominal = v; return this; }
        Transaksi build() { return new Transaksi(id, nominal); }
    }

    interface EksekutorTx {
        String jalankan(Transaksi tx);
    }

    public static void main(String[] args) {
        Transaksi tx = new BuilderTx().id("TX-55").nominal(new BigDecimal("250000.00")).build();
        EksekutorTx dasar = t -> "PAID:" + t.id() + ":" + t.nominal();
        EksekutorTx dekorasi = t -> "LOG->" + dasar.jalankan(t);
        System.out.println("JAVA_BD_OK | " + dekorasi.jalankan(tx));
    }
}
