# Modul 42 — Containerization & Local Development di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 41 — Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · **Target:** Mengemas aplikasi .NET 10 ke dalam [Container](../../../05-lampiran/glosarium.md#container) ramping non-root (< 150 MB) dengan [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) Ubuntu Chiseled, `dotnet publish /t:PublishContainer`, serta orkestrasi lokal memakai .NET Aspire AppHost.

---

## Dockerfile Multi-Stage, Ubuntu Chiseled, & `dotnet publish /t:PublishContainer`

Pada .NET 10, terdapat dua cara utama membangun image container yang ramping:
1. **Dockerfile Multi-Stage + Ubuntu Chiseled:** Stage `sdk:10.0` mengompilasi aplikasi, lalu stage runtime memakai `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled` yang tidak memiliki shell, tidak memiliki package manager, berjalan sebagai user non-root (`USER $APP_UID`), dan menghasilkan ukuran image di bawah **150 MB**.
2. **`dotnet publish /t:PublishContainer` (Tanpa Dockerfile):** SDK .NET 10 dapat langsung menghasilkan image OCI non-root tanpa menulis Dockerfile secara manual.

```mermaid
flowchart LR
    SRC["Source + .csproj"] --> SDK["Stage 1: dotnet/sdk:10.0 (restore + publish)"]
    SDK -- "Copy /app" --> RUN["Stage 2: aspnet:10.0-noble-chiseled (USER $APP_UID, < 150 MB)"]
    RUN --> HEALTH["Health Check (/health/live & /health/ready)"]
```

---

## `.dockerignore`, Aspire AppHost, & Graceful Shutdown

- **`.dockerignore`:** Kecualikan `bin/`, `obj/`, `.git/`, dan `*.db` agar build context tetap bersih.
- **.NET Aspire AppHost:** Mengorkestrasi monolith, `inventory-service`, YARP, SQL Server, Redis, dan RabbitMQ dalam satu perintah `dotnet run --project AppHost` saat development lokal, menggantikan kebutuhan menulis [Docker Compose](../../../05-lampiran/glosarium.md#docker-compose) manual yang panjang.
- **[Health Check](../../../05-lampiran/glosarium.md#health-check) & [Graceful Shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown):** ASP.NET Core otomatis menuntaskan request HTTP aktif saat menerima `SIGTERM` sebelum proses berhenti.

> [!IMPORTANT]
> **Di production:** Targetkan ukuran image di bawah **150 MB** per service memakai varian `noble-chiseled` dan pastikan container tidak pernah berjalan sebagai `root`.

> [!WARNING]
> **Jebakan:** Karena image *chiseled* tidak memiliki `/bin/sh` maupun `curl`/`wget`, `HEALTHCHECK` Docker berbasis shell tidak akan berjalan; andalkan probe HTTP native dari Kubernetes (`httpGet` ke `/health/live`).

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpDocker.slnx](kode/ErpDocker.slnx) menyertakan:
- [Dockerfile](kode/Dockerfile) & [.dockerignore](kode/.dockerignore): Multi-stage `sdk:10.0` -> `aspnet:10.0-noble-chiseled` dengan `USER $APP_UID`.
- [Program.cs](kode/src/Belajar.DockerApi/Program.cs): Endpoint `/health/live`, `/health/ready`, dan `/api/v1/docker/audit` yang memvalidasi Dockerfile & `.dockerignore`.
- [DockerIntegrationTests.cs](kode/tests/Belajar.DockerApi.Tests/DockerIntegrationTests.cs): Uji otomatis endpoint health dan audit artefak container.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan `M4-F01`: semua service memakai image container non-root (*chiseled*) < 150 MB dan dijalankan lokal lewat Aspire.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Chiseled Dockerfile Auditor:** Verifikasi `Dockerfile` menggunakan `AS build`, `noble-chiseled`, dan `USER $APP_UID`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Image Budget 150 MB Guard:** Pastikan ukuran image setiap service berada di bawah `150 MB`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — `.dockerignore` Validator:** Periksa bahwa `bin/`, `obj/`, `.git/`, dan `.env` dikecualikan. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Aspire AppHost Topology Check:** Validasi daftar resource orkestrasi Aspire (`sql`, `redis`, `rabbitmq`, `inventory`, `yarp`). (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Image chiseled non-root (< 150 MB), `.dockerignore`, dan topologi Aspire siap diterapkan pada [Capstone Mini ERP Manufaktur M4](../../capstone-erp-manufaktur/README.md).

---

← [41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) →
