# Modul 31 · Background jobs & scheduling

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 23–25 (ORM, performa, transaksi)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menjadwalkan tugas berkala dengan `@Scheduled` dan [cron expression](../../../05-lampiran/glosarium.md#cron-expression) serta mencegah eksekusi ganda lintas pod menggunakan ShedLock.
2. Merancang [background job](../../../05-lampiran/glosarium.md#background-job) bervolume besar memakai konsep Spring Batch (`Job`, `Step`, `ItemReader`, `ItemProcessor`, `ItemWriter`, dan restartability).
3. Mengelola [queue](../../../05-lampiran/glosarium.md#queue) tugas dengan [retry](../../../05-lampiran/glosarium.md#retry) ber-[backoff](../../../05-lampiran/glosarium.md#backoff) eksponensial, penampungan [DLQ](../../../05-lampiran/glosarium.md#dlq), dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown).
4. Mengimplementasikan EOD harian Bank Kenari: akrual bunga idempoten (`BR-19`) dan pemajuan business date yang aman di-restart.

---

## Konsep

### 1. `@Scheduled`, ShedLock & Pengantar Spring Batch

```mermaid
flowchart LR
    CRON["Trigger @Scheduled (Cron 23:55 WIB)"] --> LOCK{"ShedLock Lease Tersedia?"}
    LOCK -->|"Sudah dipegang pod lain"| SKIP["Lewati Eksekusi"]
    LOCK -->|"Berhasil akuisisi"| STEP1["Step 1: Akrual Bunga BR-19 (Idempoten)"]
    STEP1 --> STEP2["Step 2: Roll Business Date"]
    STEP2 --> REL["Lepas Lock"]
```

- **ShedLock:** saat aplikasi Spring Boot berjalan di 3 pod Kubernetes, `@Scheduled` akan aktif di ketiga pod secara bersamaan. ShedLock menyimpan baris `shedlock` di database dengan `lock_until` sehingga hanya satu pod yang mengeksekusi job EOD.
- **Spring Batch:** memisahkan job menjadi `Step` terukur dengan chunk processing (`ItemReader` -> `ItemProcessor` -> `ItemWriter`) dan menyimpan metadata eksekusi agar job yang gagal di tengah jalan dapat di-restart tanpa memproses ulang baris yang sudah selesai.
- **Graceful shutdown:** mengaktifkan `server.shutdown=graceful` dan `spring.task.scheduling.shutdown.await-termination=true` memastikan job yang sedang berjalan menyelesaikan chunk aktif sebelum JVM berhenti.

### 2. Idempotency EOD (`BR-19`) & Retry/DLQ

- **Akrual bunga harian (`BR-19`):** dihitung per rekening per `businessDate` dengan kunci unik `(account_id, accrual_date)`. Jika operator EOD menjalankan ulang job untuk tanggal yang sama, baris yang sudah ada dilewati sehingga bunga tidak terhitung ganda.
- **Urutan EOD akhir bulan (`BR-23`):** Akrual -> kapitalisasi -> pajak -> biaya admin -> posting GL -> rekonsiliasi -> e-statement.
- **Retry & DLQ:** rekening bermasalah dicoba ulang dengan backoff eksponensial (`1s -> 2s -> 4s`); setelah batas percobaan habis, item dipindahkan ke Dead Letter Queue (DLQ) untuk investigasi operator.

> [!IMPORTANT]
> **Di production:** Gunakan `net.javacrumbs.shedlock:shedlock-spring` + `shedlock-provider-jdbc-template` serta `spring-boot-starter-batch` dengan tabel metadata PostgreSQL, dan pastikan setiap `Step` memiliki kunci idempotency eksplisit di level tabel.

> [!WARNING]
> **Jebakan:** Mengandalkan `LocalDate.now()` sebagai business date di dalam job EOD membuat rerun setelah lewat tengah malam (`00:05`) memproses tanggal kalender yang salah. Selalu baca `business_date` dari tabel parameter operasional bank.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-jobs`) yang mengimplementasikan:

- `KenariEodJobService`: kunci terdistribusi ala ShedLock, akrual bunga harian idempoten (`BR-19`) per `(accountNumber, businessDate)`, mekanisme retry dengan backoff eksponensial + pemindahan ke DLQ, serta pemajuan `businessDate`.
- `KenariEodController`: `POST /api/v1/eod/run` dan `GET /api/v1/eod/status` dengan respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`409 Conflict`) bila lock sedang dipegang worker lain.
- `BankJobsApplicationTests`: memverifikasi akrual tidak tergandakan saat EOD dijalankan dua kali pada tanggal sama, penolakan saat lock aktif, pencatatan DLQ setelah retry habis, serta roll business date.

```powershell
cd kode\bank-jobs
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Pisahkan `businessDate` dan `systemDate`:** simpan tanggal kerja bank di database agar EOD yang terlambat tetap membukukan ke tanggal bisnis yang benar.
- **Set `lockAtMostFor` lebih besar dari durasi normal:** mencegah lock terlepas terlalu cepat saat job lambat, namun tetap punya batas aman bila pod crash.
- **Catat jumlah sukses, skip, dan DLQ:** mudahkan operator EOD memverifikasi hasil batch.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Menjalankan `@Scheduled` di multi-pod tanpa ShedLock | Akrual bunga dan notifikasi berjalan ganda sejumlah pod | Wajibkan ShedLock berbasis database atau Redis |
| Tidak memberi unique constraint `(account_id, accrual_date)` | Rerun EOD menggandakan saldo bunga nasabah | Enforce unique key di database dan cek idempotency di processor |
| Retry sinkron tanpa batas dan tanpa DLQ | Satu data rusak memblokir seluruh antrean batch selamanya | Batasi max retry dengan backoff dan pindahkan ke DLQ |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, setiap malam pukul 23:55 WIB job EOD berjalan otomatis di bawah koordinasi ShedLock. Jika pod mengalami restart di tengah perhitungan akrual bunga 50.000 rekening tabungan, operator cukup memicu ulang job EOD untuk `businessDate` tersebut tanpa khawatir rekening yang sudah terproses mendapat bunga dua kali.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `DistributedJobLock` dengan masa sewa (*lease*) berbasis `Clock` yang menolak akuisisi ganda sebelum masa sewa habis.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `IdempotentAccrualCalculator` dengan kunci `(accountNumber, accrualDate)` agar eksekusi ganda pada tanggal sama menghasilkan total akrual identik.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `ExponentialBackoffQueue` yang menghitung jeda backoff `baseMs * 2^attempt` dan memindahkan item ke DLQ setelah `maxAttempts`.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `EodBusinessDateRoller` yang memajukan tanggal bisnis melewati akhir pekan ke hari kerja berikutnya.

---

## Ringkasan dan Referensi resmi

- **`@Scheduled` + ShedLock + Spring Batch** menjaga eksekusi batch tetap tunggal, terukur, dan aman di-restart.
- **Idempotency per `(account_id, accrual_date)`** dan **DLQ** melindungi integritas akuntansi selama proses EOD.
- Referensi resmi:
  - [Spring Framework Reference: Task Execution & Scheduling](https://docs.spring.io/spring-framework/reference/integration/scheduling.html)
  - [Spring Batch Reference Documentation](https://docs.spring.io/spring-batch/reference/index.html)
  - [ShedLock GitHub](https://github.com/lukas-krecan/ShedLock)

---

## Checkpoint capstone

- [x] Job EOD dengan distributed lock ala ShedLock, akrual bunga idempoten (`BR-19`), retry backoff + DLQ, dan pemajuan business date telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [30 · Caching](../30-caching/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) →
