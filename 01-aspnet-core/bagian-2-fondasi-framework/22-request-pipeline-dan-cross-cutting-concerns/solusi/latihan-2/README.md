# Kode · Modul 22 · Latihan 2 · Filter kode gudang untuk Minimal API dan controller

Solusi untuk [Latihan 2 di materi modul](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.404 | `dotnet --version` |

## Menjalankan

Dari folder `solusi/latihan-2/`:

```powershell
dotnet run --project .\Latihan2.Api --urls http://localhost:5222
```

Kirim `POST /api/v1/stock-adjustments` atau `POST /api/v1/stock-counts` dengan header `X-Warehouse-Code: SBY` dan body `{"itemCode":"BB-001","quantity":2.5}`.

## Menguji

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
├── Latihan2.Api/
└── Latihan2.Tests/
```

## Kenapa solusinya begini

- Aturan ada di `WarehouseHeader`, sedangkan kedua filter hanya adaptor. Perubahan daftar gudang cukup dilakukan di satu tempat.
- Filter dipasang per endpoint, bukan sebagai middleware, karena hanya mutasi stok yang membutuhkan kode gudang. Middleware global akan ikut menolak health check.
- Controller memakai `[TypeFilter<T>]` sehingga filter tidak perlu didaftarkan di DI. Materi utama memakai `[ServiceFilter<T>]`; keduanya sah.
- Test memeriksa ledger kosong, bukan hanya status 400. Itu bukti handler benar-benar tidak berjalan.
- Kode gudang dari header bukan otorisasi. Pemeriksaan apakah pengguna berhak atas gudang itu datang bersama autentikasi.

## Versi dependency

| Package | Versi |
|---|---|
| Microsoft.AspNetCore.Mvc.Testing | 10.0.15 |
| Microsoft.NET.Test.Sdk | 18.12.1 |
| xunit | 2.9.3 |
| xunit.runner.visualstudio | 3.1.5 |
