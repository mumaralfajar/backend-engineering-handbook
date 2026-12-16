# Solusi · Latihan 2 · Kalkulator Exponential Backoff

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\backoff-calculator.test.ts
```

## Kenapa solusinya begini

- Menggunakan rumus `baseMs * 2^(attempt - 1)` dengan batas atas `maxCapMs` mencegah interval retry membengkak tak terkendali.
- Berkas: `backoff-calculator.test.ts`.
