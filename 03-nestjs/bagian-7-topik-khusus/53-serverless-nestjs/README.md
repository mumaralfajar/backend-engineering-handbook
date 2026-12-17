# Modul 53 — Serverless NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 52 — Monorepo & Shared Library](../52-monorepo-dan-shared-library/README.md) · **Target:** Memahami arsitektur [Serverless](../../../05-lampiran/glosarium.md#serverless), menjalankan NestJS di Cloud Run functions dan AWS Lambda, memitigasi [Cold Start](../../../05-lampiran/glosarium.md#cold-start), dan menentukan workload yang tepat untuk serverless vs container/worker pool.

---

## Arsitektur Serverless, Cold Start, & Mitigasi

Saat menjalankan NestJS di Cloud Run functions atau AWS Lambda, setiap instance baru mengalami **cold start** (inisialisasi runtime Node.js + modul NestJS + koneksi). Untuk menjaga latensi tetap rendah:

1. **Cache Bootstrap Promise di Luar Handler:** Simpan instance aplikasi (`Promise<Handler>`) di scope modul agar request berikutnya (warm invocation) langsung memakai ulang container IoC tanpa inisialisasi ulang.
2. **Kurangi Ukuran Bundle & Lazy Module:** Muat hanya modul yang dibutuhkan fungsi tersebut (misalnya penerima webhook gateway tidak perlu memuat modul GraphQL atau RAG).
3. **Database Connection Budget:** Seribu instance serverless paralel bisa langsung menghabiskan batas koneksi PostgreSQL. Wajib gunakan connection pooler (PgBouncer / RDS Proxy) dengan `connection_limit=1`–`2` per instance. Catatan: **Cloud SQL Auth Proxy** menyediakan konektivitas aman (IAM/TLS), *bukan* connection pooling—tetap pasangkan dengan PgBouncer atau Managed Connection Pooling.

```mermaid
flowchart LR
    WH["Webhook Midtrans / Xendit"] --> FN["Serverless Function (Cached Bootstrap)"]
    FN -->|cold start pertama| INIT["Init Minimal Nest Context"]
    FN -->|warm invocation| FAST["Handle Request Langsung"]
    FAST --> POOL["Connection Pooler / Pub/Sub"]
```

---

## Kapan Serverless Cocok vs Tidak Cocok

| Karakteristik Workload | Rekomendasi | Alasan |
|---|---|---|
| **Penerima webhook sporadis** | Serverless (Cloud Run functions / Lambda) | Trafik tidak rata, stateless, cepat selesai (< 2 detik) |
| **Worker BullMQ / Consumer NATS** | Cloud Run worker pool / Kubernetes Deployment | Pull-based dan perlu proses hidup terus |
| **Socket.IO / SSE persisten** | Cloud Run service (`min_instances >= 1`) | Koneksi panjang terganggu jika instance scale-to-zero |

> [!IMPORTANT]
> **Di production:** Hitung anggaran koneksi database (`max_instances * pool_per_instance`) sebelum men-deploy function serverless, dan pastikan nilainya di bawah `max_connections` PostgreSQL atau arahkan lewat connection pooler.

> [!WARNING]
> **Jebakan:** Memanggil `NestFactory.create()` di dalam body handler setiap request akan memicu cold start penuh dan memory leak di setiap pemanggilan fungsi serverless.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-serverless](kode/antrerapi-serverless/src/serverless-bootstrap.service.ts) memodelkan pola serverless NestJS:
- [serverless-bootstrap.service.ts](kode/antrerapi-serverless/src/serverless-bootstrap.service.ts) & [webhook-function.controller.ts](kode/antrerapi-serverless/src/webhook-function.controller.ts): `CachedServerlessHandler` yang menjamin bootstrap hanya berjalan satu kali, evaluator penempatan workload (`serverless` vs `worker-pool`), serta guard anggaran koneksi PostgreSQL.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk penerima webhook gateway yang dapat di-deploy sebagai Cloud Run functions dengan pengukuran cold start dan proteksi connection pool.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Cached Handler Init:** Pastikan bootstrap promise hanya dieksekusi sekali meskipun 10 request datang bersamaan saat cold start. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Cold Start Budget:** Ukur apakah waktu inisialisasi container API/function berada di bawah batas 5.000 ms. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Workload Placement:** Petakan jenis beban kerja (`webhook`, `bullmq-worker`, `socketio`) ke runtime yang tepat. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Serverless Pool Guard:** Tolak konfigurasi serverless jika `maxInstances * poolPerInstance` melebihi kapasitas database. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Pola cached serverless handler, pengukuran cold start, dan guard koneksi database siap diterapkan pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md).

---

## Referensi resmi

- [Google Cloud Docs — About the Cloud SQL Auth Proxy](https://docs.cloud.google.com/sql/docs/mysql/sql-proxy)

---

← [52 · Monorepo & shared library](../52-monorepo-dan-shared-library/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [Capstone SaaS Booking](../../capstone-saas-booking/README.md) →
