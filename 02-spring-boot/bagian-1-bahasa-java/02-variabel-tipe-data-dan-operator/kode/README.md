# Kode · Modul 02 · Variabel, tipe data & operator (Java)

Folder ini berisi contoh kode Java 25 yang terstruktur dalam package `com.example.belajar.tipe` untuk mempraktikkan 8 tipe primitif, `final`, wrapper autoboxing, stack vs heap, `var`, `BigDecimal`, `Scanner`, `printf`, dan text block.

## Struktur berkas

- `src/com/example/belajar/tipe/TipeDanMemori.java` — demonstrasi 8 primitif, cache `Integer` `-128..127`, `final` referensi, `BigDecimal(String)` vs `BigDecimal(double)`, `Math.addExact`.
- `src/com/example/belajar/tipe/SimulasiSetoranScanner.java` — kalkulator bunga deposito memakai `Scanner` (pola aman `nextLine` + parsing), `BigDecimal`, `System.out.printf`, dan text block.
- `uji.ps1` — kompilasi ke folder sementara (`%TEMP%`) dan menjalankan pengujian seluruh `kode/` dan `solusi/`.

## Menjalankan di terminal

```powershell
javac -d $env:TEMP\java-modul-02 .\src\com\example\belajar\tipe\*.java
java -cp $env:TEMP\java-modul-02 com.example.belajar.tipe.TipeDanMemori
java -cp $env:TEMP\java-modul-02 com.example.belajar.tipe.SimulasiSetoranScanner "Budi Santoso" 10000000 30
```

Atau jalankan seluruh pemeriksaan otomatis:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
