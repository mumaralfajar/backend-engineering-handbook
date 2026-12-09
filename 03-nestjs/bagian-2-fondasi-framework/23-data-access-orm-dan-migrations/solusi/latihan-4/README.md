# Kode · Modul 23 · Latihan 4 · Entity, migration, dan repository TypeORM

Solusi Latihan 4 untuk [materi modul ini](../../README.md).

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
pnpm exec tsc -p latihan-4/tsconfig.json --noEmit
pnpm exec vitest run latihan-4
```

Hasil yang diharapkan:

```text
Test Files  1 passed (1)
     Tests  3 passed (3)
```

Test membuat schema `m23_nest_l4_*` sendiri dan menghapusnya setelah selesai.

## Struktur

```text
latihan-4/
├── src/
│   ├── migrations/1765238400101-CreateStaffProfiles.ts
│   ├── staff-profile.entity.ts
│   └── staff.service.ts
├── test/latihan-4.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

`synchronize: false` membuat struktur tabel hanya berubah lewat migration yang bisa ditinjau. `installExtensions: false` dan `uuidExtension: 'pgcrypto'` mencegah TypeORM memasang extension `uuid-ossp` saat connect. `@Check` dan nama constraint di entity sengaja sama dengan SQL migration, dan test memeriksa bahwa schema builder tidak menemukan selisih; tanpa itu, `migration:generate` berikutnya bisa mengusulkan penghapusan constraint. Migration tidak memakai `IF NOT EXISTS`, sehingga tabel yang sudah ada dengan bentuk lain membuatnya gagal terang-terangan. Transformer diperlukan karena `pg` mengembalikan `BIGINT` sebagai string. Test membaca ulang dari database (bukan memeriksa object hasil `save`), memakai nilai di atas `Number.MAX_SAFE_INTEGER`, dan menambah staf tenant lain untuk membuktikan filter `tenantId`.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): NestJS 12.6.3, TypeORM 1.1.4, @nestjs/typeorm 12.0.3, pg 8.23.1, TypeScript 7.0.2, dan Vitest 5.1.2.
