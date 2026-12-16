# Kode · Modul 38 · CQRS & event sourcing (`bank-cqrs`)

Proyek Spring Boot 4.2.0 / Java 25 untuk CQRS ringan (`account_statement_view` Read Model dari event `TransactionPosted`) dan snapshot replay.

## Cara menjalankan & menguji

```powershell
cd bank-cqrs
.\mvnw.cmd test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
