# Solusi Latihan 4 · Koeksistensi Controller dan Minimal APIs

## Kenapa solusi ini didesain demikian

1. `AddControllers()` dan `MapControllers()` dapat hidup berdampingan bersama endpoint Minimal APIs seperti `MapGet("/health", ...)` di satu proses `WebApplication`.
2. Pola ini sering dipakai ketika endpoint infrastruktur ringan tetap memakai Minimal APIs sementara endpoint bisnis kompleks tetap menggunakan Controller tradisional (atau saat migrasi bertahap).
3. `ItemsController` memakai `[ApiController]` dan `[Route("api/v1/[controller]")]` sehingga nama controller otomatis terpetakan ke `/api/v1/items`.

## Cara menguji

```powershell
dotnet test .\Latihan4.Tests\Latihan4.Tests.csproj -c Release
```
