# Solusi · Latihan 3 · Guard Clause & Discriminated Union (TypeScript)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
node --test "test/*.test.ts"
```

## Kenapa solusinya begini

- **Empat guard clause sejajar** menghasilkan indentasi dangkal yang mudah dibaca, alih-alih nested `if/else` bertingkat empat.
- **Tipe kembalian discriminated union** memungkinkan pemanggil memeriksa `if (!hasil.diterima)` dan langsung memperoleh narrowing properti `hasil.alasan`.
