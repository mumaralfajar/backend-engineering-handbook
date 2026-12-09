# Kode · Modul 23 · Latihan 1 · Schema Prisma 7, BookingPackage, dan P2002

Solusi Latihan 1 untuk [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.13 | `node --version` |
| pnpm | 10.15.0 | `pnpm --version` |
| PostgreSQL 19 dari `infra/` | port `5432` | `docker compose --profile postgres up -d` dari folder `infra/` |

Test memakai database `belajar` dengan user dan password default `postgres`. Bila berbeda, salin `solusi/.env.example` menjadi `solusi/.env` dan isi `DATABASE_URL`, atau setel environment variable-nya.

## Menjalankan

Solusi ini tidak punya server sendiri; semuanya dijalankan lewat test. Dari folder `solusi/`:

```powershell
pnpm install
pnpm run prisma:generate
```

## Menguji

Dari folder `solusi/`:

```powershell
pnpm exec tsc -p latihan-1/tsconfig.json --noEmit
pnpm exec vitest run latihan-1
```

Hasil yang diharapkan:

```text
Test Files  1 passed (1)
     Tests  3 passed (3)
```

Test membuat schema `m23_nest_l1_*` sendiri dan menghapusnya setelah selesai.

## Struktur

```text
latihan-1/
├── prisma.config.ts
├── prisma/              # schema.prisma dan migrations/
├── src/package.service.ts
├── test/latihan-1.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Keunikan `(tenantSlug, code)` ditegakkan database, bukan dengan "cari dulu, baru buat". Dua request yang datang bersamaan bisa sama-sama lolos pencarian, sedangkan constraint unik hanya meloloskan satu; service tinggal menerjemahkan `P2002` menjadi `ConflictException`. Slug dan kode dinormalisasi sebelum disimpan agar `paket-hemat` dan `PAKET-HEMAT` tidak menjadi dua data. `priceIdr` bertipe `bigint` di service dan menjadi string di DTO karena JSON tidak bisa memuat `bigint`. `CHECK` ditulis di SQL migration sebagai lapis terakhir bila ada penulis lain di luar service. Test menyisipkan paket nonaktif agar filter `isActive` benar-benar diuji.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): Prisma 7.10.1, pg 8.23.1, NestJS 12.6.3, TypeScript 7.0.2, dan Vitest 5.1.2.
