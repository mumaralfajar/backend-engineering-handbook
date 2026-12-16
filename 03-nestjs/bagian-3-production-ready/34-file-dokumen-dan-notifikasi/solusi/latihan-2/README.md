# Solusi · Latihan 2 · Signed URL 24 Jam

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\signed-url.test.ts
```

## Kenapa solusinya begini

- Mengikat `key` dan timestamp `expSec` dengan HMAC-SHA256 sehingga URL unduh tidak dapat dimodifikasi dan otomatis kedaluwarsa setelah 24 jam.
- Berkas: `signed-url.test.ts`.
