package com.example.belajar.error.latihan3;

import java.math.BigDecimal;

public final class SealedResultTransfer {
    sealed interface Hasil<T> permits Ok, Err {}
    record Ok<T>(T nilai) implements Hasil<T> {}
    record Err<T>(String kode) implements Hasil<T> {}

    static Hasil<BigDecimal> cekLimit(BigDecimal nominal) {
        BigDecimal batas = new BigDecimal("50000000.00");
        if (nominal.compareTo(batas) > 0) return new Err<>("LIMIT_TERLAMPAUI");
        return new Ok<>(nominal);
    }

    public static void main(String[] args) {
        String okStr = switch (cekLimit(new BigDecimal("400000.00"))) {
            case Ok<BigDecimal>(var v) -> v.toPlainString();
            case Err<BigDecimal>(var k) -> k;
        };
        String errStr = switch (cekLimit(new BigDecimal("99000000.00"))) {
            case Ok<BigDecimal>(var v) -> v.toPlainString();
            case Err<BigDecimal>(var k) -> k;
        };
        System.out.println("OK=" + okStr + " | Gagal=" + errStr);
    }
}
