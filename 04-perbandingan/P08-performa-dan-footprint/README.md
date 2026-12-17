# P08 · Performa & footprint (benchmark sendiri)

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±4 jam · **Prasyarat:** Minimal menyelesaikan Bagian V di minimal dua track, Docker dan k6 terpasang.

Artikel benchmark di internet sering menyesatkan karena hanya mengadu endpoint `Hello World` tanpa database, tanpa validasi, dan tanpa memanaskan JIT terlebih dahulu. Modul ini tidak menyajikan angka ajaib yang terlepas dari konteks—sebaliknya, ia memberi Anda **metodologi benchmark lokal yang adil**, skrip `k6` + PowerShell yang siap dijalankan terhadap ketiga aplikasi capstone di mesin Anda sendiri, serta pemahaman jujur tentang profil CPU, RAM, startup time, dan tail latency (p95/p99) dari ketiga runtime.

---

## 1. Metodologi benchmark yang adil dan dapat diulang

Agar perbandingan antara ASP.NET Core, Spring Boot, dan NestJS bermakna secara teknis, setiap pengujian harus memenuhi empat syarat:

1. **Mode Release / Production Build:** Jangan pernah mengukur `dotnet run` mode Debug, `mvn spring-boot:run` dengan devtools aktif, atau `nest start --watch`. Jalankan build release/production dengan logging level `Warning`/`INFO` tanpa log per-request ke console (console I/O sering menjadi bottleneck palsu!).
2. **Fase Warm-up Wajib:** JVM (HotSpot JIT) dan .NET RyuJIT membutuhkan ratusan hingga ribuan request awal untuk mengompilasi hot path ke machine code. Selalu pisahkan fase warm-up 15–30 detik sebelum mencatat metrik steady-state.
3. **Skenario Realistis:** Uji tiga beban yang mewakili dunia nyata:
   - **Skenario A (Compute + Serialization ringan):** `GET` dengan header auth + serialisasi JSON 20 item.
   - **Skenario B (Transactional I/O):** `POST` dengan validasi DTO + `INSERT`/`UPDATE` ke PostgreSQL lokal yang sama.
   - **Skenario C (Cold Start & Memory RSS):** Waktu dari proses dimulai hingga endpoint `/health` pertama mengembalikan HTTP 200, serta penggunaan RAM (Working Set / RSS) saat idle dan setelah beban puncak.
4. **Fokus pada p95, p99, dan Error Rate:** Rata-rata (average) menyembunyikan lonjakan GC pause dan antrean koneksi pool.

```mermaid
flowchart TD
    P["1. Siapkan 1 PostgreSQL + Production Build"] --> W["2. Warm-up 30 detik (JIT & Connection Pool)"]
    W --> M["3. Steady Load k6 60 detik (50-200 VUs)"]
    M --> C["4. Catat p50, p95, p99, RPS & Peak RSS"]
    C --> A["5. Bandingkan Bottleneck: CPU vs GC vs DB Pool"]
```

---

## 2. Profil karakteristik relatif ketiga runtime

Tabel berikut merangkum perilaku khas yang umumnya muncul ketika ketiga runtime diuji pada perangkat keras yang sama dalam konfigurasi standar container/VM:

| Dimensi Performa | ASP.NET Core 10 (JIT / Native AOT) | Spring Boot 4.2 (JVM / GraalVM) | NestJS 12 (Node.js 24 + Fastify/Express) |
|---|---|---|---|
| **Startup / Cold Start** | Cepat (~0.3–1 detik JIT; <100 ms Native AOT) | Sedang (~1.5–4 detik JVM; ~0.8–1.5 detik CDS; <150 ms GraalVM) | Cepat (~0.3–1 detik tergantung ukuran modul) |
| **Idle Memory (RSS)** | Rendah–Sedang (~40–120 MB; lebih kecil di AOT) | Sedang–Tinggi (~180–450 MB karena JVM heap + metaspace) | Rendah (~60–150 MB per proses worker) |
| **Throughput JSON / I/O Steady-State** | Sangat tinggi (Kestrel + minimal allocation) | Tinggi (terutama dengan Virtual Threads + JIT panas) | Tinggi dengan Fastify; sedang dengan Express default |
| **Sensitivitas CPU-Bound** | Baik (multi-core ThreadPool) | Baik (multi-core carrier threads) | **Sensitif** (1 event loop per proses; butuh cluster/worker) |
| **Penyebab Tail Latency (p99)** | Server GC Gen-2 pause jika banyak alokasi besar | GC pause (G1GC / ZGC) atau HikariCP pool penuh | V8 Major GC atau fungsi sinkron memblokir event loop |
| **Opsi Optimasi Lanjutan** | `PublishAot=true`, `ValueTask`, `AsNoTracking` | AppCDS / Spring AOT, ZGC (`-XX:+UseZGC`), GraalVM | Ganti adapter Express -> **Fastify**, multi-process cluster |

