# Kode · Modul 22 · Latihan 3 · HTTP logging deny-by-default

Solusi untuk [Latihan 3 di materi modul](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.404 | `dotnet --version` |

## Menjalankan

Dari folder `solusi/latihan-3/`:

```powershell
dotnet run --project .\Latihan3.Api --urls http://localhost:5222
```

Log HTTP muncul di konsol karena `appsettings.json` menaikkan level kategori `Microsoft.AspNetCore.HttpLogging.HttpLoggingMiddleware` ke `Information`.

## Menguji

```powershell
dotnet test .\Latihan3.Tests
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     5, Skipped:     0, Total:     5
```

## Struktur

```text
latihan-3/
├── Latihan3.Api/
└── Latihan3.Tests/
```

## Kenapa solusinya begini

- Pengaturan global hanya memuat method, path, status, dan durasi. Endpoint baru otomatis aman karena tidak ada yang perlu diingat untuk dimatikan.
- Body diaktifkan per endpoint dengan `WithHttpLogging`, disertai batas 512 byte agar payload besar tidak memenuhi penyimpanan log.
- **Peringatan:** body logging mencatat apa pun yang dikirim client, bukan record `StockCount` hasil binding. Field tak dikenal diabaikan oleh binding, tetapi tetap tertulis di log, termasuk nomor telepon atau password yang salah kirim. Test `StockCount_FieldTambahanDariClientIkutTercatat` membuktikannya. Batas ukuran hanya membatasi panjang, bukan isi.
- Untuk production, pilihan yang lebih aman adalah mencatat field hasil binding (`ItemCode`, `Quantity`) lewat `ILogger` dan membiarkan body mati. Body logging di sini dipakai karena latihannya memang tentang konfigurasi `HttpLogging` per endpoint.
- Interceptor membuang log health check yang volumenya tinggi dan nilainya rendah.
- Pendekatan sebaliknya (catat semua lalu lakukan redaction pada field sensitif) gagal diam-diam saat ada field baru yang belum masuk daftar redaction.
- Path tetap dicatat apa adanya. Jangan menaruh data pribadi di segmen URL.

## Versi dependency

| Package | Versi |
|---|---|
| Microsoft.AspNetCore.Mvc.Testing | 10.0.15 |
| Microsoft.NET.Test.Sdk | 18.12.1 |
| xunit | 2.9.3 |
| xunit.runner.visualstudio | 3.1.5 |
