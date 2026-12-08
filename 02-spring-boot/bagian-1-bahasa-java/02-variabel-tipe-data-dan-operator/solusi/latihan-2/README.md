# Solusi · Latihan 2 · Parsing & Proteksi Overflow (Java)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -d $env:TEMP\java-m2-l2 .\src\com\example\belajar\tipe\latihan2\KonversiSaldo.java
java -cp $env:TEMP\java-m2-l2 com.example.belajar.tipe.latihan2.KonversiSaldo 50000 10 15800.25
```

## Kenapa solusinya begini

- **`Integer.parseInt` dan `new BigDecimal(String)`** dibungkus dalam blok `try/catch NumberFormatException` supaya input bermasalah langsung keluar dengan exit code `1`.
- **`Math.multiplyExact`** memaksa program melempar `ArithmeticException` bila hasil kali melampaui rentang `int`, alih-alih wraparound diam-diam.
