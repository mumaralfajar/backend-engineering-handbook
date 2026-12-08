# Solusi Latihan 3 · Mengatasi Captive Dependency dengan `IServiceScopeFactory`

## Kenapa solusi ini didesain demikian

1. `StockAuditMonitor` berumur `Singleton` tidak boleh langsung menerima `AuditBatchToken` (`Scoped`) di constructor karena memicu error validasi scope dan membuat state batch terperangkap sepanjang umur aplikasi.
2. Dengan menerima `IServiceScopeFactory` (bawaan framework berumur singleton) lalu membuka scope sementara `using var scope = scopeFactory.CreateScope();` setiap kali menjalankan tugas, setiap iterasi mendapat instans `AuditBatchToken` baru yang langsung di-dispose begitu `using` berakhir.

## Cara menguji

```powershell
dotnet test .\Latihan3.Tests\Latihan3.Tests.csproj -c Release
```
