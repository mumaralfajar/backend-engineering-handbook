# Kode · Modul 24 · Latihan 4 · Endpoint kebutuhan material multi-level dengan recursive CTE

Solusi untuk [Latihan 4 di materi modul ini](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.405 | `dotnet --version` |
| SQL Server 2025 (dari `infra/`) | `2025-CU11-ubuntu-24.04` | `docker compose --profile sqlserver ps` |

## Menjalankan

Dari folder `solusi/latihan-4/` (pastikan SQL Server dari `infra/` sudah aktif):

```powershell
# Ganti placeholder password dengan MSSQL_SA_PASSWORD di ../../../../../infra/.env.example
$env:ConnectionStrings__Latihan4 = "Server=localhost,1433;Database=BelajarModul24_L4_Dev;User Id=sa;Password=ganti-dengan-password-dev-anda;TrustServerCertificate=True"
dotnet run --project .\Latihan4.Api --urls http://localhost:5244
```

Profil di `Properties/launchSettings.json` menyetel environment `Development`, sehingga aplikasi membuat database dan data demo (kursi, rangka, kayu, sekrup) saat startup. Dari terminal lain:

```powershell
Invoke-RestMethod "http://localhost:5244/api/v1/items/kursi/material-requirements?quantity=10"
```

Perintah itu mengembalikan `KAYU` sebanyak `5.5` dan `SEKRUP` sebanyak `200`. Hentikan aplikasi dengan `Ctrl+C`, lalu hapus database demo bila tidak dipakai lagi (`DROP DATABASE BelajarModul24_L4_Dev`).

## Menguji

Dari folder `solusi/latihan-4/`:

```powershell
dotnet test .\Latihan4.Tests
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:    16, Skipped:     0, Total:    16
```

## Struktur

```text
latihan-4/
├── Latihan4.Api/     # Program.cs, BomExplosion.cs (recursive CTE), Latihan4DbContext.cs, DemoData.cs
└── Latihan4.Tests/   # BomExplosionApiTests.cs
```

## Kenapa solusinya begini

- Seluruh pohon BOM diurai dalam satu command SQL. Test menegaskan total dua command per request (satu mencari item, satu mengurai), berapa pun kedalamannya.
- Siklus dikenali lewat kolom `Path` yang menyimpan jalur item dari induk. Baris yang komponennya sudah ada di jalurnya ditandai `IsCycle` dan tidak diperluas, sehingga rekursi berhenti. Hasilnya `422`, bukan loop tanpa akhir atau `OPTION (MAXRECURSION)` yang melempar error.
- Kedalaman dibatasi 20 tingkat. Rantai 22 item (20 tingkat dari `DALAM-1`) masih diterima, sedangkan `DALAM-0` (21 tingkat) ditolak dengan `422`.
- Kuantitas dihitung dalam `decimal(28,8)` di setiap tingkat dan dibulatkan sekali di akhir. Tipe kolom pada bagian anchor dan bagian rekursif harus sama persis, jika tidak SQL Server menolak CTE.
- Limpahan angka (error 8115) diterjemahkan menjadi `422`, bukan `500`.
- Material yang muncul dari beberapa jalur (sekrup pada kursi dan pada rangka) dijumlahkan; hanya daun, yaitu item tanpa BOM, yang dilaporkan.
- `quantity` diterima sebagai string dan divalidasi manual, sehingga nilai non-angka, nol, negatif, lebih dari empat desimal, dan terlalu besar sama-sama menghasilkan `400`.

## Versi dependency

| Package | Versi |
|---|---|
| `Microsoft.EntityFrameworkCore.SqlServer` | 10.0.15 |
| `Microsoft.AspNetCore.Mvc.Testing` | 10.0.15 |
| `Microsoft.NET.Test.Sdk` | 18.12.1 |
| `xunit` | 2.9.3 |
| `xunit.runner.visualstudio` | 3.1.5 |
