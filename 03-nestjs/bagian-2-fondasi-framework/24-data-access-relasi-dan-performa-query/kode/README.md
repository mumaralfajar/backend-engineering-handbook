# Kode · Modul 24 · Data access 2: relasi & performa query

Project contoh untuk [materi modul ini](../README.md). Folder `antrerapi-data/` melanjutkan API AntreRapi modul 23 dengan NestJS 12 ESM, Prisma 7, dan PostgreSQL 19: staf, pelanggan, dan booking dengan composite foreign key per tenant, daftar booking ber-pagination keyset, endpoint availability, pencarian pelanggan dengan `$queryRaw`, laporan harian dengan TypedSQL, dan test yang merekam query serta rencana `EXPLAIN`.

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
pnpm run prisma:migrate:deploy
pnpm run prisma:generate
pnpm run build
pnpm run prisma:seed
pnpm run prisma:seed:bulk
pnpm start
```

`prisma:generate` dijalankan sesudah `prisma:migrate:deploy` karena TypedSQL memeriksa file `prisma/sql/*.sql` terhadap database. `prisma:seed:bulk` mengisi 200.000 booking untuk latihan `EXPLAIN` dan hanya diperlukan untuk langkah itu.

Coba dari terminal lain:

```powershell
curl.exe "http://localhost:3000/api/v1/tenants/salon-melati/bookings?limit=2"
curl.exe "http://localhost:3000/api/v1/tenants/salon-melati/staff"
curl.exe "http://localhost:3000/api/v1/tenants/salon-melati/reports/daily?from=2026-12-09&to=2026-12-10"
```

Hasil yang diharapkan: daftar dua booking beserta `nextCursor`, tiga staf dengan `serviceCodes`, dan empat baris rekap harian dengan `revenueIdr` berupa string. Endpoint availability memakai jam sistem dan hanya menjawab tanggal dari hari ini sampai 60 hari ke depan.

Tabel contoh berada di schema `m24_demo`. Untuk membersihkannya:

```powershell
docker exec belajar-backend-postgres-1 psql -U postgres -d belajar -c "DROP SCHEMA m24_demo CASCADE"
```

Untuk melihat rencana query, dari folder `antrerapi-data/` (setelah `prisma:seed:bulk`):

```powershell
Get-Content sql\explain-pagination.sql | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar
Get-Content sql\explain-customer-history.sql | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar
```

## Menguji

Dari folder `antrerapi-data/`, dengan PostgreSQL menyala:

```powershell
pnpm typecheck
pnpm test
```

Hasil yang diharapkan:

```text
Test Files  10 passed (10)
     Tests  82 passed (82)
```

Setiap file test membuat schema `m24_nest_*` sendiri, menerapkan migration, mengisi data, dan menghapus schema setelah selesai. Test `explain.spec.ts` dan `n-plus-one.spec.ts` mengisi puluhan ribu baris sehingga paling lama berjalan. Bila Anda sudah menambahkan index `bookings_tenant_id_customer_id_starts_at_idx` lewat migration (langkah 6 materi), test `explain.spec.ts` menghapusnya di schema sementaranya agar kondisi sebelum index tetap bisa diukur.

Untuk semua pemeriksaan (typecheck, build, audit gaya ESM, smoke test hasil build, test project dan solusi, serta sisa schema), dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

```text
SEMUA LULUS (10/10 pemeriksaan Modul 24 NestJS).
```

`uji.ps1` memeriksa sisa schema lewat container `belajar-backend-postgres-1`, jadi jalankan terhadap PostgreSQL dari `infra/`.

## Struktur

```text
kode/
├── uji.ps1
└── antrerapi-data/
    ├── prisma.config.ts
    ├── prisma/
    │   ├── schema.prisma, migrations/   # tiga migration; yang ketiga menambah relasi
    │   ├── sql/                         # berkas TypedSQL
    │   └── compare/                     # client pembanding: relationJoins dan implicit many-to-many
    ├── sql/                             # skrip EXPLAIN untuk psql
    ├── src/
    │   ├── booking/                     # daftar booking, cursor keyset
    │   ├── availability/                # query availability dan perhitungan slot
    │   ├── staff/, customer/, report/   # relasi, $queryRaw, TypedSQL
    │   ├── catalog/, tenancy/, common/  # dari modul 23 dan utilitas bersama
    │   └── prisma/                      # PrismaService, adapter pg, seed, seed-bulk
    └── test/
```

`src/generated/` dibuat oleh `prisma generate` dan tidak di-commit.

## Versi dependency

| Package | Versi |
|---|---|
| `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing` | 12.6.3 |
| `prisma`, `@prisma/client`, `@prisma/adapter-pg` | 7.10.1 |
| `pg` / `@types/pg` | 8.23.1 / 8.23.1 |
| `dotenv` / `zod` | 18.0.10 / 4.6.7 |
| `rxjs` / `reflect-metadata` | 7.8.2 / 0.2.2 |
| `typescript` | 7.0.2 |
| `vitest` / `unplugin-swc` / `@swc/core` | 5.1.2 / 2.0.0 / 1.16.30 |
| `supertest` / `@types/supertest` / `@types/node` | 7.3.2 / 7.2.1 / 26.6.11 |
