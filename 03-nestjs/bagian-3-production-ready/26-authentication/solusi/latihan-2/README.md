# Solusi · Latihan 2 · Signer & Verifier JWT 15 Menit

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\jwt-expiry.test.ts
```

## Kenapa solusinya begini

- Waktu saat ini (`nowSec`) disuntikkan sebagai parameter sehingga masa berlaku 15 menit (900 detik) dapat diuji secara deterministik tanpa menunggu waktu nyata.
- Berkas: `jwt-expiry.test.ts`.
