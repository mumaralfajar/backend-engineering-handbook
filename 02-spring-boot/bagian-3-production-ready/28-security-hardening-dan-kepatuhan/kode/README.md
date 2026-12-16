# Kode · Modul 28 · Security hardening & kepatuhan (`bank-security`)

Proyek Spring Boot 4.2.0 / Java 25 untuk rate limiting (`429` + `Retry-After`), enkripsi NIK AES-256-GCM + blind index HMAC-SHA256 (`BR-31`), dan audit trail hash-chained (`BR-32`).

## Cara menjalankan & menguji

```powershell
cd bank-security
.\mvnw.cmd test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
