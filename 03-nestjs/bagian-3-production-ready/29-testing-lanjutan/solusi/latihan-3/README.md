# Solusi · Latihan 3 · Helper Matriks Isolasi Multi-Tenant

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\tenant-isolation-matrix.test.ts
```

## Kenapa solusinya begini

- Mengotomatiskan pengecekan `404` lintas tenant untuk daftar ID sehingga tidak ada endpoint yang terlewat dari uji isolasi.
- Berkas: `tenant-isolation-matrix.test.ts`.
