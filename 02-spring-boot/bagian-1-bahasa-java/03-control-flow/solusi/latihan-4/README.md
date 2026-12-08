# Solusi · Latihan 4 · Mesin Validasi Transfer `switch` `yield` & `do-while` PIN (Java)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -d $env:TEMP\java-m3-l4 .\src\com\example\belajar\controlflow\latihan4\MesinValidasiTransfer.java
java -cp $env:TEMP\java-m3-l4 com.example.belajar.controlflow.latihan4.MesinValidasiTransfer BI_FAST 1500000 "111111,246810"
```

## Kenapa solusinya begini

- **Blok `case "RTGS" -> { ... yield ... }`** memvalidasi aturan minimum nominal Rp 100 juta khusus kanal RTGS langsung sebelum menentukan biaya.
- **Loop `do-while` berbatas 3 percobaan** memastikan verifikasi PIN dijalankan minimal sekali dan memblokir transaksi setelah gagal 3 kali (`exit code 2`).
