# Kode · Modul 24 · Latihan 2 · Dari N+1 ke projection pada ringkasan BOM

Solusi untuk [Latihan 2 di materi modul ini](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.405 | `dotnet --version` |
| SQL Server 2025 (dari `infra/`) | `2025-CU11-ubuntu-24.04` | `docker compose --profile sqlserver ps` |

## Menjalankan

Solusi ini berupa class library tanpa proses yang menyala. Jalankan SQL Server dari folder `infra/` di root repository, lalu langsung uji:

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
Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3
```

## Struktur

```text
latihan-2/
├── Latihan2.Data/    # BomModel.cs, BomReports.cs (NaiveAsync dan ProjectedAsync)
└── Latihan2.Tests/   # BomReportTests.cs (penghitung command lewat interceptor)
```

## Kenapa solusinya begini

- `NaiveAsync` dipertahankan di kode sebagai pembanding. Test membuktikan ia mengirim 11 command untuk 5 BOM dan 21 command untuk 10 BOM, sedangkan `ProjectedAsync` tetap satu command.
- Test juga menyatakan bahwa hasil kedua versi sama. Tanpa itu, "lebih sedikit query" bisa dicapai dengan mengubah hasilnya.
- Projection memilih hanya kode induk dan kode komponen, tanpa nama atau kolom lain, dan tidak men-track entity (`ChangeTracker.Entries()` kosong).
- Urutan komponen ditentukan di SQL (`OrderBy` pada kode) agar hasil sama dari satu eksekusi ke eksekusi berikutnya. Penggabungan string `string.Join` dilakukan di memori karena tidak ada terjemahan SQL yang portabel untuk itu.

## Versi dependency

| Package | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
