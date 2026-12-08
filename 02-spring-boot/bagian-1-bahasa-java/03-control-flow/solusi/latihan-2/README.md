# Solusi · Latihan 2 · Enhanced `for`, `continue`, dan `break` (Java)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -d $env:TEMP\java-m3-l2 .\src\com\example\belajar\controlflow\latihan2\ProsesMutasiHarian.java
java -cp $env:TEMP\java-m3-l2 com.example.belajar.controlflow.latihan2.ProsesMutasiHarian
```

## Kenapa solusinya begini

- **Enhanced `for (Mutasi item : antrean)`** memudahkan pembacaan iterasi list terurut sambil memanfaatkan `continue` untuk transaksi batal dan `break` saat pagu harian habis.
