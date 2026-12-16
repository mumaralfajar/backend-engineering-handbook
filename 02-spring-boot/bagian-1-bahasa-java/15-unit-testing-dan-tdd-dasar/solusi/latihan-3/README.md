# Solusi · Latihan 3 · Pola Arrange-Act-Assert (`AAA`) pada Domain Finansial

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
mvn test
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 3 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `pom.xml`
- `src/main/java/com/example/belajar/modul15/latihan3/ValidatorLimitTransfer.java`
- `src/test/java/com/example/belajar/modul15/latihan3/ValidatorLimitTransferTest.java`
