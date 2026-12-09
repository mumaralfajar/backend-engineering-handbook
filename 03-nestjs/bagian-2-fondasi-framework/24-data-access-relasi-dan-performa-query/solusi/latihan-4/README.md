# Kode · Modul 24 · Latihan 4 · Index foreign key dan EXPLAIN (ANALYZE, BUFFERS)

Solusi Latihan 4 untuk [materi modul ini](../../README.md).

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
pnpm exec tsc -p latihan-4/tsconfig.json --noEmit
pnpm exec vitest run latihan-4
```

Hasil yang diharapkan:

```text
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

Test membuat schema `m24_nest_latihan4_*` sendiri dan menghapusnya setelah selesai.

## Struktur

```text
latihan-4/
├── prisma.config.ts
├── prisma/              # schema.prisma dan migrations/ (dua migration)
├── src/visit-history.service.ts
├── test/latihan-4.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Migration pertama sengaja tanpa index, migration kedua menambahkan `(tenant_id, customer_id, visited_at)`. Test mengisi 50.000 kunjungan, menjalankan `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` sebelum dan sesudah, lalu memeriksa tiga hal: nama index muncul di rencana, `Rows Removed by Filter` jatuh ke 0, dan jumlah buffer di bawah 30. Test juga memeriksa `prisma migrate diff` kosong, artinya `schema.prisma` dan database tidak berselisih. Urutan kolom mengikuti pola query: dua kolom yang dibandingkan dengan `=` lebih dulu, kolom urutan di belakang.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): Prisma 7.10.1, pg 8.23.1, NestJS 12.6.3, Zod 4.6.7, TypeScript 7.0.2, dan Vitest 5.1.2.
