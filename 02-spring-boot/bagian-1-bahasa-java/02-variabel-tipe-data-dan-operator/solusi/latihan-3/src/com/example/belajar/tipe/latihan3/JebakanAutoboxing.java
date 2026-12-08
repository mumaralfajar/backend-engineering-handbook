package com.example.belajar.tipe.latihan3;

import java.math.BigDecimal;
import java.util.Objects;

public class JebakanAutoboxing {
    static final class Dompet {
        final String kodeDompet;
        BigDecimal saldo;

        Dompet(String kodeDompet, BigDecimal saldo) {
            this.kodeDompet = kodeDompet;
            this.saldo = saldo;
        }
    }

    public static void main(String[] args) {
        // 1. Jebakan cache Integer (-128..127)
        Integer kodeKecil1 = 127;
        Integer kodeKecil2 = 127;
        Integer transaksi1 = 500;
        Integer transaksi2 = 500;

        IO.println("127 == 127        : " + (kodeKecil1 == kodeKecil2));
        IO.println("500 == 500        : " + (transaksi1 == transaksi2));
        IO.println("500.equals(500)   : " + Objects.equals(transaksi1, transaksi2));

        // 2. Proteksi null sebelum unboxing ke int primitif
        Integer limitDariDb = args.length > 0 && !args[0].isBlank() ? Integer.valueOf(args[0].trim()) : null;
        int limitEfektif = limitDariDb != null ? limitDariDb : 1_000_000; // hindari NPE akibat auto-unboxing null
        IO.println("Limit efektif (aman null): " + limitEfektif);

        // 3. final pada referensi object
        final var dompetUtama = new Dompet("DMP-01", new BigDecimal("750000.00"));
        var dompetAlias = dompetUtama;
        dompetAlias.saldo = dompetAlias.saldo.add(new BigDecimal("100000.00"));
        IO.println("Saldo dompetUtama setelah diubah lewat alias: " + dompetUtama.saldo);
    }
}
