# Kode · Modul 30 · Caching (`antrerapi-caching`)

Proyek contoh NestJS 12 (TypeScript, ESM) untuk cache-aside berawalan `t:{tenantId}:`, invalidasi saat booking dibuat, single-flight anti cache stampede, dan HTTP `ETag` (`304 Not Modified`).

## Cara menjalankan & menguji

```powershell
cd antrerapi-caching
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
