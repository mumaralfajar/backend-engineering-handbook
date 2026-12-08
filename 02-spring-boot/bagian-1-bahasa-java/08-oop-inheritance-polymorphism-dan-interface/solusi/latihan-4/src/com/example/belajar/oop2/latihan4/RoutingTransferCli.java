package com.example.belajar.oop2.latihan4;

import java.math.BigDecimal;

public final class RoutingTransferCli {
    sealed interface Kanal permits BiFast, Rtgs {
        BigDecimal biayaAdmin();
    }

    record BiFast() implements Kanal {
        @Override
        public BigDecimal biayaAdmin() {
            return new BigDecimal("2500.00");
        }
    }

    record Rtgs() implements Kanal {
        @Override
        public BigDecimal biayaAdmin() {
            return new BigDecimal("25000.00");
        }
    }

    public static void main(String[] args) {
        if (args.length < 2) {
            System.err.println("Pemakaian: <BIFAST|RTGS> <nominal>");
            System.exit(2);
        }
        String mode = args[0].trim().toUpperCase();
        BigDecimal nominal;
        try {
            nominal = new BigDecimal(args[1]);
        } catch (NumberFormatException ex) {
            System.err.println("Nominal harus angka");
            System.exit(2);
            return;
        }
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
            System.err.println("Nominal harus > 0");
            System.exit(2);
        }

        Kanal kanal = switch (mode) {
            case "BIFAST" -> new BiFast();
            case "RTGS" -> new Rtgs();
            default -> {
                System.err.println("Kanal tidak dikenal: " + mode);
                System.exit(2);
                yield null;
            }
        };

        System.out.println("BIAYA_TRANSFER kanal=" + mode + " admin=" + kanal.biayaAdmin().toPlainString());
    }
}
