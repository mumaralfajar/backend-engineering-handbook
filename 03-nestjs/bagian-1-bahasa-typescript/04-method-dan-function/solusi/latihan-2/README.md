# Solusi · Latihan 2 · Function Overload Signature (TypeScript)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
node --test "test/*.test.ts"
```

## Kenapa solusinya begini

- **Dua overload signature** di atas implementasi memampukan pemanggil memperoleh tipe pengembalian sempit (`string` atau `number`) tanpa union manual atau type casting `as`.
- Seluruh overload signature **100% terhapus saat type stripping** oleh Node.js 26.
