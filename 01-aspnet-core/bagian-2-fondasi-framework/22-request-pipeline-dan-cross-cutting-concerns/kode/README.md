# Kode · Modul 22 · Request pipeline & cross-cutting concerns

Project contoh untuk [materi modul ini](../README.md): API ERP fiktif PT Jati Rekaan Furnitama dengan correlation ID, structured logging Serilog, request logging yang aman, endpoint filter, action filter, dan CORS.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.404 | `dotnet --version` |
| PowerShell | 7.x | `$PSVersionTable.PSVersion` |

Tidak ada service dari `infra/` yang dibutuhkan. Data disimpan di memori.

## Menjalankan

Dari folder `kode/`:

```powershell
dotnet run --project .\src\Belajar.PipelineApi --urls http://localhost:5222
```

Di terminal lain:

```powershell
$headers = @{ 'X-Demo-User' = 'budi.santoso'; 'X-Correlation-Id' = 'demo-modul22-001' }
Invoke-WebRequest http://localhost:5222/api/v1/purchase-requests -Method Post -Headers $headers `
    -ContentType 'application/json' -Body '{"supplierCode":"SUP-001","totalAmountIdr":12500000}'
```

Response berstatus `201` membawa header `X-Correlation-Id: demo-modul22-001`, dan konsol aplikasi menampilkan log JSON yang memuat `CorrelationId` yang sama. Hentikan aplikasi dengan `Ctrl+C`.

## Menguji

```powershell
dotnet test .\PipelineErp.slnx
pwsh -NoProfile -File .\uji.ps1
```

`uji.ps1` menjalankan 9 pemeriksaan: build, test, daftar package, smoke test pada port acak, empat solusi latihan, dan kecocokan komentar `File:`. Skrip menghapus `bin/` dan `obj/` setelah selesai.

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:    39, Skipped:     0, Total:    39
...
SEMUA LULUS (9/9 pemeriksaan Modul 22 ASP.NET Core).
```

## Struktur

```text
kode/
├── PipelineErp.slnx
├── uji.ps1
├── src/Belajar.PipelineApi/
│   ├── Program.cs            # urutan pipeline
│   ├── Observability/        # correlation ID, Serilog, request logging
│   ├── ErrorHandling/        # IExceptionHandler
│   ├── Filters/              # endpoint filter dan action filter
│   ├── Security/             # policy CORS
│   ├── Domain/               # purchase request, work order, audit trail
│   ├── Endpoints/            # Minimal API
│   └── Controllers/          # controller MVC
└── tests/Belajar.PipelineApi.Tests/
```

## Versi dependency

| Package | Versi |
|---|---|
| Serilog.AspNetCore | 10.0.0 (membawa Serilog 4.3.0) |
| Microsoft.AspNetCore.Mvc.Testing | 10.0.15 |
| Microsoft.NET.Test.Sdk | 18.12.1 |
| xunit | 2.9.3 |
| xunit.runner.visualstudio | 3.1.5 |

Serilog.AspNetCore 11.x sengaja tidak dipakai karena menarik package `Microsoft.Extensions.*` 11.0. `Microsoft.AspNetCore.Mvc.Testing` 10.0.16 sudah muncul di nuget.org, tetapi per 9 Desember 2026 sebagian dependency 10.0.16-nya belum tersedia sehingga restore gagal; karena itu dipakai 10.0.15.
