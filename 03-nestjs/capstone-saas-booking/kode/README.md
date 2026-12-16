# Kode Capstone · SaaS Booking Multi-tenant (NestJS 12 · Milestone M1)

Implementasi **Milestone M1** untuk [Capstone SaaS Booking Multi-tenant](../README.md) yang selaras dengan [ADR-001 Sinkronisasi Kontrak AntreRapi](../docs/adr/ADR-001-sinkronisasi-kontrak-antrerapi.md): pendaftaran tenant & validasi slug, header `X-Tenant-Slug` (+ alias `X-Tenant`), ketersediaan slot & hari libur (`BR-04`, `BR-05`, `BR-06`), 50 request paralel anti double-booking (`BR-10`), `Idempotency-Key` (`BR-12`), pembatasan reschedule (`BR-13`), serta endpoint SSE `/v1/bookings/stream`.

## Menguji

```powershell
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
pwsh -NoProfile -File .\uji.ps1
```
