# Kode Contoh · Modul 18 · Dependency Injection & IoC (ASP.NET Core 10)

Project Web API `.NET 10` untuk domain **PT Jati Rekaan Furnitama** yang mempraktikkan lifetime `Singleton`/`Scoped`/`Transient`, scope validation, keyed services `[FromKeyedServices]`, factory registration, serta extension method `AddErpDiDemo()`.

## Prasyarat

- .NET 10 SDK (`10.0.404` atau lebih baru di seri `10.0.x`)
- PowerShell 7 (`pwsh`)

## Versi dependency (di-pin eksplisit)

- Target framework: `net10.0` (`Microsoft.AspNetCore.App` `10.0.15`)
- `Microsoft.AspNetCore.Mvc.Testing`: `10.0.15`
- `Microsoft.NET.Test.Sdk`: `18.11.0`
- `xunit`: `2.9.3`
- `xunit.runner.visualstudio`: `3.1.5`

## Cara menjalankan aplikasi

```powershell
Set-Location .\kode
dotnet run --project .\src\Belajar.DiApi\Belajar.DiApi.csproj
```

Lalu panggil endpoint contoh:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/lifetimes
Invoke-RestMethod http://localhost:5000/api/v1/notify/email
Invoke-RestMethod "http://localhost:5000/api/v1/pricing/quote?amount=1000000"
```

## Cara menjalankan seluruh test (kode + solusi latihan)

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan: seluruh pemeriksaan (`5/5 pemeriksaan Modul 18 ASP.NET Core`) berstatus `LULUS`.
