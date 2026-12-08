# Solusi · Latihan 4 · Perencana Batch Pengiriman `switch` Expression & Bounded `while` (C#)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\SimulasiPengirimanBatch.csproj -- JAWA 120 50
```

Atau dengan `stdin`:

```powershell
@"
SUMATERA
80
50
"@ | dotnet run --project .\SimulasiPengirimanBatch.csproj
```

## Kenapa solusinya begini

- **Guard clause di awal** mencegah data zona asing atau muatan negatif masuk ke dalam loop `while`.
- **Pembatas eksplisit `maksBatch = 20`** pada loop `while` menjamin sistem tidak pernah terjebak infinite loop jika kelak aturan kapasitas berubah.
