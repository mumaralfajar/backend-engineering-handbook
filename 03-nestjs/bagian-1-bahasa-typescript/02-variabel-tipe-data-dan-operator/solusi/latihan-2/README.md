# Solusi · Latihan 2 · Validasi `unknown` & `never` Exhaustiveness (TypeScript)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
node --test "test/*.test.ts"
```

## Kenapa solusinya begini

- **Parameter bertipe `unknown`** mencegah pemanggil melewatkan operasi matematika sebelum tipe diverifikasi dengan `typeof` dan `Number.isSafeInteger`.
- **Helper `never`** memastikan compiler memberi error kompilasi jika suatu hari kita menambah nilai baru pada `SatuanWaktu` tanpa menanganinya.
