# Kode · Modul 04 · Method & function (TypeScript)

Folder ini berisi project TypeScript 7.0.2 + Node.js 26 untuk mempraktikkan function declaration/expression/arrow, default/optional/rest parameter, overload signature erasable, closure, lexical scope, hoisting, perilaku `this`, dan rekursi berbatas aman.

## Struktur berkas

- `src/fungsi-booking.ts` — fungsi teruji lengkap pada domain **salon-melati-rekaan** & **studio-senja-rekaan**.
- `src/cli-paket.ts` — program CLI demonstrasi panggilan fungsi, closure, detached callback, dan paket bridal rekursif.
- `test/fungsi-booking.test.ts` — unit test berbasis `node:test`.
- `uji.ps1` — verifikasi `tsc --noEmit`, build `dist/`, eksekusi native type stripping, test, dan keempat solusi latihan.

## Menjalankan di terminal

```powershell
pnpm install
pnpm run typecheck
node .\src\cli-paket.ts
pnpm test
pwsh -NoProfile -File .\uji.ps1
```
