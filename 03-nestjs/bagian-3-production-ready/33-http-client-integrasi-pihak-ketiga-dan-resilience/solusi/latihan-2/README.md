# Solusi · Latihan 2 · Klasifikasi Status HTTP untuk Retry

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\retry-classifier.test.ts
```

## Kenapa solusinya begini

- Error klien (`400`, `401`, `422`) bersifat permanen sehingga tidak di-retry, berbeda dengan `5xx`, `408`, dan `429` yang bersifat sementara.
- Berkas: `retry-classifier.test.ts`.
