# Solusi · Latihan 4 · Validasi booking + exit code & debug VS Code

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Prasyarat

Node.js 26 LTS dan `pnpm install` bila ingin menjalankan `pnpm run typecheck`.

## Menjalankan dan menguji

```powershell
node .\src\validasi-booking.ts salon-melati-rekaan 2026-12-08T09:00:00Z 50000
$LASTEXITCODE

node --test ".\test\*.test.ts"
```

Contoh konfigurasi `.vscode/launch.json` untuk memasang breakpoint langsung pada `src/validasi-booking.ts` di Node.js 26:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug Validasi Booking (Node 26 TS)",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/src/validasi-booking.ts",
      "args": ["salon-melati-rekaan", "2026-12-08T07:00:00Z", "50000"],
      "console": "integratedTerminal"
    }
  ]
}
```

## Kenapa solusinya begini

- **Pemisahan fungsi murni `validasiBookingBaru`** mempermudah pengujian otomatis berbagai skenario (`0`, `1`, `2`) tanpa perlu memanggil subprocess pada setiap unit test.
- **Validasi timestamp UTC berakhiran `Z`** mencegah kesalahan zona waktu antar-tenant sebelum data disimpan.

## Versi dependency

| Package | Versi |
|---|---|
| `@types/node` (dev) | `26.6.11` |
| `typescript` (dev) | `7.0.2` |
