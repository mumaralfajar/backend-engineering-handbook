# Solusi Latihan 2 · `AsyncBackpressureRunner`

Membatasi konkurensi 100 operasi async menggunakan `SemaphoreSlim(16)` tanpa `.Result` atau `.Wait()`.

```powershell
dotnet run .\AsyncBackpressureRunner.cs
```
