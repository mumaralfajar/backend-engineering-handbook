# Solusi · Latihan 4 · Penjadwal Sesi Studio `switch` Exhaustive & Bounded `while` (TypeScript)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node .\src\penjadwal-kapasitas.ts FOTO_PRODUK 5 2
node --test "test/*.test.ts"
```

## Kenapa solusinya begini

- **Guard clause di awal fungsi** menolak jam negatif, non-integer, dan kapasitas nol sebelum memasuki loop.
- **Batas atas `maksSesi = 12` di dalam loop `while`** mencegah loop tak terbatas apabila input durasi tinggi dikombinasikan dengan kapasitas sesi sangat kecil.
