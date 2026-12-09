# Kode · Modul 23 · Latihan 3 · PrismaService dan controller REST

Solusi Latihan 3 untuk [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.13 | `node --version` |
| pnpm | 10.15.0 | `pnpm --version` |
| PostgreSQL 19 dari `infra/` | port `5432` | `docker compose --profile postgres up -d` dari folder `infra/` |

Test memakai database `belajar` dengan user dan password default `postgres`. Bila berbeda, salin `solusi/.env.example` menjadi `solusi/.env` dan isi `DATABASE_URL`, atau setel environment variable-nya.

## Menjalankan

Solusi ini tidak punya `main.ts`; test membangun aplikasi NestJS di memori. Dari folder `solusi/`:

```powershell
pnpm install
pnpm run prisma:generate
```

## Menguji

Dari folder `solusi/`:

```powershell
pnpm exec tsc -p latihan-3/tsconfig.json --noEmit
pnpm exec vitest run latihan-3
```

Hasil yang diharapkan:

```text
Test Files  1 passed (1)
     Tests  5 passed (5)
```

Test membuat schema `m23_nest_l3_*` sendiri dan menghapusnya setelah selesai.

## Struktur

```text
latihan-3/
├── prisma.config.ts
├── prisma/              # schema.prisma dan migrations/
├── src/
│   ├── app.module.ts
│   ├── outlet.controller.ts
│   └── prisma.service.ts
├── test/latihan-3.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

`onModuleInit` menjalankan `SELECT 1` karena `$connect()` pada driver adapter pg tidak membuka koneksi, sehingga password salah baru ketahuan saat request pertama. Pool ditutup di `onApplicationShutdown`, setelah server HTTP berhenti, agar request yang sedang berjalan tidak terputus. Controller memvalidasi body dan parameter path dengan Zod atau pola eksplisit: tanpa itu, body kosong atau karakter NUL berakhir sebagai `500`. Hanya `P2002` dan `P2025` yang diterjemahkan; error lain diteruskan agar tidak tersamar sebagai kesalahan client. Controller memanggil Prisma langsung demi keringkasan; pada aplikasi yang lebih besar, pindahkan ke service seperti `CatalogService` di project contoh.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): NestJS 12.6.3, Prisma 7.10.1, pg 8.23.1, Zod 4.6.7, TypeScript 7.0.2, Vitest 5.1.2, dan Supertest 7.3.2.
