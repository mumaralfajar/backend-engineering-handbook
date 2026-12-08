# Solusi · Latihan 3 · Closure & Perilaku `this` pada Function vs Arrow Function (TypeScript)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
node --test "test/*.test.ts"
```

## Kenapa solusinya begini

- **Closure di `buatKalkulatorDiskon`** menyimpan variabel `urutan` tertutup di lexical scope sehingga dua tenant berbeda tidak pernah bentrok nomor urutnya.
- **Melepas `renderMethodBiasa` tanpa `.bind()`** membuat `this` bernilai `undefined` di strict mode ESM sehingga memicu `TypeError`, berbeda dengan `renderArrow` yang selalu mempertahankan scope leksikalnya.
