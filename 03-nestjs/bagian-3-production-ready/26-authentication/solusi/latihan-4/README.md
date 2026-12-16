# Solusi · Latihan 4 · Validasi Keanggotaan saat Switch Tenant

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\tenant-switch.test.ts
```

## Kenapa solusinya begini

- Klaim `tenantId` dan `role` pada JWT baru hanya diambil dari daftar keanggotaan resmi di server, bukan dari payload client.
- Berkas: `tenant-switch.test.ts`.
