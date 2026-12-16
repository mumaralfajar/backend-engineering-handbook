# Solusi · Latihan 4 · Pengirim Template WhatsApp & Kuota Tenant

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\wa-template-quota.test.ts
```

## Kenapa solusinya begini

- Hanya mengizinkan template kategori *utility* yang disetujui dan menegakkan kuota bulanan per tenant sebelum memanggil API eksternal.
- Berkas: `wa-template-quota.test.ts`.
