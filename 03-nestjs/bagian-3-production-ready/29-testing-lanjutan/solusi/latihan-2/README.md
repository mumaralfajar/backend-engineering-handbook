# Solusi · Latihan 2 · Test Data Builder AntreRapi

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\booking-builder.test.ts
```

## Kenapa solusinya begini

- Pola builder menyediakan nilai default yang valid agar setiap skenario test hanya menimpa properti yang relevan dengan assertion-nya.
- Berkas: `booking-builder.test.ts`.
