# Kode · Modul 22 · Request pipeline & cross-cutting concerns

Project contoh untuk [materi modul ini](../README.md). Folder `antrerapi-pipeline/` berisi API booking AntreRapi (tenant `salon-melati` WIB dan `studio-senja` WITA) dengan NestJS 12 ESM: middleware request ID dan tenant, guard fitur, interceptor, custom decorator, log Pino dengan daftar header yang diizinkan, AsyncLocalStorage yang diteruskan ke panggilan keluar tiruan, penolakan body selain JSON, dan CORS. Folder `src/lifecycle/` adalah modul terpisah yang hanya merekam urutan eksekusi.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.13 | `node --version` |
| pnpm | 10.15.0 (sesuai `packageManager`) | `pnpm --version` |
| PowerShell | 7+ (untuk `uji.ps1`) | `pwsh --version` |

Tidak perlu Docker atau service dari `infra/`; data disimpan di memori.

## Menjalankan

```powershell
cd antrerapi-pipeline
pnpm install
pnpm build
pnpm start          # log JSON
pnpm start:pretty   # log yang mudah dibaca, khusus development
```

Variabel environment opsional: `PORT` (default 3000), `LOG_LEVEL` (default `info`), dan `CORS_ORIGINS` (daftar origin dipisah koma; default `http://localhost:5173,https://salon-melati.antrerapi.test`).

Coba dari terminal lain:

```powershell
curl.exe -i http://localhost:3000/bookings -H "X-Tenant: salon-melati" -H "X-Request-Id: coba-000001"
```

## Menguji

```powershell
cd antrerapi-pipeline
pnpm typecheck
pnpm test
```

Untuk semua pemeriksaan (termasuk smoke hasil build dan keempat solusi), dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
SEMUA LULUS (8/8 pemeriksaan Modul 22 NestJS).
```

`pnpm test` di `antrerapi-pipeline/` menjalankan 10 file dengan 44 test.

## Struktur

```text
kode/
├── uji.ps1
└── antrerapi-pipeline/
    ├── src/
    │   ├── app.module.ts, main.ts, smoke.ts
    │   ├── bookings/    # controller, service, notifier, skema Zod, clock
    │   ├── context/     # request ID dan AsyncLocalStorage
    │   ├── errors/      # exception filter Problem Details
    │   ├── http/        # interceptor, CORS, wajib JSON, configureApp, health
    │   ├── lifecycle/   # demo urutan eksekusi
    │   ├── logging/     # konfigurasi nestjs-pino
    │   └── tenancy/     # middleware tenant, decorator, guard fitur
    └── test/
```

## Versi dependency

| Package | Versi |
|---|---|
| `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing` | 12.6.3 |
| `nestjs-pino` | 5.3.2 |
| `pino` / `pino-http` / `pino-pretty` | 10.4.0 / 11.0.0 / 13.2.0 |
| `zod` | 4.6.7 |
| `rxjs` / `reflect-metadata` | 7.8.2 / 0.2.2 |
| `typescript` | 7.0.2 |
| `vitest` / `unplugin-swc` / `@swc/core` | 5.1.2 / 2.0.0 / 1.16.30 |
| `supertest` / `@types/supertest` / `@types/node` | 7.3.2 / 7.2.1 / 26.6.11 |
