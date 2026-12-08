// File: src/com/example/belajar/method/LayananMethodBank.java
// Mendemonstrasikan return type, pass-by-value (primitif & copy referensi object), overloading,
// varargs, static vs instance method, rekursi berbatas maxDepth, dan variable scope di Java 25.

package com.example.belajar.method;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;

public class LayananMethodBank {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    static final class RekeningTabungan {
        private final String nomor;
        private BigDecimal saldo; // field instance

        RekeningTabungan(String nomor, BigDecimal saldo) {
            this.nomor = nomor;
            this.saldo = saldo;
        }

        // Instance method membaca & mengubah state milik objek ini (this.saldo)
        void setor(BigDecimal jumlah) {
            if (jumlah == null || jumlah.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Setoran harus > 0.");
            }
            this.saldo = this.saldo.add(jumlah);
        }

        // Demonstrasi scope & shadowing: parameter 'saldo' menutupi field 'this.saldo'
        BigDecimal hitungSimulasiDenganParameterShadow(BigDecimal saldo) {
            // 'saldo' merujuk ke parameter lokal method, sedangkan 'this.saldo' adalah field instance!
            return this.saldo.add(saldo);
        }

        String nomor() { return this.nomor; }
        BigDecimal saldo() { return this.saldo; }
    }

    // 1. static method utilitas yang tidak bergantung pada state instance tertentu
    public static BigDecimal bulatkan(BigDecimal angka) {
        return angka.setScale(2, RoundingMode.HALF_UP);
    }

    // 2. Pembuktian pass-by-value di Java (bukan pass-by-reference):
    // Mengubah isi objek lewat salinan referensi tetap tampak di pemanggil,
    // tetapi me-reassign parameter referensi ke 'new RekeningTabungan(...)' TIDAK mengubah variabel pemanggil!
    public static void ujiPassByValue(RekeningTabungan salinanReferensi, BigDecimal bonus) {
        salinanReferensi.setor(bonus); // Mutasi state objek yang sama di heap -> terlihat di pemanggil!
        salinanReferensi = new RekeningTabungan("REK-BARU-999", new BigDecimal("99999999")); // Hanya mengubah variabel lokal
        IO.println("  Di dalam method setelah reassign -> " + salinanReferensi.nomor() + " saldo=" + salinanReferensi.saldo());
    }

    // 3. Overloading #1: bunga tahunan default 365 hari
    public static BigDecimal hitungBunga(BigDecimal pokok, BigDecimal sukuTahunanPersen, int tenorHari) {
        return hitungBunga(pokok, sukuTahunanPersen, tenorHari, 365);
    }

    // Overloading #2: menyertakan basis hari kustom (365 vs 360 komersial)
    public static BigDecimal hitungBunga(BigDecimal pokok, BigDecimal sukuTahunanPersen, int tenorHari, int basisHariTahun) {
        if (basisHariTahun <= 0) {
            throw new IllegalArgumentException("Basis hari tahun wajib > 0.");
        }
        return pokok
                .multiply(sukuTahunanPersen.divide(new BigDecimal("100"), 8, RoundingMode.HALF_UP))
                .multiply(BigDecimal.valueOf(tenorHari))
                .divide(BigDecimal.valueOf(basisHariTahun), 2, RoundingMode.HALF_UP);
    }

    // 4. Varargs (wajib berada di posisi parameter paling akhir)
    public static BigDecimal jumlahkanSetoran(String labelBatch, BigDecimal... daftarNominal) {
        BigDecimal total = BigDecimal.ZERO;
        for (BigDecimal item : daftarNominal) {
            total = total.add(item);
        }
        System.out.printf(LOCALE_ID, "Batch %-12s (%d item) -> Rp %,.2f%n", labelBatch, daftarNominal.length, total);
        return bulatkan(total);
    }

    // 5. Rekursi bunga majemuk bulanan dengan base case & maxDepth guard
    public static BigDecimal proyeksiMajemukRekursif(BigDecimal saldoSaatIni, BigDecimal rasioBulan, int sisaBulan, int kedalaman) {
        final int maksKedalaman = 60;
        if (kedalaman > maksKedalaman) {
            throw new IllegalArgumentException("Tenor proyeksi melebihi batas rekursi aman 60 bulan.");
        }
        if (sisaBulan <= 0) {
            return bulatkan(saldoSaatIni); // Base case: hentikan pemanggilan rekursif
        }
        BigDecimal saldoBerikut = saldoSaatIni.multiply(BigDecimal.ONE.add(rasioBulan));
        return proyeksiMajemukRekursif(saldoBerikut, rasioBulan, sisaBulan - 1, kedalaman + 1);
    }

    public static void main(String[] args) {
        IO.println("=== Demo Method & Function · Bank Rekaan Nusantara ===");

        var rekUtama = new RekeningTabungan("1001-0001-01", new BigDecimal("5000000.00"));
        IO.println("Sebelum ujiPassByValue -> " + rekUtama.nomor() + " saldo=" + rekUtama.saldo());
        ujiPassByValue(rekUtama, new BigDecimal("250000.00"));
        IO.println("Sesudah ujiPassByValue -> " + rekUtama.nomor() + " saldo=" + rekUtama.saldo());

        BigDecimal bunga365 = hitungBunga(new BigDecimal("10000000"), new BigDecimal("4.50"), 30);
        BigDecimal bunga360 = hitungBunga(new BigDecimal("10000000"), new BigDecimal("4.50"), 30, 360);
        System.out.printf(LOCALE_ID, "Overload bunga -> basis 365: Rp %,.2f | basis 360: Rp %,.2f%n", bunga365, bunga360);

        jumlahkanSetoran("CAB-JKT-01", new BigDecimal("1500000"), new BigDecimal("2250000"), new BigDecimal("750000"));

        BigDecimal hasilShadow = rekUtama.hitungSimulasiDenganParameterShadow(new BigDecimal("100000.00"));
        System.out.printf(LOCALE_ID, "Shadowing this.saldo + param -> Rp %,.2f%n", hasilShadow);

        BigDecimal akhir3Bulan = proyeksiMajemukRekursif(new BigDecimal("10000000.00"), new BigDecimal("0.005"), 3, 0);
        System.out.printf(LOCALE_ID, "Rekursi majemuk 3 bulan (0,5%%/bln) -> Rp %,.2f%n", akhir3Bulan);
    }
}
