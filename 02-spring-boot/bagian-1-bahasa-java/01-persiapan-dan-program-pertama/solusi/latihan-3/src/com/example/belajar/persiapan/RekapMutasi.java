// File: solusi/latihan-3/src/com/example/belajar/persiapan/RekapMutasi.java

package com.example.belajar.persiapan;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

public final class RekapMutasi {
    private static final ZoneId ZONA_WIB = ZoneId.of("Asia/Jakarta");
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    public static void main(String[] args) {
        BigDecimal saldoAwal = new BigDecimal("2000000.00");
        List<Mutasi> daftar = List.of(
            new Mutasi("TRX-001", "KREDIT", new BigDecimal("500000.00"), Instant.parse("2026-12-08T02:15:00Z")),
            new Mutasi("TRX-002", "DEBIT", new BigDecimal("175000.00"), Instant.parse("2026-12-08T05:40:00Z"))
        );

        BigDecimal saldoAkhir = saldoAwal;
        System.out.println("Saldo awal: Rp " + saldoAwal.toPlainString());

        for (Mutasi m : daftar) {
            saldoAkhir = m.tipe().equals("KREDIT")
                ? saldoAkhir.add(m.nominal())
                : saldoAkhir.subtract(m.nominal());
            String jamWib = m.waktuUtc().atZone(ZONA_WIB).format(FMT);
            System.out.println("- " + m.kodeReferensi() + " [" + jamWib + " WIB] "
                + m.tipe() + " Rp " + m.nominal().toPlainString());
        }

        System.out.println("Saldo akhir: Rp " + saldoAkhir.toPlainString());
    }
}
