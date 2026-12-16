# Kode · Modul 36 · Domain-Driven Design (DDD) (`antrerapi-ddd`)

Proyek NestJS 12 / TypeScript 7 untuk Value Objects (`Money`, `TimeRange`, `TenantId`) dan Aggregates (`BookingAggregate`, `SubscriptionAggregate`).

## Cara menjalankan & menguji

```powershell
cd antrerapi-ddd
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
