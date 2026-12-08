// File: multi-file/src/SimulasiSetoran.java
// Sejak Java 22 (JEP 458), menjalankan file utama ini otomatis men-compile FormatRupiah.java.

import java.math.BigDecimal;

public final class SimulasiSetoran {
    public static void main(String[] args) {
        BigDecimal saldo = new BigDecimal("1500000");
        BigDecimal setoran = args.length > 0 ? new BigDecimal(args[0]) : new BigDecimal("500000");
        BigDecimal saldoBaru = saldo.add(setoran);

        System.out.println("Saldo awal : " + FormatRupiah.format(saldo));
        System.out.println("Setoran    : " + FormatRupiah.format(setoran));
        System.out.println("Saldo akhir: " + FormatRupiah.format(saldoBaru));
    }
}
