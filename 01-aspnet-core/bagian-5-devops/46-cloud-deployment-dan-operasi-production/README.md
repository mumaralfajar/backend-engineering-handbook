# Modul 46 — Cloud Deployment & Operasi Production di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian V:** DevOps & operasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 45 · Kubernetes](../45-kubernetes/README.md)

Di modul sebelumnya, Anda sudah menjalankan Mini ERP **PT Jati Rekaan Furnitama** di Kubernetes lokal. Modul ini membawa workload tersebut ke tahap operasi production: men-deploy ke Azure Container Apps memakai Azure Developer CLI (`azd`) dan Bicep dengan Managed Identity, menerapkan [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment) dan migrasi database [expand/contract](../../../05-lampiran/glosarium.md#expand-contract), memisahkan deployment dari rilis lewat [feature flag](../../../05-lampiran/glosarium.md#feature-flag), serta menyiapkan uji Point-in-Time Restore (PITR) dan runbook insiden.

Agar seluruh latihan tetap berjalan tanpa langganan cloud, project [kode/README.md](kode/README.md) (`ErpCloud.slnx`) menyediakan simulator HTTP offline berbasis ASP.NET Core 10 Minimal API dan integration test `WebApplicationFactory`. Modul ini membedakan secara tegas perilaku simulator lokal tersebut dari infrastruktur cloud production sungguhan.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan hosting .NET di Azure (Azure Container Apps, AKS, dan App Service) lalu merancang topologi Mini ERP dengan Bicep dan `azd`.
2. Menerapkan [secret management](../../../05-lampiran/glosarium.md#secret-management) berbasis [least privilege](../../../05-lampiran/glosarium.md#least-privilege) memakai `SystemAssigned` Managed Identity, `DefaultAzureCredential`, dan Azure Key Vault.
3. Membedakan [rolling update](../../../05-lampiran/glosarium.md#rolling-update), [blue-green deployment](../../../05-lampiran/glosarium.md#blue-green-deployment), dan [canary release](../../../05-lampiran/glosarium.md#canary-release) di Azure Container Apps Revisions beserta [health check](../../../05-lampiran/glosarium.md#health-check) dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown).
4. Merancang migrasi database empat fase [expand/contract](../../../05-lampiran/glosarium.md#expand-contract) dan rilis bertahap per company (`JRF` vs `ROTAN`) menggunakan `Microsoft.FeatureManagement`.
5. Mengevaluasi hasil uji PITR Azure SQL Database menggunakan RPO dan RTO terhadap target `NFR-12`, termasuk strategi redundansi LRS, ZRS, dan GRS.
6. Menyusun runbook diagnosis, mitigasi, dan verifikasi untuk tiga insiden utama: database penuh, message broker down, dan job MRP malam gagal.

## Konsep

### Masalah yang diselesaikan

Aplikasi ERP yang lulus di laptop pengembang belum otomatis siap melayani pabrik Jepara dan gudang distribusi Surabaya. Saat pindah ke production, empat masalah klasik segera muncul.

Pertama, kredensial tersebar. Connection string berisi password SQL atau SAS key Service Bus yang ditaruh di file konfigurasi rentan bocor ke Git atau layer image, sulit dirotasi, dan tidak meninggalkan jejak audit identitas. Kedua, rilis baru menjatuhkan transaksi aktif. Mematikan instance lama secara mendadak memutus proses penerimaan barang (`GoodsReceipt`), sementara migrasi `DROP COLUMN` merusak revisi aplikasi lama yang masih melayani trafik.

Ketiga, deployment terikat ke rilis fitur bisnis. Bug kecil tidak bisa dirilis cepat bila fitur berisiko seperti `coretax-auto-submit` atau `mrp-v2` ikut menyala di semua unit usaha tanpa saklar terpisah. Keempat, backup dianggap selesai hanya karena fitur otomatis aktif—padahal tanpa latihan restore PITR dan runbook insiden, tim tidak tahu berapa lama pemulihan sebenarnya saat tutup buku atau terjadi kesalahan operator.

### Arsitektur target di Azure Container Apps, `azd`, dan Bicep

Untuk skala **PT Jati Rekaan Furnitama**, mengelola control plane Kubernetes penuh di AKS sering kali berlebihan dibanding kapasitas tim IT. **Azure Container Apps** (ACA) menyediakan platform container serverless di atas Kubernetes, Envoy, dan KEDA tanpa memaksa tim mengurus upgrade node atau patch kernel.

| Kriteria | Azure App Service | Azure Container Apps | Azure Kubernetes Service (AKS) |
|---|---|---|---|
| Unit operasional | App tunggal per plan | Revisi container, Envoy, KEDA | Cluster, node pool, namespace, Helm |
| Beban kelola | Paling rendah | Rendah–menengah | Tinggi |
| Autoscaling | HTTP, CPU, memori | HTTP, CPU, KEDA event (bisa scale ke 0) | HPA, KEDA, Cluster Autoscaler penuh |
| Traffic splitting | Deployment slot | Revisi berbobot persentase | Butuh Gateway API / service mesh |
| Cocok untuk | API/web tunggal sederhana | Modular monolith + worker + gRPC/YARP | Multi-tim besar dengan kebijakan jaringan kompleks |

Pada capstone M4, Azure Container Apps menampung gateway YARP, `MiniErp.Host`, service `Inventory`, dan worker MRP. Tiga layanan PaaS berdiri di luarnya: Azure SQL Database (backup PITR otomatis), Azure Service Bus (pengganti RabbitMQ lokal), dan Azure Key Vault untuk rahasia pihak ketiga.

```mermaid
flowchart LR
    U["Pengguna & Handheld"] -->|"HTTPS"| ING["ACA Ingress (Envoy)"]
    ING --> GW["YARP Gateway"]
    GW --> API["MiniErp.Host"]
    GW --> INV["Inventory Service"]
    API --> SQL["Azure SQL Database (PITR)"]
    INV --> SQL
    API <--> SB["Azure Service Bus"]
    INV <--> SB
    WRK["Worker Job (MRP)"] --> SQL
    KV["Azure Key Vault"] -. "Managed Identity" .-> API
    KV -. "Managed Identity" .-> INV
    ACR["Azure Container Registry"] -. "AcrPull RBAC" .-> API
```

Seluruh resource dideklarasikan sebagai **Infrastructure as Code (IaC)** memakai **Bicep**, yakni DSL deklaratif Azure Resource Manager yang idempotent dan bisa di-review lewat pull request. **Azure Developer CLI (`azd`)** menghubungkan `azure.yaml`, source code, dan template Bicep: `azd up` membangun image, mendorongnya ke ACR, mem-provision resource, lalu men-deploy revisi baru. Tanpa langganan Azure, gunakan `azd provision --preview` atau kompilasi Bicep untuk meninjau perubahan tanpa membuat resource berbiaya.

Pisahkan siklus hidup infrastruktur (Bicep), rilis kode (`azd deploy`), dan migrasi skema database. Pemisahan ini mencegah perubahan konfigurasi ingress mengganggu penyimpanan data operasional.

### Managed Identity, Key Vault, dan eliminasi secret

Menyuntikkan password atau SAS key via environment variable tetap menyisakan beban rotasi, risiko kebocoran di log, dan ketiadaan jejak identitas per service. **Managed Identity** di atas Microsoft Entra ID memberi identitas kriptografis otomatis bagi resource Azure. Saat container memanggil Azure SQL Database, Azure Service Bus, atau Azure Key Vault, aplikasi meminta token berumur pendek dari endpoint metadata lokal lalu diverifikasi lewat Azure RBAC.

| Jenis | Siklus hidup | Kelebihan | Kapan dipakai |
|---|---|---|---|
| `SystemAssigned` | Terikat ke satu Container App | Sederhana, tanpa resource terpisah | Default untuk service dengan hak akses unik |
| `UserAssigned` | Resource mandiri, bisa dipakai bersama | RBAC (`AcrPull`) siap sebelum container dibuat | Saat beberapa worker berbagi izin identik |

Di kode .NET, gunakan `DefaultAzureCredential` dari `Azure.Identity`. Di lokal ia jatuh ke sesi `az login` atau IDE; di Azure ia otomatis memakai `ManagedIdentityCredential` tanpa percabangan lingkungan:

```csharp
// Pseudo-code, tidak untuk dijalankan
using Azure.Identity;
using Azure.Messaging.ServiceBus;

var fqdn = builder.Configuration["ServiceBus:Namespace"]
    ?? throw new InvalidOperationException("ServiceBus:Namespace wajib diisi.");

builder.Services.AddSingleton(_ =>
    new ServiceBusClient(fqdn, new DefaultAzureCredential()));
```

Untuk Azure SQL Database, gunakan autentikasi Microsoft Entra (`Authentication=Active Directory Default;`) tanpa password. Terapkan [least privilege](../../../05-lampiran/glosarium.md#least-privilege): berikan `Azure Service Bus Data Sender` bagi producer, `Azure Service Bus Data Receiver` bagi consumer, `Key Vault Secrets User` bagi pembaca secret, dan `AcrPull` bagi penarik image—bukan `Owner` atau `Contributor`. Rahasia non-Azure seperti `client_secret` PJAP atau HMAC webhook disimpan di Azure Key Vault dan direferensikan lewat Managed Identity.

Di simulator lokal modul ini, kebijakan dasar tersebut dicontohkan oleh `POST /api/v1/cloud/bicep/validate`:

```csharp
// File: src/Belajar.CloudApi/Program.cs
app.MapPost("/api/v1/cloud/bicep/validate", (BicepCheckRequest req) =>
{
    bool hasIdentity = req.BicepContent.Contains("SystemAssigned", StringComparison.Ordinal);
    bool noHardcodedSecret = !Regex.IsMatch(req.BicepContent, @"administratorLoginPassword\s*:\s*'[^']+'", RegexOptions.IgnoreCase);
    return Results.Ok(new { HasManagedIdentity = hasIdentity, NoHardcodedSecret = noHardcodedSecret, Valid = hasIdentity && noHardcodedSecret });
});
```

Validasi regex ini hanya contoh kebijakan dasar. Di CI/CD production, lengkapi dengan linter Bicep resmi, secret scanner (GitHub Secret Scanning/Gitleaks), dan PSRule for Azure atau Azure Policy agar rahasia yang tersamar di parameter atau variabel lain ikut tertangkap.

### Zero-downtime deployment, revision management, dan graceful shutdown

Azure Container Apps memakai **revision** immutable. Setiap perubahan image, environment variable, atau scale rule menciptakan revisi baru tanpa menimpa revisi lama di tempat. Dengan mengaktifkan multiple revisions mode, Anda dapat menerapkan tiga strategi [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment):

| Strategi | Alur trafik | Kelebihan | Kelemahan & risiko |
|---|---|---|---|
| [Rolling update](../../../05-lampiran/glosarium.md#rolling-update) | Revisi baru menggantikan revisi lama bertahap saat siap | Hemat kapasitas | Dua versi berjalan paralel; rollback lebih lambat |
| [Blue-green deployment](../../../05-lampiran/glosarium.md#blue-green-deployment) | Dua revisi aktif; trafik pindah 0%→100% setelah smoke test | Rollback instan ke revisi lama | Biaya compute sementara berlipat |
| [Canary release](../../../05-lampiran/glosarium.md#canary-release) | Traffic splitting 5%→25%→100% sambil memantau error | Blast radius kecil | Butuh observability dan kompatibilitas kontrak |

Traffic splitting saja belum cukup tanpa [probe](../../../05-lampiran/glosarium.md#probe) kesehatan dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown):

- **Startup probe** memberi waktu inisialisasi sebelum liveness probe aktif.
- **Liveness probe** (`/health/live`) hanya mengecek kesehatan proses .NET. Jangan mengecek SQL Server di sini agar gangguan database sementara tidak memicu restart loop pada semua replica.
- **Readiness probe** (`/health/ready`) mengecek database dan dependency kritis; bila gagal, ingress menahan trafik baru tanpa membunuh container.

Saat revisi lama dihentikan, platform mengirim `SIGTERM` sebelum `SIGKILL`. Generic Host ASP.NET Core memicu `ApplicationStopping` sehingga Kestrel dan `BackgroundService` dapat menuntaskan request aktif dalam batas `HostOptions.ShutdownTimeout`. Pastikan consumer mematuhi `CancellationToken` dan menerapkan [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) serta [idempotency](../../../05-lampiran/glosarium.md#idempotency) agar pesan yang diproses ulang tidak menggandakan jurnal.

> [!NOTE]
> Traffic splitting hanya membagi trafik HTTP ingress. Background worker yang membaca Azure Service Bus tetap berjalan paralel pada revisi lama dan baru sampai revisi lama mati, sehingga skema payload event juga wajib kompatibel ke belakang.

### Migrasi database zero-downtime dengan pola Expand/Contract

Perubahan skema destruktif adalah penyebab paling umum kegagalan zero-downtime deployment. Jika Anda memecah kolom `address` pada tabel `customers` menjadi `street` dan `city` lalu langsung menjalankan `DROP COLUMN address` saat deploy v2, instance v1 yang masih aktif akan melempar `SqlException: Invalid column name 'address'`. Rollback ke v1 pun buntu karena kolom lama sudah hilang.

Pola **[expand/contract](../../../05-lampiran/glosarium.md#expand-contract)** membagi perubahan ke empat tahap yang selalu kompatibel ke belakang:

```mermaid
flowchart LR
    P1["Rilis 1 (Expand): Tambah street & city nullable"] --> P2["Rilis 1b (Dual-write + Backfill): Tulis lama & baru"]
    P2 --> P3["Rilis 2 (Switch Read): Baca baru, hentikan dual-write"]
    P3 --> P4["Rilis 3 (Contract): Hapus address setelah v1 mati"]
```

1. **Expand (Rilis 1):** Tambah `street` dan `city` sebagai kolom `NULL` (nullable) atau beri default ringan. Hindari `DROP COLUMN`, `RENAME COLUMN`, atau `NOT NULL` tanpa default. Revisi v1 tetap berjalan normal.
2. **Dual-write & Backfill (Rilis 1b):** Revisi baru menulis ke kolom lama sekaligus kolom baru. Job backfill mengisi data lama per batch kecil (misalnya 1.000 baris) agar tidak menahan lock panjang atau memenuhi transaction log, lalu verifikasi hasilnya.
3. **Switch Read (Rilis 2):** Pindahkan seluruh query baca, view, indeks, dan laporan ke `street` dan `city`. Setelah revisi v1 benar-benar tidak menerima trafik maupun antrean pesan, hentikan penulisan ke `address`.
4. **Contract (Rilis 3):** Baru pada rilis terpisah ini pasang constraint `NOT NULL` bila perlu dan jalankan `DROP COLUMN address`. Selama fase Contract belum jalan, rollback ke Rilis 1b tetap aman.

Pada EF Core, hindari memanggil `Database.MigrateAsync()` di `Program.cs` saat startup multi-replica karena berisiko berebut lock DDL dan menuntut hak `db_owner` pada runtime app. Bangun **[migration bundle](../../../05-lampiran/glosarium.md#migration-bundle)** (`dotnet ef migrations bundle`) dan jalankan sebagai tahap pra-deployment terpisah di CI/CD.

### Feature flags untuk pemisahan deployment dan rilis

**Deployment** memindahkan kode baru ke production; **release** menyalakan kemampuan bisnisnya bagi pengguna. **[Feature flag](../../../05-lampiran/glosarium.md#feature-flag)** memisahkan keduanya sehingga bug fungsional bisa dimatikan tanpa rollback deployment penuh.

Di ASP.NET Core, gunakan **`Microsoft.FeatureManagement`** (`Microsoft.FeatureManagement.AspNetCore`) yang terhubung ke Azure App Configuration untuk sinkronisasi terpusat dengan cache dan sentinel key. Selain boolean sederhana, filter bawaannya mendukung **targeting filter** (misalnya menyalakan `mrp-v2` untuk `JRF` dulu sementara `ROTAN` tetap stabil), **percentage filter** (rollout 10%→50%→100%), dan **time window filter** (jadwal UTC).

Pisahkan dua jenis flag: **release flag** yang sementara dan wajib punya tanggal kedaluwarsa penghapusan agar tidak menumpuk menjadi technical debt, serta **kill switch** operasional (misalnya `coretax-auto-submit`) untuk mematikan integrasi eksternal yang sedang terganggu. Selalu terapkan default **fail-closed** (`false`) saat key tidak ditemukan atau layanan konfigurasi gagal merespons.

### Disaster recovery, backup otomatis, PITR, dan target NFR-12

Dua metrik utama pemulihan bencana adalah:
- **RPO (Recovery Point Objective):** batas waktu maksimal kehilangan data (mis. `≤ 15 menit`).
- **RTO (Recovery Time Objective):** batas waktu maksimal layanan berhenti sampai pulih kembali.

> [!NOTE]
> Pada spesifikasi [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), `NFR-12` menetapkan **`RPO ≤ 15 menit`** dan **`RTO ≤ 4 jam`** (240 menit). Validator di `kode/src/Belajar.CloudApi/Program.cs` dan `solusi/latihan-4/PitrRestoreDrillCheck.cs` sengaja memakai batas lebih ketat (**`RTO ≤ 60 menit`**) sebagai margin latihan operasional.

**Azure SQL Database** menyediakan automated backup (full mingguan, differential berkala, dan transaction log tiap beberapa menit) yang mendukung **Point-in-Time Restore (PITR)** dalam jendela retensi default 7 hari (hingga 35 hari pada tier yang mendukung). Untuk arsip jangka panjang, aktifkan **Long-Term Retention (LTR)** hingga 10 tahun.

Tiga hal krusial tentang PITR:
1. **PITR selalu membuat database baru**, bukan menimpa database aktif. Waktu pengalihan connection string dan smoke test wajib dihitung ke dalam RTO.
2. **Redundansi penyimpanan** menentukan skenario bencana yang tertangani: **LRS** (satu datacenter), **ZRS** (lintas availability zone dalam satu region), dan **GRS** (replikasi asinkron ke region pasangan untuk **Geo-Restore**). Bila RTO menuntut lebih cepat dari Geo-Restore, gunakan **Active Geo-Replication** atau failover group.
3. **Verifikasi bisnis wajib dijalankan** pasca-restore: cek nomor dokumen terakhir, saldo stok, keseimbangan jurnal, dan pesan di antrean Azure Service Bus agar tidak terjadi duplikasi.

### Runbook operasional dan penanganan tiga insiden utama

Runbook adalah panduan langkah demi langkah agar engineer on-call mampu memulihkan layanan secara tenang tanpa menebak perintah. Capstone M4 mewajibkan tiga runbook di `docs/runbook/`:

| Insiden | Gejala & alert | Mitigasi segera | Verifikasi pulih |
|---|---|---|---|
| **1. Database penuh** | Error kuota storage SQL, readiness gagal, tulis lambat | Naikkan storage/tier; jeda batch non-kritis; bersihkan staging/outbox lama terbatch | Ruang bebas > 20%, tulis `GoodsReceipt` sukses, readiness hijau |
| **2. Broker down (Service Bus)** | Backlog outbox naik, error AMQP, jurnal tertahan | Pastikan transaksi tersimpan di tabel outbox; cek Service Health; naikkan backoff retry atau aktifkan kill switch eksternal | Lag antrean dan outbox turun normal, DLQ terkendali |
| **3. Job MRP malam gagal (01.00 WIB)** | Alert gagal/timeout, saran `PlannedOrder` tidak terbit | Cek deadlock/BOM siklik; pastikan distributed lock mencegah run ganda; jalankan ulang untuk tanggal bisnis sama | `MrpRun` selesai tanpa duplikasi `PlannedOrder`; PPIC terinformasi |

Fondasi yang membuat ketiga insiden tersebut dapat dipulihkan cepat adalah [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern), [correlation ID](../../../05-lampiran/glosarium.md#correlation-id) beserta [observability](../../../05-lampiran/glosarium.md#observability), serta sifat idempotent pada job MRP.

### Batas laboratorium offline vs infrastruktur cloud production

Garis batas antara simulator lokal `./kode/` dan cloud production nyata perlu dipahami sejak awal:

| Aspek | Laboratorium offline (`kode/` & `solusi/`) | Production (Azure nyata) |
|---|---|---|
| IaC / Bicep | Validasi string & regex di `/api/v1/cloud/bicep/validate` | `azd up` / `azd provision --preview` ke ARM |
| Autentikasi | Cek string `SystemAssigned` & password literal | Token Entra ID, RBAC, `DefaultAzureCredential`, Key Vault |
| Migrasi skema | Regex `DROP COLUMN` / `RENAME COLUMN` | EF Core migration bundle, lock tabel, revisi paralel |
| Feature flag | `Dictionary<string, bool>` in-memory | `Microsoft.FeatureManagement` + Azure App Configuration |
| DR / PITR | Perbandingan integer `rpo <= 15 && rto <= 60` | Restore database baru aktual + verifikasi data |
| Trafik & probe | `WebApplicationFactory<Program>` in-memory | Envoy ingress, probe, `SIGTERM`, KEDA scaling |

Lulusnya simulator offline memastikan aturan kebijakan berjalan benar, tetapi bukan pengganti validasi `azd provision --preview`, load test staging, atau latihan restore PITR nyata.

## Praktik

Kita akan membedah project `ErpCloud.slnx` di `kode/`, menjalankan test-nya, dan meninjau perintah validasi `azd`/Bicep lokal.

### Langkah 1 · Memeriksa struktur solution dan proyek simulasi

Solution `.slnx` di .NET 10 memuat satu Web API simulasi dan satu project integration test xUnit:

```xml
<!-- File: kode/ErpCloud.slnx -->
<Solution>
  <Project Path="src/Belajar.CloudApi/Belajar.CloudApi.csproj" />
  <Project Path="tests/Belajar.CloudApi.Tests/Belajar.CloudApi.Tests.csproj" />
</Solution>
```

Proyek API `Belajar.CloudApi.csproj` tidak memakai dependency cloud agar bisa diuji sepenuhnya secara offline, namun tetap menegakkan `Nullable` dan `TreatWarningsAsErrors`:

```xml
<!-- File: kode/src/Belajar.CloudApi/Belajar.CloudApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Proyek test mem-pin seluruh versi package secara eksplisit:

```xml
<!-- File: kode/tests/Belajar.CloudApi.Tests/Belajar.CloudApi.Tests.csproj -->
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
    <ProjectReference Include="..\..\src\Belajar.CloudApi\Belajar.CloudApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

Script PowerShell `kode/uji.ps1` menjalankan pengujian dalam konfigurasi `Release`:

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpCloud.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpCloud.slnx'
} finally {
    Pop-Location
}
```

### Langkah 2 · Membedah endpoint validasi Expand/Contract

Endpoint pertama di `Program.cs` mensimulasikan pemeriksaan CI yang menolak perintah SQL destruktif pada fase Expand:

```csharp
// File: src/Belajar.CloudApi/Program.cs
using System.Text.RegularExpressions;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

// ...

app.MapPost("/api/v1/cloud/migrations/check", (SqlMigrationRequest req) =>
{
    bool destructive = Regex.IsMatch(req.Sql, @"\b(DROP\s+COLUMN|RENAME\s+COLUMN)\b", RegexOptions.IgnoreCase);
    return Results.Ok(new { Safe = !destructive });
});
```

Penambahan `street NVARCHAR(200) NULL` mengembalikan `safe: true`, sedangkan `DROP COLUMN address` mengembalikan `safe: false`. Di production, lengkapi pemeriksaan regex ini dengan parser AST SQL dan review skrip migrasi karena operasi destruktif SQL Server lain seperti `sp_rename`, `TRUNCATE TABLE`, atau `ALTER COLUMN ... NOT NULL` belum tertangkap regex di atas.

### Langkah 3 · Membedah endpoint feature flag dan verifikasi PITR

Dua endpoint berikutnya mengelola saklar fitur dan pengecekan ambang PITR:

```csharp
// File: src/Belajar.CloudApi/Program.cs
var flags = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase)
{
    ["mrp-v2"] = true,
    ["coretax-auto-submit"] = false
};

// ...

app.MapGet("/api/v1/cloud/flags/{key}", (string key) =>
    Results.Ok(new { Key = key, Enabled = flags.GetValueOrDefault(key, false) }));

app.MapGet("/api/v1/cloud/dr/verify-pitr", (int rpoMinutes, int rtoMinutes) =>
    Results.Ok(new { RpoMinutes = rpoMinutes, RtoMinutes = rtoMinutes, CompliantWithNfr12 = rpoMinutes <= 15 && rtoMinutes <= 60 }));
```

`StringComparer.OrdinalIgnoreCase` menghindari kesalahan kapitalisasi key, dan `GetValueOrDefault(key, false)` memastikan default fail-closed. Sementara `verify-pitr` menguji ambang ketat lab (`rpo <= 15` dan `rto <= 60`). Di akhir file, DTO `record` dan `public partial class Program;` dibuka agar bisa diakses `WebApplicationFactory<Program>`:

```csharp
// File: src/Belajar.CloudApi/Program.cs
app.Run();

public sealed record SqlMigrationRequest(string Sql);
public sealed record BicepCheckRequest(string BicepContent);

public partial class Program;
```

### Langkah 4 · Membedah endpoint validasi template Bicep

Endpoint keempat memisahkan dua sinyal Boolean (`HasManagedIdentity` dan `NoHardcodedSecret`) sebelum membentuk `Valid`:

```csharp
// File: src/Belajar.CloudApi/Program.cs
app.MapPost("/api/v1/cloud/bicep/validate", (BicepCheckRequest req) =>
{
    bool hasIdentity = req.BicepContent.Contains("SystemAssigned", StringComparison.Ordinal);
    bool noHardcodedSecret = !Regex.IsMatch(req.BicepContent, @"administratorLoginPassword\s*:\s*'[^']+'", RegexOptions.IgnoreCase);
    return Results.Ok(new { HasManagedIdentity = hasIdentity, NoHardcodedSecret = noHardcodedSecret, Valid = hasIdentity && noHardcodedSecret });
});
```

Pemisahan field respons memudahkan developer segera mengenali alasan kegagalan saat dijalankan di pipeline CI/CD.

### Langkah 5 · Membedah integration test dengan `WebApplicationFactory`

`CloudIntegrationTests.cs` menguji skenario aman, destruktif, kepatuhan PITR, dan validasi Bicep lewat `HttpClient` in-memory:

```csharp
// File: tests/Belajar.CloudApi.Tests/CloudIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.CloudApi.Tests;

public sealed class CloudIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ExpandContractBicepManagedIdentityFlagDanPitrBerjalan()
    {
        using var client = factory.CreateClient();

        var safeSql = await client.PostAsJsonAsync("/api/v1/cloud/migrations/check", new { sql = "ALTER TABLE customers ADD street NVARCHAR(200) NULL;" });
        using var safeDoc = JsonDocument.Parse(await safeSql.Content.ReadAsStringAsync());
        Assert.True(safeDoc.RootElement.GetProperty("safe").GetBoolean());

        var dropSql = await client.PostAsJsonAsync("/api/v1/cloud/migrations/check", new { sql = "ALTER TABLE customers DROP COLUMN address;" });
        using var dropDoc = JsonDocument.Parse(await dropSql.Content.ReadAsStringAsync());
        Assert.False(dropDoc.RootElement.GetProperty("safe").GetBoolean());

        var pitr = await client.GetAsync("/api/v1/cloud/dr/verify-pitr?rpoMinutes=10&rtoMinutes=40");
        using var pitrDoc = JsonDocument.Parse(await pitr.Content.ReadAsStringAsync());
        Assert.True(pitrDoc.RootElement.GetProperty("compliantWithNfr12").GetBoolean());

        var bicepRes = await client.PostAsJsonAsync("/api/v1/cloud/bicep/validate", new { bicepContent = "identity: { type: 'SystemAssigned' }" });
        Assert.Equal(HttpStatusCode.OK, bicepRes.StatusCode);
        using var bicepDoc = JsonDocument.Parse(await bicepRes.Content.ReadAsStringAsync());
        Assert.True(bicepDoc.RootElement.GetProperty("valid").GetBoolean());
    }
}
```

Perhatikan serialisasi JSON Minimal API memakai camelCase (`safe`, `compliantWithNfr12`, `valid`). Sebagai latihan tambahan, Anda bisa menambah kasus uji untuk `/api/v1/cloud/flags/{key}`, `RENAME COLUMN`, serta Bicep dengan password literal.

### Langkah 6 · Simulasi validasi Bicep dan `azd` tanpa langganan Azure

Saat menerapkan modul ini pada repository capstone (`deploy/infra/`), jalankan pemeriksaan berikut sebelum deploy (membutuhkan Azure CLI/Bicep CLI atau `azd` terpasang):

```powershell
# Perintah validasi lokal (tidak dieksekusi oleh uji.ps1)
az bicep build --file .\deploy\infra\main.bicep
azd provision --preview
# azd up   # aktifkan hanya bila langganan Azure sudah siap
```

Tinjau keluaran `azd provision --preview` dengan teliti dan pastikan tidak ada database Azure SQL yang terdeteksi sebagai `Delete` dan `Create` ulang akibat perubahan parameter.

### Menjalankan dan menguji

Jalankan script pengujian dari folder modul:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.CloudApi -> C:\Users\mumar\projects\backend-learning\01-aspnet-core\bagian-5-devops\46-cloud-deployment-dan-operasi-production\kode\src\Belajar.CloudApi\bin\Release\net10.0\Belajar.CloudApi.dll
  Belajar.CloudApi.Tests -> C:\Users\mumar\projects\backend-learning\01-aspnet-core\bagian-5-devops\46-cloud-deployment-dan-operasi-production\kode\tests\Belajar.CloudApi.Tests\bin\Release\net10.0\Belajar.CloudApi.Tests.dll
Test run for C:\Users\mumar\projects\backend-learning\01-aspnet-core\bagian-5-devops\46-cloud-deployment-dan-operasi-production\kode\tests\Belajar.CloudApi.Tests\bin\Release\net10.0\Belajar.CloudApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 653 ms - Belajar.CloudApi.Tests.dll (net10.0)
LULUS ErpCloud.slnx
```

Untuk mencoba API secara manual:

```powershell
# Terminal 1
dotnet run --project .\kode\src\Belajar.CloudApi\Belajar.CloudApi.csproj

# Terminal 2 (sesuaikan port bila berbeda)
Invoke-RestMethod http://localhost:5000/api/v1/cloud/flags/mrp-v2
Invoke-RestMethod "http://localhost:5000/api/v1/cloud/dr/verify-pitr?rpoMinutes=10&rtoMinutes=40"
```

## Konvensi & best practice production

- **Gunakan tag image immutable berbasis digest/versi semantik.** Hindari `:latest` di production agar rollback dan audit insiden selalu menunjuk artifact yang pasti.
- **Pisahkan hak migrasi dari hak runtime.** Runtime app hanya diberi izin baca-tulis data (`db_datareader`/`db_datawriter`), sementara migration bundle dijalankan pipeline memakai akun migrasi terpisah.
- **Cegah configuration drift.** Semua perubahan production masuk lewat Bicep dan pull request; mitigasi darurat manual di portal wajib segera disinkronkan ulang ke repository.
- **Jaga kebersihan feature flag.** Beri pemilik dan tanggal kedaluwarsa untuk setiap release flag agar cabang kode mati dibersihkan dalam satu hingga dua sprint setelah stabil.
- **Uji PITR berkala dan dokumentasikan bukti aktual.** Catat durasi restore, titik waktu data, dan hasil smoke test di `docs/runbook/`. Lakukan blameless postmortem jika latihan gagal memenuhi target.

> [!IMPORTANT]
> **Di production:** jangan pernah menyimpan secret atau password SQL di `appsettings.Production.json` maupun file Bicep; gunakan Managed Identity bersama `DefaultAzureCredential` untuk layanan Azure dan referensikan rahasia eksternal dari Azure Key Vault.

## Kesalahan umum (anti-pattern)

Seluruh cuplikan di bawah bersifat ilustratif (bukan berasal dari `./kode/`).

### 1. Menghapus kolom dalam rilis yang sama dengan perubahan kode

```sql
-- Pseudo-code, tidak untuk dijalankan (salah)
ALTER TABLE customers
DROP COLUMN address;
```

Akibatnya: instance revisi lama pada rolling update, blue-green, atau canary gagal dengan `SqlException: Invalid column name 'address'`, dan rollback menjadi mustahil.

```sql
-- Pseudo-code, tidak untuk dijalankan (benar): fase Expand
ALTER TABLE customers
ADD street NVARCHAR(200) NULL,
    city NVARCHAR(100) NULL;
```

> [!WARNING]
> **Jebakan:** menghapus kolom `address` sebelum revisi aplikasi lama dimatikan saat blue-green atau canary akan memicu `SqlException: Invalid column name 'address'` pada instance revisi lama. Pada EF Core, me-rename property entity juga sering menghasilkan `sp_rename` yang sama berbahayanya—selalu periksa skrip migrasi sebelum diterapkan.

### 2. Menanam password SQL hardcoded di template Bicep

```bicep
// Pseudo-code, tidak untuk dijalankan (salah)
resource sqlServer 'Microsoft.Sql/servers@2023-08-01-preview' = {
  name: 'sql-minierp-prod'
  location: resourceGroup().location
  properties: {
    administratorLogin: 'erpadmin'
    administratorLoginPassword: 'HardcodedPassword123!'
  }
}
```

Akibatnya: password permanen terekam di Git, artifact, dan log pipeline tanpa audit identitas per service.

```bicep
// Pseudo-code, tidak untuk dijalankan (benar)
resource sqlServer 'Microsoft.Sql/servers@2023-08-01-preview' = {
  name: 'sql-minierp-prod'
  location: resourceGroup().location
  properties: {
    administrators: {
      administratorType: 'ActiveDirectory'
      azureADOnlyAuthentication: true
      login: entraAdminGroupName
      sid: entraAdminGroupObjectId
      tenantId: tenant().tenantId
    }
  }
}
```

### 3. Memanggil `Database.MigrateAsync()` saat startup multi-replica

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
using var scope = app.Services.CreateScope();
await scope.ServiceProvider.GetRequiredService<ErpDbContext>().Database.MigrateAsync();
```

Akibatnya: banyak replica berebut lock DDL saat scale-out dan identitas runtime terpaksa memegang privilege `db_owner`.

```powershell
# Pseudo-code, tidak untuk dijalankan (benar): jalankan migration bundle di CI/CD
dotnet ef migrations bundle --self-contained -r linux-x64 --output .\efbundle
.\efbundle --connection "$env:MIGRATION_CONNECTION_STRING"
```

### 4. Memasang default fail-open (`true`) pada fitur eksternal berisiko

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
bool autoSubmit = flags.GetValueOrDefault("coretax-auto-submit", true);
```

Akibatnya: salah ketik key atau gangguan layanan konfigurasi membuat sistem mengirim faktur pajak otomatis tanpa tinjauan Staf Pajak.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
bool autoSubmit = flags.GetValueOrDefault("coretax-auto-submit", false);
```

### 5. Menganggap backup otomatis sama dengan kesiapan Disaster Recovery

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
bool drReady = backupRetentionEnabled;
```

Akibatnya: saat bencana nyata terjadi, tim baru menemukan kendala izin restore, waktu pemulihan melewati RTO, atau aplikasi lupa diarahkan ke database baru hasil PITR.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
bool drReady = measuredRpoMinutes <= 15 && measuredRtoMinutes <= 60;
```

## Di dunia nyata

Pada pabrik furnitur menengah seperti **PT Jati Rekaan Furnitama** (`JRF`), jadwal operasi pabrik menentukan strategi rilis cloud. Jam sibuk pengiriman Jepara dan gudang Surabaya (`SBY-DC`) berlangsung pukul 07.30–17.00 WIB, ditambah tutup buku akhir bulan (`BR-28`). Migrasi skema dan switchover pemulihan bencana dijadwalkan di luar jam tersebut dan tidak boleh bertabrakan dengan job MRP malam pukul 01.00 WIB (`BR-22`).

Dalam struktur grup yang mencakup anak perusahaan **CV Rotan Rekaan** (`CRR`, flag `ROTAN`), feature flag bertarget per company menurunkan risiko perubahan besar. Algoritma `mrp-v2` dapat diaktifkan di `JRF` selama beberapa siklus terlebih dahulu sambil menjaga `ROTAN` di jalur stabil.

Secara biaya, Azure Container Apps single-region dengan ZRS dan backup PITR GRS biasanya menjadi titik temu rasional bagi ERP manufaktur menengah menuju SLO 99,5% (`NFR-11`). Infrastruktur lebih mahal seperti Active Geo-Replication atau AKS multi-tim baru layak dipilih ketika kerugian bisnis akibat satu jam downtime melebihi selisih biaya bulanannya. Managed Identity, TLS, pembatasan RBAC, dan retensi LTR juga menopang kebutuhan audit (`NFR-08`) serta perlindungan data pribadi kontak sesuai UU PDP (`NFR-09`).

## Latihan

Kerjakan 4 latihan mandiri berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`.

1. **[Dasar] Expand/Contract Address Guard** (`ExpandContractAddressGuard.cs`): Buat fungsi `IsSafeExpand(string sql)` yang mengizinkan `ADD` kolom nullable tetapi menolak `DROP COLUMN` atau `RENAME COLUMN`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\ExpandContractAddressGuard.cs` di `solusi/latihan-1/` keluar dengan exit code `0` dan mencetak `LULUS: ExpandContractAddressGuard`.
2. **[Menengah] Azure Managed Identity Policy** (`AzureManagedIdentityPolicy.cs`): Validasi template Bicep agar menyertakan `SystemAssigned` Managed Identity dan menolak password hardcoded (`HardcodedPassword`). Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\AzureManagedIdentityPolicy.cs` di `solusi/latihan-2/` keluar dengan exit code `0` dan mencetak `LULUS: AzureManagedIdentityPolicy`.
3. **[Menengah] Feature Flag Evaluator** (`FeatureFlagEvaluator.cs`): Implementasikan `IsEnabled(Dictionary<string, bool> flags, string company)` untuk mengaktifkan fitur per company (`JRF` aktif, `ROTAN` nonaktif, lainnya default `false`). Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\FeatureFlagEvaluator.cs` di `solusi/latihan-3/` keluar dengan exit code `0` dan mencetak `LULUS: FeatureFlagEvaluator`.
4. **[Tantangan] PITR Restore Drill Check** (`PitrRestoreDrillCheck.cs`): Implementasikan `MeetsNfr12(int rpoMinutes, int rtoMinutes)` memakai ambang ketat lab (`rpoMinutes <= 15 && rtoMinutes <= 60`). Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\PitrRestoreDrillCheck.cs` di `solusi/latihan-4/` keluar dengan exit code `0` dan mencetak `LULUS: PitrRestoreDrillCheck`.

## Ringkasan

- Azure Container Apps, `azd`, dan Bicep menyediakan orkestrasi serverless deklaratif untuk Mini ERP tanpa beban mengelola control plane AKS; gunakan `azd provision --preview` untuk meninjau rencana resource.
- Managed Identity dan `DefaultAzureCredential` menghapus password SQL serta SAS key dari repository dan image, sementara secret eksternal ditempatkan di Azure Key Vault dengan RBAC [least privilege](../../../05-lampiran/glosarium.md#least-privilege).
- Revisions, traffic splitting (rolling update, blue-green, canary), pemisahan liveness vs readiness probe, dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) (`SIGTERM`) menjaga rilis tetap zero-downtime.
- Migrasi [expand/contract](../../../05-lampiran/glosarium.md#expand-contract) (Expand → Dual-write & Backfill → Switch Read → Contract) yang dieksekusi lewat [migration bundle](../../../05-lampiran/glosarium.md#migration-bundle) melindungi revisi lama dari `Invalid column name`.
- [Feature flag](../../../05-lampiran/glosarium.md#feature-flag) (`Microsoft.FeatureManagement`) memisahkan deployment dari rilis bisnis (`JRF` vs `ROTAN`) dengan default fail-closed (`false`).
- PITR Azure SQL selalu membuat database baru; ukur RPO dan RTO lewat restore drill terhadap `NFR-12` (capstone `RTO ≤ 4 jam`; guard lab `RTO ≤ 60 menit`).
- Tiga runbook insiden (database penuh, broker down, job MRP gagal) melengkapi kesiapan operasional di luar simulasi offline `./kode/`.

## Referensi resmi

- [Azure Container Apps overview](https://learn.microsoft.com/azure/container-apps/overview)
- [Managed identities in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/managed-identity)
- [Revisions in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/revisions)
- [Manage revisions in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/revisions-manage)
- [Traffic splitting in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/traffic-splitting)
- [Blue-green deployment in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/blue-green-deployment)
- [Health probes in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/health-probes)
- [Set scaling rules in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/scale-app)
- [What is the Azure Developer CLI (`azd`)?](https://learn.microsoft.com/azure/developer/azure-developer-cli/overview)
- [Azure Developer CLI command reference](https://learn.microsoft.com/azure/developer/azure-developer-cli/reference)
- [What is Bicep?](https://learn.microsoft.com/azure/azure-resource-manager/bicep/overview)
- [Automated backups in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/automated-backups-overview)
- [Recover a database using automated backups (PITR)](https://learn.microsoft.com/azure/azure-sql/database/recovery-using-backups)
- [Long-term retention for Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/long-term-retention-overview)
- [Active geo-replication for Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/active-geo-replication-overview)
- [Microsoft Entra authentication for Azure SQL](https://learn.microsoft.com/azure/azure-sql/database/authentication-aad-overview)
- [Authenticate and authorize an application with Azure Service Bus](https://learn.microsoft.com/azure/service-bus-messaging/authenticate-application)
- [Azure Key Vault overview](https://learn.microsoft.com/azure/key-vault/general/overview)
- [Use feature flags in an ASP.NET Core app (`Microsoft.FeatureManagement`)](https://learn.microsoft.com/azure/azure-app-configuration/use-feature-flags-dotnet-core)
- [.NET feature management reference](https://learn.microsoft.com/azure/azure-app-configuration/feature-management-dotnet-reference)
- [`DefaultAzureCredential` class reference](https://learn.microsoft.com/dotnet/api/azure.identity.defaultazurecredential)
- [Authenticate .NET apps to Azure services during local development](https://learn.microsoft.com/dotnet/azure/sdk/authentication/local-development-dev-accounts)
- [.NET Generic Host and graceful shutdown](https://learn.microsoft.com/dotnet/core/extensions/generic-host)
- [Applying EF Core migrations (including migration bundles)](https://learn.microsoft.com/ef/core/managing-schemas/migrations/applying)
- [Azure Well-Architected Framework: Disaster recovery](https://learn.microsoft.com/azure/well-architected/reliability/disaster-recovery)
- [Azure Well-Architected Framework: Safe deployment practices](https://learn.microsoft.com/azure/well-architected/operational-excellence/safe-deployments)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur — Milestone M4](../../capstone-erp-manufaktur/README.md) (`M4-F05` dan `M4-F06`):

- [ ] Template Bicep untuk Azure Container Apps, Azure SQL Database, Azure Service Bus, dan Azure Key Vault tersedia di `deploy/infra/` memakai Managed Identity tanpa secret hardcoded (atau `azd provision --preview` bila tanpa langganan Azure).
- [ ] Contoh migrasi [expand/contract](../../../05-lampiran/glosarium.md#expand-contract) (memecah alamat customer) teruji dalam dua rilis terpisah tanpa error di versi lama.
- [ ] Feature flag (`Microsoft.FeatureManagement`) aktif per company (`JRF` vs `ROTAN`) dengan default fail-closed (`false`).
- [ ] Runbook untuk tiga insiden utama (database penuh, broker down, job MRP gagal) tersimpan di `docs/runbook/`.
- [ ] Point-in-time restore Azure SQL (atau restore backup SQL Server lokal) diuji sekali; RPO dan RTO dicatat di `docs/runbook/` dan dibandingkan terhadap `NFR-12` (`RPO ≤ 15 menit`, `RTO ≤ 4 jam`).

---

← [45 · Kubernetes](../45-kubernetes/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [47 · Integrasi Layanan Indonesia](../../bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md) →
