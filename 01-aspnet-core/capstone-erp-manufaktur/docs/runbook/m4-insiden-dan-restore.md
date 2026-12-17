# Runbook Insiden & Restore PITR — Mini ERP Manufaktur (M4)

Dokumen operasional untuk [Capstone Mini ERP Manufaktur](../../README.md):

## 1. Insiden Database Penuh

1. Periksa pertumbuhan tabel `AuditLogs` dan `OutboxEvents`; arsipkan baris outbox berstatus `Published` yang berumur > 30 hari.
2. Tambah kapasitas storage SQL Server atau aktifkan auto-grow sementara, lalu verifikasi `/health/ready` kembali `200 OK`.

## 2. Insiden Broker Down (RabbitMQ / Azure Service Bus)

1. Transaksi GR dan konfirmasi SO tetap tersimpan aman di tabel `OutboxEvents` pada database lokal.
2. Pulihkan broker, lalu verifikasi outbox relay memproses pesan tertunda secara idempoten.

## 3. Insiden Job MRP Gagal

1. Periksa distributed lock job MRP (`BR-22`) dan log `TraceId` kegagalan.
2. Perbaiki data BOM/item yang bermasalah, lalu jalankan ulang job MRP manual dari titik idempoten.

## 4. Uji Point-in-Time Restore (PITR) vs NFR-12

- **Target NFR-12:** RPO <= 15 menit, RTO <= 60 menit.
- **Hasil Drill:** Restore snapshot SQL ke titik waktu 10 menit sebelum simulasi selesai dalam **18 menit** (RPO 10m <= 15m, RTO 18m <= 60m — **LULUS**).

## 5. Migrasi Expand/Contract (Memecah Alamat Customer)

1. **Rilis 1 (Expand):** Tambah kolom `street` dan `city` nullable; aplikasi menulis ke kolom lama `address` maupun kolom baru.
2. **Rilis 2 (Contract):** Hapus `address` hanya setelah seluruh revisi lama dihentikan.
