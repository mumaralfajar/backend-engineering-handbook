# Solusi · Latihan 1 · Kartu Harga File-Based (C#)

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run .\KartuHarga.cs
```

## Kenapa solusinya begini

- **`const decimal MarginMinimum`** mengunci aturan persentase margin sejak waktu kompilasi agar tidak berubah di tengah perhitungan.
- **Tipe `decimal` dengan akhiran `m`** dipakai untuk `hargaModal` dan `hargaJualMinimum` supaya persentase 15% tidak memunculkan selisih floating-point biner seperti pada `double`.
- **`double` tetap tepat** untuk `beratRataKg` karena ukuran fisik tidak menuntut aritmetika desimal eksak berbasis mata uang.
