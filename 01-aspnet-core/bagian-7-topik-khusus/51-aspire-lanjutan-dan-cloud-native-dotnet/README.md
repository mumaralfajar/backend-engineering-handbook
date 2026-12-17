# Modul 51 — Aspire Lanjutan & Cloud-Native .NET

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 50 — EF Core Lanjutan](../50-ef-core-lanjutan/README.md) · **Target:** Mengorkestrasi seluruh resource ERP dan simulator di AppHost [Aspire](../../../05-lampiran/glosarium.md#aspire), mengonfigurasi Service Defaults (OpenTelemetry, [Resilience](../../../05-lampiran/glosarium.md#resilience), health check), men-deploy lewat `azd` atau Kubernetes, serta menjalankan komponen polyglot di Aspire.

---

## AppHost, Service Defaults, & Polyglot di Aspire

Pada Mini ERP PT Jati Rekaan Furnitama, AppHost Aspire menyatukan seluruh infrastruktur dan simulator lokal dalam satu grafik dependensi C#:

1. **AppHost & `WaitFor(...)`:** Mendeklarasikan SQL Server, Redis, RabbitMQ, PJAP Coretax simulator, dan WCF simulator Surabaya. Service API memakai `.WithReference(sql).WaitFor(sql)` agar tidak langsung gagal saat container database masih booting.
2. **Service Defaults (`AddServiceDefaults()`):** Satu proyek bersama yang otomatis menyalakan OpenTelemetry (trace, metric, log), HTTP standard resilience handler (timeout + retry + circuit breaker), service discovery, serta endpoint `/health` dan `/alive`.
3. **Deploy & Polyglot:** Dari AppHost yang sama, `azd up` men-deploy ke Azure Container Apps, atau manifest diekspor ke Kubernetes. Layanan non-.NET seperti simulator Node.js (`AddNodeApp`) atau worker Python (`AddPythonApp`) ikut diorkestrasi dan mengirim telemetri ke Aspire Dashboard yang sama.

```mermaid
flowchart LR
    AH["Aspire AppHost"] --> SQL["SQL Server + Redis + RabbitMQ"]
    AH --> SIM["PJAP & WCF Simulator (Polyglot)"]
    AH -->|WaitFor + WithReference| API["MiniErp.Api (ServiceDefaults)"]
    API -->|azd up / k8s manifest| CLD["Azure Container Apps / Kubernetes"]
```

---

## Kesiapan Production & Jebakan Konfigurasi

- **Health Check Terpisah:** Endpoint `/alive` hanya mengecek proses berjalan (liveness), sedangkan `/health` memeriksa kesiapan dependency kritikal (readiness).
- **Resilience Timeout:** Pastikan timeout total retry pada `AddStandardResilienceHandler()` tidak melebihi batas request timeout gateway/ingress.

> [!IMPORTANT]
> **Di production:** Simpan parameter koneksi dan secret AppHost di Azure Key Vault atau Kubernetes Secret saat melakukan `azd up`, jangan pernah menanam password production di `appsettings.json` AppHost.

> [!WARNING]
> **Jebakan:** Lupa menambahkan `.WaitFor(db)` pada service API di AppHost membuat container API langsung crash berkali-kali (*CrashLoopBackOff*) saat pertama kali dijalankan sebelum SQL Server siap menerima koneksi.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpAspire.slnx](kode/ErpAspire.slnx) memodelkan validasi topologi Aspire:
- [Program.cs](kode/src/Belajar.AspireApi/Program.cs): `AspireManifestService` untuk memvalidasi grafik dependency `WaitFor` pada AppHost (termasuk simulator PJAP/WCF dan resource polyglot), kelengkapan Service Defaults (`otel`, `resilience`, `health`), serta pemetaan target deploy (`azd`, `kubernetes`).

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan Acceptance Criteria M5 (`M5-F08`) agar AppHost Aspire mencakup seluruh simulator (PJAP, WCF, bank) dan siap dipakai untuk deployment ke cloud/lokal.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run <NamaFile>.cs`:

1. **Latihan 1 — AppHost Dependency Order:** Pastikan setiap service memiliki `WaitFor` terhadap database/broker sebelum masuk daftar deploy. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Service Defaults Checker:** Verifikasi bahwa OpenTelemetry, standard resilience, dan health endpoint aktif. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Aspire Deploy Target Mapper:** Petakan konfigurasi target deploy `azd` (Azure Container Apps) dan `kubernetes`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Polyglot Resource Registry:** Daftarkan simulator Node.js/Python ke AppHost lengkap dengan endpoint health. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Grafik dependency AppHost Aspire, validator Service Defaults, dan dukungan simulator polyglot siap diterapkan pada [Capstone Mini ERP Manufaktur M5](../../capstone-erp-manufaktur/README.md).

---

← [50 · EF Core lanjutan](../50-ef-core-lanjutan/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [52 · Workflow & approval engine](../52-workflow-dan-approval-engine/README.md) →
