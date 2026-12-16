# Solusi · Latihan 4 · Masking PII & Anonimisasi UU PDP

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\uu-pdp-anonymizer.test.ts
```

## Kenapa solusinya begini

- Masking menyembunyikan bagian sensitif kontak pada tampilan umum, sedangkan anonimisasi menghapus identitas pribadi tanpa memutus referensi agregat transaksi booking.
- Berkas: `uu-pdp-anonymizer.test.ts`.
