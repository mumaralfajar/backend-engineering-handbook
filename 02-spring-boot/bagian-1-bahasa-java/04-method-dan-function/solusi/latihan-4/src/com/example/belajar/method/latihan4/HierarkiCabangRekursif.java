package com.example.belajar.method.latihan4;

import java.math.BigDecimal;
import java.util.Locale;

public class HierarkiCabangRekursif {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    record UnitCabang(String kode, String nama, BigDecimal cadanganLokal, UnitCabang... subUnit) {}

    public static BigDecimal agregasiCadanganKas(UnitCabang unit, int kedalaman, int maksKedalaman) {
        if (kedalaman > maksKedalaman) {
            throw new IllegalStateException("Kedalaman struktur organisasi melewati batas aman " + maksKedalaman);
        }
        BigDecimal total = unit.cadanganLokal();
        for (UnitCabang anak : unit.subUnit()) {
            total = total.add(agregasiCadanganKas(anak, kedalaman + 1, maksKedalaman));
        }
        return total;
    }

    public static void main(String[] args) {
        int maksKedalaman = 6;
        if (args.length > 0) {
            try {
                maksKedalaman = Integer.parseInt(args[0].trim());
            } catch (NumberFormatException ex) {
                System.err.println("Error: argumen batas kedalaman harus integer.");
                System.exit(1);
                return;
            }
        }

        UnitCabang wilayahJakarta = new UnitCabang(
                "WIL-JKT", "Wilayah Jakarta", new BigDecimal("100000000.00"),
                new UnitCabang("CAB-JKT-01", "KCU Sudirman", new BigDecimal("50000000.00"),
                        new UnitCabang("KCP-01", "KCP Senayan", new BigDecimal("20000000.00"))),
                new UnitCabang("CAB-JKT-02", "KCU Kuningan", new BigDecimal("40000000.00"),
                        new UnitCabang("KCP-02", "KCP Rasuna", new BigDecimal("15000000.00")),
                        new UnitCabang("KCP-03", "KCP Tebet", new BigDecimal("10000000.00")))
        );

        try {
            BigDecimal totalWilayah = agregasiCadanganKas(wilayahJakarta, 0, maksKedalaman);
            System.out.printf(LOCALE_ID, "Total Cadangan Kas %s: Rp %,.2f%n", wilayahJakarta.nama(), totalWilayah);
        } catch (IllegalStateException ex) {
            System.err.println("Ditolak: " + ex.getMessage());
            System.exit(2);
        }
    }
}
