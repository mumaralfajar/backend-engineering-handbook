# Solusi · Latihan 3 · `break` Berlabel pada Matriks Kliring 2D (Java)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -d $env:TEMP\java-m3-l3 .\src\com\example\belajar\controlflow\latihan3\CariDuplikatBatch.java
java -cp $env:TEMP\java-m3-l3 com.example.belajar.controlflow.latihan3.CariDuplikatBatch TRX-DUP-09
```

## Kenapa solusinya begini

- **`break scanBatch;`** menghentikan kedua tingkat loop sekaligus tepat pada kemunculan pertama (`batch=1,indeks=1`), tanpa membuang CPU menelusuri baris ke-3.
- **Guard clause di awal method** menghindari `NullPointerException` jika matriks atau target kosong.
