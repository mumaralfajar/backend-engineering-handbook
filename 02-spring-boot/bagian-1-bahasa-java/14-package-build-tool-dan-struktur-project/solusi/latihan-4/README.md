# Solusi · Latihan 4 · JAR, Classpath, dan Pengantar Java Platform Module System (JPMS)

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
- `src/com/example/belajar/modul14/latihan4/CekPomDanStrukturCli.java`
