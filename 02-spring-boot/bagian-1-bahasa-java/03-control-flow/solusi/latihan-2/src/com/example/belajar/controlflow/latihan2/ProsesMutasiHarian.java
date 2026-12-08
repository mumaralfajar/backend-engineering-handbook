package com.example.belajar.controlflow.latihan2;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;

public class ProsesMutasiHarian {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    record Mutasi(String id, BigDecimal nominal, String status) {}

    public static void main(String[] args) {
        BigDecimal batasHarian = args.length > 0 ? new BigDecimal(args[0]) : new BigDecimal("5000000");

        List<Mutasi> antrean = List.of(
                new Mutasi("TRX-01", new BigDecimal("1200000"), "LUNAS"),
                new Mutasi("TRX-02", new BigDecimal("3000000"), "DIBATALKAN"),
                new Mutasi("TRX-03", new BigDecimal("2500000"), "LUNAS"),
                new Mutasi("TRX-04", new BigDecimal("2000000"), "LUNAS"),
                new Mutasi("TRX-05", new BigDecimal("100000"), "LUNAS")
        );

        BigDecimal total = BigDecimal.ZERO;
        int terproses = 0;

        for (Mutasi item : antrean) {
            if (!"LUNAS".equals(item.status())) {
                IO.println("[LEWATI] " + item.id() + " berstatus " + item.status());
                continue;
            }
            if (total.add(item.nominal()).compareTo(batasHarian) > 0) {
                IO.println("[HENTI] " + item.id() + " melewati limit harian.");
                break;
            }
            total = total.add(item.nominal());
            terproses++;
            System.out.printf(LOCALE_ID, "[CATAT] %s: Rp %,.2f%n", item.id(), item.nominal());
        }

        System.out.printf(LOCALE_ID, "Mutasi terproses: %d | Total: Rp %,.2f%n", terproses, total);
    }
}
