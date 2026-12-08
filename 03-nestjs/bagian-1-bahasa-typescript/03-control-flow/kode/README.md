# Kode · Modul 03 · Control flow (TypeScript)

Folder ini berisi project TypeScript 7.0.2 + Node.js 26 untuk mempraktikkan `if/else`, ternary, `switch` exhaustive dengan `never`, jebakan truthy/falsy pada angka `0`, `for`/`for...of`/`for...in`, `while`/`do-while`, `break`/`continue`, serta guard clause.

## Struktur berkas

- `src/aturan-booking.ts` — fungsi validasi guard clause, kalkulasi tarif `switch` exhaustive, pengatur antrean `for...of`, retry `do-while`, dan `for...in` metadata.
- `src/cli-jadwal.ts` — program CLI untuk penjadwalan shift **studio-senja-rekaan**.
- `test/aturan-booking.test.ts` — unit test berbasis `node:test`.
- `uji.ps1` — verifikasi type checking, build `dist/`, native type stripping, unit test, dan keempat solusi latihan.

## Menjalankan di terminal

```powershell
pnpm install
pnpm run typecheck
node .\src\cli-jadwal.ts QRIS
pnpm test
pwsh -NoProfile -File .\uji.ps1
```
