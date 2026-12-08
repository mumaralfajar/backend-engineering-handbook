// File: klasik/src/com/example/belajar/persiapan/RingkasanRekening.java
// Struktur class klasik ber-package yang dipakai pada project tim dan Spring Boot.

package com.example.belajar.persiapan;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

public final class RingkasanRekening {
    private static final ZoneId ZONA_WIB = ZoneId.of("Asia/Jakarta");
    private static final DateTimeFormatter FORMAT_WAKTU =
        DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    public static void main(String[] args) {
        String nomorRekening = args.length > 0 ? args[0] : "1001-0001-01";
        BigDecimal saldo = new BigDecimal("5250000.00");
        Instant waktuUtc = Instant.now();
        String waktuWib = waktuUtc.atZone(ZONA_WIB).format(FORMAT_WAKTU);

        System.out.println("Nomor Rekening : " + nomorRekening);
        System.out.println("Saldo (IDR)    : " + saldo.toPlainString());
        System.out.println("Runtime Java   : " + System.getProperty("java.version"));
        System.out.println("Waktu UTC      : " + waktuUtc);
        System.out.println("Waktu WIB      : " + waktuWib + " WIB");
    }
}
