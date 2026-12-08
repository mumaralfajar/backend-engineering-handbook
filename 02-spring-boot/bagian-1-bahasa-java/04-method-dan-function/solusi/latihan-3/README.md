# Solusi · Latihan 3 · `static` Method vs Instance Method (Java)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -encoding UTF-8 -d $env:TEMP\java-m4-l3 .\src\com\example\belajar\method\latihan3\RekeningStaticVsInstance.java
java -cp $env:TEMP\java-m4-l3 com.example.belajar.method.latihan3.RekeningStaticVsInstance
```

## Kenapa solusinya begini

- **`hitungBiayaAdmin` dibuat `static`** karena aturan tarif per kanal tidak membutuhkan state saldo dari rekening tertentu.
- **`tarik` adalah method instance** yang memperbarui `this.saldo` tiap objek `rekA` dan `rekB` secara terpisah.
