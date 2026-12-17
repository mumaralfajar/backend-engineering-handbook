# Modul 44 — Observability di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 43 — CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · **Target:** Membangun tiga pilar [Observability](../../../05-lampiran/glosarium.md#observability) (log, [Metric](../../../05-lampiran/glosarium.md#metric), trace) menggunakan [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry) .NET, Aspire Dashboard, Prometheus/Grafana, [Health Check](../../../05-lampiran/glosarium.md#health-check) liveness/readiness, dan [SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo).

---

## Tiga Pilar, OpenTelemetry .NET, & Aspire Dashboard

Di Mini ERP PT Karya Logam, satu permintaan **konfirmasi SO** melintasi YARP -> Monolith -> gRPC `inventory-service` -> SQL Server -> RabbitMQ/Service Bus. Dengan **OpenTelemetry .NET** (`OpenTelemetry.Extensions.Hosting`, `AddAspNetCoreInstrumentation`, `AddHttpClientInstrumentation`, `AddEntityFrameworkCoreInstrumentation`):
1. **Traces ([Distributed Tracing](../../../05-lampiran/glosarium.md#distributed-tracing)):** Setiap hop memakai [Trace ID](../../../05-lampiran/glosarium.md#trace-id) yang sama (`Activity.Current.TraceId`) sehingga mudah dipantau di **Aspire Dashboard** saat development atau Tempo/Grafana di production.
2. **Logs ([Structured Logging](../../../05-lampiran/glosarium.md#structured-logging) & [Log Redaction](../../../05-lampiran/glosarium.md#log-redaction)):** Log menyertakan `TraceId` tetapi menyensor kontak PIC (`0812...`) agar tidak bocor.
3. **Metrics (Prometheus & Grafana):** Terbitkan metric bisnis (`minierp_sales_orders_confirmed_total`) dan metric HTTP RED.

```mermaid
flowchart LR
    YARP["YARP"] -- "traceparent" --> MONO["MiniErp Monolith (OTel .NET)"]
    MONO -- "gRPC + TraceId" --> INV["Inventory Service"]
    MONO -- "Log + Metric + Trace" --> DASH["Aspire Dashboard / Prometheus & Grafana"]
```

---

## Health Check (`/health/live` vs `/health/ready`) & SLI/SLO

- **`/health/live`:** Mengembalikan `200 OK` selama proses Kestrel berjalan sehat.
- **`/health/ready`:** Menguji konektivitas database (`DbContext` / SQL Server); bila database tidak terjangkau, wajib mengembalikan **`503 Service Unavailable`** agar Kubernetes/load balancer menghentikan pengiriman trafik ke instance tersebut.
- **[SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo) & Alerting:** Pantau tingkat keberhasilan konfirmasi SO dan p95 latency terhadap error budget SLO.

> [!IMPORTANT]
> **Di production:** Pisahkan tag `live` dan `ready` pada `app.MapHealthChecks(...)` sehingga gangguan sementara di SQL Server membuat Pod berstatus *NotReady* (tidak menerima trafik) tanpa memicu *restart loop* pada `livenessProbe`.

> [!WARNING]
> **Jebakan:** Menyambungkan `livenessProbe` ke pengecekan database eksternal adalah anti-pattern klasik: ketika database restart selama 10 detik, seluruh Pod aplikasi ikut di-kill dan restart bersamaan.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpObs.slnx](kode/ErpObs.slnx) mengimplementasikan:
- [Program.cs](kode/src/Belajar.ObsApi/Program.cs): Endpoint `/health/live`, `/health/ready` (mengembalikan `503` saat DB diset tidak terjangkau via `/api/v1/obs/db/toggle`), `/api/v1/obs/so/trace`, `/metrics` (format Prometheus), dan `/api/v1/obs/slo`.
- [ObsIntegrationTests.cs](kode/tests/Belajar.ObsApi.Tests/ObsIntegrationTests.cs): Uji readiness `200` -> `503` saat DB down, propagasi `traceId` lintas hop + masking kontak PIC, Prometheus metrics, dan evaluasi SLO.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan `M4-F03`: trace lengkap "konfirmasi SO" dari YARP -> monolith -> `inventory-service` -> database -> broker, dashboard & alert SLO, serta `/health/live` dan `/health/ready` (gagal `503` jika database tidak terjangkau).

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Traceparent Extractor:** Ekstrak `TraceId` W3C dari header `traceparent` untuk diteruskan ke panggilan gRPC/broker. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — PIC Contact Log Redactor:** Masking nomor telepon/email PIC customer sebelum ditulis ke structured log. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — ERP Prometheus Metrics:** Format counter `minierp_sales_orders_confirmed_total` sesuai teks eksposisi Prometheus. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SLO Error Budget Check:** Hitung sisa error budget dari SLO `99.5%` dan status alert. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Trace end-to-end konfirmasi SO, health check `/health/ready` `503`, metrik Prometheus, dan SLO siap diterapkan pada [Capstone Mini ERP Manufaktur M4](../../capstone-erp-manufaktur/README.md).

---

← [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [45 · Kubernetes](../45-kubernetes/README.md) →
