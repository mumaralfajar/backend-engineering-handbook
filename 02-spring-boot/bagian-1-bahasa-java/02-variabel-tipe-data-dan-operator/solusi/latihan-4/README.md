# Solusi · Latihan 4 · Kalkulator Transfer BI-FAST `Scanner` (Java)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -d $env:TEMP\java-m2-l4 .\src\com\example\belajar\tipe\latihan4\KalkulatorTransferScanner.java
java -cp $env:TEMP\java-m2-l4 com.example.belajar.tipe.latihan4.KalkulatorTransferScanner "Rina Kusuma" "1002-0088-09" 1500000 false
```

Atau memakai `stdin` interaktif (`Scanner`):

```powershell
@"
Rina Kusuma
1002-0088-09
1500000
false
"@ | java -cp $env:TEMP\java-m2-l4 com.example.belajar.tipe.latihan4.KalkulatorTransferScanner
```

## Kenapa solusinya begini

- **Semua pembacaan memakai `scanner.nextLine()` lalu parsing eksplisit** (`new BigDecimal(String)`, `Boolean.parseBoolean`) sehingga bebas dari bug sisa newline yang sering terjadi jika mencampur `nextBigDecimal()` dan `nextLine()`.
- **`BATAS_MINIMAL_TRANSFER` dicek dengan `compareTo`** sesuai standar `BigDecimal`, lalu total didebit dibulatkan ke 2 angka di belakang koma memakai `RoundingMode.HALF_UP`.
