# Solusi Latihan 3 · `StampedeCoalescer`

Menggabungkan 10 panggilan konkuren ke key yang sama memakai `ConcurrentDictionary<string, Task<string>>` sehingga loader hanya berjalan satu kali.

```powershell
dotnet run .\StampedeCoalescer.cs
```
