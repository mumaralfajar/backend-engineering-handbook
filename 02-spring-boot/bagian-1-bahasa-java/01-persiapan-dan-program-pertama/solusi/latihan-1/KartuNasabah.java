// File: solusi/latihan-1/KartuNasabah.java
// Compact source file (Java 25) untuk menampilkan ringkasan kartu nasabah tanpa boilerplate class.

import java.math.BigDecimal;

void main() {
    String nama = "Budi Santoso";
    String produk = "Tabungan Rencana";
    String rekening = "1002-0045-12";
    BigDecimal saldo = new BigDecimal("3750000");
    BigDecimal minimumSaldo = new BigDecimal("500000");

    String status = saldo.compareTo(minimumSaldo) >= 0 ? "AKTIF" : "DI BAWAH MINIMUM";

    IO.println("Nasabah  : " + nama);
    IO.println("Produk   : " + produk);
    IO.println("Rekening : " + rekening);
    IO.println("Saldo    : Rp " + saldo.toPlainString() + " [" + status + "]");
}
