# Solusi · Latihan 2 · CLI kalkulator diskon (minor unit + `tsc --noEmit`)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

Node.js 26 LTS (`node --version` → `v26.x`) dan `pnpm install` bila ingin menjalankan `pnpm run typecheck`.

## Menjalankan dan menguji

```powershell
node .\src\hitung-diskon.ts 150000 15
node --test ".\test\*.test.ts"
```

## Kenapa solusinya begini

- **Guard `import.meta.url === pathToFileURL(process.argv[1]).href`** membuat modul ini aman diimpor oleh unit test tanpa ikut mengeksekusi parsing argumen CLI.
- **Semua kalkulasi diskon memakai `Math.trunc` pada unit sen integer** dan menolak input pecahan atau persentase di luar `0..100` dengan exit code `1`.

## Versi dependency

| Package | Versi |
|---|---|
| `@types/node` (dev) | `26.6.11` |
| `typescript` (dev) | `7.0.2` |
