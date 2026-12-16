# Solusi · Latihan 4 · Contract Verifier Webhook Midtrans

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\gateway-contract.test.ts
```

## Kenapa solusinya begini

- Memastikan kalkulasi SHA-512 selalu memakai string `gross_amount` mentah (misalnya `"56000.00"`) sesuai kontrak notifikasi Midtrans.
- Berkas: `gateway-contract.test.ts`.
