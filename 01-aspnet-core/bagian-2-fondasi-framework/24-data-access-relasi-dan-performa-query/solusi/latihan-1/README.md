# Kode · Modul 24 · Latihan 1 · Relasi dokumen penerimaan barang dan perilaku delete

Solusi untuk [Latihan 1 di materi modul ini](../../README.md#latihan).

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

Dari folder `solusi/latihan-1/`:

```powershell
dotnet test .\Latihan1.Tests
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     4, Skipped:     0, Total:     4
```

## Struktur

```text
latihan-1/
├── Latihan1.Data/    # GoodsReceiving.cs (entity), Latihan1DbContext.cs (Fluent API)
└── Latihan1.Tests/   # DeleteBehaviorTests.cs
```

## Kenapa solusinya begini

- Baris penerimaan tidak punya arti tanpa header-nya, jadi relasinya `Cascade`. Database sendiri yang menghapus baris, sehingga test membuktikannya tanpa memuat koleksi `Lines`.
- Gudang adalah master data. `Restrict` membuat SQL Server menolak penghapusan gudang yang masih dipakai dokumen (error 547), bukan diam-diam menghapus riwayat penerimaan.
- Ekspedisi bersifat opsional, sehingga `CarrierId` bernilai `int?`. Dengan `ClientSetNull`, EF Core hanya mengosongkan FK pada penerimaan yang sedang di-track. Constraint di database tidak punya aksi, jadi penerimaan yang tidak dimuat tetap menggagalkan `SaveChanges`. Kedua keadaan itu diuji.
- `GoodsReceipt.Lines` hanya bisa diubah lewat `AddLine`, agar aturan dokumen tidak bisa dilewati dari luar.

## Versi dependency

| Package | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
