# Kode · Modul 23 · Latihan 1 · Filtered unique index dan constraint Supplier

Solusi untuk [Latihan 1 di materi modul ini](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.405 | `dotnet --version` |
| SQL Server 2025 (dari `infra/`) | `2025-CU11-ubuntu-24.04` | `docker compose --profile sqlserver ps` |

## Menjalankan

Jalankan SQL Server dari folder `infra/` di root repository terlebih dahulu:

```powershell
docker compose --profile sqlserver up -d
```

## Menguji

Dari folder `solusi/latihan-1/`:

```powershell
dotnet test .\Latihan1.Tests
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     5, Skipped:     0, Total:     5
```

## Struktur

```text
latihan-1/
├── Latihan1.Data/
└── Latihan1.Tests/
```

## Kenapa solusinya begini

- Di SQL Server, unique index standar memperlakukan `NULL` sebagai satu nilai yang saling bentrok, sehingga hanya satu supplier tanpa NPWP yang boleh tersimpan. `.HasFilter("[Npwp] IS NOT NULL")` mengecualikan baris `NULL` dari index unik sambil tetap menolak NPWP kembar. Provider SQL Server EF Core sebenarnya sudah menambahkan filter ini untuk unique index berkolom nullable; menulisnya eksplisit membuat niatnya terbaca. `HasFilter(null)` mematikan filter tersebut.
- `.HasSentinel(-1)` wajib mendampingi `.HasDefaultValue(30)`. Tanpanya EF Core menganggap `0` sebagai "belum diisi", tidak mengirimnya di `INSERT`, dan supplier tunai tersimpan dengan termin 30 hari.
- `CHECK ([PaymentTermDays] >= 0)` dan `DEFAULT 30` diletakkan di schema database agar aturan tetap berlaku meski ada skrip SQL atau aplikasi lain yang memasukkan data tanpa melewati constructor C#.
- Setiap run test memakai database ber-GUID acak dan menghapusnya di `DisposeAsync`, sehingga test dapat dijalankan berulang kali dengan hasil yang sama.

## Versi dependency

| Package | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
