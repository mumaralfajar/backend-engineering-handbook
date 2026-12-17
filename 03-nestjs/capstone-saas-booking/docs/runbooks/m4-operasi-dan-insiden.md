# Runbook Operasi Production & Insiden — AntreRapi (M4)

Dokumen ini mencakup target SLO serta prosedur operasional untuk [Capstone SaaS Booking](../../README.md):

## 1. SLO & Alert Burn Rate

- **SLO Ketersediaan API Booking:** `99.5%` per 30 hari (error budget `0.5%`).
- **Alert Burn Rate:** Peringatan prioritas tinggi aktif apabila konsumsi error budget melebihi `14x` dalam jendela 1 jam.

## 2. Restore Cloud SQL PostgreSQL

1. Identifikasi timestamp sebelum insiden (`--recovery-time`).
2. Jalankan `gcloud sql backups restore` ke instance staging terlebih dahulu untuk verifikasi integritas tabel `bookings` dan `audit_entries`.
3. Arahkan koneksi revisi Cloud Run setelah verifikasi checksum selesai.

## 3. Rotasi Secret (`BR-40`)

1. Tambah versi baru `antrerapi-master-key` di Secret Manager.
2. Jalankan job re-enkripsi envelope data key per tenant secara bertahap.
3. Nonaktifkan versi secret lama setelah seluruh worker selesai menyegarkan konfigurasi.

## 4. Prosedur Insiden Kebocoran Data (`BR-38` · 3 × 24 Jam)

1. Cabut kredensial/token terdampak dan isolasi tenant atau layanan terkait.
2. Kumpulkan log terstruktur berdasarkan `trace_id` dan audit trail untuk menentukan ruang lingkup data pribadi.
3. Kirim pemberitahuan tertulis kepada tenant terdampak sesegera mungkin agar kewajiban pelaporan **3 × 24 jam** UU PDP terpenuhi.

## 5. Expand/Contract & Rollback Cloud Run

1. Jalankan job `antrerapi-db-migrate` (hanya SQL non-destruktif) **sebelum** mengalihkan trafik ke revisi baru.
2. Bila error rate meningkat setelah rilis, jalankan `gcloud run services update-traffic antrerapi-api --to-revisions=<revisi-lama>=100`.
