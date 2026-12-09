# Kode · Modul 23 · Latihan 4 · Endpoint CRUD Minimal API dan Mapping Error 409

Solusi untuk [Latihan 4 di materi modul ini](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.405 | `dotnet --version` |
| SQL Server 2025 (dari `infra/`) | `2025-CU11-ubuntu-24.04` | `docker compose --profile sqlserver ps` |

## Menjalankan

Dari folder `solusi/latihan-4/` (pastikan SQL Server dari `infra/` sudah aktif):

```powershell
# Sesuaikan password dengan MSSQL_SA_PASSWORD di ../../../../../infra/.env.example
$env:ConnectionStrings__ErpDb = "Server=localhost,1433;Database=BelajarM23_L4_Dev;User Id=sa;Password=ganti-dengan-password-dev-anda;TrustServerCertificate=True"
dotnet run --project .\Latihan4.Api --urls http://localhost:5234
```

Profil di `Properties/launchSettings.json` menyetel environment `Development`, sehingga aplikasi membuat database dan tabelnya sendiri saat startup. Dari terminal lain:

```powershell
$body = @{ code = "jpr-kiln"; name = "Gudang Pengeringan"; city = "Jepara"; capacityM3 = 123.4567 } | ConvertTo-Json
Invoke-RestMethod http://localhost:5234/api/v1/warehouses -Method Post -ContentType "application/json" -Body $body
Invoke-RestMethod http://localhost:5234/api/v1/warehouses
Invoke-RestMethod http://localhost:5234/api/v1/warehouses/JPR-KILN -Method Delete
```

Perintah pertama mengembalikan gudang berkode `JPR-KILN`, yang kedua daftar berisi satu gudang itu, dan yang ketiga menghapusnya (`204`).

## Menguji

Dari folder `solusi/latihan-4/`:

```powershell
dotnet test .\Latihan4.Tests
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:    19, Skipped:     0, Total:    19
```

## Struktur

```text
latihan-4/
├── Latihan4.Api/
└── Latihan4.Tests/
```

## Kenapa solusinya begini

- `POST /api/v1/warehouses` tidak hanya mengandalkan cek `AnyAsync` di aplikasi karena dua request paralel tetap bisa lolos bersamaan lalu membentur unique index. Menangkap `DbUpdateException` dengan nomor error SQL Server `2601` atau `2627` memastikan konflik tetap menghasilkan `409 Conflict` berformat Problem Details.
- `GET` memakai `.AsNoTracking()` agar endpoint baca tidak membayar biaya change tracker.
- `PUT` memuat entity secara tracked, memanggil method domain `Update(...)`, lalu menyimpan via `SaveChangesAsync` supaya hanya kolom yang berubah yang dikirim ke SQL Server.
- `CapacityM3` memakai `decimal(18,4)` sehingga kapasitas seperti `123.4567` tidak dibulatkan oleh default `decimal(18,2)`.
- `POST` dan `PUT` memakai aturan validasi yang sama (`WarehouseRules`), dan constraint `CHECK` menjaga kapasitas tidak negatif untuk penulis di luar API.
- `Code` dibatasi pada huruf A-Z, angka, titik, `_`, dan `-` (diawali huruf atau angka) karena menjadi segmen URL dan isi header `Location`. Tanpa batas itu, kode non-ASCII menghasilkan `500` sesudah baris tersimpan, dan kode berisi `/` membuat gudang tidak bisa diakses lewat API.
- `DELETE` memakai `ExecuteDeleteAsync` agar dua request hapus bersamaan menghasilkan satu `204` dan satu `404` tanpa exception.
- `EnsureCreatedAsync` di environment `Development` adalah penyederhanaan latihan. Ia tidak bisa meng-upgrade tabel; bila entity berubah, hapus database latihan lalu jalankan ulang. Aplikasi sungguhan memakai migration.

## Versi dependency

| Package | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.AspNetCore.Mvc.Testing` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
