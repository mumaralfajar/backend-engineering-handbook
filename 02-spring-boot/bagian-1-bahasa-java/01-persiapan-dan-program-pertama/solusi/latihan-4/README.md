# Solusi · Latihan 4 · Validasi pembukaan rekening & inspeksi bytecode

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Prasyarat

JDK 25 LTS (`javac`, `java`, `javap` versi 25.x).

## Menjalankan dan menguji

```powershell
mkdir out
javac -d .\out .\src\com\example\belajar\persiapan\ValidasiPembukaanRekening.java
java -cp .\out com.example.belajar.persiapan.ValidasiPembukaanRekening 3171000000000001 250000
javap -c -cp .\out com.example.belajar.persiapan.ValidasiPembukaanRekening
```

## Kenapa solusinya begini

- **Pemisahan exit code (`0`, `1`, `2`)** memisahkan pembukaan rekening yang lolos (`0`), gagal syarat minimum setoran awal (`2`), dan gagal validasi format argumen (`1`).
- **Pemeriksaan NIK 16 digit dengan contoh fiktif `3171000000000001`** memastikan data pribadi di skrip latihan selalu sintetis, bukan data nasabah nyata.

## Versi dependency

Memakai JDK 25 standar tanpa library tambahan.
