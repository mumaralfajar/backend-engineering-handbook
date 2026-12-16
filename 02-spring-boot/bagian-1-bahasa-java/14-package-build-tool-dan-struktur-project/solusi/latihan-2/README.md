# Solusi · Latihan 2 · Maven Lifecycle, Plugin, Multi-Module, dan Maven Wrapper

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
mvn test
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 2 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `inti/pom.xml`
- `inti/src/main/java/com/example/belajar/modul14/latihan2/inti/KursBank.java`
- `layanan/pom.xml`
- `layanan/src/main/java/com/example/belajar/modul14/latihan2/layanan/LayananKursCli.java`
- `pom.xml`
