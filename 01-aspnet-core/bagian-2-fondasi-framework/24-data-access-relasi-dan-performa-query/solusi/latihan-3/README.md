# Kode · Modul 24 · Latihan 3 · Laporan pembelian bulanan dengan Dapper dan covering index

Solusi untuk [Latihan 3 di materi modul ini](../../README.md#latihan).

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

Dari folder `solusi/latihan-3/`:

```powershell
dotnet test .\Latihan3.Tests --logger "console;verbosity=detailed"
```

Test `CoveringIndex_MengubahScanMenjadiSeek` mengisi 100.000 baris, lalu mencetak perbandingan plan. Contoh keluaran dari satu eksekusi:

```text
tanpa index  : 6274 reads, Compute Scalar > Stream Aggregate > Sort > Clustered Index Scan
dengan index : 15 reads, Compute Scalar > Stream Aggregate > Sort > Index Seek
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total:     6
```

## Struktur

```text
latihan-3/
├── Latihan3.Data/    # Latihan3DbContext.cs (index), MonthlyPurchaseReport.cs (Dapper)
└── Latihan3.Tests/   # MonthlyPurchaseReportTests.cs
```

## Kenapa solusinya begini

- Laporan memakai rentang setengah terbuka (`>= @From AND < @ToExclusive`) pada `OrderDate`, bukan `MONTH(OrderDate) = 11`. Hanya bentuk pertama yang bisa memakai index untuk seek.
- Index memakai `OrderDate` sebagai kunci dan `SupplierCode`, `Status`, `TotalAmount` sebagai `INCLUDE`. Query laporan tidak perlu membuka tabel sama sekali, sehingga tidak ada key lookup.
- Operator `Sort` masih muncul di plan sesudah index karena baris dibaca berurutan `OrderDate`, bukan `SupplierCode`. Ini wajar: yang penting jumlah baris yang dibaca turun dari satu tabel penuh menjadi satu bulan.
- Test menghapus index lalu mengukur ulang pada database yang sama, sehingga perbedaan angka hanya berasal dari index. Asersi memakai rasio (sepuluh kali lebih sedikit), bukan angka mutlak, agar tidak rapuh terhadap ukuran halaman.
- Dapper berjalan di koneksi milik `DbContext` dan menyerahkan transaksi aktif bila ada. Periode di luar 2000–2100 atau bulan di luar 1–12 ditolak sebelum menyentuh database.

## Versi dependency

| Package | Versi |
|---|---|
| `Dapper` | 2.1.100 (Apache-2.0) |
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
