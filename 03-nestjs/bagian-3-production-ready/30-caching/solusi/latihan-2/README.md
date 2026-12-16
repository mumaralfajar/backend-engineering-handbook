# Solusi · Latihan 2 · Cache-Aside dengan TTL Deterministik

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\ttl-cache-aside.test.ts
```

## Kenapa solusinya begini

- Parameter `nowMs` memungkinkan pengujian masa kedaluwarsa TTL tanpa menunggu waktu nyata.
- Berkas: `ttl-cache-aside.test.ts`.
