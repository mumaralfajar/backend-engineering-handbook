# Kode Capstone · Mini ERP Manufaktur (ASP.NET Core 10 · Milestone M1, M2, M3 & M4)

Implementasi **Milestone M1** (approval PR & anti self-approval `BR-05`/`BR-07`, GR toleransi 5% & `Idempotency-Key` `BR-09`/`BR-29`, stok anti negatif `BR-11`, PPN `BR-24`), **Milestone M2** (JWT & RBAC, isolasi multi-company `404`, AES-256-GCM kontak PIC + masking, audit trail before/after, rate limit `429`, item cache TTL 5m vs live stock `no-store`, MRP `BR-22` + distributed lock, outbox + DLQ 5x, webhook HMAC + circuit breaker, import 1.000 item atomik + PDF signed URL 15 menit), dan **Milestone M3** (`M3StockBalanceAggregate`, `M3PurchaseOrderAggregate`, Value Objects `M3Money`/`M3Quantity`/`M3Npwp`, verifikasi batas modular monolith + 4 schema terisolasi, CQRS `M3PpicDashboardView`, Saga konfirmasi SO `PendingReservation` + kompensasi, contract check `.proto`, GraphQL PO DataLoader 3 query tetap, SignalR group alert per gudang, serta parser `ReadOnlySpan<char>` & backpressure benchmark; lihat [ADR-001](../docs/adr/ADR-001-modular-monolith-dan-ekstraksi-inventory.md) dan [Laporan Performa](../docs/performance/README.md)) dan **Milestone M4** (`ErpM4DevopsOpsService`, `ErpM4Endpoints`, `MiniErpM4Tests`: `Dockerfile` multi-stage `noble-chiseled` non-root, Helm chart `../deploy/helm/minierp/values.yaml`, Bicep Managed Identity `../deploy/bicep/main.bicep`, runbook 3 insiden & PITR drill `../docs/runbook/m4-insiden-dan-restore.md`, `/health/live`, `/health/ready` `503` saat DB down, trace konfirmasi SO, metrik Prometheus, feature flag, serta validator expand/contract) untuk [Capstone Mini ERP Manufaktur](../README.md).

## Menguji

```powershell
dotnet test .\MiniErp.slnx -c Release
pwsh -NoProfile -File .\uji.ps1
```
