# Solusi · Latihan 4 · Simulator CLI Result transfer dengan exit code 2

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 4 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `src/com/example/belajar/error/latihan4/TransferResultCli.java`
