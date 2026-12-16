# Kode · Modul 30 · Caching (`bank-caching`)

Proyek Spring Boot 4.2.0 / Java 25 untuk cache data referensi ber-TTL 5 menit + single-flight coalescing dan kebijakan `Cache-Control: no-store` pada saldo live.

## Cara menjalankan & menguji

```powershell
cd bank-caching
.\mvnw.cmd test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
