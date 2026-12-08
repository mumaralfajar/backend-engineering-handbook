# Solusi · Latihan 2 · `for...of`, `continue`, dan `break` Bebas Jebakan Falsy (TypeScript)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
node --test "test/*.test.ts"
```

## Kenapa solusinya begini

- **`for...of`** membaca tiap elemen array bertipe penuh `PermintaanSlot`, bukan indeks string seperti `for...in`.
- **Pengecekan `!== undefined`** menjaga nilai `tambahanMenit: 0` agar tidak pernah diperlakukan salah sebagai falsy.
