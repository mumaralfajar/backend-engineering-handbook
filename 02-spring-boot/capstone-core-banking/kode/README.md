# Kode Capstone · Mini Core Banking (Spring Boot 4.2 · Milestone M1)

Implementasi **Milestone M1** untuk [Capstone Mini Core Banking](../README.md) yang selaras dengan [ADR-001 Sinkronisasi Kontrak FinCore](../docs/adr/ADR-001-sinkronisasi-kontrak-fincore.md): CIF & validasi KYC (`BR-33`), setor/tarik/transfer dengan pessimistic lock (`BR-03`, `BR-07`, `BR-08`, `BR-10`), limit transfer harian (`BR-25`), `Idempotency-Key` (`BR-12`), dan neraca jurnal (`BR-04`).

## Menguji

```powershell
.\mvnw.cmd -B test
pwsh -NoProfile -File .\uji.ps1
```
