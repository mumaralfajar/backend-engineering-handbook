// File: compact/HaloNasabah.java
// Compact source file (Java 25 / JEP 512): tanpa deklarasi class dan memakai java.lang.IO.

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

void main() {
    String namaNasabah = "Siti Rahmawati";
    String nomorRekening = "1001-0001-01";
    BigDecimal saldoAwal = new BigDecimal("2500000");
    BigDecimal setoran = new BigDecimal("750000");
    BigDecimal saldoAkhir = saldoAwal.add(setoran);

    NumberFormat rupiah = NumberFormat.getCurrencyInstance(Locale.of("id", "ID"));
    IO.println("=== Ringkasan Tabungan · Bank Rekaan Nusantara ===");
    IO.println("Nasabah : " + namaNasabah);
    IO.println("Rekening: " + nomorRekening);
    IO.println("Saldo   : " + rupiah.format(saldoAkhir));
}
