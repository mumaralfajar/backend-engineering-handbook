# ADR-004 — Eksekusi Batch EOD dengan ShedLock di Kubernetes

- **Status:** Diterima (Milestone M4)
- **Konteks:** Pada klaster Kubernetes, `corebanking-app` berjalan dengan minimal 2 replika Pod untuk ketersediaan tinggi dan zero-downtime rolling update. Jika scheduler EOD berjalan di setiap Pod tanpa koordinasi, akrual bunga harian (`BR-19`) berisiko dieksekusi ganda.

## Keputusan

Tetap menjalankan batch EOD di dalam aplikasi dengan **ShedLock** (kunci terdistribusi per `businessDate` di PostgreSQL) dibandingkan memisahkannya menjadi container CronJob terpisah pada fase M4, karena proses EOD membutuhkan akses langsung ke domain module `batch` dan `account` serta idempotency key per tanggal.

## Konsekuensi

- Pada 2 replika Pod yang aktif bersamaan, tepat 1 Pod yang memperoleh lock `eod:<businessDate>`, sedangkan Pod kedua melewati eksekusi tersebut dengan aman.
- Jika EOD gagal di tengah jalan, operator menjalankan prosedur restart dari step gagal sesuai runbook operasi.
