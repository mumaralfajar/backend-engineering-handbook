# Modul 41 · Performance & scalability

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Estimasi:** ±6 jam · **Prasyarat:** Modul 24 & 30 (Performa query, caching)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan [scalability](../../../05-lampiran/glosarium.md#scalability) vertikal vs horizontal (aplikasi stateless di belakang load balancer).
2. Menjalankan [load test](../../../05-lampiran/glosarium.md#load-test) dengan k6 pada `GET /v1/availability` dan `POST /v1/bookings`, serta membaca metrik p50, p95, dan p99 (bukan sekadar rata-rata).
3. Mendiagnosis bottleneck CPU memakai Clinic.js atau `node --cpu-prof`, memantau lag [event loop](../../../05-lampiran/glosarium.md#event-loop), dan mencegah [memory leak](../../../05-lampiran/glosarium.md#memory-leak) dengan struktur cache berkapasitas terbatas (*bounded*).
4. Mengoptimalkan [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling) (PgBouncer / Prisma) serta menerapkan [backpressure](../../../05-lampiran/glosarium.md#backpressure) pada antrean kerja.

---

## Konsep

### 1. Load Test k6, Persentil (p95/p99) & Profiling CPU

```mermaid
flowchart LR
    K6["k6 Load Test (50 VU)"] --> API["NestJS API"]
    API -->|"--cpu-prof / Clinic.js"| PROF["Temukan Loop O(N*M) Slot"]
    PROF --> OPT["Optimasi: Indexed Map O(N+M)"]
    OPT --> MET["p95 Turun Signifikan + Bounded LRU"]
```

- **Mengapa p95 dan p99 lebih penting dari rata-rata?** Jika 95% request selesai dalam 20 ms tetapi 5% sisanya menunggu 2.500 ms akibat event loop terblokir, rata-rata terlihat baik-baik saja padahal ribuan pengguna mengalami lag berat.
- **Profiling (`node --cpu-prof` / Clinic.js):** memetakan fungsi yang paling banyak memakan waktu CPU—sering kali berasal dari pemindaian array bersarang `O(N * M)` saat mencocokkan slot jadwal dengan daftar booking harian, yang dapat diubah menjadi lookup berbasis `Set`/`Map` `O(N + M)`.

### 2. Memory Leak, Connection Pooling & Backpressure

- **Bounded LRU vs unbounded `Map`:** menyimpan cache di `new Map()` tanpa batas ukuran dan tanpa eviksi menyebabkan heap terus membengkak hingga `OOMKilled`. Gunakan batas kapasitas (LRU) yang membuang entri terlama.
- **Connection pooling:** batasi ukuran pool koneksi PostgreSQL per pod (`connection_limit`) atau taruh PgBouncer di depan database agar 10 pod tidak membuka ratusan koneksi menganggur.

> [!IMPORTANT]
> **Di production:** Dokumentasikan baseline k6 sebelum optimasi, profil CPU dengan `node --cpu-prof`, lakukan satu perbaikan terukur (mis. indeks slot atau penghindaran JSON parse berulang), lalu jalankan ulang k6 untuk membuktikan penurunan p95.

> [!WARNING]
> **Jebakan:** Menjalankan operasi sinkron berat (`pbkdf2Sync`, regex kompleks, atau `JSON.stringify` payload raksasa) di main thread Node.js memblokir seluruh request lain karena sifat single-threaded event loop.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 / TypeScript 7 (`antrerapi-perf`) yang mengimplementasikan:

- `src/perf.service.ts`: pembanding pencarian slot `O(N * M)` vs terindeks `O(N + M)`, kalkulator persentil p50/p95/p99, serta `BoundedLruCache` berkapasitas tetap untuk mencegah memory leak.
- `src/perf.controller.ts` & `src/app.module.ts`: `GET /v1/perf/availability` dan `POST /v1/perf/benchmark`.
- `test/perf.spec.ts`: memverifikasi akurasi p50/p95/p99, ekuivalensi hasil slot antara mode terindeks dan naif dengan jumlah operasi jauh lebih kecil, serta eviksi `BoundedLruCache`.

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

---

## Konvensi & best practice production

- **Ukur sebelum dan sesudah optimasi:** hindari optimasi tebakan tanpa data profil.
- **Selalu batasi ukuran cache memori & antrean (backpressure):** tolak dengan `503`/`429` saat antrean penuh daripada kehabisan RAM.
- **Setel timeout query & connection pool** selaras dengan jumlah worker pod.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Mengukur performa hanya dari rata-rata latency | Masalah tail latency p95/p99 tersembunyi | Pantau p95 dan p99 di k6 |
| Menyimpan entri ke `Map` global tanpa batas ukuran/TTL | Memory leak hingga container crash | Gunakan bounded LRU cache dengan kapasitas maksimal |
| Melakukan nested `.find()` di dalam loop ratusan slot | Kompleksitas `O(N * M)` menyumbat event loop | Bangun `Set`/`Map` indeks terlebih dahulu (`O(N + M)`) |

---

## Di dunia nyata

Pada **AntreRapi**, hasil uji beban k6 menunjukkan `GET /v1/availability` melambat saat satu salon memiliki ratusan booking aktif dalam seminggu. Setelah profiling `--cpu-prof`, pencocokan slot diubah dari pemindaian array bersarang menjadi lookup `Set` terindeks, menurunkan penggunaan CPU per request dan menjaga p95 tetap di bawah target.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `percentile-stats.test.ts` untuk menghitung p50, p95, dan p99 dari sampel latency.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `indexed-slot-lookup.test.ts` untuk membandingkan jumlah operasi lookup `Set` vs pemindaian linear.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `bounded-lru-guard.test.ts` yang menjaga ukuran cache tidak pernah melewati kapasitas maksimal.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `backpressure-queue.test.ts` yang menolak tugas baru saat antrean mencapai batas maksimum.

---

## Ringkasan dan Referensi resmi

- **k6 + `--cpu-prof` + Clinic.js** menemukan bottleneck nyata pada p95/p99 dan event loop.
- **Indexed lookup, bounded LRU, connection pooling, dan backpressure** menjaga skalabilitas horizontal NestJS tetap stabil.
- Referensi resmi:
  - [Node.js Diagnostics: Flamegraphs & CPU Profiling](https://nodejs.org/en/learn/diagnostics/flame-graphs)
  - [Grafana k6 Documentation](https://grafana.com/docs/k6/latest/)

---

## Checkpoint capstone

- [x] Perhitungan metrik p95, optimasi lookup slot terindeks, dan bounded cache anti-memory-leak telah diterapkan pada [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md).

---

← [40 · GraphQL & real-time](../40-graphql-dan-real-time/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) →
