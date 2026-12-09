# Kode · Modul 23 · Data access 1: ORM & migrations

Project contoh untuk [materi modul ini](../README.md): API katalog master data fiktif **PT Jati Rekaan Furnitama** (`Items`, `Warehouses`, `Suppliers`) memakai EF Core 10, Fluent API, change tracking, migration `dotnet ef`, seeding `UseSeeding`/`UseAsyncSeeding`, dan koneksi ke SQL Server 2025 di container.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.405 | `dotnet --version` |
| SQL Server 2025 (dari `infra/`) | `2025-CU11-ubuntu-24.04` | `docker compose --profile sqlserver ps` |
| `dotnet-ef` (tool manifest lokal di `kode/`) | 10.0.15 | `dotnet dotnet-ef --version` |
| PowerShell | 7.x | `$PSVersionTable.PSVersion` |

Jalankan SQL Server dari folder `infra/` sebelum migrasi atau menjalankan test:

```powershell
Set-Location ..\..\..\..\infra
docker compose --profile sqlserver up -d
```

## Menjalankan

Dari folder `kode/`:

```powershell
dotnet tool restore
dotnet build .\ErpCatalog.slnx
# Sesuaikan password dengan MSSQL_SA_PASSWORD di ../../../../infra/.env.example
$env:ConnectionStrings__ErpDb = "Server=localhost,1433;Database=BelajarModul23_Demo;User Id=sa;Password=ganti-dengan-password-dev-anda;TrustServerCertificate=True"
dotnet dotnet-ef database update --project .\src\Belajar.DataAccessApi
dotnet run --project .\src\Belajar.DataAccessApi --urls http://localhost:5233
```

`dotnet build` perlu dijalankan lebih dulu pada clone baru, karena `dotnet ef` membaca hasil restore project.

Selain environment variable, connection string bisa diisi lewat salah satu dari dua cara berikut. Keduanya dibaca oleh `dotnet run` (profil di `Properties/launchSettings.json` menyetel environment `Development`) dan oleh `dotnet ef`:

- Salin `src/Belajar.DataAccessApi/appsettings.Development.json.example` ke `appsettings.Development.json` di folder yang sama. File hasil salinan diabaikan Git lewat `.gitignore` di folder ini.
- Simpan di User Secrets: `dotnet user-secrets set "ConnectionStrings:ErpDb" "<connection string>" --project .\src\Belajar.DataAccessApi`.

Environment variable menimpa keduanya.

Uji endpoint dari terminal lain:

```powershell
Invoke-RestMethod http://localhost:5233/api/v1/items
```

Hentikan aplikasi dengan `Ctrl+C`.

## Menguji

```powershell
dotnet test .\ErpCatalog.slnx
pwsh -NoProfile -File .\uji.ps1
```

`uji.ps1` menjalankan 10 pemeriksaan: build release tanpa warning, 68 test integrasi terhadap SQL Server sungguhan, pengecekan bebas package Microsoft `11.x`, pembuatan script SQL idempoten dari `dotnet ef`, `database update` ke database sementara yang lalu dibaca lewat API, keempat solusi latihan, serta pemeriksaan komentar `File:` pada setiap berkas C# tulisan tangan. Semua folder `bin/` dan `obj/` dibersihkan di akhir.

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:    68, Skipped:     0, Total:    68
...
SEMUA LULUS (10/10 pemeriksaan Modul 23 ASP.NET Core).
```

## Struktur

```text
kode/
├── dotnet-tools.json
├── ErpCatalog.slnx
├── uji.ps1
├── .gitignore
├── src/Belajar.DataAccessApi/
│   ├── Program.cs
│   ├── appsettings.json
│   ├── appsettings.Development.json.example
│   ├── Properties/      # launchSettings.json: environment Development untuk `dotnet run`
│   ├── Domain/          # Item, ItemType, Warehouse, Supplier
│   ├── Data/            # ErpDbContext, Configurations/, Migrations/, ErpSeedData, DatabaseSetup
│   └── Endpoints/       # Minimal API CRUD & DTO projection
└── tests/Belajar.DataAccessApi.Tests/
```

## Versi dependency

| Package / Tool | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.EntityFrameworkCore.Design` | 10.0.15 |
| `dotnet-ef` (lokal tool manifest) | 10.0.15 |
| `Microsoft.AspNetCore.Mvc.Testing` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
