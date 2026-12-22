# Modul 43 — CI/CD & Supply Chain Security di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian V:** DevOps & operasi · **Level:** Menengah-Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 42 · Containerization & Local Development](../42-containerization-dan-local-development/README.md)

Di modul sebelumnya, kita mengemas aplikasi ASP.NET Core ke dalam container image non-root berbasis Ubuntu chiseled. Begitu lebih dari satu engineer mengirim perubahan setiap hari, muncul pertanyaan operasional baru: siapa yang menjamin tidak ada regresi logika domain sebelum merge, tidak ada kerentanan pada package [NuGet](../../../05-lampiran/glosarium.md#nuget) turunan, dan tidak ada artefak container yang diubah antara [build](../../../05-lampiran/glosarium.md#pipeline) dan deployment?

Modul ini membahas [CI/CD](../../../05-lampiran/glosarium.md#ci-cd) dengan GitHub Actions dan [supply chain security](../../../05-lampiran/glosarium.md#supply-chain-security) untuk backend **PT Jati Rekaan Furnitama**: struktur workflow, matrix, [cache](../../../05-lampiran/glosarium.md#cache) NuGet, coverage domain >= 80%, CodeQL, Dependabot, NuGet Audit, [SBOM](../../../05-lampiran/glosarium.md#sbom), signing keyless `cosign` di [GHCR](../../../05-lampiran/glosarium.md#registry), environment approval, [OIDC](../../../05-lampiran/glosarium.md#oidc) ke Azure, dan tag rilis SemVer. Project di `kode/` adalah **lab simulasi kebijakan offline** berbasis ASP.NET Core Minimal API dan `WebApplicationFactory<Program>` sehingga dapat diuji tanpa Docker atau akun cloud; konfigurasi YAML dan CLI production disajikan terpisah sebagai acuan infrastruktur nyata.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang arsitektur workflow GitHub Actions yang memisahkan job CI dan CD, memanfaatkan `strategy.matrix`, pembatalan run usang (`concurrency`), [cache](../../../05-lampiran/glosarium.md#cache) NuGet berbasis lockfile, serta prinsip least-privilege `permissions`.
2. Mengonfigurasi build, test, dan pengumpulan coverage otomatis di .NET 10 (`dotnet test -c Release --collect:"XPlat Code Coverage"`) dengan ambang batas coverage domain minimal 80%.
3. Mengombinasikan CodeQL, Dependabot, dan NuGet Audit (`NuGetAuditMode` bernilai `all`, `NuGetAuditLevel` bernilai `high`, serta `dotnet list package --vulnerable --include-transitive`) beserta prosedur waiver kerentanan yang terbatas waktu dan terdokumentasi.
4. Menjelaskan alur penerbitan [SBOM](../../../05-lampiran/glosarium.md#sbom) (SPDX dan CycloneDX), push image ke GHCR, serta penandatanganan dan verifikasi keyless `cosign` terhadap [digest](../../../05-lampiran/glosarium.md#digest) `@sha256:` melalui Fulcio dan Rekor.
5. Mengimplementasikan gerbang evaluasi kebijakan CI/CD di ASP.NET Core Minimal API, mengujinya secara otomatis lewat `WebApplicationFactory<Program>`, dan memvalidasi tag rilis SemVer (`vMAJOR.MINOR.PATCH`).
6. Membedakan batasan simulasi evaluator kebijakan offline di folder `kode/` terhadap komponen infrastruktur production nyata seperti GitHub Actions runner, Docker BuildKit, GHCR, Rekor, Azure OIDC Federated Credentials, dan GitHub Environments.

## Konsep

### Masalah yang diselesaikan

Tim backend **PT Jati Rekaan Furnitama** mengelola Mini ERP manufaktur untuk MRP, Bill of Materials (BOM), penerimaan gudang, dan `PurchaseOrder`. Rilis manual dari laptop—menjalankan `dotnet publish`, mem-build image lokal, lalu mem-push tag `minierp:latest`—menimbulkan lima risiko berulang:

1. **Verifikasi tidak seragam.** Developer lupa menjalankan test `Release`, atau test lulus di Windows namun gagal di Linux karena perbedaan case path file.
2. **Kerentanan transitive tak terlihat.** Reviewer memeriksa diff `.cs` dan `.csproj`, tetapi tidak mungkin meninjau ratusan sub-dependency dari satu package NuGet populer.
3. **Tag container mutable (`:latest`).** Tim operasi tidak bisa memastikan biner mana yang berjalan di cluster; rollback ke `:latest` berisiko menarik isi image yang berbeda dari yang dulu teruji.
4. **Tanpa bukti provenance.** Tanpa [SBOM](../../../05-lampiran/glosarium.md#sbom) dan [signature](../../../05-lampiran/glosarium.md#signature) kriptografis, cluster tidak bisa membedakan image resmi CI dari image yang di-push lewat kredensial bocor.
5. **Secret cloud berumur panjang.** Menyimpan `AZURE_CLIENT_SECRET` statis di repository secrets memperluas dampak kebocoran dan bergantung pada rotasi manual.

[CI/CD](../../../05-lampiran/glosarium.md#ci-cd) dan [supply chain security](../../../05-lampiran/glosarium.md#supply-chain-security) mengganti disiplin manual tersebut menjadi gerbang otomatis yang terukur dan menghasilkan [audit trail](../../../05-lampiran/glosarium.md#audit-trail). Bedakan ruang lingkup lab dan production sejak awal: folder `kode/` menjalankan Minimal API `Belajar.CicdApi` untuk *mensimulasikan* evaluasi kebijakan gate secara offline dalam hitungan milidetik, sedangkan di production aturan tersebut ditegakkan langsung oleh GitHub Actions, MSBuild/NuGet, CodeQL, Dependabot, BuildKit, GHCR, Sigstore `cosign`, dan admission controller cluster.

### Anatomi GitHub Actions: workflow, job, matrix, dan cache

Di GitHub Actions, **workflow** adalah berkas YAML di `.github/workflows/` yang dipicu event seperti `pull_request`, `push` ke `main`, tag `v*.*.*`, `cron`, atau `workflow_dispatch`. Setiap **job** berjalan di runner ephemeral terpisah (misalnya `ubuntu-latest`), sehingga file antar-job tidak otomatis berbagi kecuali dioper lewat artifact. Secara default job berjalan paralel; gunakan `needs` untuk menahan job `build-and-sign-image` hingga `test-and-coverage` dan `security-scan` lulus. Di dalam satu job, setiap **step** berjalan berurutan dan berbagi file system yang sama.

```mermaid
flowchart LR
    PR["Pull Request atau Tag SemVer"] --> TEST["Build, Test & Coverage Domain >= 80%"]
    TEST --> AUDIT["CodeQL + NuGet Audit (0 High/Critical)"]
    AUDIT --> BUILD["Build Image & Push ke GHCR (@sha256:)"]
    BUILD --> SIGN["Generate SBOM + Cosign Keyless Sign"]
    SIGN --> APPROVE["Environment Approval (Staging / Prod)"]
    APPROVE --> DEPLOY["OIDC Azure Deploy / Rolling Update"]
```

Ada empat mekanisme GitHub Actions yang langsung memengaruhi keandalan, biaya, dan keamanan pipeline:

- **Strategy matrix (`strategy.matrix`):** Menjalankan satu job pada beberapa kombinasi runner atau batch modul secara paralel. Pakai `fail-fast: false` agar seluruh kegagalan batch terlihat sekaligus dalam satu run, dengan trade-off konsumsi menit runner naik sebanding jumlah sel matrix.
- **Concurrency (`concurrency`):** Menetapkan `group: ${{ github.workflow }}-${{ github.ref }}` dan membatalkan run lama pada branch PR mencegah pemborosan runner saat terjadi commit beruntun, sementara run pada `main` dan tag rilis tetap tuntas.
- **Cache NuGet:** `actions/setup-dotnet` (`cache: true`, `cache-dependency-path: "**/packages.lock.json"`) atau `actions/cache` memangkas waktu unduh `.nupkg`. Commit [lockfile](../../../05-lampiran/glosarium.md#lockfile) `packages.lock.json` dan jalankan `dotnet restore --locked-mode` agar cache tidak usang atau menyebabkan drift versi.
- **Least-privilege `permissions` dan `timeout-minutes`:** Tetapkan `permissions: contents: read` di root workflow lalu tambahkan izin per job (`security-events: write` untuk CodeQL, `packages: write` untuk GHCR, `id-token: write` untuk OIDC). Pasang `timeout-minutes` agar job yang hang tidak menghabiskan kuota runner.

Cuplikan berikut adalah referensi konfigurasi **production** untuk GitHub Actions (berbeda dari project simulasi offline di `./kode/`):

```yaml
# Contoh konfigurasi production (tidak berada di ./kode/)
name: MiniERP CI/CD

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
    tags: ["v*.*.*"]

permissions:
  contents: read

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ !startsWith(github.ref, 'refs/tags/v') && github.ref != 'refs/heads/main' }}

jobs:
  test-and-audit:
    name: Build, Test, Coverage & NuGet Audit
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-dotnet@v4
        with:
          dotnet-version: "10.0.x"
          cache: true
          cache-dependency-path: "**/packages.lock.json"
      - name: Restore terkunci & audit dependency
        run: dotnet restore MiniErp.slnx --locked-mode
      - name: Build & test dengan coverage
        run: dotnet test MiniErp.slnx -c Release --no-restore --collect:"XPlat Code Coverage"
```

Tag singkat `@v4` di atas hanya untuk keterbacaan. Di production, pin action pihak ketiga ke **full commit SHA** 40 karakter disertai komentar versi, karena tag Git dapat dipindahkan bila akun maintainer dikompromikan.

### Build, test, dan coverage domain otomatis

Tahap CI berikutnya memverifikasi build `Release`, test otomatis, dan code coverage melalui perintah lintas platform:

```powershell
# Contoh perintah CI (tidak otomatis diuji oleh uji.ps1 di ./kode/)
dotnet test MiniErp.slnx -c Release --collect:"XPlat Code Coverage"
```

Collector **Coverlet** (atau ekstensi Microsoft.Testing.Platform) menghasilkan Cobertura XML (`coverage.cobertura.xml`) berisi rasio line dan branch coverage. **ReportGenerator** kemudian merender ringkasan HTML/Markdown dan menegakkan ambang batas otomatis.

Fokuskan **coverage domain >= 80%**, bukan 100% di seluruh solution:

- **Lapisan domain** menyimpan aturan berisiko finansial dan operasional tertinggi (batas kredit, alokasi stok, transisi `PurchaseOrder`, pajak). Cakupan rendah di sini menandakan skenario bisnis kritis belum teruji.
- **Boilerplate dan infrastruktur** (`Migrations/`, wiring DI, DTO record murni) tidak perlu dipaksa 90% karena memicu test rapuh yang hanya memanggil getter/setter.
- **80% adalah lantai minimum, bukan jaminan tanpa bug.** Coverage tetap harus dipadukan dengan `Assert` bermakna, code review, dan integration test.

Selalu jalankan CI pada konfigurasi **`Release`** agar perbedaan `#if DEBUG`, optimasi JIT, atau analyzer baru tertangkap sebelum deployment. Pisahkan integration test yang membutuhkan SQL Server atau RabbitMQ ke job terpisah (`services:` atau Testcontainers) supaya umpan balik unit test domain tetap cepat.

### Code scanning (CodeQL), Dependabot, dan NuGet Audit

Pengamanan aplikasi menerapkan **defense in depth** lewat tiga lapis pemeriksaan otomatis:

| Lapisan | Alat | Cakupan utama | Jadwal | Keterbatasan |
|---|---|---|---|---|
| **SAST** | GitHub CodeQL | Aliran data berbahaya di kode C# (SQL injection, XSS, path traversal, deserialization) | PR dan mingguan di `main` | Durasi lebih lama; perlu triase false positive |
| **Pembaruan dependency** | Dependabot | Versi usang dan alert di `.csproj`, `Directory.Packages.props`, `Dockerfile`, dan workflow | Berkelanjutan + PR terjadwal | PR menumpuk jika tanpa `groups` |
| **Audit restore** | NuGet Audit | CVE/GHSA pada package NuGet langsung dan transitive saat `dotnet restore` | Setiap restore/build/test | Tidak mendeteksi bug logika internal |

**CodeQL** membangun database semantik kode C# lalu mengunggah temuan berformat **SARIF** ke tab Security GitHub untuk branch protection. **Dependabot** mengelola PR pembaruan lewat `.github/dependabot.yml` (ekosistem `nuget`, `docker`, `github-actions`) dengan **grouped updates** agar tidak membanjiri reviewer.

**NuGet Audit** bawaan .NET SDK (sejak .NET 8) memeriksa dependency terhadap database advisory saat `dotnet restore`. Perbedaan default penting pada baseline **.NET 10**:

- Pada **.NET 8 dan .NET 9**, default `<NuGetAuditMode>` adalah **`direct`** (hanya package langsung di `.csproj`).
- Pada **.NET 10+**, default `<NuGetAuditMode>` berubah menjadi **`all`** (mencakup transitive dependency).
- Default `<NuGetAuditLevel>` adalah **`low`**.

Tuliskan keduanya eksplisit di `Directory.Build.props` agar kebijakan tetap seragam jika ada proyek multi-targeting ke `net8.0`/`net9.0`:

```xml
<!-- Contoh konfigurasi production: Directory.Build.props (tidak berada di ./kode/) -->
<Project>
  <PropertyGroup>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <NuGetAudit>true</NuGetAudit>
    <NuGetAuditMode>all</NuGetAuditMode>
    <NuGetAuditLevel>high</NuGetAuditLevel>
  </PropertyGroup>
</Project>
```

Ketika `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` diaktifkan bersama `<NuGetAuditLevel>high</NuGetAuditLevel>`, setiap temuan `high` atau `critical` di package langsung maupun transitive berubah menjadi error kompilasi yang langsung menghentikan pipeline. Untuk inspeksi ad-hoc atau laporan audit di CI, gunakan perintah resmi CLI:

```powershell
# Menampilkan hanya package (termasuk transitive) yang memiliki kerentanan diketahui
dotnet list package --vulnerable --include-transitive
```

Jika CVE `high` muncul di transitive dependency tanpa patch upstream saat patch produksi mendesak, jangan matikan `<NuGetAudit>`. Gunakan **waiver terdokumentasi** berisi empat data wajib: ID GHSA/CVE dan package terdampak, alasan teknis mengapa celah tidak dapat dieksploitasi, kontrol kompensasi sementara, serta pemilik keputusan dan **tanggal kedaluwarsa** (14–30 hari) agar pipeline otomatis gagal lagi setelah tenggat.

### Supply chain security: SBOM, GHCR, image digest, dan Cosign keyless

Meloloskan audit kode belum menjamin image di server aman. Tiga pilar berikut mengamankan artefak dari registry hingga cluster:

#### 1. SBOM (Software Bill of Materials)

[SBOM](../../../05-lampiran/glosarium.md#sbom) mencatat inventaris seluruh package NuGet, library OS pada [layer](../../../05-lampiran/glosarium.md#layer) image, versi, dan lisensi. Saat muncul zero-day global, tim cukup memeriksa katalog SBOM alih-alih membongkar ulang setiap image. Tool umum untuk membuatnya adalah **Syft** atau **Trivy** dengan dua format standar:

| Aspek | SPDX | CycloneDX |
|---|---|---|
| Pemelihara | Linux Foundation (ISO/IEC 5962:2026) | OWASP Foundation |
| Fokus utama | Kepatuhan lisensi dan pertukaran metadata | Keamanan aplikasi, container, VEX/VDR |
| Flag `cosign` | `--type spdx` / `--type spdxjson` | `--type cyclonedx` |

#### 2. GHCR dan digest immutable `@sha256:`

GitHub Container Registry (`ghcr.io`) terintegrasi langsung dengan `GITHUB_TOKEN`. Bedakan **[tag](../../../05-lampiran/glosarium.md#tag)** (label mutable seperti `:v1.2.0` atau `:latest`) dengan **[digest](../../../05-lampiran/glosarium.md#digest)** (hash SHA-256 immutable dari manifest image). Di production, tag SemVer dipakai manusia untuk membaca versi, tetapi signing, verifikasi, dan manifest deployment **selalu mengacu pada `@sha256:`**.

#### 3. Penandatanganan keyless dengan Sigstore `cosign`

Alih-alih mengelola private key permanen yang rawan bocor atau hilang, mode **keyless** `cosign` menukar token [OIDC](../../../05-lampiran/glosarium.md#oidc) GitHub Actions ke sertifikat X.509 berumur pendek dari **Fulcio**, lalu mencatat hash tanda tangan secara tamper-evident di **Rekor** transparency log:

```mermaid
sequenceDiagram
    participant GHA as GitHub Actions Runner
    participant GHCR as GHCR Registry
    participant Fulcio as Fulcio CA (Sigstore)
    participant Rekor as Rekor Transparency Log
    participant Cluster as Cluster Verifier

    GHA->>GHCR: Push image dan terima digest @sha256:...
    GHA->>Fulcio: Kirim kunci publik sementara + OIDC token GitHub
    Fulcio-->>GHA: Terbitkan sertifikat X.509 berumur pendek
    GHA->>GHCR: Unggah signature dan SBOM attestation ke digest
    GHA->>Rekor: Catat hash signature dan sertifikat (tamper-evident)
    Cluster->>GHCR: Ambil signature dan SBOM untuk @sha256:...
    Cluster->>Rekor: Verifikasi bukti waktu pencatatan dan identitas workflow
```

Cluster verifier kemudian mencocokkan klaim **`--certificate-oidc-issuer`** (`https://token.actions.githubusercontent.com`) dan **`--certificate-identity`** (path workflow dan ref tag/branch) terhadap catatan Rekor. Pola ini sejalan dengan kerangka **SLSA** untuk jaminan provenance build.

```powershell
# Contoh perintah production di runner Linux/Windows (membutuhkan Syft & Cosign terpasang)
# 1. Buat SBOM berformat CycloneDX JSON dari digest immutable
syft "ghcr.io/contoh-org/minierp-api@sha256:<digest>" --output cyclonedx-json > sbom.json

# 2. Tanda tangani SBOM dan tempelkan sebagai in-toto attestation
cosign attest --type cyclonedx --predicate sbom.json --yes "ghcr.io/contoh-org/minierp-api@sha256:<digest>"

# 3. Verifikasi attestation berdasarkan issuer OIDC dan identitas workflow
cosign verify-attestation `
  --certificate-identity="https://github.com/contoh-org/minierp/.github/workflows/release.yml@refs/tags/v1.2.0" `
  --certificate-oidc-issuer="https://token.actions.githubusercontent.com" `
  --type cyclonedx `
  "ghcr.io/contoh-org/minierp-api@sha256:<digest>"
```

### Environment protection, approval, OIDC cloud, dan SemVer release

Pengendalian rilis akhir menggabungkan persetujuan manusia, autentikasi cloud tanpa secret statis, dan konvensi versi pada [environment](../../../05-lampiran/glosarium.md#environment) deployment:

- **GitHub Environments & approval:** Pisahkan `staging` dan `production`. Aktifkan *Required reviewers* serta pembatasan tag `v*.*.*` pada `production` sehingga deployment berhenti sampai tech lead menyetujuinya.
- **OIDC Federated Credentials ke Azure:** Tanpa menyimpan client secret statis ([secret management](../../../05-lampiran/glosarium.md#secret-management)), daftarkan Federated Identity Credential di Entra ID yang hanya mempercayai klaim `repo:contoh-org/minierp:environment:production` dengan izin workflow `id-token: write`.
- **SemVer (`vMAJOR.MINOR.PATCH`):** `MAJOR` untuk breaking change, `MINOR` untuk fitur kompatibel ke belakang, dan `PATCH` untuk bug/security fix. Tag ini menjadi acuan rollback saat [rolling update](../../../05-lampiran/glosarium.md#rolling-update), [blue-green deployment](../../../05-lampiran/glosarium.md#blue-green-deployment), atau [canary release](../../../05-lampiran/glosarium.md#canary-release).

Untuk memperjelas batas antara kode pembelajaran lokal dan sistem production nyata, tabel berikut merangkum padanan setiap komponen:

| Komponen | Di lab offline (`./kode/` & `./solusi/`) | Di infrastruktur production nyata |
|---|---|---|
| Evaluasi quality gate | Endpoint HTTP `POST /api/v1/cicd/evaluate` di `Belajar.CicdApi` | Rangkaian job GitHub Actions + branch protection ruleset |
| Build & coverage | `dotnet test ErpCicd.slnx -c Release` lewat `uji.ps1` | `dotnet test --collect:"XPlat Code Coverage"` + ReportGenerator di Linux runner |
| Audit keamanan | Field input `highOrCriticalVulns` dan `hasWaiver` di request JSON | CodeQL SARIF, Dependabot PR, dan `<NuGetAuditMode>all</NuGetAuditMode>` |
| Container & digest | Validasi string `imageRef.Contains("@sha256:")` | Docker BuildKit multi-stage chiseled image di-push ke GHCR |
| SBOM & signing | Field boolean `hasSbom` dan `cosignSigned` | Syft/Trivy CycloneDX/SPDX + `cosign sign` / `cosign attest` + Fulcio/Rekor |
| Cloud auth & approval | Tidak diuji di HTTP lab | GitHub Environments Required Reviewers + Azure OIDC Federated Credentials |

## Praktik

Pada bagian praktik ini, kita membedah proyek offline [kode/ErpCicd.slnx](kode/ErpCicd.slnx) yang mensimulasikan evaluator kebijakan release gate CI/CD menggunakan ASP.NET Core 10 Minimal API dan integration test xUnit. Seluruh berkas di bawah ini tidak memerlukan koneksi internet setelah package NuGet terpulihkan, tidak memanggil daemon Docker, dan tidak menuntut akun Azure.

### Langkah 1 · Meninjau struktur solution dan konfigurasi project

Solution memakai format XML modern `.slnx` (.NET 10) yang ringkas dan mudah dibaca saat code review dibandingkan format `.sln` klasik. Anda bisa melihat struktur lengkapnya di [kode/ErpCicd.slnx](kode/ErpCicd.slnx) dan panduan ringkas di [kode/README.md](kode/README.md).

```xml
<!-- File: kode/ErpCicd.slnx -->
<Solution>
  <Project Path="src/Belajar.CicdApi/Belajar.CicdApi.csproj" />
  <Project Path="tests/Belajar.CicdApi.Tests/Belajar.CicdApi.Tests.csproj" />
</Solution>
```

Kedua project mewajibkan `net10.0`, `<Nullable>enable</Nullable>`, `<ImplicitUsings>enable</ImplicitUsings>`, dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` agar setiap warning compiler langsung menggagalkan build.

Mari periksa konfigurasi project API di [kode/src/Belajar.CicdApi/Belajar.CicdApi.csproj](kode/src/Belajar.CicdApi/Belajar.CicdApi.csproj) dan project pengujian di [kode/tests/Belajar.CicdApi.Tests/Belajar.CicdApi.Tests.csproj](kode/tests/Belajar.CicdApi.Tests/Belajar.CicdApi.Tests.csproj):

```xml
<!-- File: kode/src/Belajar.CicdApi/Belajar.CicdApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

```xml
<!-- File: kode/tests/Belajar.CicdApi.Tests/Belajar.CicdApi.Tests.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <IsPackable>false</IsPackable>
    <IsTestProject>true</IsTestProject>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\..\src\Belajar.CicdApi\Belajar.CicdApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

Perhatikan seluruh versi package pada project test di-pin secara eksplisit tanpa wildcard (`*`) atau rentang terbuka. Ini menjaga reproduksibilitas build di mesin developer maupun runner CI.

### Langkah 2 · Membedah endpoint evaluator kebijakan CI/CD

Seluruh logika evaluator kebijakan disimpan dalam satu berkas Minimal API [kode/src/Belajar.CicdApi/Program.cs](kode/src/Belajar.CicdApi/Program.cs). Buka file tersebut dan perhatikan bagaimana setiap aturan release gate dievaluasi:

```csharp
// File: kode/src/Belajar.CicdApi/Program.cs
var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapPost("/api/v1/cicd/evaluate", (CicdGateRequest req) =>
{
    List<string> reasons = [];
    if (req.DomainCoveragePct < 80.0) reasons.Add("Coverage domain di bawah 80%");
    if (req.HighOrCriticalVulns > 0 && !req.HasWaiver) reasons.Add("Ada vulnerability high/critical tanpa waiver");
    if (!req.HasSbom) reasons.Add("SBOM belum tersedia");
    if (!req.CosignSigned) reasons.Add("Image belum ditandatangani cosign");
    if (string.IsNullOrWhiteSpace(req.ImageRef) || !req.ImageRef.Contains("@sha256:", StringComparison.Ordinal))
        reasons.Add("Image wajib memakai digest @sha256:");

    return Results.Ok(new { Passed = reasons.Count == 0, Reasons = reasons });
});

app.Run();

public sealed record CicdGateRequest(
    double DomainCoveragePct,
    int HighOrCriticalVulns,
    bool HasWaiver,
    bool HasSbom,
    bool CosignSigned,
    string ImageRef);

public partial class Program;
```

Ada empat keputusan desain yang layak Anda cermati di sini:

1. **Mengumpulkan seluruh alasan kegagalan sekaligus (non-short-circuit).** Alih-alih langsung melakukan `return` pada pelanggaran pertama, handler menampung setiap pelanggaran ke dalam `List<string> reasons = []` (collection expression C# modern). Di alur CI nyata, pendekatan ini sangat penting bagi pengalaman developer: jika satu PR melanggar coverage, SBOM, sekaligus tag `:latest`, developer langsung melihat ketiganya dalam satu kali run, bukan memperbaikinya satu per satu lewat tiga kali commit.
2. **Kontrak input bertipe kuat dengan `sealed record`.** `CicdGateRequest` memakai immutable positional record sehingga payload JSON terikat otomatis ke properti bernama jelas (`DomainCoveragePct`, `HighOrCriticalVulns`, `HasWaiver`, `HasSbom`, `CosignSigned`, `ImageRef`).
3. **Pemeriksaan digest memakai `StringComparison.Ordinal`.** Di kode keamanan dan kebijakan, perbandingan string teknis wajib memakai ordinal case-sensitive agar tidak terpengaruh budaya (culture) sistem operasi Linux maupun Windows.
4. **Deklarasi `public partial class Program;`.** Pada aplikasi Minimal API dengan top-level statements, compiler membentuk class `Program` internal secara otomatis. Deklarasi `partial` publik di baris terakhir memungkinkan `WebApplicationFactory<Program>` dari project test mengakses entry point aplikasi tanpa mengubah struktur startup.

Perlu diingat kembali bahwa di lab simulasi ini, endpoint selalu mengembalikan HTTP `200 OK` dengan body `{ passed, reasons }` agar test mudah memeriksa payload JSON. Dalam skrip gate CI sungguhan atau admission webhook Kubernetes, hasil `passed: false` harus memetakan ke exit code non-nol (di CLI) atau respons penolakan `allowed: false` (di admission controller) agar pipeline maupun deployment benar-benar terhenti.

### Langkah 3 · Membedah integration test dengan `WebApplicationFactory`

Untuk membuktikan endpoint bekerja end-to-end melalui routing HTTP dan serialisasi JSON ASP.NET Core (bukan hanya memanggil lambda secara langsung), [kode/tests/Belajar.CicdApi.Tests/CicdIntegrationTests.cs](kode/tests/Belajar.CicdApi.Tests/CicdIntegrationTests.cs) memanfaatkan `WebApplicationFactory<Program>`:

```csharp
// File: kode/tests/Belajar.CicdApi.Tests/CicdIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.CicdApi.Tests;

public sealed class CicdIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task GerbangCicdMeluluskanDanMenolakSesuaiKebijakan()
    {
        using var client = factory.CreateClient();

        var okRes = await client.PostAsJsonAsync("/api/v1/cicd/evaluate", new
        {
            domainCoveragePct = 84.0,
            highOrCriticalVulns = 0,
            hasWaiver = false,
            hasSbom = true,
            cosignSigned = true,
            imageRef = "ghcr.io/karyalogam/minierp@sha256:abc123"
        });
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);
        using var okDoc = JsonDocument.Parse(await okRes.Content.ReadAsStringAsync());
        Assert.True(okDoc.RootElement.GetProperty("passed").GetBoolean());

        var failRes = await client.PostAsJsonAsync("/api/v1/cicd/evaluate", new
        {
            domainCoveragePct = 70.0,
            highOrCriticalVulns = 2,
            hasWaiver = false,
            hasSbom = false,
            cosignSigned = false,
            imageRef = "ghcr.io/karyalogam/minierp:latest"
        });
        using var failDoc = JsonDocument.Parse(await failRes.Content.ReadAsStringAsync());
        Assert.False(failDoc.RootElement.GetProperty("passed").GetBoolean());
        Assert.Equal(5, failDoc.RootElement.GetProperty("reasons").GetArrayLength());
    }
}
```

Perhatikan bagaimana primary constructor C# digabung dengan `IClassFixture<WebApplicationFactory<Program>>` sehingga host aplikasi in-memory cukup diinisialisasi satu kali untuk kelas test tersebut. Test ini menguji dua skenario ekstrem:

- **Skenario lulus:** coverage domain `84.0%`, nol kerentanan high/critical, SBOM tersedia, sudah ditandatangani `cosign`, dan referensi image memuat `@sha256:`. Hasil yang diverifikasi adalah status HTTP `200 OK` dan properti JSON `"passed": true` (perhatikan ASP.NET Core default menserialisasi `Passed` menjadi camelCase `passed`).
- **Skenario ditolak:** kelima syarat dilanggar serentak (`70.0%`, 2 CVE tanpa waiver, tanpa SBOM, tanpa tanda tangan, dan memakai tag `:latest`). Test memastikan `"passed": false` serta jumlah array `"reasons"` tepat **`5`**.

*(Catatan: string `imageRef` pada test di atas memakai contoh nama organisasi registry placeholder apa adanya sesuai berkas sumber `./kode/`; pada domain materi ini kita tetap memakai nama perusahaan fiktif **PT Jati Rekaan Furnitama**.)*

### Langkah 4 · Meninjau skrip automasi pengujian

Untuk memudahkan eksekusi lokal maupun pemanggilan dari skrip orkestrasi, folder `kode/` menyediakan [kode/uji.ps1](kode/uji.ps1):

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpCicd.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpCicd.slnx'
} finally {
    Pop-Location
}
```

Dua detail kecil pada skrip PowerShell ini mencegah kegagalan senyap yang sering terjadi pada pipeline Windows: `$ErrorActionPreference = 'Stop'` menghentikan skrip bila cmdlet PowerShell error, sementara pemeriksaan eksplisit `if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }` wajib ditambahkan karena kegagalan executable eksternal seperti `dotnet` tidak selalu melempar exception PowerShell. Blok `try/finally` menjamin direktori kerja selalu dikembalikan ke posisi semula meski pengujian gagal.

### Menjalankan dan menguji

Jalankan pengujian dari root folder modul `01-aspnet-core/bagian-5-devops/43-ci-cd-dan-supply-chain-security` memakai PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan langsung perintah `dotnet test` di dalam folder `kode/`:

```powershell
Set-Location .\kode
dotnet test ErpCicd.slnx -c Release
```

Hasil yang diharapkan (verifikasi di lingkungan .NET 10 Windows):

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.CicdApi -> ...\kode\src\Belajar.CicdApi\bin\Release\net10.0\Belajar.CicdApi.dll
  Belajar.CicdApi.Tests -> ...\kode\tests\Belajar.CicdApi.Tests\bin\Release\net10.0\Belajar.CicdApi.Tests.dll
Test run for ...\kode\tests\Belajar.CicdApi.Tests\bin\Release\net10.0\Belajar.CicdApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 659 ms - Belajar.CicdApi.Tests.dll (net10.0)
LULUS ErpCicd.slnx
```

Untuk mencoba endpoint secara interaktif menggunakan `dotnet run` (opsional), jalankan aplikasi dari folder `kode/src/Belajar.CicdApi` lalu kirim request `POST` memakai `Invoke-RestMethod` di jendela PowerShell kedua. Pada skenario nyata, verifikasi tambahan yang wajib dijalankan di CI mencakup `dotnet list package --vulnerable --include-transitive`, laporan coverage Cobertura, CodeQL, pembuatan SBOM Syft, dan verifikasi `cosign`.

## Konvensi & best practice production

Ketika memindahkan konsep modul ini dari lab simulasi ke pipeline production **PT Jati Rekaan Furnitama**, terapkan konvensi berikut secara konsisten di seluruh repository microservice dan monolith:

- **Pin GitHub Actions pihak ketiga ke full commit SHA:** Tag versi seperti `@v4` dapat dipindahkan secara diam-diam. Format yang disarankan adalah `uses: actions/checkout@<40-char-sha> # v4.x.y`, kemudian biarkan Dependabot dengan ekosistem `github-actions` mengusulkan pembaruan SHA tersebut secara teratur.
- **Centralize build settings dan package versions:** Simpan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, `<NuGetAudit>true</NuGetAudit>`, `<NuGetAuditMode>all</NuGetAuditMode>`, dan `<NuGetAuditLevel>high</NuGetAuditLevel>` di `Directory.Build.props` root solution. Padukan dengan Central Package Management (`Directory.Packages.props`) serta commit `packages.lock.json` lalu restore dengan `--locked-mode` di CI agar grafik dependency benar-benar deterministik.
- **Enforce branch protection dan required status checks:** Workflow CI yang berjalan baik tidak berguna bila developer masih bisa menekan tombol merge ketika check merah atau melakukan push langsung ke `main`. Aktifkan ruleset pada `main` yang mewajibkan review minimal 1–2 engineer, conversation resolved, dan seluruh status check (`test-and-coverage`, `codeql`, `nuget-audit`) berstatus hijau.
- **Pisahkan kredensial build dan kredensial deploy:** Job pull request (yang bisa menjalankan kode dari fork atau branch belum terpercaya) **tidak boleh** memiliki akses ke secret environment `production` maupun izin `id-token: write` ke Azure subscription produksi.
- **Gunakan penamaan artefak dan retention policy yang jelas:** Simpan artefak laporan coverage, hasil scan SBOM JSON, dan metadata digest rilis dengan masa retensi memadai (misalnya 30–90 hari di Actions artifacts, dan permanen bersama image di GHCR untuk kepatuhan audit).
- **Wajibkan expiry dan review pada setiap waiver CVE:** Simpan daftar waiver dalam satu file terkontrol di Git (PR wajib disetujui security champion) lengkap dengan ID GHSA, alasan teknis, kontrol kompensasi, dan tanggal kedaluwarsa.

> [!IMPORTANT]
> **Di production:** aktifkan `<NuGetAuditMode>all</NuGetAuditMode>` dan `<NuGetAuditLevel>high</NuGetAuditLevel>` secara eksplisit di `Directory.Build.props` (meskipun .NET 10 sudah mengaudit `all` secara default), lalu jalankan seluruh build dan test CI dalam mode `Release` dengan `--locked-mode`. Kombinasi ini menangkap kerentanan transitive sekaligus mencegah drift versi antar-runner.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang paling sering ditemui pada pipeline CI/CD .NET di proyek industri, beserta akibat dan perbaikannya.

### 1. Memakai tag mutable `:latest` di manifest deployment

```yaml
# Pseudo-code manifest deployment (salah)
containers:
  - name: minierp-api
    image: ghcr.io/contoh-org/minierp-api:latest
```

Akibatnya: setiap pod baru yang di-restart akibat auto-scaling atau kegagalan node bisa menarik image yang berbeda dari yang sedang berjalan di pod lain. Saat insiden terjadi, rollback menjadi tidak deterministik karena tag `:latest` sudah tertimpa rilis bermasalah. Selain itu, signature `cosign` yang terikat pada digest lama tidak lagi cocok dengan tag baru.

```yaml
# Pseudo-code manifest deployment (benar)
containers:
  - name: minierp-api
    image: ghcr.io/contoh-org/minierp-api@sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
```

### 2. Hanya mengaudit direct dependency atau menurunkan audit menjadi peringatan saja

```xml
<!-- Pseudo-code Directory.Build.props (salah) -->
<PropertyGroup>
  <NuGetAudit>true</NuGetAudit>
  <NuGetAuditMode>direct</NuGetAuditMode>
  <TreatWarningsAsErrors>false</TreatWarningsAsErrors>
</PropertyGroup>
```

Akibatnya: mayoritas kerentanan di ekosistem modern justru bersarang pada transitive dependency (tingkat kedalaman kedua atau ketiga). Dengan `direct`, CVE `critical` pada sub-dependency tidak pernah dilaporkan; dengan `TreatWarningsAsErrors` mati, peringatan tetap tenggelam di log CI ribuan baris sementara pipeline tetap hijau.

```xml
<!-- Pseudo-code Directory.Build.props (benar) -->
<PropertyGroup>
  <NuGetAudit>true</NuGetAudit>
  <NuGetAuditMode>all</NuGetAuditMode>
  <NuGetAuditLevel>high</NuGetAuditLevel>
  <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
</PropertyGroup>
```

### 3. Menyimpan long-lived cloud secret di repository secrets

```yaml
# Pseudo-code workflow deploy (salah)
- name: Login Azure
  uses: azure/login@v2
  with:
    creds: ${{ secrets.AZURE_STATIC_SP_JSON }}
```

Akibatnya: service principal secret tersebut tidak pernah kedaluwarsa otomatis sampai tim merotasinya secara manual. Jika workflow lain di repository atau branch terkompromi secara tidak sengaja mencetak atau mengirim nilai secret keluar, penyerang memperoleh akses berkelanjutan ke Azure subscription produksi.

```yaml
# Pseudo-code workflow deploy (benar)
permissions:
  id-token: write
  contents: read

steps:
  - name: Login Azure dengan OIDC Federated Credentials
    uses: azure/login@v2
    with:
      client-id: ${{ vars.AZURE_CLIENT_ID }}
      tenant-id: ${{ vars.AZURE_TENANT_ID }}
      subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
```

### 4. Memberikan waiver vulnerability permanen tanpa batas waktu

```csharp
// Pseudo-code evaluator kebijakan (salah)
static bool ShouldFail(int highOrCriticalVulns, bool hasWaiver)
    => highOrCriticalVulns > 0 && !hasWaiver; // waiver berlaku selamanya tanpa audit expiry
```

Akibatnya: flag `hasWaiver` berubah menjadi tombol "skip permanen". Enam bulan setelah rilis darurat selesai, tidak ada yang ingat bahwa proyek masih membawa library rentan padahal versi patch sudah tersedia sejak lama.

```csharp
// Pseudo-code evaluator kebijakan (benar)
static bool ShouldFail(int highOrCriticalVulns, DateOnly? waiverExpiresOn, DateOnly todayUtc, string? ticketId)
{
    if (highOrCriticalVulns <= 0) return false;
    bool validWaiver = !string.IsNullOrWhiteSpace(ticketId)
        && waiverExpiresOn is DateOnly exp
        && exp >= todayUtc;
    return !validWaiver;
}
```

### 5. Memberikan `permissions: write-all` pada level root workflow

```yaml
# Pseudo-code workflow CI (salah)
permissions: write-all

jobs:
  unit-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: dotnet test -c Release
```

Akibatnya: setiap job—termasuk job unit test biasa yang tidak perlu menulis apa pun ke repository, registry, atau security tab—menerima token dengan hak tulis penuh. Jika ada dependency test atau skrip build pihak ketiga yang disusupi, ia langsung mampu mendorong commit berbahaya ke branch atau merilis package palsu.

```yaml
# Pseudo-code workflow CI (benar)
permissions:
  contents: read

jobs:
  unit-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: dotnet test -c Release
```

> [!WARNING]
> **Jebakan:** Menggunakan tag mutable `:latest` di manifest deployment membuat cluster bisa menarik image yang berbeda dari yang lolos pengujian dan mematahkan verifikasi signature `cosign`. Selalu terbitkan, tanda tangani, dan deploy image memakai digest immutable `@sha256:...`.

## Di dunia nyata

Di lingkungan ERP korporasi seperti **PT Jati Rekaan Furnitama**, pipeline CI/CD tidak sekadar menjadi urusan kenyamanan tim developer, melainkan bagian dari pengendalian internal operasional dan kepatuhan audit. Ketika perusahaan memasok furnitur ke klien B2B ekspor atau mengintegrasikan sistem ke layanan perpajakan elektronik, auditor eksternal sering meminta bukti tiga hal: siapa yang menyetujui perubahan kode sebelum masuk ke produksi (**segregation of duties**), komponen pihak ketiga apa saja yang aktif di dalam server (**SBOM**), dan apakah ada kerentanan kritis yang dibiarkan tanpa mitigasi (**NuGet Audit + CodeQL + waiver log**).

Pola adopsi yang realistis pada tim backend beranggotakan 6–10 engineer biasanya berjalan bertahap agar tidak memacetkan kecepatan pengiriman fitur:

1. **Fase fondasi (minggu 1–2):** Mengaktifkan GitHub Actions build + test `Release` dengan cache NuGet, `packages.lock.json`, branch protection `main`, dan CodeQL pada jadwal serta setiap PR.
2. **Fase gerbang kualitas dan audit (minggu 3–4):** Memasang target coverage domain >= 80% dengan ReportGenerator, mengaktifkan `<NuGetAuditMode>all</NuGetAuditMode>` dan `<NuGetAuditLevel>high</NuGetAuditLevel>` di `Directory.Build.props`, serta menggabungkan pembaruan Dependabot mingguan.
3. **Fase rantai pasok dan tata kelola rilis (minggu 5–6):** Menerbitkan container image chiseled ke GHCR dengan digest `@sha256:`, melampirkan SBOM CycloneDX, menandatangani dengan `cosign` keyless, serta menerapkan GitHub Environments (`staging` otomatis, `production` dengan approval lead) dan Azure OIDC Federated Credentials.

Satu pelajaran penting dari insiden produksi nyata: jangan mengaktifkan seluruh aturan pemblokiran secara mendadak pada repository warisan yang memiliki puluhan warning atau CVE lama. Mulailah dengan mode *audit/report* selama satu sprint, bersihkan temuan `critical` dan `high` teratas, beri waiver bertanggal untuk sisa yang belum bisa di-upgrade segera, baru kemudian kunci menjadi hard gate di branch protection. Dengan demikian, keamanan supply chain diterima sebagai penjaga kualitas tim, bukan penghambat yang mendorong developer mencari jalan pintas.

## Latihan

Kerjakan empat latihan mandiri berikut tanpa membuka folder `solusi/` terlebih dahulu. Setiap solusi ditulis sebagai berkas C# tunggal (.NET 10 file-based app) yang dapat dijalankan langsung dengan perintah `dotnet run .\<NamaFile>.cs` dari dalam masing-masing subfolder solusi:

1. **[Dasar] Domain Coverage Gate** — Buat fungsi `Passes(double pct)` yang meluluskan nilai coverage domain minimal `80.0` dan menolak nilai di bawahnya (misalnya `79.5`). Verifikasi dengan `Debug.Assert` dan bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md) ([DomainCoverageGate.cs](solusi/latihan-1/DomainCoverageGate.cs)).
   - *Kriteria selesai:* `dotnet run .\DomainCoverageGate.cs` mengembalikan exit code `0` dan mencetak `LULUS: DomainCoverageGate`, meluluskan `82.0` serta menolak `79.5`.
2. **[Menengah] NuGet Audit Policy** — Buat fungsi `ShouldFail(string severity, bool hasWaiver)` yang menggagalkan pipeline hanya ketika `severity` bernilai `"High"` atau `"Critical"` dan `hasWaiver` bernilai `false`, sementara `"Moderate"` tetap diizinkan dan kasus dengan waiver terdokumentasi tidak memblokir build. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md) ([NuGetAuditPolicy.cs](solusi/latihan-2/NuGetAuditPolicy.cs)).
   - *Kriteria selesai:* `dotnet run .\NuGetAuditPolicy.cs` lulus untuk seluruh kasus uji (`Moderate` tanpa waiver, `High` tanpa waiver, `Critical` dengan waiver) dan mencetak `LULUS: NuGetAuditPolicy`.
3. **[Menengah] Cosign & SBOM Release Check** — Buat fungsi `IsVerified(string imageRef, bool hasSbom, bool cosignSigned)` yang memverifikasi bahwa referensi image memuat digest `@sha256:` (ordinal), memiliki SBOM, dan telah ditandatangani `cosign`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md) ([CosignSbomReleaseCheck.cs](solusi/latihan-3/CosignSbomReleaseCheck.cs)).
   - *Kriteria selesai:* `dotnet run .\CosignSbomReleaseCheck.cs` menerima referensi ber-digest `@sha256:` dengan SBOM dan tanda tangan valid, menolak tag `:latest`, dan mencetak `LULUS: CosignSbomReleaseCheck`.
4. **[Tantangan] SemVer Tag Validator** — Buat fungsi `IsSemVerTag(string tag)` menggunakan regular expression yang menerima format tag rilis `vMAJOR.MINOR.PATCH` (misalnya `v1.5.2`) dan menolak format tidak standar (misalnya `release-1.5`). Setelah versi dasar lulus, coba perluas di salinan lokal Anda untuk mendukung pre-release SemVer seperti `v1.5.2-rc.1`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md) ([SemVerTagValidator.cs](solusi/latihan-4/SemVerTagValidator.cs)).
   - *Kriteria selesai:* `dotnet run .\SemVerTagValidator.cs` lulus seluruh assertion (`v1.5.2` diterima, `release-1.5` ditolak) dan mencetak `LULUS: SemVerTagValidator`.

## Ringkasan

- GitHub Actions mengotomatiskan verifikasi melalui workflow, job terisolasi, `strategy.matrix`, `concurrency` cancellation, dan cache NuGet berbasis lockfile (`packages.lock.json`) dengan `permissions` seminimal mungkin.
- Quality gate CI menjalankan `dotnet test -c Release --collect:"XPlat Code Coverage"` dan memprioritaskan ambang minimal 80% pada lapisan domain yang menyimpan aturan bisnis kritis.
- Keamanan kode dan dependency dibangun berlapis dengan menggabungkan CodeQL (SAST), Dependabot (pembaruan otomatis terkelompok), dan NuGet Audit (`NuGetAuditMode=all`, `NuGetAuditLevel=high`, serta `TreatWarningsAsErrors=true`).
- Pada .NET 10, `<NuGetAuditMode>` sudah default `all`, tetapi menuliskannya secara eksplisit di `Directory.Build.props` menjaga konsistensi lintas proyek dan multi-targeting.
- Waiver kerentanan hanya boleh dipakai sebagai izin sementara yang memuat ID advisory, alasan teknis, kontrol kompensasi, pemilik keputusan, dan tanggal kedaluwarsa.
- Rantai pasok container image diamankan lewat tiga artefak: [SBOM](../../../05-lampiran/glosarium.md#sbom) (SPDX/CycloneDX), digest immutable `@sha256:` di GHCR (bukan `:latest`), serta tanda tangan keyless `cosign` berbasis OIDC, Fulcio, dan Rekor.
- GitHub Environments dengan required reviewers, Azure OIDC Federated Credentials tanpa static secret, dan tag rilis SemVer (`vMAJOR.MINOR.PATCH`) melengkapi tata kelola deployment production yang aman dan mudah diaudit.
- Proyek `kode/ErpCicd.slnx` adalah simulator kebijakan offline berbasis HTTP Minimal API dan `WebApplicationFactory<Program>` untuk menguji logika gerbang CI/CD secara lokal sebelum dihubungkan ke infrastruktur production nyata.

## Referensi resmi

- [Auditing package dependencies for security vulnerabilities (NuGet Audit) — Microsoft Learn](https://learn.microsoft.com/en-us/nuget/concepts/auditing-packages)
- [dotnet package list — Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-package-list)
- [Use code coverage for unit testing (.NET) — Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-code-coverage)
- [Configuring OpenID Connect in Azure — GitHub Docs](https://docs.github.com/en/actions/deployment/security-hardening-your-deployments/configuring-openid-connect-in-azure)
- [Working with the Container registry (GHCR) — GitHub Docs](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Managing environments for deployment — GitHub Docs](https://docs.github.com/en/actions/managing-workflow-runs/managing-deployments-and-environments/managing-environments-for-deployment)
- [Code scanning & Dependabot — GitHub Code Security Docs](https://docs.github.com/en/code-security)
- [Cosign documentation — Sigstore](https://docs.sigstore.dev/cosign/overview/)
- [CycloneDX Bill of Materials Standard](https://cyclonedx.org/)
- [SPDX — Software Package Data Exchange](https://spdx.dev/)
- [SLSA — Supply-chain Levels for Software Artifacts](https://slsa.dev/)
- [Semantic Versioning 2.0.0](https://semver.org/)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone Mini ERP Manufaktur (M4 · M4-F02)](../../capstone-erp-manufaktur/README.md):

- [ ] Pipeline CI menjalankan build `Release`, test otomatis, dan memverifikasi coverage lapisan domain >= 80%.
- [ ] `Directory.Build.props` mengaktifkan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, `<NuGetAudit>true</NuGetAudit>`, `<NuGetAuditMode>all</NuGetAuditMode>`, dan `<NuGetAuditLevel>high</NuGetAuditLevel>`.
- [ ] CodeQL dan Dependabot (termasuk ekosistem `nuget`, `docker`, dan `github-actions`) aktif dengan pembatasan `permissions` least privilege.
- [ ] Image container non-root di-push ke GHCR dengan referensi digest `@sha256:`, dilengkapi SBOM SPDX/CycloneDX dan tanda tangan keyless `cosign`.
- [ ] Release ke production dilindungi GitHub Environment approval, tag SemVer `vMAJOR.MINOR.PATCH`, dan autentikasi OIDC Federated Credentials ke Azure tanpa long-lived secret.

---

← [42 · Containerization & Local Development](../42-containerization-dan-local-development/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [44 · Observability](../44-observability/README.md) →
