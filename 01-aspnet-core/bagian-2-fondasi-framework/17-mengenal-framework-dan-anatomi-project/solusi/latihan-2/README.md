# Solusi Latihan 2 · Diagnostic Middleware Sadar Environment

## Kenapa solusi ini didesain demikian

1. Header `X-Debug-Elapsed-Ms` hanya didaftarkan ketika `app.Environment.IsDevelopment()` bernilai benar dan ditulis lewat `context.Response.OnStarting` sebelum body respons mulai dikirim ke client.
2. Pada environment `Production`, `app.UseExceptionHandler("/error")` menyembunyikan detail internal exception supaya stack trace tidak pernah bocor keluar.
3. `TimeProvider.System.GetTimestamp()` dan `GetElapsedTime(...)` dipakai alih-alih `DateTime.UtcNow` agar pengukuran durasi selalu monotonic.

## Cara menguji

```powershell
dotnet test .\Latihan2.Tests\Latihan2.Tests.csproj -c Release
```
