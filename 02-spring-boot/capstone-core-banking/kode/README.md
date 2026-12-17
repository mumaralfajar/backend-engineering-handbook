# Kode Capstone · Mini Core Banking (Spring Boot 4.2 · Milestone M1–M5 Final)

Implementasi lengkap **Milestone M1 sampai M5** (M1, M2, M3, M4, dan M5: `M5IntegrasiAiService`, `M5BatchHardeningService`, `M5Controller`, `CoreBankingM5Test`: SNAP BI B2B RSA & HMAC-SHA512 + `X-EXTERNAL-ID` 409, QRIS MPM dinamis CRC-16, ATM ISO 8583 `0200`/`0420` + SFTP BI-FAST, asisten CS RAG anti-PII & prompt injection, EOD Spring Batch restartable + `COMPLETED_WITH_EXCEPTIONS`, rotasi key NIK `v1 -> v2`, checklist OWASP API Top 10, dan JVM diagnostics `../docs/operations/m5-hardening-owasp-threat-model-jvm.md`) untuk [Capstone Mini Core Banking](../README.md) yang selaras dengan [ADR-001 Sinkronisasi Kontrak FinCore](../docs/adr/ADR-001-sinkronisasi-kontrak-fincore.md), [ADR-002 Modular Monolith](../docs/adr/ADR-002-modular-monolith-dan-ekstraksi-notification.md), [ADR-003 CQRS Ringan](../docs/adr/ADR-003-cqrs-ringan-tanpa-event-sourcing-saldo.md), dan [ADR-004 Batch EOD ShedLock](../docs/adr/ADR-004-batch-eod-shedlock-kubernetes.md).

## Menguji

```powershell
.\mvnw.cmd -B test
pwsh -NoProfile -File .\uji.ps1
```
