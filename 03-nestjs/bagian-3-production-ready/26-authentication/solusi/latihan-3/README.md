# Solusi · Latihan 3 · Refresh Token Rotation & Reuse Detection

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\refresh-family.test.ts
```

## Kenapa solusinya begini

- Setiap rotasi menandai token lama sebagai `used` dan menerbitkan token baru pada `familyId` yang sama.
- Ketika token berstatus `used` dikirim kembali, seluruh entri dalam `familyId` tersebut langsung ditandai `revoked = true`.
- Berkas: `refresh-family.test.ts`.
