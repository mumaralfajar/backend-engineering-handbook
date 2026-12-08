# Solusi · Latihan 2 · Modifier Parameter `ref`, `out`, dan `in` (C#)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\DemoRefOutIn.csproj
dotnet run --project .\DemoRefOutIn.csproj -- 75
```

## Kenapa solusinya begini

- **`in DimensiPeti`** mencegah penyalinan struct di setiap panggilan sambil memblokir modifikasi di dalam method secara statis.
- **`ref int stokSaatIni`** memperbarui variabel penampung milik pemanggil langsung tanpa mengembalikan objek baru.
- **`out decimal nominalDiskon`** mengikuti kontrak `Try...` .NET agar hasil boolean dan angka kelayakan bisa diterima sekaligus.
