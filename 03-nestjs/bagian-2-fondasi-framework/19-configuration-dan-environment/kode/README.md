# Kode Modul 19 · Configuration & environment (NestJS 12 Pure ESM)

Project utama terletak di [`./antrerapi-config`](./antrerapi-config), memakai **NestJS 12.6.3**, **`@nestjs/config` 12.1.1**, **Zod 4.6.7** (Standard Schema v1), **TypeScript 7.0.2**, **Vitest 5.1.2**, dan **Node 26** Pure ESM. Salin [`.env.example`](./antrerapi-config/.env.example) ke `.env` untuk eksperimen lokal dan jangan pernah menaruh rahasia asli ke Git.

## Menjalankan verifikasi penuh

```powershell
# Pasang dependensi sekali
pnpm --dir .\antrerapi-config install
pnpm --dir ..\solusi install

# Uji seluruh pemeriksaan (typecheck, build + smoke ESM, Vitest, dan solusi latihan 1-4)
pwsh -NoProfile -File .\uji.ps1
```
