# Solusi · Latihan 1 · Anotasi Primitif & Template Literal (TypeScript)

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node .\kartu-layanan.ts
node --test ".\*.test.ts"
```

## Kenapa solusinya begini

- **Seluruh harga disimpan sebagai integer minor unit `tarifSen`** agar tidak pernah terpapar pembulatan floating-point ketika nantinya dikalikan dengan diskon atau PPN.
- **`import.meta.main`** menjaga file tetap dapat dijalankan langsung sekaligus di-import bersih oleh suite test tanpa efek samping logging ganda.
