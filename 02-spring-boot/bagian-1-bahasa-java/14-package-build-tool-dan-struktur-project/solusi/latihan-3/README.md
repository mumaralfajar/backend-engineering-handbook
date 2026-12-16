# Solusi · Latihan 3 · Gradle (Kotlin DSL) sebagai Pembanding

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 3 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `dompet.cli/com/example/belajar/dompet/cli/AppDompet.java`
- `dompet.cli/module-info.java`
- `dompet.inti/com/example/belajar/dompet/inti/DompetSaldo.java`
- `dompet.inti/module-info.java`
