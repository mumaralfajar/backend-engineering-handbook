# Kode · Modul 28 · Security hardening & kepatuhan (`antrerapi-security`)

Proyek contoh NestJS 12 (TypeScript, ESM) untuk security headers & CORS `allowedOrigins` widget, rate limiting per tenant (`429` + `Retry-After`), validasi ketat anti mass assignment (`z.strictObject`), `AuditEntry` *append-only*, serta masking & anonimisasi UU PDP.

## Cara menjalankan & menguji

```powershell
cd antrerapi-security
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
