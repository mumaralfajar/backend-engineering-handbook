# Kode · Modul 24 · Latihan 3 · $queryRaw aman dengan Prisma.sql dan Prisma.join

Solusi Latihan 3 untuk [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.13 | `node --version` |
| pnpm | 10.15.0 | `pnpm --version` |
| PostgreSQL 19 dari `infra/` | port `5432` | `docker compose --profile postgres up -d` dari folder `infra/` |

Test memakai database `belajar` dengan user dan password default `postgres`. Bila berbeda, salin `solusi/.env.example` menjadi `solusi/.env` dan isi `DATABASE_URL`.

## Menjalankan

Solusi ini tidak punya server; semuanya dijalankan lewat test. Dari folder `solusi/`:

```powershell
pnpm install
pnpm run prisma:generate
```

## Menguji

```powershell
pnpm exec tsc -p latihan-3/tsconfig.json --noEmit
pnpm exec vitest run latihan-3
```

Hasil yang diharapkan:

```text
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

Test membuat schema `m24_nest_latihan3_*` sendiri dan menghapusnya setelah selesai.

## Struktur

```text
latihan-3/
├── prisma.config.ts
├── prisma/              # schema.prisma dan migrations/
├── src/top-spenders.query.ts
├── test/latihan-3.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Semua nilai dari luar masuk sebagai parameter template tag `$queryRaw`; daftar status memakai `Prisma.join`, yang menghasilkan satu placeholder per elemen. Karena `Prisma.join` melempar error untuk array kosong, kasus itu ditangani lebih dulu dengan hasil kosong. Input divalidasi Zod (UUID, enum, rentang angka) sebelum menyentuh database, sehingga percobaan injeksi menghasilkan `400`. Filter `tenant_id` ada di query dan di join ke `customers` memakai kunci komposit, jadi data tenant lain tidak bisa ikut terjumlah. `count(*)` dan `sum()` kembali sebagai `bigint`; keduanya diubah eksplisit (`Number` untuk jumlah baris, string untuk uang).

## Versi dependency

Dependency ada di [package.json solusi](../package.json): Prisma 7.10.1, pg 8.23.1, NestJS 12.6.3, Zod 4.6.7, TypeScript 7.0.2, dan Vitest 5.1.2.
