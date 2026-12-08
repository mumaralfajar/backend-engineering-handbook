# Solusi Latihan 4 · Refaktor Service Locator Menjadi Constructor Injection

## Kenapa solusi ini didesain demikian

1. Pada pola keliru Service Locator, class menerima `IServiceProvider` lalu memanggil `GetRequiredService<T>()` secara tersembunyi di tengah method sehingga pembacanya dan unit test tidak tahu apa dependency yang dibutuhkan.
2. Setelah direfaktor menjadi constructor injection eksplisit `ApprovalService(IPolicyThreshold, TimeProvider)`, unit test bisa menguji logika approval memakai fake threshold tanpa menyalakan DI container sama sekali, sementara runtime membaca batas nominal dari `IConfiguration` melalui factory registration.

## Cara menguji

```powershell
dotnet test .\Latihan4.Tests\Latihan4.Tests.csproj -c Release
```
