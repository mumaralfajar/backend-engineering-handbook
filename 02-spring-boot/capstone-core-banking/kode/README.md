# Kode Capstone · Mini Core Banking (Spring Boot 4.2 · Milestone M1, M2, M3 & M4)

Implementasi **Milestone M1** (CIF & KYC `BR-33`, setor/tarik/transfer dengan pessimistic lock `BR-03`/`BR-07`/`BR-08`/`BR-10`, limit harian `BR-25`, `Idempotency-Key` `BR-12`, neraca jurnal `BR-04`), **Milestone M2** (JWT & RBAC, maker-checker `BR-29`/`BR-30`, reversal `BR-09`, NIK AES-256-GCM + blind index `BR-31`, audit hash chain `BR-32`, rate limit `429`, product cache TTL 5m vs live balance `no-store`, EOD idempoten `BR-19`, outbox + DLT, BI-FAST `BR-35` + circuit breaker, dan e-statement PDF + presigned URL 15 menit), dan **Milestone M3** (`M3AccountAggregate` & `M3JournalEntryAggregate` DDD, verifikasi batas 8 modul Spring Modulith, CQRS `account_statement_view`, simulasi Debezium CDC outbox replay ke `notification-service`, fraud velocity `BR-34`, GraphQL audit `@BatchMapping` + cursor pagination, SSE approval stream, serta Hot Account Virtual Threads) dan **Milestone M4** (`M4DevopsOpsService`, `M4Controller`, `CoreBankingM4Test`: Dockerfile layered non-root, `../m4-cloud-native/compose.yaml`, Helm `values-local.yaml`/`values-eks.yaml`, Terraform EKS/RDS/MSK + `terraform destroy`, Grafana dashboard JSON, runbook operasi & PITR, masking NIK di log, metric bisnis Prometheus, ShedLock EOD tunggal, serta validator expand/contract `full_name`) untuk [Capstone Mini Core Banking](../README.md) yang selaras dengan [ADR-001 Sinkronisasi Kontrak FinCore](../docs/adr/ADR-001-sinkronisasi-kontrak-fincore.md), [ADR-002 Modular Monolith](../docs/adr/ADR-002-modular-monolith-dan-ekstraksi-notification.md), [ADR-003 CQRS Ringan](../docs/adr/ADR-003-cqrs-ringan-tanpa-event-sourcing-saldo.md), dan [ADR-004 Batch EOD ShedLock](../docs/adr/ADR-004-batch-eod-shedlock-kubernetes.md).

## Menguji

```powershell
.\mvnw.cmd -B test
pwsh -NoProfile -File .\uji.ps1
```
