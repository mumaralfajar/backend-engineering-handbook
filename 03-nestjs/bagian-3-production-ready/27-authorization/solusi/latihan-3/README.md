# Solusi · Latihan 3 · Penjaga Batas Tenant (Anti-IDOR)

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\tenant-boundary.test.ts
```

## Kenapa solusinya begini

- Pencarian selalu memfilter `id` dan `tenantId` sekaligus dan mengembalikan `404` jika tidak cocok, sehingga eksistensi data tenant lain tidak bocor.
- Berkas: `tenant-boundary.test.ts`.
