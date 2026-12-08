package com.example.belajar.tipe.latihan2;

import java.math.BigDecimal;
import java.util.Locale;

public class KonversiSaldo {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    public static void main(String[] args) {
        if (args.length < 3) {
            System.err.println("Pemakaian: KonversiSaldo <nominal_rupiah_int> <jumlah_lot_int> <kurs_bigdecimal>");
            System.exit(1);
            return;
        }

        int nominalUnit;
        int jumlahLot;
        BigDecimal kurs;
        try {
            nominalUnit = Integer.parseInt(args[0].trim());
            jumlahLot = Integer.parseInt(args[1].trim());
            kurs = new BigDecimal(args[2].trim());
        } catch (NumberFormatException ex) {
            System.err.println("Error: input angka tidak valid (" + ex.getMessage() + ").");
            System.exit(1);
            return;
        }

        if (nominalUnit <= 0 || jumlahLot <= 0 || kurs.compareTo(BigDecimal.ZERO) <= 0) {
            System.err.println("Error: semua nilai wajib lebih besar dari nol.");
            System.exit(1);
            return;
        }

        try {
            int totalIntAman = Math.multiplyExact(nominalUnit, jumlahLot);
            long totalLong = (long) nominalUnit * (long) jumlahLot; // widening sebelum perkalian
            BigDecimal hasilIdr = new BigDecimal(totalLong).multiply(kurs);

            IO.println("Perkalian int aman (Math.multiplyExact): " + totalIntAman);
            System.out.printf(LOCALE_ID, "Total dalam unit dasar: %,d%n", totalLong);
            System.out.printf(LOCALE_ID, "Nilai ekuivalen kurs  : Rp %,.2f%n", hasilIdr);
        } catch (ArithmeticException ex) {
            System.err.println("Error: integer overflow pada Math.multiplyExact: " + ex.getMessage());
            System.exit(2);
        }
    }
}
