# Solusi Latihan 2 · Keyed Services untuk Tarif Pengiriman `decimal`

## Kenapa solusi ini didesain demikian

1. Dua implementasi `IFreightCalculator` didaftarkan pada container DI yang sama menggunakan kunci eksplisit `"reguler"` dan `"ekspres"` via `AddKeyedSingleton`.
2. Endpoint Minimal APIs langsung menyuntikkan varian yang tepat memakai `[FromKeyedServices("reguler")]` dan `[FromKeyedServices("ekspres")]` tanpa perlu mencampur switch-case di kode bisnis atau menyuntikkan `IServiceProvider`.
3. Perhitungan ongkir memakai tipe `decimal` dengan pembulatan `MidpointRounding.AwayFromZero` ke rupiah penuh.

## Cara menguji

```powershell
dotnet test .\Latihan2.Tests\Latihan2.Tests.csproj -c Release
```
