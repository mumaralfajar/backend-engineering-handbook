# Solusi · Latihan 4 · Policy Matrix Terpusat

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\policy-composer.test.ts
```

## Kenapa solusinya begini

- Seluruh izin per subjek dipetakan di satu tabel kebijakan (`POLICY_MATRIX`) agar mudah diaudit dan konsisten di semua endpoint.
- Berkas: `policy-composer.test.ts`.
