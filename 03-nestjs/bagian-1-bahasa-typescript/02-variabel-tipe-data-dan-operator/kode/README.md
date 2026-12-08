# Kode · Modul 02 · Variabel, tipe data & operator (TypeScript)

Folder ini berisi project TypeScript 7.0.2 + Node.js 26 untuk mempraktikkan `const`/`let`, anotasi primitif & `bigint`, `unknown` vs `any` vs `never`, operator `===`, `?.`, `??`, template literal, serta CLI input `process.argv` dan `node:readline/promises`.

## Struktur berkas

- `src/tipe-dan-operator.ts` — tipe `LayananSalon`, helper `unknown` narrowing, `??` untuk diskon `0%`, integer minor unit sen & `bigint`, konversi waktu UTC ke WIB.
- `src/cli-kalkulator.ts` — program CLI dengan dukungan `process.argv` dan input interaktif `node:readline/promises`.
- `test/tipe-dan-operator.test.ts` — unit test berbasis `node:test` dan `node:assert/strict`.
- `uji.ps1` — menjalankan `pnpm install`, `tsc --noEmit`, `tsc -p tsconfig.build.json`, eksekusi native type stripping, test, dan seluruh solusi.

## Menjalankan di terminal

```powershell
pnpm install
pnpm run typecheck
pnpm test
node .\src\cli-kalkulator.ts "Potong & Blow" 120000 0
```

Menjalankan pemeriksaan lengkap seluruh folder `kode/` dan `solusi/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
