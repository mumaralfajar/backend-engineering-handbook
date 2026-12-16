# Solusi · Latihan 2 · Aturan ABAC Kepemilikan Booking

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\booking-ownership.test.ts
```

## Kenapa solusinya begini

- Memeriksa kesamaan `tenantId` terlebih dahulu sebelum mengevaluasi role dan kepemilikan `staffId` untuk peran `STAFF`.
- Berkas: `booking-ownership.test.ts`.
