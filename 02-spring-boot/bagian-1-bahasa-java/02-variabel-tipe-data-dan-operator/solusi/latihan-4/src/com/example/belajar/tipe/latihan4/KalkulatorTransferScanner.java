package com.example.belajar.tipe.latihan4;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Scanner;

public class KalkulatorTransferScanner {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");
    public static final BigDecimal BIAYA_ADMIN_BIFAST = new BigDecimal("2500.00");
    public static final BigDecimal BATAS_MINIMAL_TRANSFER = new BigDecimal("10000.00");
    private static final DateTimeFormatter FORMAT_WIB = DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm 'WIB'", LOCALE_ID);

    public static void main(String[] args) {
        String rawPengirim;
        String rawTujuan;
        String rawNominal;
        String rawPrioritas;

        if (args.length >= 3) {
            rawPengirim = args[0];
            rawTujuan = args[1];
            rawNominal = args[2];
            rawPrioritas = args.length >= 4 ? args[3] : "false";
        } else {
            try (Scanner scanner = new Scanner(System.in)) {
                System.out.print("Nama Pengirim    : ");
                rawPengirim = scanner.hasNextLine() ? scanner.nextLine() : "";
                System.out.print("Rekening Tujuan  : ");
                rawTujuan = scanner.hasNextLine() ? scanner.nextLine() : "";
                System.out.print("Nominal Transfer : ");
                rawNominal = scanner.hasNextLine() ? scanner.nextLine() : "";
                System.out.print("Bebas Biaya (true/false)? ");
                rawPrioritas = scanner.hasNextLine() ? scanner.nextLine() : "false";
            }
        }

        String pengirim = rawPengirim.trim();
        String tujuan = rawTujuan.trim();
        if (pengirim.isEmpty() || tujuan.length() < 8) {
            System.err.println("Error: nama pengirim dan rekening tujuan (>= 8 karakter) wajib diisi.");
            System.exit(1);
            return;
        }

        BigDecimal nominal;
        try {
            nominal = new BigDecimal(rawNominal.trim());
        } catch (NumberFormatException ex) {
            System.err.println("Error: nominal transfer bukan angka desimal valid.");
            System.exit(1);
            return;
        }

        if (nominal.compareTo(BATAS_MINIMAL_TRANSFER) < 0) {
            System.err.println("Error: nominal minimal transfer adalah Rp 10.000,00.");
            System.exit(2);
            return;
        }

        boolean bebasBiaya = Boolean.parseBoolean(rawPrioritas.trim());
        BigDecimal biayaAdmin = bebasBiaya ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : BIAYA_ADMIN_BIFAST;
        BigDecimal totalDebet = nominal.add(biayaAdmin).setScale(2, RoundingMode.HALF_UP);
        String waktuWib = Instant.now().atZone(ZoneId.of("Asia/Jakarta")).format(FORMAT_WIB);

        String header = """
                === Resi Transfer BI-FAST · Bank Rekaan Nusantara ===
                Waktu    : %s
                Pengirim : %s
                Tujuan   : %s
                Prioritas: %b
                """.formatted(waktuWib, pengirim, tujuan, bebasBiaya);

        System.out.print(header);
        System.out.printf(LOCALE_ID, "Nominal     : Rp %,15.2f%n", nominal);
        System.out.printf(LOCALE_ID, "Biaya Admin : Rp %,15.2f%n", biayaAdmin);
        System.out.printf(LOCALE_ID, "Total Debet : Rp %,15.2f%n", totalDebet);
    }
}
