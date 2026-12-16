# Solusi · Latihan 4 · Helper HTTP ETag & 304 Not Modified

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\etag-helper.test.ts
```

## Kenapa solusinya begini

- Hash SHA-256 deterministik atas JSON menghasilkan `ETag` stabil yang dibandingkan langsung dengan header `If-None-Match`.
- Berkas: `etag-helper.test.ts`.
