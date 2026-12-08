# Kode Contoh · Modul 17 · Mengenal Framework & Anatomi Project (NestJS 12 ESM)

Project NestJS `12.6.3` pure ESM (`"type": "module"`) untuk domain **PT Antre Rapi Nusantara** (**AntreRapi**), lengkap dengan dual platform bootstrap (Express 5 & Fastify 5), kompilasi TypeScript `7.0.2`, smoke runtime compiled JS, serta unit/e2e test memakai Vitest `5.1.2` + `unplugin-swc`.

## Prasyarat

- Node.js `26.x LTS`
- pnpm `10.15.0` atau lebih baru
- PowerShell 7 (`pwsh`)

## Versi dependency (di-pin eksplisit tanpa range terbuka)

- Framework: `@nestjs/core` `12.6.3`, `@nestjs/common` `12.6.3`, `@nestjs/platform-express` `12.6.3`, `@nestjs/platform-fastify` `12.6.3`, `reflect-metadata` `0.2.2`, `rxjs` `7.8.2`
- Dev & Test: `@nestjs/testing` `12.6.3`, `typescript` `7.0.2`, `vitest` `5.1.2`, `unplugin-swc` `2.0.0`, `@swc/core` `1.16.30`, `supertest` `7.3.2`, `@types/supertest` `7.2.1`, `@types/node` `26.6.11`

## Cara menjalankan aplikasi

```powershell
Set-Location .\kode\antrerapi-anatomi
pnpm install
pnpm run build
pnpm run start            # Menjalankan adapter Express 5 (port 3000)
# atau:
pnpm run start:fastify    # Menjalankan adapter Fastify 5 (port 3001)
```

Lalu uji endpoint pada jendela terminal lain:

```powershell
Invoke-RestMethod http://localhost:3000/api/v1/health
Invoke-RestMethod http://localhost:3000/api/v1/services
```

## Cara menjalankan seluruh test (kode + solusi latihan)

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan: seluruh pemeriksaan (`7/7 pemeriksaan Modul 17 NestJS`) berstatus `LULUS`.
