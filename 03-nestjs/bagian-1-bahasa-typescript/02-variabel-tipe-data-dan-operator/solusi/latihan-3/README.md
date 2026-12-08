# Solusi · Latihan 3 · Optional Chaining (`?.`) & Nullish Coalescing (`??`) (TypeScript)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
node --test "test/*.test.ts"
```

## Kenapa solusinya begini

- **`??` hanya mengganti `null` atau `undefined`**, bukan falsy lain seperti `0` atau string kosong `""`. Dalam skenario booking tanpa DP (`dpPersen: 0`), operator `||` akan diam-diam memaksa DP menjadi `30%` dan merusak kesepakatan promo.
- **`??=`** menjaga penulisan inisialisasi default variabel opsional tetap singkat dan bebas cabang berulang.
