# Kode Modul 18 · Dependency Injection & IoC (NestJS 12 Pure ESM)

Project utama terletak di [`./antrerapi-di`](./antrerapi-di), menggunakan **NestJS 12.6.3**, **TypeScript 7.0.2** (`module: nodenext`), **Vitest 5.1.2** + `unplugin-swc`, dan **Node 26** Pure ESM.

## Menjalankan verifikasi penuh

```powershell
# Jalankan sekali untuk memasang dependensi lokal
pnpm --dir .\antrerapi-di install
pnpm --dir ..\solusi install

# Uji seluruh pemeriksaan (typecheck, build + smoke ESM, Vitest, dan solusi latihan 1-4)
pwsh -NoProfile -File .\uji.ps1
```
