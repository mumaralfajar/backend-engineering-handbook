# Kode · Modul 24 · Latihan 1 · Paket layanan: many-to-many explicit dan include/select

Solusi Latihan 1 untuk [materi modul ini](../../README.md).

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
pnpm exec tsc -p latihan-1/tsconfig.json --noEmit
pnpm exec vitest run latihan-1
```

Hasil yang diharapkan:

```text
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

Test membuat schema `m24_nest_latihan1_*` sendiri dan menghapusnya setelah selesai.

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

Tabel penghubung `package_items` ditulis explicit karena membawa `tenant_id`; dengan begitu foreign key komposit `(tenant_id, service_id)` membuat database menolak layanan milik tenant lain, dan test membuktikannya dengan `P2003` serta rollback seluruh nested write. Service tetap mencari layanan di dalam tenant lebih dulu supaya pengguna mendapat `404` yang ramah, bukan error constraint. `list` memakai `select` bersarang sehingga hanya kolom yang dipakai DTO yang dibaca, dan test menghitung query: 3 query untuk 2 paket maupun 12 paket. Harga dijumlahkan sebagai `bigint` (nilai di atas 2^53 tetap tepat) lalu dikirim sebagai string.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): Prisma 7.10.1, pg 8.23.1, NestJS 12.6.3, Zod 4.6.7, TypeScript 7.0.2, dan Vitest 5.1.2.
