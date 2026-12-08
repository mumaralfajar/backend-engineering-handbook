package com.example.belajar.modern.latihan4;

import java.math.BigDecimal;

public final class RoutingBayarCli {
    public static void main(String[] args) {
        if (args.length < 2) {
            System.err.println("Pemakaian: <kanal> <nominal>");
            System.exit(2);
        }
        String kanal = args[0].trim().toUpperCase();
        BigDecimal nominal;
        try {
            nominal = new BigDecimal(args[1].trim());
        } catch (NumberFormatException _) {
            System.err.println("NOMINAL_INVALID");
            System.exit(2);
            return;
        }
        if (nominal.signum() <= 0) {
            System.err.println("NOMINAL_HARUS_POSITIF");
            System.exit(2);
        }

        String jalur = switch (kanal) {
            case String k when k.equals("BIFAST") && nominal.compareTo(new BigDecimal("250000000.00")) <= 0 -> "JALUR_BIFAST";
            case String k when k.equals("RTGS") && nominal.compareTo(new BigDecimal("100000000.00")) >= 0 -> "JALUR_RTGS";
            default -> {
                System.err.println("ATURAN_KANAL_DITOLAK=" + kanal);
                System.exit(2);
                yield "";
            }
        };
        System.out.println("ROUTING_OK=" + jalur);
    }
}
