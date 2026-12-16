# Solusi · Latihan 3 · Resolver Header Tenant (`X-Tenant-Slug` & `X-Tenant`)

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\tenant-header.test.ts
```

## Kenapa solusinya begini

- Memprioritaskan `X-Tenant-Slug` sesuai konsol React AntreRapi sekaligus tetap menerima `X-Tenant` sebagai alias kompatibilitas.
- Berkas: `tenant-header.test.ts`.
