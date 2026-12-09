# Kode · Modul 24 · Latihan 2 · Keyset pagination dengan tie-breaker

Solusi Latihan 2 untuk [materi modul ini](../../README.md).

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
pnpm exec tsc -p latihan-2/tsconfig.json --noEmit
pnpm exec vitest run latihan-2
```

Hasil yang diharapkan:

```text
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

Test membuat schema `m24_nest_latihan2_*` sendiri dan menghapusnya setelah selesai.

## Struktur

```text
latihan-2/
├── prisma.config.ts
├── prisma/              # schema.prisma dan migrations/
├── src/customer-page.service.ts
├── test/latihan-2.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Urutan `(name, id)` unik karena `id` menjadi tie-breaker; tanpa itu, pelanggan bernama sama bisa terlewat atau muncul dua kali di batas halaman. Test memakai 11 pelanggan dengan hanya 3 nama, jadi batas halaman jatuh di tengah nama kembar. Kondisi `name >= cursor` ditambahkan di samping `OR` agar PostgreSQL punya batas bawah untuk index. Cursor dibaca ketat: Base64URL, JSON, skema Zod `strictObject`, UUID, panjang dan karakter NUL diperiksa, dan semua kegagalan menjadi `400`, bukan `500`. Server mengambil `limit + 1` baris supaya halaman terakhir yang pas penuh tidak menghasilkan cursor palsu.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): Prisma 7.10.1, pg 8.23.1, NestJS 12.6.3, Zod 4.6.7, TypeScript 7.0.2, dan Vitest 5.1.2.
