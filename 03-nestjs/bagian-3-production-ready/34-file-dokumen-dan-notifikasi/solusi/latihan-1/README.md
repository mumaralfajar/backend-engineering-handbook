# Solusi · Latihan 1 · Validasi Magic Bytes File Upload

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\upload-validator.test.ts
```

## Kenapa solusinya begini

- Memeriksa *magic bytes* buffer memastikan file berbahaya yang sekadar diganti ekstensi atau MIME-nya tetap ditolak sebelum masuk object storage.
- Berkas: `upload-validator.test.ts`.
