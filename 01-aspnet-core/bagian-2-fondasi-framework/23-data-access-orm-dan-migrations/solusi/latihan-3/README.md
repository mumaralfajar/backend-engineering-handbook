# Kode · Modul 23 · Latihan 3 · Dua Migration Bertahap dan Seeding Idempoten

Solusi untuk [Latihan 3 di materi modul ini](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.405 | `dotnet --version` |
| SQL Server 2025 (dari `infra/`) | `2025-CU11-ubuntu-24.04` | `docker compose --profile sqlserver ps` |

## Menjalankan

Jalankan SQL Server dari folder `infra/` terlebih dahulu:

```powershell
docker compose --profile sqlserver up -d
```

## Menguji

Dari folder `solusi/latihan-3/`:

```powershell
dotnet test .\Latihan3.Tests
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     5, Skipped:     0, Total:     5
```

## Struktur

```text
latihan-3/
├── Latihan3.Data/
│   ├── Latihan3DbContext.cs
│   └── Migrations/
└── Latihan3.Tests/
```

## Kenapa solusinya begini

- Migration pertama (`InitialCategories`) hanya membuat tabel `ProductCategories` dengan kolom `Id`, `Code`, dan `Name`, lalu migration kedua (`AddCategoryDescription`) menambahkan kolom `Description` agar evolusi schema tercatat terpisah di riwayat migration.
- `CategorySeeder` menyediakan jalur sinkron (`UseSeeding`) dan asinkron (`UseAsyncSeeding`) sekaligus; EF Core tooling CLI dan migration bundle dapat memanggil jalur sinkron, sedangkan runtime aplikasi memakai `MigrateAsync` + `UseAsyncSeeding`.
- Pengecekan `!await db.Categories.AnyAsync(c => c.Code == ...)` membuat seeding aman dijalankan berulang kali tanpa duplikasi atau error constraint unik.
- Seeding dilewati selama masih ada migration yang belum diterapkan. `database update InitialCategories` juga memanggil seeding, padahal model C# sudah punya kolom `Description` yang belum ada di tabel. Perintah itu memakai jalur sinkron, jadi penjaganya diuji lewat `Migrate` maupun `MigrateAsync`.

## Versi dependency

| Package | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.EntityFrameworkCore.Design` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
