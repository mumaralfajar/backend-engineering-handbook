# Kode · Modul 23 · Latihan 2 · Migration dua versi dan seeding

Solusi Latihan 2 untuk [materi modul ini](../../README.md).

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
pnpm exec tsc -p latihan-2/tsconfig.json --noEmit
pnpm exec vitest run latihan-2
```

Hasil yang diharapkan:

```text
Test Files  1 passed (1)
     Tests  3 passed (3)
```

Test membuat schema `m23_nest_l2_*` sendiri dan menghapusnya setelah selesai.

## Struktur

```text
latihan-2/
├── prisma.config.ts
├── prisma/              # schema.prisma dan dua migration
├── src/seed.ts
├── test/latihan-2.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Kolom `duration_days` ditambahkan lewat migration kedua, bukan dengan menyunting migration pertama, karena database yang sudah menerapkan versi pertama tidak akan menjalankannya lagi. Kolom baru itu `NOT NULL` dengan `DEFAULT 30` supaya baris lama tetap sah. Seed memakai `upsert` dengan kode voucher sebagai kunci: dijalankan berapa kali pun hasilnya sama, dan nilai yang berubah di skrip ikut diperbarui. Fungsi seed menerima `PrismaClient` dari luar sehingga test bisa mengarahkannya ke schema sementara.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): Prisma 7.10.1, pg 8.23.1, TypeScript 7.0.2, dan Vitest 5.1.2.
