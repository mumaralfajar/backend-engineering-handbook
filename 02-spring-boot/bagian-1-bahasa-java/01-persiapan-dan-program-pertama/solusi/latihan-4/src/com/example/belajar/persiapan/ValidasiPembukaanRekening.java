// File: solusi/latihan-4/src/com/example/belajar/persiapan/ValidasiPembukaanRekening.java
// Exit code: 0 = layak disetujui, 2 = setoran awal kurang dari minimum Rp 100.000, 1 = argumen salah.

package com.example.belajar.persiapan;

import java.math.BigDecimal;

public final class ValidasiPembukaanRekening {
    private static final BigDecimal SETORAN_MINIMUM = new BigDecimal("100000");

    public static void main(String[] args) {
        if (args.length < 2) {
            System.err.println("Pemakaian: ValidasiPembukaanRekening <nikFiktif16Digit> <setoranAwal>");
            System.exit(1);
        }

        String nik = args[0].trim();
        if (nik.length() != 16 || !nik.chars().allMatch(Character::isDigit)) {
            System.err.println("DITOLAK: NIK harus terdiri dari 16 digit angka.");
            System.exit(1);
        }

        BigDecimal setoran;
        try {
            setoran = new BigDecimal(args[1]);
        } catch (NumberFormatException ex) {
            System.err.println("DITOLAK: nominal setoran awal bukan angka valid.");
            System.exit(1);
            return;
        }

        if (setoran.compareTo(SETORAN_MINIMUM) < 0) {
            System.out.println("PERLU TAMBAHAN: setoran minimum adalah Rp 100000.");
            System.exit(2);
        }

        System.out.println("DISETUJUI: pembukaan rekening valid untuk NIK berakhiran " + nik.substring(12)
            + " dengan setoran Rp " + setoran.toPlainString());
    }
}
