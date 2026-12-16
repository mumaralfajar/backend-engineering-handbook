# Kode Capstone · Mini Core Banking (Spring Boot 4.2 · Milestone M1 + M2)

Implementasi **Milestone M1** (CIF & KYC `BR-33`, setor/tarik/transfer dengan pessimistic lock `BR-03`/`BR-07`/`BR-08`/`BR-10`, limit harian `BR-25`, `Idempotency-Key` `BR-12`, neraca jurnal `BR-04`) dan **Milestone M2** (JWT & RBAC, maker-checker `BR-29`/`BR-30`, reversal `BR-09`, NIK AES-256-GCM + blind index `BR-31`, audit hash chain `BR-32`, rate limit `429`, product cache TTL 5m vs live balance `no-store`, EOD idempoten `BR-19`, outbox + DLT, BI-FAST `BR-35` + circuit breaker, dan e-statement PDF + presigned URL 15 menit) untuk [Capstone Mini Core Banking](../README.md) yang selaras dengan [ADR-001 Sinkronisasi Kontrak FinCore](../docs/adr/ADR-001-sinkronisasi-kontrak-fincore.md).

## Menguji

```powershell
.\mvnw.cmd -B test
pwsh -NoProfile -File .\uji.ps1
```
