# Kode Capstone · Mini ERP Manufaktur (ASP.NET Core 10 · Milestone M1 + M2)

Implementasi **Milestone M1** (approval PR & anti self-approval `BR-05`/`BR-07`, GR toleransi 5% & `Idempotency-Key` `BR-09`/`BR-29`, stok anti negatif `BR-11`, PPN `BR-24`) dan **Milestone M2** (JWT & RBAC, isolasi multi-company `404`, AES-256-GCM kontak PIC + masking, audit trail before/after, rate limit `429`, item cache TTL 5m vs live stock `no-store`, MRP `BR-22` + distributed lock, outbox + DLQ 5x, webhook HMAC + circuit breaker, import 1.000 item atomik + PDF signed URL 15 menit) untuk [Capstone Mini ERP Manufaktur](../README.md).

## Menguji

```powershell
dotnet test .\MiniErp.slnx -c Release
pwsh -NoProfile -File .\uji.ps1
```
