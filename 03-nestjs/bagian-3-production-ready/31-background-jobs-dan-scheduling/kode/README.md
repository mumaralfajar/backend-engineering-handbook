# Kode · Modul 31 · Background jobs & scheduling (`antrerapi-jobs`)

Proyek contoh NestJS 12 (TypeScript, ESM) untuk delayed job (hold DP & pengingat booking), pembatalan job saat reschedule, retry dengan exponential backoff ke DLQ, dan graceful shutdown.

## Cara menjalankan & menguji

```powershell
cd antrerapi-jobs
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
