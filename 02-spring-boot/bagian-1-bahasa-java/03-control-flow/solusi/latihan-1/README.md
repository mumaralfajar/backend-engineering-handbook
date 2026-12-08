# Solusi · Latihan 1 · Tier Nasabah dengan `switch` Expression (Java)

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
java .\KategoriNasabah.java 75000000
java .\KategoriNasabah.java 120000000
```

## Kenapa solusinya begini

- **Switch expression (`->` dan `yield`)** langsung menghasilkan nilai `String` `tier` dengan pengecekan exhaustiveness oleh compiler tanpa risiko kelupaan `break;`.
- **Guard awal (`saldo < 0`)** keluar cepat dengan `System.exit(1)` sebelum masuk ke evaluasi tier.
