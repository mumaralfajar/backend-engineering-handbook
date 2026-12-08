# Solusi · Latihan 1 · Eksekusi `.ts` langsung lewat Node.js 26

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Prasyarat

Node.js 26 LTS (`node --version` menunjukkan `v26.x`). Untuk type checking lokal memakai `tsc`, jalankan `pnpm install` lebih dulu.

## Menjalankan dan menguji

```powershell
node .\kartu-slot.ts
node --test ".\*.test.ts"
```

## Kenapa solusinya begini

- **Semua anotasi tipe (`export interface KartuSlot` dan `: string`) berada di bagian *erasable*** sehingga Node.js 26 langsung mengikis tipe saat memuat file tanpa compiler tambahan.
- **`hargaSen` memakai bilangan bulat sen** untuk mencegah kesalahan representasi floating-point pada nilai mata uang.

## Versi dependency

| Package | Versi |
|---|---|
| `@types/node` (dev) | `26.6.11` |
| `typescript` (dev) | `7.0.2` |
