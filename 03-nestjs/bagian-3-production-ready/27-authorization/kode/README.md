# Kode · Modul 27 · Authorization (`antrerapi-authz`)

Proyek contoh NestJS 12 (TypeScript, ESM) untuk RBAC (`@Roles()` + `RolesGuard`), ABAC ala CASL (`AbilityFactory`), dan isolasi otorisasi per tenant.

## Cara menjalankan & menguji

```powershell
cd antrerapi-authz
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
