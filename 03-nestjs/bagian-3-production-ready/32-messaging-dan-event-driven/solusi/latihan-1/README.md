# Solusi · Latihan 1 · Pembentuk Envelope Event AntreRapi

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\event-envelope.test.ts
```

## Kenapa solusinya begini

- Menyeragamkan metadata (`eventId`, `type`, `version`, `tenantId`, `occurredAt`) sehingga setiap consumer lintas modul/service memakai kontrak yang sama.
- Berkas: `event-envelope.test.ts`.
