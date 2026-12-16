# Solusi · Latihan 1 · Generator Kunci Advisory Lock PostgreSQL

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\advisory-lock-key.test.ts
```

## Kenapa solusinya begini

- Membentuk string kunci deterministik `(tenantSlug, staffId, slotIso)` untuk diteruskan ke `pg_advisory_xact_lock(hashtext($1))` sehingga dua request untuk slot sama mengantre rapi.
- Berkas: `advisory-lock-key.test.ts`.
