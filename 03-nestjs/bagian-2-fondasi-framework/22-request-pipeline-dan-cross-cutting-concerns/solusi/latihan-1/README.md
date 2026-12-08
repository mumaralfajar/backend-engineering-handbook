# Kode · Modul 22 · Latihan 1 · Custom param decorator dengan argumen

Solusi Latihan 1 untuk [materi modul ini](../../README.md).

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
pnpm exec tsc -p latihan-1/tsconfig.json --noEmit
pnpm exec vitest run latihan-1
```

Hasil yang diharapkan:

```text
Test Files  1 passed (1)
     Tests  1 passed (1)
```

## Struktur

```text
latihan-1/
├── src/tenant-info.controller.ts
├── test/tenant-info.spec.ts
└── tsconfig.json
```

## Kenapa solusinya begini

Argumen decorator (`data`) membuat satu decorator melayani dua kebutuhan: object tenant utuh dan satu property. Decorator melempar 500, bukan mengembalikan `undefined`, saat tenant tidak ada, karena itu kesalahan pemasangan middleware dan harus ketahuan saat development. Test memasang pipe pencatat untuk membuktikan bahwa nilai dari custom decorator tetap melewati pipe global dengan `metadata.type` bernilai `custom`.

## Versi dependency

Dependency ada di [package.json solusi](../package.json): NestJS 12.6.3, RxJS 7.8.2, TypeScript 7.0.2, Vitest 5.1.2, dan Supertest 7.3.2.
