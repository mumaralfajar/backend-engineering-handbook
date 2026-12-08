# Solusi · Latihan 3 · Multi-file ber-package dengan waktu UTC → WIB

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Prasyarat

JDK 25 LTS (`javac` dan `java` versi 25.x).

## Menjalankan dan menguji

```powershell
mkdir out
javac -d .\out .\src\com\example\belajar\persiapan\Mutasi.java .\src\com\example\belajar\persiapan\RekapMutasi.java
java -cp .\out com.example.belajar.persiapan.RekapMutasi
```

## Kenapa solusinya begini

- **`Mutasi` dibuat sebagai `record`** di file tersendiri agar pemodelan data transaksi terpisah dari logika agregasi dan tampilan di `RekapMutasi`.
- **Timestamp disimpan sebagai `Instant` (UTC)** dan baru diubah ke `ZoneId.of("Asia/Jakarta")` ketika dicetak, mengikuti aturan zona waktu standar backend.

## Versi dependency

Memakai JDK 25 standar tanpa library tambahan.
