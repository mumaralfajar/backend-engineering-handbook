# Solusi · Latihan 3 · Value Type, Reference Type & Null Operators (C#)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\DemoReferensiDanNull.csproj
dotnet run --project .\DemoReferensiDanNull.csproj -- "Gudang Surabaya" "Packing kayu ekstra"
```

## Kenapa solusinya begini

- **Perbandingan `struct` vs `class`** membuktikan bahwa mengubah `dimensiSalinan` tidak memengaruhi `dimensiAsli`, sedangkan mengubah `aliasLabel.GudangAsal` ikut mengubah `labelUtama.GudangAsal` karena keduanya menunjuk instance yang sama di heap.
- **Kombinasi `??=`, `??`, dan `?.`** memberikan fallback nilai default tanpa risiko `NullReferenceException`.
