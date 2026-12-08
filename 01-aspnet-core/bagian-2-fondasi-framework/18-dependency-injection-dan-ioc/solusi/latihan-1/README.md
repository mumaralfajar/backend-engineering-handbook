# Solusi Latihan 1 · Extension Method `AddWarehouseServices` dengan `TryAddScoped`

## Kenapa solusi ini didesain demikian

1. Mengelompokkan registrasi fitur ke dalam extension method `AddWarehouseServices(this IServiceCollection)` menjaga `Program.cs` tetap bersih dari detail implementasi internal modul gudang.
2. Pemakaian `TryAddScoped<IWarehouseLocator, DefaultWarehouseLocator>()` (dari `Microsoft.Extensions.DependencyInjection.Extensions`) melindungi registrasi kustom: jika pemanggil lebih dulu mendaftarkan implementasi pengganti sebelum memanggil `AddWarehouseServices()`, container tetap menghormati override tersebut.

## Cara menguji

```powershell
dotnet test .\Latihan1.Tests\Latihan1.Tests.csproj -c Release
```
