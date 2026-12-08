# Kode · Modul 03 · Control flow (Java)

Folder ini berisi contoh kode Java 25 terstruktur untuk mempraktikkan `if/else`, ternary, `switch` klasik vs `switch` expression (`->`, `yield`), `for`, enhanced `for`, `while`, `do-while`, `break` berlabel, `continue`, serta guard clause.

## Struktur berkas

- `src/com/example/belajar/controlflow/AlurTransaksi.java` — demonstrasi alur transaksi dan pencarian matriks 2D **Bank Rekaan Nusantara**.
- `uji.ps1` — kompilasi ke folder sementara (`%TEMP%`) dan pengujian otomatis seluruh `kode/` dan `solusi/`.

## Menjalankan di terminal

```powershell
javac -encoding UTF-8 -d $env:TEMP\java-modul-03 .\src\com\example\belajar\controlflow\AlurTransaksi.java
java -cp $env:TEMP\java-modul-03 com.example.belajar.controlflow.AlurTransaksi
pwsh -NoProfile -File .\uji.ps1
```
