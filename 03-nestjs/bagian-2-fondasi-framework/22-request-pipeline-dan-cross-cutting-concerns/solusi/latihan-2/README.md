# Kode · Modul 22 · Latihan 2 · Interceptor Server-Timing

Solusi Latihan 2 untuk [materi modul ini](../../README.md).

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
pnpm exec tsc -p latihan-2/tsconfig.json --noEmit
pnpm exec vitest run latihan-2
```

Hasil yang diharapkan:

```text
Test Files  1 passed (1)
     Tests  1 passed (1)
```

## Struktur

```text
latihan-2/
├── src/response-time.interceptor.ts
├── test/response-time.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Jam di-inject agar durasi bisa diuji tanpa menunggu waktu sungguhan, dan yang dibaca adalah monotonic clock, bukan tanggal. `tap` dipakai untuk jalur sukses maupun error karena header harus terpasang sebelum response ditulis. Request yang ditolak guard tidak mendapat header: guard berjalan sebelum interceptor. Bila durasi itu juga wajib tercatat, pindahkan pengukuran ke middleware atau andalkan `responseTime` dari `pino-http`.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): NestJS 12.6.3, RxJS 7.8.2, TypeScript 7.0.2, Vitest 5.1.2, dan Supertest 7.3.2.
