# Solusi · Latihan 1 · Piramida Test dan Mengapa Isolasi Menentukan Kecepatan Tim

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
mvn test
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 1 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `pom.xml`
- `src/main/java/com/example/belajar/modul15/latihan1/TarifBiayaKliring.java`
- `src/test/java/com/example/belajar/modul15/latihan1/TarifBiayaKliringTest.java`
