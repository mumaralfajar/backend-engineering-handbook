package com.example.belajar.error.latihan4;

import java.math.BigDecimal;

public final class TransferResultCli {
    sealed interface Hasil permits Sukses, Ditolak {}
    record Sukses(BigDecimal sisa) implements Hasil {}
    record Ditolak(String pesan) implements Hasil {}

    static Hasil transfer(BigDecimal saldo, BigDecimal nominal) {
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) return new Ditolak("Nominal wajib > 0");
        if (saldo.compareTo(nominal) < 0) return new Ditolak("Saldo tidak cukup");
        return new Sukses(saldo.subtract(nominal));
    }

    public static void main(String[] args) {
        if (args.length < 2) {
            System.err.println("Pemakaian: <saldo> <nominal>");
            System.exit(2);
        }
        try {
            BigDecimal s = new BigDecimal(args[0]);
            BigDecimal n = new BigDecimal(args[1]);
            switch (transfer(s, n)) {
                case Sukses(var sisa) -> System.out.println("TRANSFER_OK sisa=" + sisa.setScale(2).toPlainString());
                case Ditolak(var msg) -> {
                    System.err.println(msg);
                    System.exit(2);
                }
            }
        } catch (NumberFormatException ex) {
            System.err.println("Input bukan angka desimal valid.");
            System.exit(2);
        }
    }
}
