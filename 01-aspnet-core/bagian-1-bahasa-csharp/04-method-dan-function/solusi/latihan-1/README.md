# Solusi · Latihan 1 · Optional, Named Parameter & `params ReadOnlySpan` (C#)

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run .\HitungOngkirMethod.cs
```

## Kenapa solusinya begini

- **Named parameter (`jarakKm: 40, tarifDasar: 100_000m`)** membuat pemanggilan fleksibel pada urutan argumen sekaligus memperjelas arti setiap angka saat code review.
- **`params ReadOnlySpan<decimal>`** (fitur C# 13/14) menerima argumen variadik tanpa memaksa CLR mengalokasikan array sementara di heap seperti `params decimal[]`.
