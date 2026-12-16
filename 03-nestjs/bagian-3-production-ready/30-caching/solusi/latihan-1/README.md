# Solusi · Latihan 1 · Pembentuk Kunci Cache Multi-Tenant

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\tenant-cache-key.test.ts
```

## Kenapa solusinya begini

- Memaksa awalan `t:{tenantId}:` dan langsung melempar error bila `tenantId` kosong untuk mencegah kebocoran data lintas usaha.
- Berkas: `tenant-cache-key.test.ts`.
