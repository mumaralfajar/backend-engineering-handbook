# Kode · Modul 39 · Microservices (`antrerapi-micro`)

Proyek NestJS 12 / TypeScript 7 untuk pemisahan `notification-service` & `billing-service`, outbox recovery saat service mati, dan pola Saga upgrade plan dengan kompensasi.

## Cara menjalankan & menguji

```powershell
cd antrerapi-micro
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
