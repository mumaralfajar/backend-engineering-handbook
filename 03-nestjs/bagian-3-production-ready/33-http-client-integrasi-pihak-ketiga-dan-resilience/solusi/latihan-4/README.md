# Solusi · Latihan 4 · Verifikasi Signature & Deduplikasi Webhook

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\webhook-verifier.test.ts
```

## Kenapa solusinya begini

- Memverifikasi HMAC atas `rawBody` menggunakan `timingSafeEqual` sebelum mengecek `seen` set untuk deduplikasi event.
- Berkas: `webhook-verifier.test.ts`.
