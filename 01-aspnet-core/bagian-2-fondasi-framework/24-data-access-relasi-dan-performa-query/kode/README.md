# Kode · Modul 24 · Data access 2: relasi & performa query

Project contoh untuk [materi modul ini](../README.md): lanjutan API katalog modul 23 untuk **PT Jati Rekaan Furnitama**. Selain `Items`, `Warehouses`, dan `Suppliers`, kini ada pesanan pembelian (`PurchaseOrders` dan `PurchaseOrderLines`), BOM (`Boms` dan `BomLines`), saldo dan mutasi stok (`StockBalances` dan `StockMovements`), kontak supplier sebagai owned type, alamat kirim sebagai complex type, serta relasi many-to-many supplier dan item. Isinya mendemonstrasikan eager, explicit, dan lazy loading, projection ke DTO, split query, raw SQL, Dapper, covering index, dan pembacaan execution plan di SQL Server 2025.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.405 | `dotnet --version` |
| SQL Server 2025 (dari `infra/`) | `2025-CU11-ubuntu-24.04` | `docker compose --profile sqlserver ps` |
| `dotnet-ef` (tool manifest lokal di `kode/`) | 10.0.15 | `dotnet dotnet-ef --version` |
| Docker Desktop | n/a | `docker compose version` |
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
Copy-Item .\src\Belajar.DataAccessApi\appsettings.Development.json.example .\src\Belajar.DataAccessApi\appsettings.Development.json
# Ganti placeholder password dengan MSSQL_SA_PASSWORD di ../../../../infra/.env.example
dotnet build .\ErpCatalog.slnx
dotnet dotnet-ef database update --project .\src\Belajar.DataAccessApi
dotnet run --project .\src\Belajar.DataAccessApi --urls http://localhost:5241
```

`appsettings.Development.json` berisi connection string ke database `BelajarModul24_Demo` dan diabaikan Git. Contoh `.example`-nya juga menyalakan log SQL EF Core, sehingga setiap command terlihat di konsol aplikasi. `dotnet build` perlu dijalankan lebih dulu pada clone baru karena `dotnet ef` membaca hasil restore project.

Uji endpoint dari terminal lain:

```powershell
Invoke-RestMethod http://localhost:5241/api/v1/suppliers/SUP-JATI-01
Invoke-RestMethod "http://localhost:5241/api/v1/purchase-orders?sort=number"
Invoke-RestMethod http://localhost:5241/api/v1/reports/inventory-value
```

Hentikan aplikasi dengan `Ctrl+C`. Hapus database demo bila tidak dipakai lagi:

```powershell
dotnet dotnet-ef database drop --force --project .\src\Belajar.DataAccessApi
```

Untuk mengisi 200.000 mutasi stok dan membandingkan execution plan sebelum dan sesudah index, ikuti Langkah 5 sampai 7 di bagian Praktik materi modul.

## Menguji

```powershell
dotnet test .\ErpCatalog.slnx
pwsh -NoProfile -File .\uji.ps1
```

Test memakai SQL Server sungguhan. Setiap class test membuat database `BelajarModul24_Test_*` sendiri dan menghapusnya di akhir. `uji.ps1` menjalankan 12 pemeriksaan: build release tanpa warning, 171 test integrasi, pengecekan bebas package Microsoft `11.x` dan Dapper ter-pin, script migration idempoten, `dotnet ef database update` ke database sementara (dua kali, untuk membuktikan seeding aman diulang) yang lalu dibaca lewat API, alur Praktik pada salinan (hapus index, ukur plan, tulis ulang index lewat migration, ukur lagi), empat solusi latihan, komentar `File:` di setiap berkas C# tulisan tangan, serta pemeriksaan BOM dan byte NUL. Semua database sementara dihapus, dan folder `bin/` serta `obj/` dibersihkan di akhir.

Hasil yang diharapkan:

```text
SEMUA LULUS (12/12 pemeriksaan Modul 24 ASP.NET Core).
```

## Struktur

```text
kode/
├── ErpCatalog.slnx
├── dotnet-tools.json               # dotnet-ef 10.0.15
├── uji.ps1
├── src/Belajar.DataAccessApi/
│   ├── Domain/                     # Supplier, SupplierContact (owned), PurchaseOrder, ShippingAddress (complex), Bom, StockMovement, ...
│   ├── Data/Configurations/        # Fluent API: relasi, delete behavior, index
│   ├── Data/Migrations/            # termasuk AddPurchasingAndInventory dan AddStockCardIndex
│   ├── Queries/                    # projection (PO, supplier), kartu stok (EF Core), laporan nilai persediaan (Dapper)
│   └── Endpoints/                  # Minimal API: katalog, supplier, PO, BOM, kartu stok, laporan
├── tests/Belajar.DataAccessApi.Tests/
│   ├── SqlRecorder.cs              # interceptor penghitung command
│   ├── QueryLoadingTests.cs        # Include, explicit, projection, split query
│   ├── LazyLoadingTests.cs         # proxy, N+1, serialisasi
│   ├── RelationshipTests.cs        # delete behavior, many-to-many, owned, complex
│   ├── ModelProbeTests.cs          # default EF Core, multiple cascade paths, owned vs complex
│   ├── RawSqlAndDapperTests.cs     # FromSql, SqlQuery, Dapper
│   └── QueryPlanTests.cs           # SET STATISTICS IO dan SHOWPLAN XML sebelum dan sesudah index
└── tools/
    ├── seed-volume.sql             # 200.000 mutasi stok untuk latihan plan
    ├── stock-card.sql              # query kartu stok persis seperti dikirim EF Core
    └── show-plan.ps1               # meringkas operator plan dan logical reads
```

## Versi dependency

| Package | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.EntityFrameworkCore.Design` | 10.0.15 |
| `Microsoft.EntityFrameworkCore.Proxies` (hanya test) | 10.0.15 |
| `Dapper` | 2.1.100 (Apache-2.0) |
| `Microsoft.AspNetCore.Mvc.Testing` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
| `dotnet-ef` (tool lokal) | 10.0.15 |
