# Solusi · Latihan 1 · Password Hashing & Verifikasi Constant-Time

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\password-hash.test.ts
```

## Kenapa solusinya begini

- Setiap password diberi salt acak 16 byte sebelum di-hash dengan `scryptSync` sehingga password yang sama menghasilkan hash berbeda.
- Verifikasi memakai `timingSafeEqual` untuk mencegah side-channel timing attack.
- Berkas: `password-hash.test.ts`.
