// File: src/com/example/belajar/tipe/SimulasiSetoranScanner.java
// Membaca input lewat Scanner secara aman (selalu nextLine + parsing),
// menghitung biaya admin dan bunga BigDecimal, lalu mencetak slip memakai text block dan printf.

package com.example.belajar.tipe;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Scanner;

public class SimulasiSetoranScanner {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");
    public static final BigDecimal PERSEN_PPH_BUNGA = new BigDecimal("0.20");
    private static final DateTimeFormatter FORMAT_WIB = DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm 'WIB'", LOCALE_ID);

    public static void main(String[] args) {
        String rawNama;
        String rawSetoran;
        String rawTenorHari;

        if (args.length >= 3) {
            rawNama = args[0];
            rawSetoran = args[1];
            rawTenorHari = args[2];
        } else {
            try (Scanner scanner = new Scanner(System.in)) {
                System.out.print("Nama Nasabah     : ");
                rawNama = scanner.hasNextLine() ? scanner.nextLine() : "";
                System.out.print("Nominal Setoran  : ");
                rawSetoran = scanner.hasNextLine() ? scanner.nextLine() : "";
                System.out.print("Tenor (hari)     : ");
                rawTenorHari = scanner.hasNextLine() ? scanner.nextLine() : "";
            }
        }

        String nama = rawNama.trim().isEmpty() ? "Nasabah Rekaan" : rawNama.trim();

        BigDecimal nominalSetoran;
        int tenorHari;
        try {
            nominalSetoran = new BigDecimal(rawSetoran.trim());
            tenorHari = Integer.parseInt(rawTenorHari.trim());
        } catch (NumberFormatException ex) {
            System.err.println("Error: input angka setoran atau tenor tidak valid.");
            System.exit(1);
            return;
        }

        if (nominalSetoran.compareTo(BigDecimal.ZERO) <= 0 || tenorHari <= 0) {
            System.err.println("Error: nominal setoran dan tenor wajib lebih besar dari 0.");
            System.exit(1);
            return;
        }

        // Bunga 4.50% per tahun dihitung proporsional (tenor / 365) dengan RoundingMode eksplisit
        var sukuBungaTahunan = new BigDecimal("0.045");
        BigDecimal bungaKotor = nominalSetoran
                .multiply(sukuBungaTahunan)
                .multiply(BigDecimal.valueOf(tenorHari))
                .divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP);
        BigDecimal pajakPph = bungaKotor.multiply(PERSEN_PPH_BUNGA).setScale(2, RoundingMode.HALF_UP);
        BigDecimal bungaBersih = bungaKotor.subtract(pajakPph);
        BigDecimal saldoAkhir = nominalSetoran.add(bungaBersih);

        String waktuWib = Instant.now().atZone(ZoneId.of("Asia/Jakarta")).format(FORMAT_WIB);

        String headerSlip = String.format(LOCALE_ID, """
                === Slip Deposito · Bank Rekaan Nusantara ===
                Waktu Cetak : %s
                Nasabah     : %s
                Tenor       : %d hari (bunga 4,50%% p.a.)
                """, waktuWib, nama, tenorHari);

        System.out.print(headerSlip);
        System.out.printf(LOCALE_ID, "Pokok       : Rp %,15.2f%n", nominalSetoran);
        System.out.printf(LOCALE_ID, "Bunga Kotor : Rp %,15.2f%n", bungaKotor);
        System.out.printf(LOCALE_ID, "PPh 20%%     : Rp %,15.2f%n", pajakPph);
        System.out.printf(LOCALE_ID, "Saldo Akhir : Rp %,15.2f%n", saldoAkhir);
    }
}
