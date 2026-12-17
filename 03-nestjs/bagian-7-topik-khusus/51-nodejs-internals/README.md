# Modul 51 — Node.js Internals di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 50 — Multi-tenancy Lanjutan](../50-multi-tenancy-lanjutan/README.md) · **Target:** Memahami [Event Loop](../../../05-lampiran/glosarium.md#event-loop) dan [libuv](../../../05-lampiran/glosarium.md#libuv) thread pool, membangun [Stream](../../../05-lampiran/glosarium.md#stream) dengan [Backpressure](../../../05-lampiran/glosarium.md#backpressure) untuk ekspor data besar, menggunakan `Buffer` dengan aman, serta mendiagnosis [Memory Leak](../../../05-lampiran/glosarium.md#memory-leak) lewat [Heap Dump](../../../05-lampiran/glosarium.md#heap-dump) dan `perf_hooks`.

---

## Fase Event Loop, libuv Thread Pool, & Diagnostics

NestJS berjalan di atas satu thread JavaScript utama yang dikoordinasikan oleh **event loop** [libuv](../../../05-lampiran/glosarium.md#libuv):

1. **Urutan Eksekusi:** Microtask (`process.nextTick`, lalu `Promise` callback) selalu dikuras di antara fase event loop (`timers` → `pending callbacks` → `poll` → `check` / `setImmediate` → `close callbacks`).
2. **Thread Pool libuv:** Operasi yang tidak punya API async OS (seperti `crypto.scrypt`, `zlib`, beberapa operasi `fs`, dan `dns.lookup`) dijalankan di thread pool libuv (default 4 thread, bisa diatur lewat `UV_THREADPOOL_SIZE`).
3. **Diagnostics:** Gunakan `monitorEventLoopDelay()` dari `node:perf_hooks` untuk mendeteksi event loop lag di production sebelum request mengalami timeout.

```mermaid
flowchart LR
    REQ["Request Ekspor CSV"] --> STR["Readable Stream (Cursor DB)"]
    STR -->|highWaterMark| TR["Transform CSV"]
    TR -->|pipeline backpressure| RES["HTTP Response / Storage"]
    EL["monitorEventLoopDelay()"] -. "Pantau p99 lag" .-> STR
```

---

## Streams, Backpressure, Buffer, & Memory Leak

- **Streams & Backpressure:** Saat mengekspor 100.000 baris booking ke CSV, jangan pernah mengumpulkan seluruh baris ke dalam satu array atau string di memori. Gunakan `Readable` + `Transform` + `stream/promises` `pipeline()`. Ketika koneksi client lambat, `writable.write()` mengembalikan `false` dan `pipeline` otomatis menghentikan pembacaan sementara (backpressure) sehingga RSS tetap < 256 MB.
- **Buffer & Multi-byte UTF-8:** Memotong `Buffer` biner secara mentah dapat membelah karakter UTF-8 multi-byte; gunakan `StringDecoder` saat memproses potongan stream teks.
- **Memory Leak & Heap Snapshot:** Penyebab klasik memory leak di NestJS adalah `Map`/`Set` in-memory tanpa batas ukuran (unbounded cache) atau event listener yang tidak pernah di-unsubscribe. Ambil dua heap snapshot (`v8.writeHeapSnapshot()`) sebelum dan sesudah beban kerja lalu bandingkan objek yang tidak pernah di-GC.

> [!IMPORTANT]
> **Di production:** Selalu gunakan `stream/promises` `pipeline()` alih-alih `.pipe()` berantai manual agar error pada salah satu stream otomatis menutup seluruh stream dan mencegah file descriptor bocor.

> [!WARNING]
> **Jebakan:** Menyimpan cache per tenant di `new Map()` modul global tanpa mekanisme LRU atau batas kapasitas akan terus memakan heap hingga proses Node.js crash dengan `ERR_OUT_OF_MEMORY`.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-internals](kode/antrerapi-internals/src/node-internals.service.ts) memodelkan teknik internals Node.js:
- [node-internals.service.ts](kode/antrerapi-internals/src/node-internals.service.ts) & [internals.controller.ts](kode/antrerapi-internals/src/internals.controller.ts): Generator CSV streaming dengan `pipeline` dan backpressure, `BoundedTenantCache` berkapasitas maksimum untuk mencegah memory leak, serta pembacaan `monitorEventLoopDelay` dan ukuran byte `Buffer`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk ekspor CSV 100.000 baris memakai stream dengan backpressure agar memori proses tetap < 256 MB, serta investigasi memory leak lewat heap snapshot.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Event Loop Order:** Buktikan urutan microtask (`nextTick`, `Promise`) terhadap `setTimeout(..., 0)` dan `setImmediate`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — CSV Stream Backpressure:** Alirkan generator baris booking lewat `Readable` → `Transform` → `Writable` lambat menggunakan `pipeline`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Bounded Cache Leak Guard:** Batasi entri cache dengan eviction FIFO/LRU agar ukuran cache tidak tumbuh tanpa batas. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Buffer UTF-8 Slicing:** Gunakan `StringDecoder` saat mendekode chunk `Buffer` yang terbelah di tengah karakter multi-byte. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Ekspor CSV streaming ber-backpressure dan cache berbatas memori siap diterapkan pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md).

---

← [50 · Multi-tenancy lanjutan](../50-multi-tenancy-lanjutan/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [52 · Monorepo & shared library](../52-monorepo-dan-shared-library/README.md) →
