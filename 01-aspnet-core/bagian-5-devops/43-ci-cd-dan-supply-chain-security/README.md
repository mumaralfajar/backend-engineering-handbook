# Modul 43 — CI/CD & Supply Chain Security di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 42 — Containerization & Local Development](../42-containerization-dan-local-development/README.md) · **Target:** Membangun pipeline [CI/CD](../../../05-lampiran/glosarium.md#ci-cd) GitHub Actions untuk .NET 10 (NuGet cache, coverage domain >= 80%, CodeQL, NuGet audit) serta [Supply Chain Security](../../../05-lampiran/glosarium.md#supply-chain-security) dengan [SBOM](../../../05-lampiran/glosarium.md#sbom) dan `cosign`.

---

## Pipeline CI/CD & Quality Gate Mini ERP

Setiap pull request pada Mini ERP PT Karya Logam wajib melewati gerbang otomatis:
1. **Build, Test, & Coverage Domain >= 80%:** Menjalankan `dotnet test -c Release --collect:"XPlat Code Coverage"` dengan cache NuGet (`actions/cache` atau `setup-dotnet` cache).
2. **CodeQL, Dependabot, & NuGet Audit:** `dotnet list package --vulnerable --include-transitive` dan `<NuGetAudit>true</NuGetAudit>` menggagalkan build bila ada kerentanan `high`/`critical` tanpa waiver terdokumentasi.

```mermaid
flowchart LR
    PR["Pull Request"] --> TEST["dotnet test + Coverage Domain >= 80%"]
    TEST --> AUDIT["CodeQL + NuGet Audit (0 High/Critical)"]
    AUDIT --> SIGN["Publish Container + SBOM + Cosign"]
    SIGN --> ENV["Environment Approval -> Deploy"]
```

---

## SBOM, GHCR, Cosign, & Release Approval

- **[SBOM](../../../05-lampiran/glosarium.md#sbom) & Cosign:** Push image ke GHCR, terbitkan SBOM SPDX/CycloneDX, lalu tanda tangani digest image memakai `cosign` (*keyless OIDC*).
- **Environment Approval & Versioning:** Gunakan GitHub Environments untuk approval rilis ke staging/production, [Secret Management](../../../05-lampiran/glosarium.md#secret-management) via OIDC Federated Credentials ke Azure, serta tag SemVer (`v1.2.0`) untuk [Rolling Update](../../../05-lampiran/glosarium.md#rolling-update).

> [!IMPORTANT]
> **Di production:** Aktifkan `<NuGetAuditMode>all</NuGetAuditMode>` dan `<NuGetAuditLevel>high</NuGetAuditLevel>` di `Directory.Build.props` agar kerentanan transitive NuGet otomatis tertangkap saat compile di CI.

> [!WARNING]
> **Jebakan:** Menggunakan tag mutable `:latest` di manifest deployment membuat cluster bisa menarik versi lama atau tidak terverifikasi. Selalu deploy memakai digest `@sha256:...` yang ditandatangani `cosign`.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpCicd.slnx](kode/ErpCicd.slnx) mengimplementasikan:
- [Program.cs](kode/src/Belajar.CicdApi/Program.cs): Endpoint `POST /api/v1/cicd/evaluate` untuk mengevaluasi coverage domain (`>= 80%`), kerentanan NuGet `high`/`critical`, SBOM, signature cosign, dan digest `@sha256:`.
- [CicdIntegrationTests.cs](kode/tests/Belajar.CicdApi.Tests/CicdIntegrationTests.cs): Uji otomatis skenario lulus dan ditolak.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan `M4-F02`: pipeline CI yang gagal jika ada test gagal, coverage domain < 80%, atau vulnerability `high`/`critical`, serta push image GHCR dengan SBOM dan signature cosign.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Domain Coverage Gate:** Tolak build bila coverage domain di bawah `80%`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — NuGet Audit Policy:** Gagalkan pipeline bila ada CVE `high`/`critical` tanpa waiver. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Cosign & SBOM Release Check:** Verifikasi image memakai digest `@sha256:`, SBOM, dan cosign. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SemVer Tag Validator:** Validasi tag rilis `vMAJOR.MINOR.PATCH`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Coverage gate >= 80%, NuGet audit, SBOM, dan cosign siap diterapkan pada [Capstone Mini ERP Manufaktur M4](../../capstone-erp-manufaktur/README.md).

---

← [42 · Containerization & Local Development](../42-containerization-dan-local-development/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [44 · Observability](../44-observability/README.md) →
