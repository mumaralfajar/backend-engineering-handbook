# Modul 50 — Spring Batch Lanjutan di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 49 — AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · **Target:** Merancang job Spring Batch berbasis chunk (`ItemReader`, `ItemProcessor`, `ItemWriter`), menerapkan restart, skip, dan retry dengan JobRepository, menggunakan partitioning per cabang serta [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads), dan membangun EOD Core Banking yang [Idempotent](../../../05-lampiran/glosarium.md#idempotency) dengan cut-off serta rekonsiliasi GL.

---

## Arsitektur Chunk, JobRepository, & Partitioning

Proses End-of-Day (EOD) di Core Banking Bank Kenari harus memproses ratusan ribu rekening tanpa menghabiskan heap dan harus tahan terhadap crash di tengah eksekusi:

1. **Job, Step, & Chunk-Oriented Processing:** Satu `Job` terdiri atas beberapa `Step` berurutan (misalnya `akrualBungaStep` → `kapitalisasiStep` → `rekonsiliasiGlStep`). Setiap step membaca data secara bertahap per **chunk** (misalnya 500 rekening), memproses aturan bisnis, lalu melakukan commit transaksi per chunk.
2. **JobRepository & Restartability:** Status setiap step dan jumlah item yang sudah di-commit disimpan di `JobRepository`. Bila job dimatikan paksa saat step kapitalisasi, saat di-restart step yang sudah berstatus `COMPLETED` otomatis di-skip dan tidak diulang.
3. **Skip, Retry, & Partitioning:** Data rekening kotor dapat di-skip sampai batas tertentu (dialihkan ke log error), transient deadlock di-retry, dan beban rekening dibagi berdasarkan **kode cabang** (partitioning) agar diproses paralel.

```mermaid
flowchart LR
    CUT["Cut-Off Business Date"] --> S1["Step 1: Akrual Bunga (Chunk 500)"]
    S1 --> S2["Step 2: Kapitalisasi (Partition Cabang)"]
    S2 --> S3["Step 3: Rekonsiliasi GL 2-1000 & 2-1100"]
    S3 -->|selisih = 0| ADV["Majukan Business Date"]
    S3 -->|selisih != 0| HOLD["COMPLETED_WITH_EXCEPTIONS (Tahan Date)"]
```

---

## Desain EOD: Cut-Off, Business Date, & Rekonsiliasi GL

- **Cut-Off & Business Date:** EOD bekerja berdasarkan **business date** (bukan jam dinding server saat ini), sehingga transaksi baru setelah jam cut-off masuk ke business date berikutnya.
- **Rekonsiliasi & Gerbang Keselamatan:** Laporan EOD wajib memverifikasi neraca seimbang, total saldo subledger tabungan = saldo GL `2-1000`, `ROUND_DOWN(total accrued_interest, scale 2)` = saldo GL `2-1100`, serta settlement BI-FAST/QRIS. Jika ditemukan selisih != 0, EOD berstatus `COMPLETED_WITH_EXCEPTIONS` dan **business date tidak maju** sampai operator menyetujui penyelesaiannya.

> [!IMPORTANT]
> **Di production:** Gunakan kombinasi `(business_date, account_id, step_name)` sebagai unique key pada tabel akrual/posting EOD agar pemrosesan ulang chunk terakhir setelah crash tidak pernah membukukan bunga dua kali.

> [!WARNING]
> **Jebakan:** Memajukan business date secara otomatis di akhir job meskipun rekonsiliasi GL gagal akan mencemari pembukuan hari berikutnya dan membuat audit saldo tidak bisa ditelusuri.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-batch](kode/bank-batch/src/main/java/com/example/belajar/EodBatchService.java) memodelkan EOD Core Banking:
- [EodBatchService.java](kode/bank-batch/src/main/java/com/example/belajar/EodBatchService.java) & [EodBatchController.java](kode/bank-batch/src/main/java/com/example/belajar/EodBatchController.java): Chunk processor ukuran 500, partitioning per cabang, simulasi crash & restart tanpa mengulang step selesai, serta rekonsiliasi GL `2-1000`/`2-1100` dengan status `COMPLETED_WITH_EXCEPTIONS`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk job EOD Spring Batch dengan chunk 500 dan partitioning per cabang, restartability tanpa mengulang step selesai, serta rekonsiliasi GL `2-1000`/`2-1100` dan `COMPLETED_WITH_EXCEPTIONS`.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `java -ea <NamaFile>.java`:

1. **Latihan 1 — Chunk Processor Engine:** Proses daftar rekening dengan ukuran chunk 500 dan hitung jumlah commit transaksi. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Restartable EOD JobRepository:** Lewati step yang sudah `COMPLETED` saat job di-restart setelah crash. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Branch Partition Planner:** Bagi daftar rekening ke dalam partisi paralel berdasarkan kode cabang. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — EOD Reconciliation Gate:** Tahan majunya business date dan tandai `COMPLETED_WITH_EXCEPTIONS` bila ada selisih GL. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Engine chunk 500, JobRepository restartable, partisi cabang, dan gerbang rekonsiliasi GL `COMPLETED_WITH_EXCEPTIONS` siap diterapkan pada [Capstone Mini Core Banking M5](../../capstone-core-banking/README.md).

---

← [49 · AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [51 · Reactive dengan WebFlux & R2DBC](../51-reactive-webflux-dan-r2dbc/README.md) →
