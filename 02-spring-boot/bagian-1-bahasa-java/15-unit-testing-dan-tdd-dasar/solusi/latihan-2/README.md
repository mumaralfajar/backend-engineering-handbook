# Solusi · Latihan 2 · JUnit Jupiter (`@Test`, `@ParameterizedTest`) dan Fluent AssertJ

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
- `pom.xml`
- `src/main/java/com/example/belajar/modul15/latihan2/ProsesValas.java`
- `src/test/java/com/example/belajar/modul15/latihan2/ProsesValasTest.java`
