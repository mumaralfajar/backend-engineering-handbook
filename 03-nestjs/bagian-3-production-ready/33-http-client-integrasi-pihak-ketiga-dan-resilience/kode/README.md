# Kode · Modul 33 · HTTP client, integrasi pihak ketiga & resilience (`antrerapi-resilience`)

Proyek contoh NestJS 12 (TypeScript, ESM) untuk klien HTTP dengan timeout, retry 5xx, circuit breaker 3-status (`CLOSED`/`OPEN`/`HALF_OPEN`), serta penerima webhook SHA-512 bertanda tangan (`401`) dan idempotent.

## Cara menjalankan & menguji

```powershell
cd antrerapi-resilience
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
