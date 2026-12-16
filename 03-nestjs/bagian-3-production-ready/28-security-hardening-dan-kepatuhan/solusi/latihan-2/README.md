# Solusi · Latihan 2 · Rate Limiter per Tenant dengan Retry-After

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\tenant-rate-limit.test.ts
```

## Kenapa solusinya begini

- Counter dipisahkan per `tenantId` sehingga lonjakan trafik satu tenant tidak memblokir tenant lainnya, dan sisa waktu reset dihitung untuk header `Retry-After`.
- Berkas: `tenant-rate-limit.test.ts`.
