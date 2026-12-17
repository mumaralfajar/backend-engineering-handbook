# Modul 44 — Observability di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 43 — CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · **Target:** Membangun tiga pilar [Observability](../../../05-lampiran/glosarium.md#observability) (log, [Metric](../../../05-lampiran/glosarium.md#metric), trace) menggunakan Micrometer Observation API, [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry), Spring Boot Actuator ([Health Check](../../../05-lampiran/glosarium.md#health-check)), [Log Redaction](../../../05-lampiran/glosarium.md#log-redaction), Prometheus/Grafana/Loki/Tempo, dan [SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo).

---

## Tiga Pilar, Micrometer Observation API, & Korelasi `traceId`

Di Bank Kenari, satu transaksi transfer melewati HTTP -> PostgreSQL -> Outbox/Kafka -> `notification-service`. Dengan **Micrometer Observation API** + **OpenTelemetry**, satu instrumen kode otomatis menghasilkan metric dan span [Distributed Tracing](../../../05-lampiran/glosarium.md#distributed-tracing) sekaligus.

1. **Logs ([Structured Logging](../../../05-lampiran/glosarium.md#structured-logging)) -> Loki:** Log JSON selalu menyertakan [Trace ID](../../../05-lampiran/glosarium.md#trace-id) (`traceId`, `spanId`), `correlationId`, dan `businessDate`. Namun NIK, PIN, dan signature wajib di-mask ([Log Redaction](../../../05-lampiran/glosarium.md#log-redaction)) sebelum ditulis.
2. **Metrics -> Prometheus & Grafana:** Selain metric HTTP standar, terbitkan metric bisnis seperti `corebanking_transactions_total{type,channel,status}` dan `corebanking_eod_duration_seconds`.
3. **Traces -> Tempo:** Melacak latensi lintas HTTP, JDBC, dan Kafka dalam satu grafik waterfall.

```mermaid
flowchart LR
    REQ["Request + traceparent"] --> APP["corebanking-app (Micrometer + OTel)"]
    APP -- "Metric Bisnis + RED" --> PROM["Prometheus & Grafana"]
    APP -- "Log JSON + traceId (NIK Masked)" --> LOKI["Loki"]
    APP -- "OTLP Trace" --> TEMPO["Tempo"]
```

---

## Actuator Health Groups & SLI/SLO Bank Kenari

- **Health Groups untuk Kubernetes:** Aktifkan `management.endpoint.health.probes.enabled=true` agar Actuator mengekspos `/actuator/health/liveness` dan `/actuator/health/readiness` secara terpisah.
- **[SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo) & Alerting:** Target SLO Bank Kenari adalah **99,5% request posting sukses** dan **p95 latency <= 300 ms** per jendela 1 jam, serta alert khusus bila EOD belum selesai pukul 23:30 WIB atau transfer `UNKNOWN` > 10.

> [!IMPORTANT]
> **Di production:** Jangan pernah memasukkan `accountNumber` atau `cifId` dengan jutaan nilai unik sebagai tag metric Micrometer/Prometheus. Gunakan tag ber-kardinalitas rendah seperti `type`, `channel`, dan `status`.

> [!WARNING]
> **Jebakan:** Mengaktifkan `logging.level.org.apache.http.wire=DEBUG` atau mencetak request body mentah di production dapat membocorkan 16 digit NIK atau PIN nasabah ke Loki (`J-17`).

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-obs](kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java) mengimplementasikan:
- [ObservabilityController.java](kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java): Endpoint `/actuator/health/liveness`, `/actuator/health/readiness`, `/api/v1/obs/transactions/trace` (ekstrak `traceId` + masking NIK 16 digit di log), `/actuator/prometheus` (`corebanking_transactions_total`), dan `/api/v1/obs/slo`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M4: korelasi `traceId` ke `notification-service`, log masking NIK, metric bisnis `corebanking_transactions_total` & `corebanking_eod_duration_seconds`, dashboard Grafana JSON, serta SLO 99,5% & p95 <= 300 ms.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Trace ID Propagator:** Ekstrak `traceId` dari header `traceparent` atau generate baru bila kosong. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Banking Log Masker:** Sensor 16 digit NIK dan PIN agar tidak pernah muncul di string log JSON. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Prometheus Business Metrics:** Catat dan format metrik `corebanking_transactions_total{type,channel,status}` dalam format teks Prometheus. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Posting SLO Evaluator:** Evaluasi apakah tingkat sukses >= 99,5% dan p95 <= 300 ms terpenuhi. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Metric bisnis, traceId, masking NIK di log, probe Actuator, dan evaluasi SLO siap diterapkan pada [Capstone Mini Core Banking M4](../../capstone-core-banking/README.md).

---

← [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [45 · Kubernetes](../45-kubernetes/README.md) →
