# Modul 41 — Performance & Scalability di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 40 — GraphQL & Real-time](../40-graphql-dan-real-time/README.md) · **Target:** Mengukur dan mengoptimalkan [Scalability](../../../05-lampiran/glosarium.md#scalability) aplikasi .NET 10 menggunakan BenchmarkDotNet, `dotnet-counters`, zero-allocation `Span<T>`, [Connection Pooling](../../../05-lampiran/glosarium.md#connection-pooling), [Backpressure](../../../05-lampiran/glosarium.md#backpressure), Native AOT, dan [Load Test](../../../05-lampiran/glosarium.md#load-test) k6.

---

## Mengukur Dulu: BenchmarkDotNet & `dotnet-*` CLI Tools

Jangan menebak *bottleneck*. Di ekosistem .NET 10:
1. **BenchmarkDotNet:** Mengukur mikro-benchmark (misalnya perbandingan `string.Split` vs `ReadOnlySpan<char>.Split`) lengkap dengan kolom `Allocated` byte agar kita tahu alokasi memori di Gen0/Gen1/Gen2 GC.
2. **`dotnet-counters`:** Memantau metric real-time (`cpu-usage`, `gc-heap-size`, `threadpool-queue-length`, `http-request-duration`).
3. **`dotnet-trace` & `dotnet-dump`:** Mengambil flame graph CPU atau snapshot memori di container Linux tanpa menghentikan proses.

---

## GC, Zero-Allocation `Span<T>`, Connection Pooling, & Native AOT

1. **Mengurangi Alokasi Memori (`Span<T>`, `ArrayPool<T>`):** Parsing ribuan baris BOM (*Bill of Materials*) memakai `string.Split('|')` menciptakan banyak array dan string sementara yang memicu GC. Memakai `ReadOnlySpan<char>` memotong teks tanpa alokasi heap tambahan.
2. **Async yang Benar & [Backpressure](../../../05-lampiran/glosarium.md#backpressure):** Jangan pernah memanggil `.Result` atau `.Wait()` pada `Task` karena memblokir [Thread Pool](../../../05-lampiran/glosarium.md#thread-pool) (*thread starvation*). Gunakan `SemaphoreSlim` untuk membatasi konkurensi ke downstream atau database.
3. **[Connection Pooling](../../../05-lampiran/glosarium.md#connection-pooling) & Native AOT:** Batasi `Max Pool Size` SQL Server/PostgreSQL sesuai kapasitas database (misalnya 20–50 per instance). Untuk microservice ringan (`Inventory`), **Native AOT** (`PublishAot=true`) memangkas waktu startup dan pemakaian RAM secara drastis.
4. **Load Test k6 & Horizontal Scaling:** Jalankan skrip k6 untuk memverifikasi p95 latency sebelum dan sesudah optimasi, lalu simpan hasilnya di `docs/performance/`.

```mermaid
flowchart LR
    REQ["100+ Concurrent Requests"] --> SEM["SemaphoreSlim (Backpressure)"]
    SEM --> SPAN["Zero-Alloc Span<char> Parser"]
    SPAN --> POOL["SQL Connection Pool (Max Cap)"]
```

> [!IMPORTANT]
> **Di production:** Selalu ukur *baseline* dengan k6 dan BenchmarkDotNet sebelum melakukan optimasi, lalu simpan bukti perbandingan sebelum/sesudah (p50, p95, p99, dan alokasi memori) di dokumentasi performa.

> [!WARNING]
> **Jebakan:** Menggunakan `.Result` atau `Task.Wait()` di dalam endpoint ASP.NET Core pada beban tinggi cepat menghabiskan seluruh worker thread di ThreadPool dan membuat latency melonjak hingga request timeout.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpPerf.slnx](kode/ErpPerf.slnx) mengimplementasikan:
- [ErpPerfServices.cs](kode/src/Belajar.PerfApi/ErpPerfServices.cs): `SpanBomParser` (`ReadOnlySpan<char>`), `AsyncBackpressureRunner` (`SemaphoreSlim` + kalkulator persentil p50/p95/p99), dan `SqlPoolAdvisor`.
- [Program.cs](kode/src/Belajar.PerfApi/Program.cs): Endpoint `/api/v1/perf/bom/parse-span`, `/api/v1/perf/benchmark/async-batch`, dan `/api/v1/perf/pool/recommendation`.
- [PerfIntegrationTests.cs](kode/tests/Belajar.PerfApi.Tests/PerfIntegrationTests.cs): Uji parsing BOM via `Span`, batch async 100 operasi memenuhi `p95 <= 150ms`, dan sizing pool koneksi.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan `M3-F08`: pengukuran performa dengan tolok ukur yang jelas dan penyimpanan laporan performa di `docs/performance/`.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Span BOM Line Parser:** Parse baris BOM `FG-CHAIR-01|RM-STL-01|4.5` menggunakan `ReadOnlySpan<char>` tanpa `string.Split`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Async Backpressure Runner:** Jalankan 100 operasi `Task` paralel dibatasi `SemaphoreSlim(16)` tanpa `.Result`/`.Wait()`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Percentile SLA Calculator:** Hitung p50, p95, dan p99 dari sampel latency dan verifikasi `p95 <= 150 ms`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SQL Pool Sizing Guard:** Validasi konfigurasi `Max Pool Size` agar tidak melewati batas aman database. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Teknik optimasi `Span<T>`, `SemaphoreSlim` backpressure, sizing pool, dan laporan performa siap diterapkan pada [Capstone Mini ERP Manufaktur M3](../../capstone-erp-manufaktur/README.md).

---

← [40 · GraphQL & Real-time](../40-graphql-dan-real-time/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [42 · Containerization & Local Development](../../bagian-5-devops/42-containerization-dan-local-development/README.md) →
