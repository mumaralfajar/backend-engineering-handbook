package com.example.belajar.controlflow.latihan4;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Scanner;

public class MesinValidasiTransfer {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    public static String evaluasiPinBertingkat(ListAttempt sumber) {
        int ke = 0;
        final int maksPercobaan = 3;
        do {
            String pin = sumber.ambilBerikutnya();
            ke++;
            if ("246810".equals(pin)) {
                return "VERIFIED:" + ke;
            }
        } while (ke < maksPercobaan && sumber.masihAda());
        return "TERBLOKIR:" + ke;
    }

    static final class ListAttempt {
        private final String[] inputs;
        private int cursor = 0;

        ListAttempt(String[] inputs) {
            this.inputs = inputs;
        }

        boolean masihAda() {
            return cursor < inputs.length;
        }

        String ambilBerikutnya() {
            return cursor < inputs.length ? inputs[cursor++].trim() : "";
        }
    }

    public static void main(String[] args) {
        String kanal;
        String nominalStr;
        String pinGabung;

        if (args.length >= 3) {
            kanal = args[0];
            nominalStr = args[1];
            pinGabung = args[2];
        } else {
            try (Scanner sc = new Scanner(System.in)) {
                System.out.print("Kanal (BI_FAST/RTGS/INTERNAL): ");
                kanal = sc.hasNextLine() ? sc.nextLine() : "";
                System.out.print("Nominal transfer            : ");
                nominalStr = sc.hasNextLine() ? sc.nextLine() : "";
                System.out.print("Percobaan PIN (pisahkan koma): ");
                pinGabung = sc.hasNextLine() ? sc.nextLine() : "";
            }
        }

        BigDecimal nominal;
        try {
            nominal = new BigDecimal(nominalStr.trim());
        } catch (NumberFormatException ex) {
            System.err.println("Error: nominal transfer harus berupa angka.");
            System.exit(1);
            return;
        }

        if (nominal.compareTo(new BigDecimal("10000")) < 0) {
            System.err.println("Error: nominal minimal Rp 10.000.");
            System.exit(1);
            return;
        }

        BigDecimal biayaAdmin = switch (kanal.trim().toUpperCase(Locale.ROOT)) {
            case "BI_FAST" -> nominal.compareTo(new BigDecimal("250000000")) <= 0
                    ? new BigDecimal("2500.00")
                    : new BigDecimal("5000.00");
            case "RTGS" -> {
                if (nominal.compareTo(new BigDecimal("100000000")) < 0) {
                    System.err.println("Error: RTGS khusus nominal >= Rp 100.000.000.");
                    System.exit(2);
                    yield BigDecimal.ZERO;
                }
                yield new BigDecimal("30000.00");
            }
            case "INTERNAL" -> BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            default -> {
                System.err.println("Error: kanal tidak dikenal (" + kanal + ").");
                System.exit(1);
                yield BigDecimal.ZERO;
            }
        };

        String hasilPin = evaluasiPinBertingkat(new ListAttempt(pinGabung.split(",")));
        if (hasilPin.startsWith("TERBLOKIR")) {
            System.err.println("Ditolak: PIN salah melebihi batas (" + hasilPin + ").");
            System.exit(2);
            return;
        }

        BigDecimal total = nominal.add(biayaAdmin).setScale(2, RoundingMode.HALF_UP);
        System.out.printf(LOCALE_ID, "[%s] PIN %s | Kanal=%s | Admin=Rp %,.2f | Total=Rp %,.2f%n",
                "DISETUJUI", hasilPin, kanal.toUpperCase(Locale.ROOT), biayaAdmin, total);
    }
}
