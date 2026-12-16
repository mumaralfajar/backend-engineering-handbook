# Kode · Modul 33 · HTTP client, integrasi pihak ketiga & resilience (`ErpResilience.slnx`)

Proyek ASP.NET Core (.NET 10) untuk resilience pipeline (retry + circuit breaker) dan verifikasi signature + deduplikasi webhook ekspedisi (`M2-F08`).

## Cara menjalankan & menguji

```powershell
dotnet test ErpResilience.slnx
```

Atau:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
