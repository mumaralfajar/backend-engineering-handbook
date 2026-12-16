# ADR-003 — CQRS Ringan Tanpa Event Sourcing Penuh untuk Saldo

- **Status:** Diterima (Milestone M3)
- **Konteks:** Kebutuhan tampilan mutasi rekening (`account_statement_view`) dan audit terus meningkat, sementara transaksi debit/credit inti membutuhkan validasi saldo real-time dengan lock baris yang cepat dan akurat (`BR-04`, `BR-08`, `BR-11`).

## Keputusan

1. **Terapkan CQRS Ringan:**
   - **Write Model:** Tetap memakai tabel relasional `accounts` dan `journal_entries` dengan optimistic/pessimistic locking sebagai sumber kebenaran (*Source of Truth*).
   - **Read Model:** `account_statement_view` diperbarui oleh proyektor dari event transaksi untuk melayani pembacaan mutasi rekening secara cepat tanpa join berat.
2. **Menolak Event Sourcing Penuh untuk Saldo Inti:**
   Menghitung saldo dengan memutar ulang (*replay*) seluruh event historis meningkatkan kompleksitas rekonsiliasi harian EOD, snapshot management, dan penanganan concurrency `BR-11` tanpa nilai tambah bisnis yang sepadan di tahap ini.

## Konsekuensi

- Setiap mutasi di write model menerbitkan event proyeksi ke `account_statement_view`.
- Audit trail perubahan historis tetap lengkap melalui tabel jurnal append-only (`BR-09`) dan `audit_log` hash chain (`BR-32`).
