# Modul 44 — Observability di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 43 — CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · **Target:** Mengimplementasikan tiga pilar [Observability](../../../05-lampiran/glosarium.md#observability) (log, [Metric](../../../05-lampiran/glosarium.md#metric), trace) menggunakan [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry), Pino dengan [Log Redaction](../../../05-lampiran/glosarium.md#log-redaction), `@nestjs/terminus` ([Health Check](../../../05-lampiran/glosarium.md#health-check)), Prometheus RED metrics, dan [SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo).

---

## Tiga Pilar Observability & Korelasi `trace_id`

Di AntreRapi, satu alur booking melewati HTTP API -> Prisma -> BullMQ -> NATS -> `notification-service`. Tanpa [Distributed Tracing](../../../05-lampiran/glosarium.md#distributed-tracing), melacak penyebab keterlambatan sangat sulit.

Dengan **OpenTelemetry Node SDK**:
1. **Traces:** Setiap request mendapat [Trace ID](../../../05-lampiran/glosarium.md#trace-id) W3C (`traceparent`) yang diteruskan ke header NATS/BullMQ hingga `notification-service`.
2. **Logs ([Structured Logging](../../../05-lampiran/glosarium.md#structured-logging)):** Pino otomatis menyisipkan `trace_id` di setiap baris log JSON sekaligus melakukan [Log Redaction](../../../05-lampiran/glosarium.md#log-redaction) agar nomor HP, token, atau secret tenant tidak pernah tercetak polos.
3. **Metrics (RED):** Prometheus mengumpulkan **Rate**, **Errors**, dan **Duration** per endpoint (`http_requests_total`, `http_request_duration_ms`).

```mermaid
flowchart LR
    REQ["Request + traceparent"] --> API["NestJS API (OpenTelemetry + Pino)"]
    API --> Q["BullMQ / NATS (Propagasi trace_id)"]
    Q --> NOTIF["notification-service"]
    API -- "RED Metrics" --> PROM["Prometheus & Grafana (SLO Burn Rate)"]
```

---

## `@nestjs/terminus` Health Check & SLI/SLO Burn Rate

- **Health Check:** Pisahkan `/health/live` (liveness: apakah proses hidup?) dari `/health/ready` (readiness: apakah PostgreSQL & Redis siap menerima trafik?).
- **[SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo) & Alert Burn Rate:** Jika SLO ketersediaan adalah `99.5%` (error budget `0.5%`), alert *burn rate* memicu notifikasi bila laju error menghabiskan error budget jauh lebih cepat dari normal (misalnya > 14× dalam 1 jam).

> [!IMPORTANT]
> **Di production:** Inisialisasi OpenTelemetry SDK (`tracing.ts`) sebelum mengimpor `@nestjs/core` agar auto-instrumentation HTTP, Prisma, dan BullMQ dapat menempel dengan sempurna.

> [!WARNING]
> **Jebakan:** Menyertakan label ber-kardinalitas tak terbatas seperti `userId` atau `bookingId` ke dalam Prometheus metric akan meledakkan memori Prometheus. Gunakan label ber-kardinalitas rendah seperti `route`, `method`, dan `status_code`.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-obs](kode/antrerapi-obs/src/observability.service.ts) mempraktikkan:
- [observability.service.ts](kode/antrerapi-obs/src/observability.service.ts) & [observability.controller.ts](kode/antrerapi-obs/src/observability.controller.ts): Propagasi `trace_id`, redaksi PII di log terstruktur Pino-style, `/health/live`, `/health/ready`, ekspor Prometheus `/metrics` format teks, dan kalkulasi SLO burn rate.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini memenuhi Acceptance Criteria M4: trace tersambung dari HTTP -> BullMQ -> NATS -> `notification-service` dalam satu `trace_id`, log memuat `trace_id`, metrik RED Prometheus, `/health/live` & `/health/ready`, serta alert SLO burn rate.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Trace Context Propagator:** Ekstrak atau buat `trace_id` dari header `traceparent` dan teruskan lintas step HTTP -> Queue -> Worker. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Pino PII Redactor:** Masking field `phone`, `email`, dan `authorization` menjadi `[REDACTED]` sebelum log ditulis. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — RED Metrics Registry:** Hitung Rate, Error count, dan format metrik teks Prometheus. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SLO Burn Rate Alert:** Hitung burn rate dari SLO `99.5%` dan nyalakan alert saat burn rate > `14`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Trace ID end-to-end, PII redaction, Prometheus RED metrics, `/health/live` & `/health/ready`, serta SLO burn rate siap diterapkan pada [Capstone SaaS Booking M4](../../capstone-saas-booking/README.md).

---

← [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [45 · Kubernetes](../45-kubernetes/README.md) →