---

## 3. Skrip benchmark mandiri (k6 + PowerShell)

Simpan skrip k6 berikut sebagai `benchmark-compare.js` di folder scratch lokal Anda untuk menguji endpoint `/health` atau endpoint API pilihan Anda pada port target masing-masing (`TARGET_URL`):

```javascript
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  stages: [
    { duration: '15s', target: 50 },  // warm-up JIT & connection pool
    { duration: '45s', target: 100 }, // steady-state measurement
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<200'],
  },
};

const baseUrl = __ENV.TARGET_URL || 'http://localhost:5000';

export default function () {
  const res = http.get(`${baseUrl}/health`);
  check(res, {
    'status is 200': (r) => r.status === 200,
  });
}
```

Jalankan berurutan di PowerShell sambil mencatat memori RSS proses:

```powershell
# 1. Jalankan masing-masing service dalam mode release/production (satu per satu agar tidak berebut CPU)
# 2. Ukur RSS (WorkingSet64 dalam MB) dan jalankan k6:
$env:TARGET_URL = "http://localhost:5000"
k6 run benchmark-compare.js

# Cek konsumsi memori proses aktif di Windows (contoh untuk dotnet, java, node):
Get-Process dotnet, java, node -ErrorAction SilentlyContinue |
  Select-Object ProcessName, Id, @{Name='RSS_MB';Expression={[math]::Round($_.WorkingSet64 / 1MB, 1)}}
```

> [!IMPORTANT]
> **Di production:** Jangan menyamakan optimasi micro-benchmark dengan kebutuhan kapasitas bisnis. Pada 90% sistem backend enterprise di Indonesia (ERP, core banking, SaaS B2B), bottleneck pertama hampir selalu terletak pada SQL query tanpa index, N+1, atau batas koneksi database—bukan pada selisih kecepatan serializer HTTP.

> [!WARNING]
> **Jebakan:**
> - Menguji Spring Boot dalam 10 detik pertama lalu menyimpulkan "Java lambat"—itu hanya mengukur waktu kelas dimuat dan JIT belum melakukan optimasi.
> - Menguji NestJS dengan Express default lalu menyimpulkan "Node.js lambat", padahal sekadar mengganti ke `@nestjs/platform-fastify` sering menaikkan throughput JSON secara signifikan.
> - Mengukur tiga server bersamaan di laptop yang sama sehingga ketiganya berebut CPU core dan disk I/O PostgreSQL.

---

## Latihan analisis

1. Jalankan salah satu aplikasi dari [M42 Containerization .NET](../../01-aspnet-core/bagian-5-devops/42-containerization-dan-local-development/README.md), [M42 Containerization Spring Boot](../../02-spring-boot/bagian-5-devops/42-containerization-dan-local-development/README.md), atau [M42 Containerization NestJS](../../03-nestjs/bagian-5-devops/42-containerization-dan-local-development/README.md) dalam mode release/production secara bergantian.
2. Catat hasil eksperimen lokal Anda ke dalam tabel pribadi berisi kolom: `Stack`, `Cold Start (ms)`, `Idle RSS (MB)`, `Peak RSS (MB)`, `Throughput (req/s)`, `p95 (ms)`, dan `p99 (ms)`.
3. Identifikasi satu penyebab bottleneck utama yang muncul saat VU dinaikkan dari 50 ke 200.

---

## Ringkasan

- Benchmark yang jujur harus memakai build production, menyertakan fase warm-up, mematikan console logging berlebihan, dan melaporkan p95/p99 serta RSS memory.
- ASP.NET Core (terutama dengan Native AOT) unggul pada kombinasi startup cepat, RSS rendah, dan throughput Kestrel.
- Spring Boot JVM membutuhkan RAM awal dan waktu warm-up lebih besar, namun sangat stabil pada steady-state throughput tinggi dan dapat dipangkas cold start-nya dengan AppCDS atau GraalVM.
- NestJS ringan di memori idle per worker dan cepat saat memakai Fastify, tetapi memerlukan pemisahan proses/worker bila ada beban CPU berat.

---

← [P07 · Security & testing](../P07-security-dan-testing/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P09 · Kapan memilih yang mana](../P09-kapan-memilih-yang-mana/README.md) →
