# Solusi · Latihan 3 · Audit Entry Immutable (Append-Only)

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\audit-diff.test.ts
```

## Kenapa solusinya begini

- Membekukan objek catatan audit dengan `Object.freeze` mencerminkan kebijakan *append-only* di memori sebelum disimpan ke tabel PostgreSQL tanpa izin `UPDATE`/`DELETE`.
- Berkas: `audit-diff.test.ts`.
