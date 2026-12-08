# Solusi Latihan 1 · Endpoint Master Gudang

## Kenapa solusi ini didesain demikian

1. Memakai `TypedResults` (`Results.Ok`, `Results.NotFound`) pada Minimal APIs sehingga kode status HTTP jelas dan aman untuk OpenAPI di modul berikutnya.
2. Menyimpan daftar gudang sebagai `record WarehouseDto` immutable dengan pencarian case-insensitive (`OrdinalIgnoreCase`) agar pemanggilan `jpr-bb` tetap konsisten.
3. Mengekspos `public partial class Program;` supaya integration test `WebApplicationFactory<Program>` mengetes pipeline HTTP nyata tanpa menyalakan port jaringan eksternal.

## Cara menguji

```powershell
dotnet test .\Latihan1.Tests\Latihan1.Tests.csproj -c Release
```
