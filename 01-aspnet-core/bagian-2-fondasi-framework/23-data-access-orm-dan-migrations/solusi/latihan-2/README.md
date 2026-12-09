# Kode · Modul 23 · Latihan 2 · Change tracking, AsNoTracking, dan ExecuteUpdateAsync

Solusi untuk [Latihan 2 di materi modul ini](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.405 | `dotnet --version` |
| SQL Server 2025 (dari `infra/`) | `2025-CU11-ubuntu-24.04` | `docker compose --profile sqlserver ps` |

## Menjalankan

Jalankan SQL Server dari folder `infra/`:

```powershell
docker compose --profile sqlserver up -d
```

## Menguji

Dari folder `solusi/latihan-2/`:

```powershell
dotnet test .\Latihan2.Tests
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     4, Skipped:     0, Total:     4
```

## Struktur

```text
latihan-2/
├── Latihan2.Data/
└── Latihan2.Tests/
```

## Kenapa solusinya begini

- `DbCommandInterceptor` merekam perintah SQL yang benar-benar dikirim ke SQL Server, sehingga kita tidak hanya menebak perilaku EF Core.
- Query dengan `AsNoTracking()` melewatkan pencatatan snapshot di `ChangeTracker`, sehingga perubahan pada object tersebut tidak pernah menghasilkan `UPDATE` saat `SaveChangesAsync` dipanggil.
- `DbSet.Update()` pada entity detached tidak memiliki snapshot nilai lama, sehingga EF Core terpaksa menandai semua kolom non-key sebagai modified dan mengirim `UPDATE` atas seluruh kolom—berbeda dengan tracked update yang hanya mengirim kolom yang berubah.
- `ExecuteUpdateAsync` mengeksekusi SQL `UPDATE` langsung ke database tanpa melewati entity di memori, sehingga entity yang sudah di-track tetap menyimpan nilai lama sampai `ReloadAsync()` dipanggil atau memakai `DbContext` baru.

## Versi dependency

| Package | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
