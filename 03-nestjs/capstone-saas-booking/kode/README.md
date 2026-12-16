# Kode Capstone · SaaS Booking Multi-tenant (NestJS 12 · Milestone M1, M2 & M3)

Implementasi **Milestone M1, M2 & M3** untuk [Capstone SaaS Booking Multi-tenant](../README.md) yang selaras dengan [ADR-001 Sinkronisasi Kontrak AntreRapi](../docs/adr/ADR-001-sinkronisasi-kontrak-antrerapi.md):

- **Milestone M1 (`src/saas-booking.*.ts`, `test/saas-booking-m1.spec.ts`):** pendaftaran tenant & validasi slug, header `X-Tenant-Slug` (+ alias `X-Tenant`), ketersediaan slot & hari libur (`BR-04`, `BR-05`, `BR-06`), 50 request paralel anti double-booking (`BR-10`), `Idempotency-Key` (`BR-12`), pembatasan reschedule (`BR-13`), serta endpoint SSE `/v1/bookings/stream`.
- **Milestone M2 (`src/m2-*.ts`, `test/saas-booking-m2.spec.ts`):** autentikasi JWT 15m + refresh token rotation 14d dengan reuse detection, RBAC + ABAC ownership (`403`) & isolasi lintas tenant (`404`), widget `allowedOrigins` + rate limit `429` (`Retry-After`), cache `t:{tenantId}:availability:{date}` + invalidasi, audit trail *append-only*, signed URL 24 jam ekspor UU PDP, delayed job & pembatalan pengingat, outbox + consumer idempotent, webhook SHA-512 bertanda tangan (`401`) & idempotent, serta notifikasi email/WhatsApp.
- **Milestone M3 (`src/m3-*.ts`, `src/m3.controller.ts`, `test/saas-booking-m3.spec.ts`):** Value Objects (`M3Money` ACL `BR-30`, `M3TimeRange`) & `M3BookingAggregate` (`reschedule()` `BR-13`), pengecekan batas impor modular monolith, CQRS Read Model dashboard per tenant, outbox microservice saat `notification-service` offline + `UpgradePlanSaga` kompensasi, GraphQL DataLoader 50 booking `<= 4` query, WebSocket room `tenant:{tenantId}` bertoken, serta metrik p95.

## Menguji

```powershell
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
pwsh -NoProfile -File .\uji.ps1
```
