# Solusi · Latihan 1 · Thread, `.NET ThreadPool`, dan Perbedaan I/O-Bound vs CPU-Bound

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
dotnet run .\WhenAllDanCancel.cs
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 1 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `WhenAllDanCancel.cs`
