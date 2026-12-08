# Kode · Modul 04 · Method & function (Java)

Folder ini berisi contoh kode Java 25 pada package `com.example.belajar.method` untuk mempraktikkan return type, bukti pass-by-value pada primitif dan copy referensi objek, method overloading, varargs, `static` vs instance method, rekursi berbatas `maxDepth`, serta scope dan variable shadowing.

## Struktur berkas

- `src/com/example/belajar/method/LayananMethodBank.java` — contoh terpadu **Bank Rekaan Nusantara**.
- `uji.ps1` — kompilasi ke `%TEMP%` dan pengujian seluruh `kode/` serta `solusi/latihan-1..4/`.

## Menjalankan di terminal

```powershell
javac -encoding UTF-8 -d $env:TEMP\java-modul-04 .\src\com\example\belajar\method\LayananMethodBank.java
java -cp $env:TEMP\java-modul-04 com.example.belajar.method.LayananMethodBank
pwsh -NoProfile -File .\uji.ps1
```
