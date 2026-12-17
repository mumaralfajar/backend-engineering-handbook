# Kode Capstone · SaaS Booking Multi-tenant (NestJS 12 · Milestone M1–M5 Final)

Implementasi lengkap **Milestone M1 sampai M5** untuk [Capstone SaaS Booking Multi-tenant](../README.md) yang selaras dengan [ADR-001 Sinkronisasi Kontrak AntreRapi](../docs/adr/ADR-001-sinkronisasi-kontrak-antrerapi.md) dan [ADR-002 Multi-tenancy RLS vs Schema-per-tenant](../docs/adr/ADR-002-multi-tenancy-rls-vs-schema-per-tenant.md):

- **Milestone M1 (`src/saas-booking.*.ts`, `test/saas-booking-m1.spec.ts`):** pendaftaran tenant & validasi slug, header `X-Tenant-Slug` (+ alias `X-Tenant`), ketersediaan slot & hari libur (`BR-04`, `BR-05`, `BR-06`), 50 request paralel anti double-booking (`BR-10`), `Idempotency-Key` (`BR-12`), pembatasan reschedule (`BR-13`), serta endpoint SSE `/v1/bookings/stream`.
- **Milestone M2 (`src/m2-*.ts`, `test/saas-booking-m2.spec.ts`):** autentikasi JWT 15m + refresh token rotation 14d dengan reuse detection, RBAC + ABAC ownership (`403`) & isolasi lintas tenant (`404`), widget `allowedOrigins` + rate limit `429` (`Retry-After`), cache `t:{tenantId}:availability:{date}` + invalidasi, audit trail *append-only*, signed URL 24 jam ekspor UU PDP, delayed job & pembatalan pengingat, outbox + consumer idempotent, webhook SHA-512 bertanda tangan (`401`) & idempotent, serta notifikasi email/WhatsApp.
- **Milestone M3 (`src/m3-*.ts`, `src/m3.controller.ts`, `test/saas-booking-m3.spec.ts`):** Value Objects (`M3Money` ACL `BR-30`, `M3TimeRange`) & `M3BookingAggregate` (`reschedule()` `BR-13`), pengecekan batas impor modular monolith, CQRS Read Model dashboard per tenant, outbox microservice saat `notification-service` offline + `UpgradePlanSaga` kompensasi, GraphQL DataLoader 50 booking `<= 4` query, WebSocket room `tenant:{tenantId}` bertoken, serta metrik p95.
- **Milestone M4 (`src/m4-devops-ops.service.ts`, `src/m4.controller.ts`, `test/saas-booking-m4.spec.ts`):** Dockerfile multi-stage non-root & `.dockerignore`, Helm chart API + BullMQ worker (`../deploy/helm/antrerapi/values.yaml`), Terraform Cloud Run + Cloud SQL + Secret Manager (`../deploy/terraform/main.tf`), runbook operasi & insiden `BR-38` (`../docs/runbooks/m4-operasi-dan-insiden.md`), `/v1/m4/health/live`, `/v1/m4/health/ready`, `/v1/m4/metrics`, trace end-to-end, validator expand/contract, rollback Cloud Run, dan masking `BR-40`.
- **Milestone M5 (`src/m5-integrasi-ai.service.ts`, `src/m5-platform-hardening.service.ts`, `src/m5.controller.ts`, `test/saas-booking-m5.spec.ts`):** Tiga adapter `PaymentGateway` (simulator, Midtrans SHA-512, Xendit `x-callback-token`), WhatsApp Cloud API HMAC-SHA256, Strangler Fig & legacy ACL `/api/legacy/*`, chatbot guardrail (`tenantId` server-bound, konfirmasi `"YA"`, maks 6 tool call), FAQ RAG anti prompt injection, CLS + RLS `set_config(..., true)`, ekspor CSV streaming, monorepo affected apps, serverless cold/warm handler, serta checklist OWASP API Top 10 & DPIA (`../docs/hardening/m5-owasp-dan-dpia-chatbot.md`).

## Menguji

```powershell
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
pwsh -NoProfile -File .\uji.ps1
```
