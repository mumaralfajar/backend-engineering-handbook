# Kode · Modul 26 · Authentication (`antrerapi-auth`)

Proyek contoh NestJS 12 (TypeScript, ESM) untuk password hashing, access token JWT (15 menit), refresh token rotation (14 hari) dengan reuse detection, global `APP_GUARD` + `@Public()`, dan perpindahan tenant (`switch-tenant`).

## Cara menjalankan & menguji

```powershell
cd antrerapi-auth
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
