# Solusi · Latihan 3 · Template Email Bebas XSS

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\email-template.test.ts
```

## Kenapa solusinya begini

- Melakukan escaping karakter HTML pada input pelanggan melindungi tampilan email dari injeksi tag berbahaya sambil tetap menyediakan versi teks polos.
- Berkas: `email-template.test.ts`.
