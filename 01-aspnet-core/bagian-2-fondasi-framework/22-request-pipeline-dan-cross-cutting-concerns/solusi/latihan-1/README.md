# Kode · Modul 22 · Latihan 1 · Mode pemeliharaan dan header nosniff

Solusi untuk [Latihan 1 di materi modul](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.404 | `dotnet --version` |

## Menjalankan

Dari folder `solusi/latihan-1/`:

```powershell
dotnet run --project .\Latihan1.Api --urls http://localhost:5222
```

Aktifkan mode pemeliharaan dengan environment variable `$env:Maintenance__Enabled = "true"` sebelum menjalankan, lalu panggil `/api/v1/work-orders` dan `/health`.

## Menguji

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
├── Latihan1.Api/
└── Latihan1.Tests/
```

## Kenapa solusinya begini

- `NoSniffMiddleware` didaftarkan lebih dulu sehingga membungkus `MaintenanceMiddleware`. Response 503 yang dibuat di dalam tetap melewati `OnStarting` milik middleware luar. Kalau urutannya dibalik, response pemeliharaan keluar tanpa header itu.
- `/health` dikecualikan. Load balancer atau orchestrator yang menerima 503 dari health check dapat mencabut instance atau me-restart-nya, padahal aplikasi sehat.
- Nilai konfigurasi dibaca di setiap request, bukan disimpan di constructor, sehingga perubahan pada sumber konfigurasi yang mendukung reload ikut terbaca.
- `IProblemDetailsService` menjaga bentuk error tetap sama dengan bagian lain API.
- Kelemahannya: konfigurasi per instance tidak mengaktifkan mode ini serentak di semua instance. Untuk itu dibutuhkan feature flag terpusat.

## Versi dependency

| Package | Versi |
|---|---|
| Microsoft.AspNetCore.Mvc.Testing | 10.0.15 |
| Microsoft.NET.Test.Sdk | 18.12.1 |
| xunit | 2.9.3 |
| xunit.runner.visualstudio | 3.1.5 |
