# Kode · Modul 38 · CQRS & event sourcing (`antrerapi-cqrs`)

Proyek NestJS 12 / TypeScript 7 untuk pemisahan Command/Query, proyeksi Read Model dashboard per tenant, dan snapshot replay audit.

## Cara menjalankan & menguji

```powershell
cd antrerapi-cqrs
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
