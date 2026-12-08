# Solusi · Latihan 2 · Pembuktian Pass-by-Value di Java

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -encoding UTF-8 -d $env:TEMP\java-m4-l2 .\src\com\example\belajar\method\latihan2\BuktiPassByValue.java
java -cp $env:TEMP\java-m4-l2 com.example.belajar.method.latihan2.BuktiPassByValue
```

## Kenapa solusinya begini

- **Java 100% pass-by-value:** baik nilai `int` maupun nilai alamat objek referensi disalin ke parameter method.
- **Re-assignment parameter referensi hanya mengarahkan salinan variabel lokal**, sedangkan mutasi field `referensi.saldo` menyentuh objek heap yang sama dengan milik pemanggil.
