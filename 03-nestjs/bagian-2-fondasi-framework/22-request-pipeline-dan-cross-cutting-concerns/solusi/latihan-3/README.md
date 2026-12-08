# Kode · Modul 22 · Latihan 3 · Guard pemeliharaan dengan metadata

Solusi Latihan 3 untuk [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.13 | `node --version` |
| pnpm | 10.15.0 | `pnpm --version` |

## Menjalankan

Solusi ini tidak punya server sendiri; test membangun aplikasi NestJS di memori. Dari folder `solusi/`:

```powershell
pnpm install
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
     Tests  1 passed (1)
```

## Struktur

```text
latihan-3/
├── src/maintenance.guard.ts
├── test/maintenance.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Guard dipasang global lewat `APP_GUARD` sehingga route baru otomatis ikut tertutup saat pemeliharaan (default menolak). Pengecualiannya dinyatakan lewat metadata bertipe. `getAllAndOverride` dengan urutan handler lalu class membuat route bisa membatalkan izin yang diberikan di controller. State di-inject agar test bisa menyalakannya; di aplikasi sungguhan sumbernya adalah konfigurasi atau feature flag yang dibaca semua instance.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): NestJS 12.6.3, RxJS 7.8.2, TypeScript 7.0.2, Vitest 5.1.2, dan Supertest 7.3.2.
