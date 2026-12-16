# Solusi · Latihan 1 · Pembatalan Request HTTP dengan `AbortController`

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\timeout-abort.test.ts
```

## Kenapa solusinya begini

- Menggunakan `AbortController` + `clearTimeout` di `finally` agar panggilan HTTP yang lambat tidak menggantung tanpa batas dan tidak membocorkan timer.
- Berkas: `timeout-abort.test.ts`.
