# Modul 46 — Cloud Deployment & Operasi Production di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 45 — Kubernetes](../45-kubernetes/README.md) · **Target:** Men-deploy Mini ERP ke Azure Container Apps + Azure SQL + Service Bus + Key Vault dengan Managed Identity via `azd`/Bicep, serta menerapkan [Zero-Downtime Deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment), migrasi [Expand/Contract](../../../05-lampiran/glosarium.md#expand-contract), feature flags, dan runbook Disaster Recovery.

---

## Azure Container Apps, `azd` & Bicep, & Managed Identity

Untuk ekosistem .NET, **Azure Container Apps** (didukung **Azure Developer CLI / `azd`** dan **Bicep**) menyediakan orkestrasi serverless di atas Envoy/KEDA tanpa mengelola control plane Kubernetes secara manual (App Service menjadi alternatif bila beban kerja tetap).

1. **Managed Identity ([Secret Management](../../../05-lampiran/glosarium.md#secret-management)):** Aplikasi mengakses Azure SQL, Service Bus, dan Key Vault memakai `DefaultAzureCredential` / Managed Identity—bukan connection string berisi password di Git atau layer image.
2. **Simulasi Tanpa Langganan Azure:** Jalankan `azd provision --preview` atau validasi Bicep untuk memeriksa rencana resource tanpa membuat resource berbiaya.

```mermaid
flowchart LR
    ACA["Azure Container Apps (Managed Identity)"] --> SQL["Azure SQL (PITR Backup)"]
    ACA --> SB["Azure Service Bus"]
    KV["Azure Key Vault"] -. "Managed Identity" .-> ACA
```

---

## Zero-Downtime, Expand/Contract, Feature Flags, & Runbook Insiden

1. **Migrasi Database [Expand/Contract](../../../05-lampiran/glosarium.md#expand-contract):** Saat memecah kolom alamat customer (`address` -> `street`, `city`):
   - **Rilis 1 (Expand):** Tambah `street` & `city` nullable; aplikasi menulis ke kolom lama dan baru.
   - **Rilis 2 (Contract):** Baru hapus `address` setelah seluruh revisi lama berhenti melayani trafik.
2. **Strategi Rilis ([Rolling Update](../../../05-lampiran/glosarium.md#rolling-update), [Blue-Green Deployment](../../../05-lampiran/glosarium.md#blue-green-deployment), [Canary Release](../../../05-lampiran/glosarium.md#canary-release)) & [Rollback](../../../05-lampiran/glosarium.md#rollback):** Pastikan [Graceful Shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) aktif dan siapkan `Microsoft.FeatureManagement` untuk menyalakan fitur baru bertahap.
3. **Backup, PITR Restore, & Runbook:** Dokumentasikan prosedur penanganan 3 insiden utama (database penuh, broker down, job MRP gagal) serta hasil uji *Point-in-Time Restore* (PITR) terhadap target NFR-12.

> [!IMPORTANT]
> **Di production:** Jangan pernah memasukkan secret atau password SQL di `appsettings.Production.json` maupun file Bicep; gunakan `@Microsoft.KeyVault(...)` atau Managed Identity.

> [!WARNING]
> **Jebakan:** Menghapus kolom `address` sebelum revisi aplikasi lama dimatikan saat *blue-green* atau *canary* akan memicu `SqlException: Invalid column name 'address'` pada instance revisi lama.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpCloud.slnx](kode/ErpCloud.slnx) mengimplementasikan:
- [Program.cs](kode/src/Belajar.CloudApi/Program.cs): Endpoint `POST /api/v1/cloud/migrations/check` (Expand/Contract), `GET /api/v1/cloud/flags/{key}`, `GET /api/v1/cloud/dr/verify-pitr`, dan `POST /api/v1/cloud/bicep/validate` (Managed Identity & anti-secret).
- [CloudIntegrationTests.cs](kode/tests/Belajar.CloudApi.Tests/CloudIntegrationTests.cs): Uji keempat endpoint di atas.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan `M4-F05` dan `M4-F06`: Bicep Container Apps + Azure SQL + Service Bus + Key Vault (Managed Identity), migrasi expand/contract alamat customer, feature flag, runbook 3 insiden, serta catatan uji PITR vs NFR-12.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Expand/Contract Address Guard:** Tolak skrip SQL yang menghapus kolom sebelum fase Contract. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Azure Managed Identity Policy:** Validasi template Bicep agar memakai `SystemAssigned` Managed Identity dan tanpa password hardcoded. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Feature Flag Evaluator:** Evaluasi aktivasi fitur per company (`JRF` vs `ROTAN`). (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — PITR Restore Drill Check:** Bandingkan waktu pemulihan PITR terhadap target NFR-12 (`<= 60 menit`). (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Bicep Managed Identity, migrasi expand/contract alamat, feature flag, dan runbook PITR siap diterapkan pada [Capstone Mini ERP Manufaktur M4](../../capstone-erp-manufaktur/README.md).

---

← [45 · Kubernetes](../45-kubernetes/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [47 · Integrasi Layanan Indonesia](../../bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md) →
