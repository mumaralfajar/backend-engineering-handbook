package com.example.belajar.fungsional.latihan4;

import java.math.BigDecimal;
import java.util.List;

public final class RekapMutasiCli {
    public record Mutasi(String jenis, BigDecimal nominal) {}

    private static final List<Mutasi> DATA = List.of(
            new Mutasi("KLIRING", new BigDecimal("500000.00")),
            new Mutasi("KLIRING", new BigDecimal("250000.00")),
            new Mutasi("SETORAN", new BigDecimal("900000.00"))
    );

    public static void main(String[] args) {
        if (args.length < 1) {
            System.err.println("Pemakaian: <jenisMutasi>");
            System.exit(2);
        }
        String jenis = args[0].trim();
        var cocok = DATA.stream()
                .filter(m -> m.jenis().equalsIgnoreCase(jenis))
                .toList();

        if (cocok.isEmpty()) {
            System.err.println("JENIS_TIDAK_ADA=" + jenis);
            System.exit(2);
        }

        BigDecimal total = cocok.stream()
                .map(Mutasi::nominal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        System.out.println("REKAP_OK jumlah=" + cocok.size() + " total=" + total.toPlainString());
    }
}
