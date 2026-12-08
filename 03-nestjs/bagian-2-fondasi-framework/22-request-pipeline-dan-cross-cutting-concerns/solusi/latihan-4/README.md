# Kode · Modul 22 · Latihan 4 · Correlation ID melewati antrean

Solusi Latihan 4 untuk [materi modul ini](../../README.md).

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
pnpm exec tsc -p latihan-4/tsconfig.json --noEmit
pnpm exec vitest run latihan-4
```

Hasil yang diharapkan:

```text
Test Files  1 passed (1)
     Tests  1 passed (1)
```

## Struktur

```text
latihan-4/
├── src/correlation.ts, reminder-queue.ts, reminders.module.ts
├── test/reminder-queue.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Middleware membuka konteks dari `X-Request-Id`, dan test mengirim dua request HTTP bersamaan. Loop consumer lahir saat bootstrap, jadi konteksnya adalah konteks startup, bukan konteks pemanggil `enqueue`. Test membaca `contextsBeforeRestore` yang berisi `undefined` untuk membuktikannya. Solusinya menjadikan ID bagian dari payload lalu membuka konteks baru di consumer. Cara yang sama berlaku untuk antrean di luar proses (BullMQ, NATS), yang memang tidak mungkin membawa memori proses pengirim. `correlation.ts` berdiri sendiri agar bisa dipakai HTTP client maupun worker. Panggilan keluar diwakili function `SEND_REMINDER` yang diganti saat test, sehingga header yang akan terkirim bisa diperiksa tanpa jaringan.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): NestJS 12.6.3, RxJS 7.8.2, TypeScript 7.0.2, Vitest 5.1.2, dan Supertest 7.3.2.
