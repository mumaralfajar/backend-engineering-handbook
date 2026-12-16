# Kode · Modul 32 · Messaging & event-driven (`bank-messaging`)

Proyek Spring Boot 4.2.0 / Java 25 untuk transactional outbox (`outbox_event`), dispatch ke topic `corebanking.transaction.posted.v1`, consumer idempoten (`processed_event`), dan DLT setelah 3 kali gagal.

## Cara menjalankan & menguji

```powershell
cd bank-messaging
.\mvnw.cmd test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
