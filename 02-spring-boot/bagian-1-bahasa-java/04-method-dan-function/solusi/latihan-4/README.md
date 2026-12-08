# Solusi · Latihan 4 · Agregasi Cadangan Kas Cabang Rekursif (Java)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -encoding UTF-8 -d $env:TEMP\java-m4-l4 .\src\com\example\belajar\method\latihan4\HierarkiCabangRekursif.java
java -cp $env:TEMP\java-m4-l4 com.example.belajar.method.latihan4.HierarkiCabangRekursif
java -cp $env:TEMP\java-m4-l4 com.example.belajar.method.latihan4.HierarkiCabangRekursif 1
```

## Kenapa solusinya begini

- **Base case** muncul alami saat array `subUnit()` kosong pada level KCP daun.
- **Guard `kedalaman > maksKedalaman`** mencegah loop tak berujung atau `StackOverflowError` ketika struktur cabang melewati batas aman kedalaman (`exit code 2`).
