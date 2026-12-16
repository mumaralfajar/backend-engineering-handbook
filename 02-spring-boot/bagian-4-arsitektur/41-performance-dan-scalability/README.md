# Modul 41 — Performance & Scalability di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 40 — GraphQL & Real-time](../40-graphql-dan-real-time/README.md) · **Target:** Mengukur dan mengoptimalkan [Scalability](../../../05-lampiran/glosarium.md#scalability) aplikasi Spring Boot 4 / Java 25 menggunakan [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads), sizing [Connection Pooling](../../../05-lampiran/glosarium.md#connection-pooling) HikariCP, profiling JFR, GC tuning, AOT Cache, dan [Load Test](../../../05-lampiran/glosarium.md#load-test) k6.

---

## Mengukur Dulu Sebelum Optimasi: JFR, async-profiler, dan GC

Optimasi tanpa pengukuran sering membuang waktu di bagian yang salah. Pada JVM Java 25:
1. **JDK Flight Recorder (JFR) & JDK Mission Control:** Merekam alokasi objek, lock contention, dan jeda GC dengan overhead < 1% di production (`jcmd <pid> JFR.start duration=60s filename=recording.jfr`).
2. **async-profiler:** Membuat *flame graph* CPU dan alokasi memori yang akurat hingga ke level native frame tanpa *safepoint bias*.
3. **GC (G1 vs Generational ZGC):** G1 cocok untuk throughput umum dengan heap 1–4 GB; Generational ZGC (`-XX:+UseZGC`) dipilih jika aplikasi sensitif terhadap *tail latency* p99 karena jeda stop-the-world hampir di bawah 1 milidetik.

---

## Virtual Threads vs Platform Thread Pool & HikariCP

Di Java 25 dengan `spring.threads.virtual.enabled=true`, setiap request HTTP I/O-bound dapat dijalankan di [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads) yang ringan sehingga tidak lagi dibatasi oleh ukuran [Thread Pool](../../../05-lampiran/glosarium.md#thread-pool) Tomcat (default 200). Namun ada dua hal kritis:
- **Risiko Pinning:** Hindari melakukan operasi I/O blocking di dalam blok `synchronized` (atau pastikan Java 24+/25 JEP 491 mengurangi pinning); gunakan `ReentrantLock` untuk bagian kritis.
- **Ukuran Pool HikariCP:** Jangan memperbesar `maximum-pool-size` menjadi ratusan hanya karena memakai Virtual Threads! Database tetap punya batas CPU core. Sesuai target NFR Bank Kenari, HikariCP dibatasi maksimal **20 koneksi per instance** (`core_count * 2 + effective_spindle_count`).

```mermaid
flowchart LR
    VT["100+ Virtual Threads (Request I/O)"] --> SEM["Semaphore / Backpressure"]
    SEM --> POOL["HikariCP Pool (Maks 20 Koneksi)"]
    POOL --> DB["PostgreSQL"]
```

---

## GraalVM Native Image, AOT Cache, & Mitigasi Hot Account (`J-21`)

- **AOT Cache (Project Leyden / AppCDS) & GraalVM Native Image:** AOT Cache mempercepat startup JVM tanpa mengorbankan optimasi JIT puncak, sedangkan Native Image memangkas startup menjadi puluhan milidetik untuk workload serverless atau skala cepat.
- **Hot Account (`J-21`):** Jika satu rekening merchant menerima 30 TPS kredit paralel (`FOR UPDATE` pada satu baris), antrean lock akan memanjang. Mitigasi yang teruji: *sharded sub-account* atau agregasi batch periodik ke rekening induk setelah diukur dengan [Load Test](../../../05-lampiran/glosarium.md#load-test) k6.

> [!IMPORTANT]
> **Di production:** Tetapkan budget latency dan ukuran pool secara eksplisit: transfer intrabank 50 TPS p95 <= 150 ms, inquiry 200 TPS p95 <= 50 ms, dan HikariCP maksimal 20 koneksi per instance. Simpan hasil k6 + rekaman JFR di `docs/performance/`.

> [!WARNING]
> **Jebakan:** Membuka ribuan Virtual Threads tanpa batas ke database atau downstream API tanpa [Backpressure](../../../05-lampiran/glosarium.md#backpressure) (misalnya `Semaphore` atau bulkhead) akan membuat HikariCP kehabisan koneksi (*connection timeout*) dalam hitungan detik.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-perf](kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java) mendemonstrasikan:
- [PerfBenchmarkService.java](kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java): Eksekusi tugas konkuren dengan `Executors.newVirtualThreadPerTaskExecutor()`, kalkulator persentil p50/p95/p99, advisor ukuran pool HikariCP (capped <= 20), serta `HotAccountShardedLedger` untuk menangani kredit paralel ke satu rekening merchant tanpa lost update.
- [PerfController.java](kode/bank-perf/src/main/java/com/example/belajar/perf/PerfController.java): Endpoint `/api/v1/perf/virtual-threads/run`, `/api/v1/perf/hot-account/credit`, dan `/api/v1/perf/hikari/recommendation`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), pola di modul ini memverifikasi target NFR bagian 10.1 (50 TPS intrabank, 30 TPS Hot Account tanpa deadlock/lost update, dan HikariCP maksimal 20 koneksi).

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Virtual Thread Batch Runner:** Jalankan 200 tugas paralel dengan `Executors.newVirtualThreadPerTaskExecutor()` dan verifikasi seluruh tugas selesai konsisten. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Latency Percentile Tracker:** Hitung p50, p95, dan p99 dari daftar sampel latency dan verifikasi terhadap ambang SLA 150 ms. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — HikariCP Pool Advisor:** Hitung rekomendasi `maximum-pool-size` berdasarkan jumlah CPU core dan batas maksimum 20 koneksi Bank Kenari. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Hot Account Sharded Ledger:** Agregasikan 30 kredit paralel ke satu rekening merchant memakai sharded bucket dengan `ReentrantLock` agar saldo akhir 100% akurat. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Strategi Virtual Threads, HikariCP <= 20 koneksi, pengukuran p95, dan mitigasi Hot Account siap diterapkan pada [Capstone Mini Core Banking Milestone M3](../../capstone-core-banking/README.md).

---

← [40 · GraphQL & Real-time](../40-graphql-dan-real-time/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [42 · Containerization & Local Development](../../bagian-5-devops/42-containerization-dan-local-development/README.md) →
