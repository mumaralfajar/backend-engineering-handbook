# Kode · Modul 31 · Background jobs & scheduling (`bank-jobs`)

Proyek Spring Boot 4.2.0 / Java 25 untuk distributed job lock ala ShedLock, akrual bunga harian idempoten (`BR-19`), retry backoff + DLQ, dan roll business date.

## Cara menjalankan & menguji

```powershell
cd bank-jobs
.\mvnw.cmd test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
