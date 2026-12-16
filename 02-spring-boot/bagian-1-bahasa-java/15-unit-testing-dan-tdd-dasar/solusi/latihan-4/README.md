# Solusi · Latihan 4 · Test Double, `java.time.Clock`, dan Mockito di JDK 25

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
mvn test
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 4 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `pom.xml`
- `src/main/java/com/example/belajar/modul15/latihan4/PoinLoyalitas.java`
- `src/test/java/com/example/belajar/modul15/latihan4/PoinLoyalitasTest.java`
