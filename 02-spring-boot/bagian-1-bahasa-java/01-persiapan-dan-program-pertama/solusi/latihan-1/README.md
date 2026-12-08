# Solusi · Latihan 1 · Compact source file kartu nasabah

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Prasyarat

JDK 25 LTS (`java --version` menunjukkan 25.x).

## Menjalankan dan menguji

```powershell
java .\KartuNasabah.java
```

## Kenapa solusinya begini

- **Compact source file (`void main()` + `IO.println`)** sesuai JEP 512 di Java 25 menghilangkan `public class ...` dan `String[] args` ketika kita sekadar menulis program eksperimen atau skrip pendek satu file.
- **`BigDecimal`** tetap dipakai sejak baris awal agar kebiasaan menghindari `double` untuk saldo uang terbentuk dari hari pertama.

## Versi dependency

Memakai JDK 25 standar tanpa library tambahan.
