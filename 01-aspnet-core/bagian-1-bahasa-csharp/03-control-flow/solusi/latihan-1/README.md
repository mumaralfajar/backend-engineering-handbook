# Solusi · Latihan 1 · Klasifikasi Stok dengan `switch` Expression (C#)

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run .\KlasifikasiStok.cs
dotnet run .\KlasifikasiStok.cs -- 12
```

## Kenapa solusinya begini

- **Relational pattern pada `switch` expression (`>= 1 and <= 5`)** menghilangkan kebutuhan rangkaian `if / else if` berulang dan dipastikan compiler mencakup seluruh kemungkinan (`_` discard).
- **Guard negatif di `if`** menyingkirkan angka invalid lebih awal dengan menulis ke `Console.Error` dan mengembalikan exit code `1`.
