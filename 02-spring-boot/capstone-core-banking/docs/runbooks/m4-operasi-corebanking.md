# Runbook Operasi Production & Disaster Recovery — Bank Kenari (M4)

Dokumen operasional untuk [Capstone Mini Core Banking](../../README.md) (target RPO <= 15 menit, RTO <= 1 jam, SLO posting >= 99,5%, p95 <= 300 ms):

## 1. Restore Database ke Titik Waktu Tertentu (PITR)

1. Tentukan waktu pemulihan sebelum insiden (`target_time`).
2. Pulihkan snapshot PostgreSQL / WAL archiving ke instance staging terlebih dahulu.
3. Verifikasi `SUM(debit) == SUM(credit)` pada `journal_entries` dan rantai hash `audit_log` (`BR-32`) sebelum mengarahkan trafik.

## 2. Langkah Saat EOD Gagal di Tengah Jalan

1. Cek step terakhir yang gagal pada tabel job Spring Batch dan status ShedLock untuk `businessDate` berjalan.
2. Perbaiki akar masalah (misalnya data kalender atau koneksi), lalu jalankan ulang job EOD untuk `businessDate` yang sama (aman dan idempoten karena unique key `account_id + accrual_date`, `BR-19`).

## 3. Langkah Saat Kafka Tidak Tersedia

1. Biarkan `corebanking-app` tetap menerima transaksi: seluruh event tetap aman tercatat di tabel `outbox_event` pada transaksi database yang sama.
2. Pantau pertumbuhan antrean `outbox_event` dan segera pulihkan broker Kafka atau Kafka Connect Debezium agar replay berjalan otomatis.

## 4. Migrasi Expand/Contract (`full_name`)

1. **Rilis 1 (Expand):** Tambah kolom `first_name` dan `last_name` nullable serta dual-write dari aplikasi.
2. **Rilis 2 (Contract):** Hapus `full_name` hanya setelah seluruh Pod versi lama selesai diganti melalui rolling update.
