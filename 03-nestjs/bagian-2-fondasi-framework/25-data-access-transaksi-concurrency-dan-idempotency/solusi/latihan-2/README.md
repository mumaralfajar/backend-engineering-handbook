# Solusi · Latihan 2 · Optimistic Locking Kolom Version

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\optimistic-version.test.ts
```

## Kenapa solusinya begini

- Memastikan update hanya berhasil ketika `currentVersion === expectedVersion`, lalu menaikkan versi secara atomik.
- Berkas: `optimistic-version.test.ts`.
