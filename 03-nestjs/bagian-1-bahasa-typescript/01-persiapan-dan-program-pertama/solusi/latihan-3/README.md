# Solusi · Latihan 3 · Multi-file ESM dengan `erasableSyntaxOnly`

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Prasyarat

Node.js 26 LTS dan `pnpm install` bila ingin menjalankan `pnpm run typecheck`.

## Menjalankan dan menguji

```powershell
node .\src\rekap-jadwal.ts salon-melati-rekaan
node --test ".\test\*.test.ts"
```

## Kenapa solusinya begini

- **Memakai `type StatusBooking = "..."` alih-alih `enum`** agar 100% kompatibel dengan flag `"erasableSyntaxOnly": true` dan dapat dijalankan langsung oleh type stripping Node.js 26.
- **Impor tipe eksplisit (`import type { JadwalBooking } from "./slot.ts"`)** mematuhi `"verbatimModuleSyntax": true`, sehingga import tipe murni dihapus total saat runtime.

## Versi dependency

| Package | Versi |
|---|---|
| `@types/node` (dev) | `26.6.11` |
| `typescript` (dev) | `7.0.2` |
