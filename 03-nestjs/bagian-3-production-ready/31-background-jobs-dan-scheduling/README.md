# Modul 31 · Background jobs & scheduling

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 25 & 30 (Transaksi, Redis)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menjadwalkan tugas berkala dengan `@nestjs/schedule` menggunakan [Cron expression](../../../05-lampiran/glosarium.md#cron-expression), interval, dan timeout.
2. Menjalankan [Background job](../../../05-lampiran/glosarium.md#background-job) dan *delayed job* berbasis [Queue](../../../05-lampiran/glosarium.md#queue) [Redis](../../../05-lampiran/glosarium.md#redis) (BullMQ via `@nestjs/bullmq`), seperti kedaluwarsa hold DP, pengingat booking H-1/2 jam, dan penagihan ulang (*dunning*).
3. Mengatur strategi [Retry](../../../05-lampiran/glosarium.md#retry) dengan exponential [Backoff](../../../05-lampiran/glosarium.md#backoff), batas concurrency worker, serta pemindahan ke [DLQ](../../../05-lampiran/glosarium.md#dlq) saat percobaan habis.
4. Memantau status antrean lewat Bull Board dan menerapkan [Graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) agar job yang sedang berjalan selesai tuntas sebelum container dimatikan.

---

## Konsep

### 1. `@nestjs/schedule` vs BullMQ (`@nestjs/bullmq`)

`@nestjs/schedule` cocok untuk tugas terjadwal ringan di satu proses atau dengan distributed lock (misalnya sweep invoice jatuh tempo tiap jam lewat `@Cron('0 * * * *')`). Namun, untuk pekerjaan yang harus tetap bertahan saat server restart, butuh *delay* spesifik per item (misalnya kedaluwarsa hold DP 15 menit setelah booking dibuat), serta butuh retry otomatis, gunakan **BullMQ** di atas Redis.

```mermaid
flowchart LR
    API["AntreRapi API"] -->|"enqueueDelayed (delay 15m)"| Q[("Queue Redis / BullMQ")]
    Q -->|"Jadwal tiba"| W["Worker Process (concurrency: 5)"]
    W -->|"Sukses"| DONE["Completed"]
    W -->|"Gagal sementara"| RET["Retry + Exponential Backoff"]
    RET --> Q
    W -->|"Attempts habis"| DLQ["Dead-Letter Queue (DLQ)"]
```

### 2. Pembatalan Delayed Job, Retry Backoff & Graceful Shutdown

- **Pembatalan saat reschedule:** ketika pelanggan menjadwal ulang booking dari jam `10:00` ke `14:00`, worker wajib menghapus delayed job pengingat lama berdasarkan `jobId` deterministik (misalnya `reminder:${bookingId}:h1`) sebelum menjadwalkan yang baru.
- **Retry & backoff eksponensial:** waktu tunda antar-percobaan dihitung dengan rumus `baseDelayMs * 2^(attempt - 1)` agar layanan eksternal yang sedang terganggu tidak langsung dibanjiri percobaan ulang.
- **Bull Board & graceful shutdown:** pasang `@bull-board/nestjs` untuk memantau job *waiting/active/failed/delayed* (lindungi dengan auth admin), dan aktifkan `app.enableShutdownHooks()` + `worker.close()` agar proses menunggu job aktif selesai sebelum keluar (`SIGTERM`).

> [!IMPORTANT]
> **Di production:** Jalankan worker BullMQ sebagai proses atau deployment terpisah (`worker`) dari API HTTP agar beban job berat tidak mengganggu latensi endpoint pelanggan. Pada `@nestjs/schedule`, pastikan hanya satu instance yang mengeksekusi cron (pakai distributed lock Redis atau jalankan di worker tunggal) agar dunning tidak berjalan ganda.

> [!WARNING]
> **Jebakan:** Menyimpan timer dengan `setTimeout()` di memori Node.js untuk hold DP 15 menit atau pengingat H-1 membuat semua jadwal hilang begitu aplikasi restart atau di-deploy ulang. Selalu simpan delayed job di queue persisten seperti BullMQ (Redis).

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-jobs`) yang mendemonstrasikan mekanik queue BullMQ secara mandiri dengan `JOB_CLOCK` yang dapat disuntikkan:

- `JobQueueService`: mendukung `enqueueDelayed`, `cancelJob`, `tickDueJobs`, retry dengan exponential backoff (`baseDelayMs * 2^(attempt - 1)`), routing ke `dlq` setelah `maxAttempts`, dan `onApplicationShutdown` graceful drain.
- `JobsController`: endpoint `POST /v1/jobs/deposit-hold`, `POST /v1/jobs/reminders`, `DELETE /v1/jobs/:id`, `POST /v1/jobs/tick`, dan `GET /v1/jobs/summary`.
- Suite uji Vitest + Supertest (`test/jobs.spec.ts`) memverifikasi DP hold kedaluwarsa saat jam maju 15 menit, pembatalan pengingat lama saat reschedule, eskalasi retry eksponensial ke DLQ, serta graceful shutdown drain.

```powershell
cd kode\antrerapi-jobs
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **`jobId` deterministik & idempotent:** gunakan `reminder:${bookingId}:2h` agar penjadwalan ulang mudah menghapus job lama dan mencegah duplikasi.
- **Batas retry wajar + DLQ:** tetapkan `attempts: 5` dan `backoff: { type: 'exponential', delay: 5000 }`, lalu pantau DLQ dengan alert.
- **Graceful shutdown wajib aktif:** panggil `app.enableShutdownHooks()` agar Cloud Run/Kubernetes memberi waktu job selesai saat rolling update.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai `setTimeout()` untuk delay bisnis | Jadwal hilang saat restart/deploy | Gunakan delayed job BullMQ di Redis |
| Tidak menghapus job pengingat lama saat reschedule | Pelanggan menerima pengingat di jam yang sudah dibatalkan | Beri `jobId` deterministik dan panggil `job.remove()` saat reschedule |
| Menjalankan `@Cron` di 4 replika API tanpa lock | Email/tagihan dunning terkirim 4 kali | Pisahkan scheduler atau pakai distributed lock |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, pelanggan yang memilih membayar DP diberi batas waktu 15 menit untuk menyelesaikan pembayaran sebelum slot dilepas kembali (`deposit-hold-expiry`). Jika pelanggan menjadwal ulang janji cukur rambutnya, job pengingat H-1 dan 2 jam sebelumnya langsung dibatalkan dan diganti jadwal baru—semuanya berjalan andal di proses worker BullMQ terpisah.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan fungsi `isCronMinuteMatch(date, targetHour, targetMinute)` untuk mencocokkan jendela eksekusi cron harian dalam zona waktu WIB (`+07:00`).
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun kalkulator `computeExponentialBackoffMs(baseMs, attempt)` dengan batas atas (*cap*).
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang `DelayedReminderQueue` yang mendukung penjadwalan dan pembatalan job pengingat deterministik saat reschedule.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `GracefulWorkerDrainer` yang menolak job baru saat shutdown dimulai dan menunggu seluruh job aktif tuntas.

---

## Ringkasan dan Referensi resmi

- **`@nestjs/schedule`** menangani cron/interval terjadwal, sedangkan **BullMQ** menangani antrean persisten dan delayed job.
- **Retry eksponensial + DLQ** melindungi sistem dari kegagalan sementara maupun job cacat permanen.
- **Graceful shutdown** mencegah pekerjaan terputus di tengah eksekusi saat deployment.
- Referensi resmi:
  - [NestJS Docs: Task Scheduling](https://docs.nestjs.com/techniques/task-scheduling)
  - [NestJS Docs: Queues (BullMQ)](https://docs.nestjs.com/techniques/queues)
  - [BullMQ Docs: Retrying Failing Jobs](https://docs.bullmq.io/guide/retrying-failing-jobs)

---

## Checkpoint capstone

- [x] Delayed job hold DP, pembatalan job pengingat saat reschedule, penagihan ulang dunning (BR-26), retry eksponensial, dan graceful shutdown telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [30 · Caching](../30-caching/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) →
