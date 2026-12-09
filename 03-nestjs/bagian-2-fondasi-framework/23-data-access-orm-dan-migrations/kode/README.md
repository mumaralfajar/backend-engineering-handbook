# Kode · Modul 23 · Data access 1: ORM & migrations

Project contoh untuk [materi modul ini](../README.md). Folder `antrerapi-data/` berisi API katalog layanan AntreRapi dengan NestJS 12 ESM, Prisma 7 (`prisma.config.ts`, `@prisma/adapter-pg`, `PrismaService`), migration terversi, seed idempoten, dan pembanding TypeORM 1.1.4, semuanya terhadap PostgreSQL 19.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.13 | `node --version` |
| pnpm | 10.15.0 (sesuai `packageManager`) | `pnpm --version` |
| PowerShell | 7+ | `pwsh --version` |
| Docker Desktop | Compose v2 | `docker compose version` |
| PostgreSQL 19 dari `infra/` | port `5432` | lihat perintah di bawah |

Dari folder `infra/` di root repository:

```powershell
docker compose --profile postgres up -d
docker compose --profile postgres ps
```

Contoh dan test memakai database `belajar`, bukan `saasbooking` (yang disediakan untuk capstone). User dan password default `infra/` adalah `postgres`; bila Anda mengubahnya di `infra/.env`, pakai nilai Anda.

## Menjalankan

```powershell
cd antrerapi-data
Copy-Item .env.example .env   # ganti placeholder password di .env
pnpm install
pnpm run prisma:generate
pnpm run prisma:migrate:deploy
pnpm run build
pnpm run prisma:seed
pnpm start
```

Coba dari terminal lain:

```powershell
curl.exe http://localhost:3000/api/v1/tenants/salon-melati/services
```

Hasil yang diharapkan: array JSON berisi `CREAMBATH` (`priceIdr` `"120000"`) dan `POTONG-RAMBUT` (`"75000"`).

Tabel contoh berada di schema `m23_demo`. Untuk membersihkannya:

```powershell
docker exec belajar-backend-postgres-1 psql -U postgres -d belajar -c "DROP SCHEMA m23_demo CASCADE"
```

## Menguji

Dari folder `antrerapi-data/`, dengan PostgreSQL menyala:

```powershell
pnpm typecheck
pnpm test
```

Hasil yang diharapkan:

```text
Test Files  5 passed (5)
     Tests  27 passed (27)
```

Test memakai `DATABASE_URL` dari environment atau `.env`; bila keduanya kosong, dipakai `postgres:postgres@localhost:5432/belajar`. Setiap file test membuat schema `m23_nest_*` sendiri dan menghapusnya setelah selesai.

Untuk semua pemeriksaan (typecheck, build, audit gaya ESM, smoke hasil build, test project dan solusi, serta sisa schema), dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

```text
SEMUA LULUS (9/9 pemeriksaan Modul 23 NestJS).
```

`uji.ps1` memeriksa sisa schema lewat container `belajar-backend-postgres-1`, jadi jalankan terhadap PostgreSQL dari `infra/`.

## Struktur

```text
kode/
├── uji.ps1
└── antrerapi-data/
    ├── prisma.config.ts
    ├── prisma/              # schema.prisma dan migrations/
    ├── sql/                 # role database least privilege (dijalankan administrator)
    ├── src/
    │   ├── app.module.ts, create-app.ts, main.ts, smoke.ts
    │   ├── catalog/         # controller, service, schema Zod, DTO
    │   ├── prisma/          # PrismaService, module, adapter pg, error, seed
    │   └── typeorm-compare/ # entity, repository, migration TypeORM
    └── test/
```

`src/generated/` dibuat oleh `prisma generate` dan tidak di-commit.

## Versi dependency

| Package | Versi |
|---|---|
| `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing` | 12.6.3 |
| `prisma`, `@prisma/client`, `@prisma/adapter-pg` | 7.10.1 |
| `pg` / `@types/pg` | 8.23.1 / 8.23.1 |
| `typeorm` / `@nestjs/typeorm` | 1.1.4 / 12.0.3 |
| `dotenv` / `zod` | 18.0.10 / 4.6.7 |
| `rxjs` / `reflect-metadata` | 7.8.2 / 0.2.2 |
| `typescript` | 7.0.2 |
| `vitest` / `unplugin-swc` / `@swc/core` | 5.1.2 / 2.0.0 / 1.16.30 |
| `supertest` / `@types/supertest` / `@types/node` | 7.3.2 / 7.2.1 / 26.6.11 |
