package com.example.belajar.oop.latihan4;

import java.math.BigDecimal;

public final class BukaRekeningCli {
    private static final BigDecimal MINIMAL = new BigDecimal("50000");

    private final String nomor;
    private final BigDecimal saldo;

    public BukaRekeningCli(String nomor, BigDecimal saldoAwal) {
        if (nomor == null || nomor.isBlank()) throw new IllegalArgumentException("Nomor kosong");
        if (saldoAwal.compareTo(MINIMAL) < 0) throw new IllegalArgumentException("Setoran minimal 50000");
        this.nomor = nomor.trim();
        this.saldo = saldoAwal;
    }

    public static void main(String[] args) {
        if (args.length < 2) {
            System.err.println("Pemakaian: <nomor> <setoranAwal>");
            System.exit(2);
        }
        try {
            BukaRekeningCli rek = new BukaRekeningCli(args[0], new BigDecimal(args[1]));
            System.out.println("REKENING_TERBUKA nomor=" + rek.nomor + " saldo=" + rek.saldo.toPlainString());
        } catch (IllegalArgumentException ex) {
            System.err.println(ex.getMessage());
            System.exit(2);
        }
    }
}
