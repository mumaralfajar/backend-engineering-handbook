# Solusi · Latihan 4 · Kalkulator BOM Rekursif dengan Max-Depth Guard (C#)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\KalkulatorBomRekursif.csproj
dotnet run --project .\KalkulatorBomRekursif.csproj -- 1
```

## Kenapa solusinya begini

- **Base case daun pohon BOM** terjadi secara otomatis ketika `node.Anak` kosong (`params SimpulBom[]` kosong).
- **Guard `kedalaman > maksKedalaman`** menggagalkan struktur BOM siklik atau terlalu dalam dengan `InvalidOperationException` terkelola (`exit code 2`) jauh sebelum memicu `StackOverflowException` yang tidak dapat ditangani oleh runtime .NET.
