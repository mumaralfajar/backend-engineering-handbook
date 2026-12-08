# Solusi · Latihan 1 · Method Overloading & Varargs (Java)

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
java .\OverloadBunga.java
```

## Kenapa solusinya begini

- **Method `hitungBunga` 2 parameter mendelegasikan perhitungan ke versi 3 parameter** sehingga rumus bunga tidak pernah terduplikasi.
- **Parameter varargs `BigDecimal...`** menerima nol atau banyak argumen nominal setoran langsung secara berurutan tanpa harus membungkusnya manual menjadi array.
