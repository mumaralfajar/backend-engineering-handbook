// File: src/com/example/belajar/controlflow/AlurTransaksi.java
// Mendemonstrasikan guard clause, if/else & ternary, switch klasik vs switch expression (-> dan yield),
// for, enhanced for, while, do-while, continue, serta break berlabel pada Bank Rekaan Nusantara.

package com.example.belajar.controlflow;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;

public class AlurTransaksi {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    record MutasiHarian(String kodeTrx, String kanal, BigDecimal nominal, boolean gagal) {}

    // Guard clauses: menyingkirkan kondisi tidak sah seawal mungkin agar tidak terjadi piramida if
    public static String validasiTransfer(String nomorRekening, BigDecimal nominal, boolean pinValid) {
        if (nomorRekening == null || nomorRekening.trim().length() < 8) {
            return "DITOLAK: format rekening tujuan minimal 8 karakter.";
        }
        if (!pinValid) {
            return "DITOLAK: PIN transaksi tidak sesuai.";
        }
        if (nominal == null || nominal.compareTo(new BigDecimal("10000")) < 0) {
            return "DITOLAK: nominal transfer minimal Rp 10.000.";
        }
        return "DISETUJUI";
    }

    // Modern switch expression (-> dan blok yield) di Java 21+ / 25
    public static BigDecimal hitungBiayaKanal(String kanal, boolean nasabahPrioritas) {
        return switch (kanal.trim().toUpperCase(Locale.ROOT)) {
            case "BI_FAST", "QRIS" -> {
                BigDecimal tarif = nasabahPrioritas ? BigDecimal.ZERO : new BigDecimal("2500.00");
                yield tarif.setScale(2, RoundingMode.HALF_UP);
            }
            case "RTGS" -> new BigDecimal("30000.00");
            case "INTERNAL" -> BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            default -> throw new IllegalArgumentException("Kanal transfer tidak dikenal: " + kanal);
        };
    }

    // Contoh switch klasik berisiko fall-through bila lupa menulis break; (sebaiknya dihindari)
    public static String kategoriJamKlasik(int jamWib) {
        String sesi;
        switch (jamWib) {
            case 8:
            case 9:
            case 10:
            case 11:
                sesi = "SESI_KLIRING_PAGI";
                break; // tanpa break ini, eksekusi jatuh (fall-through) ke cabang berikutnya!
            default:
                sesi = "SESI_REGULER";
                break;
        }
        return sesi;
    }

    public static void main(String[] args) {
        IO.println("=== Simulasi Control Flow Transaksi · Bank Rekaan Nusantara ===");

        // 1. Guard clause + ternary
        String statusValid = validasiTransfer("1002-0088-09", new BigDecimal("2500000"), true);
        String label = statusValid.equals("DISETUJUI") ? "[OK]" : "[ERR]";
        IO.println(label + " Validasi dasar: " + statusValid + " (" + kategoriJamKlasik(10) + ")");

        // 2. switch expression + enhanced for (continue & break)
        BigDecimal biayaBiFast = hitungBiayaKanal("BI_FAST", false);
        System.out.printf(LOCALE_ID, "Biaya BI-FAST reguler: Rp %,.2f%n", biayaBiFast);

        List<MutasiHarian> daftarMutasi = List.of(
                new MutasiHarian("TRX-101", "INTERNAL", new BigDecimal("500000"), false),
                new MutasiHarian("TRX-102", "BI_FAST", new BigDecimal("750000"), true),  // gagal -> continue
                new MutasiHarian("TRX-103", "BI_FAST", new BigDecimal("1200000"), false),
                new MutasiHarian("TRX-104", "RTGS", new BigDecimal("4000000"), false)   // melewati limit 3 juta -> break
        );

        BigDecimal limitHarian = new BigDecimal("3000000");
        BigDecimal akumulasiSukses = BigDecimal.ZERO;

        for (MutasiHarian m : daftarMutasi) {
            if (m.gagal()) {
                IO.println("[SKIP] " + m.kodeTrx() + " berstatus gagal (continue).");
                continue;
            }
            if (akumulasiSukses.add(m.nominal()).compareTo(limitHarian) > 0) {
                IO.println("[STOP] " + m.kodeTrx() + " melewati limit harian Rp 3.000.000 (break).");
                break;
            }
            akumulasiSukses = akumulasiSukses.add(m.nominal());
            System.out.printf(LOCALE_ID, "[CATAT] %s (%s) -> Rp %,.2f%n", m.kodeTrx(), m.kanal(), m.nominal());
        }

        // 3. for klasik & do-while bounded PIN retry
        int percobaanPin = 0;
        final int maksPin = 3;
        boolean pinCocok = false;
        do {
            percobaanPin++;
            if (percobaanPin == 2) {
                pinCocok = true; // berhasil di percobaan ke-2
            }
        } while (!pinCocok && percobaanPin < maksPin);
        IO.println("Verifikasi PIN selesai dalam " + percobaanPin + " percobaan (do-while).");

        // 4. break berlabel untuk keluar dari pencarian matriks 2D antar-cabang
        String[][] matriksBatch = {
                {"CAB-JKT-01", "TRX-001", "TRX-002"},
                {"CAB-SBY-02", "TRX-DUP", "TRX-004"}
        };
        String lokasiTemuan = "TIDAK_DITEMUKAN";
        cariBatch:
        for (int baris = 0; baris < matriksBatch.length; baris++) {
            for (int kolom = 0; kolom < matriksBatch[baris].length; kolom++) {
                if ("TRX-DUP".equals(matriksBatch[baris][kolom])) {
                    lokasiTemuan = "baris=" + baris + ",kolom=" + kolom;
                    break cariBatch; // langsung keluar dari loop luar 'cariBatch'
                }
            }
        }
        IO.println("Pencarian matriks labeled break -> " + lokasiTemuan);
        System.out.printf(LOCALE_ID, "Total akumulasi mutasi tercatat: Rp %,.2f%n", akumulasiSukses);
    }
}
