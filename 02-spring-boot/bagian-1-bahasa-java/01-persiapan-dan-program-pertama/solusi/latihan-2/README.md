# Solusi · Latihan 2 · Kalkulator bunga harian CLI (`javac` + `java`)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

JDK 25 LTS (`javac --version` dan `java --version` menunjukkan 25.x).

## Menjalankan dan menguji

```powershell
mkdir out
javac -d .\out .\src\com\example\belajar\persiapan\KalkulatorBungaHarian.java
java -cp .\out com.example.belajar.persiapan.KalkulatorBungaHarian 10000000 3.65
```

## Kenapa solusinya begini

- **Package `com.example.belajar.persiapan`** dan flag `-d .\out` mencerminkan pemisahan bersih antara file sumber (`.java`) dan hasil bytecode (`.class`), agar file hasil compile tidak mengotori folder kode sumber.
- **Validasi argumen + `RoundingMode.HALF_UP`** mencegah pembagian pecahan desimal berulang (`ArithmeticException: Non-terminating decimal expansion` pada `BigDecimal.divide` tanpa skala) serta mengembalikan exit code `1` pada input cacat.

## Versi dependency

Memakai JDK 25 standar tanpa library tambahan.
