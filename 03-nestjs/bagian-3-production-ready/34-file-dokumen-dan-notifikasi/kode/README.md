# Kode · Modul 34 · File, dokumen & notifikasi (`antrerapi-files-notif`)

Proyek contoh NestJS 12 (TypeScript, ESM) untuk validasi upload (*magic bytes* + MIME + ukuran), object storage key per tenant, signed URL 24 jam, serta simulator notifikasi email (Mailpit) & WhatsApp template message.

## Cara menjalankan & menguji

```powershell
cd antrerapi-files-notif
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
