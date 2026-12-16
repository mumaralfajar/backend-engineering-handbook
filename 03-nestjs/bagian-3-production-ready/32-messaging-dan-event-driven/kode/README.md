# Kode · Modul 32 · Messaging & event-driven (`antrerapi-messaging`)

Proyek contoh NestJS 12 (TypeScript, ESM) untuk transactional outbox (`booking.confirmed`, `booking.rescheduled`, `booking.cancelled`), relay asinkron, consumer idempotent per `eventId`, pencatatan `ActivityLog`, dan DLQ.

## Cara menjalankan & menguji

```powershell
cd antrerapi-messaging
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
