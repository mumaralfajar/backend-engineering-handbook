# Kode · Modul 01 · Persiapan & program pertama

Project contoh TypeScript untuk [materi modul ini](../README.md). Domain contoh mengikuti konteks penjadwalan dan booking layanan (`belajar-persiapan`).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x LTS | `node --version` |
| pnpm | 10.15+ | `pnpm --version` |

Tidak ada service Docker yang dibutuhkan untuk modul ini. Pasang dependency pengembangan (`typescript` dan `@types/node`) satu kali:

```powershell
pnpm install
```

## Menjalankan

### 1. Eksekusi langsung file `.ts` di Node.js 26 (type stripping)

```powershell
pnpm start
# atau langsung:
node .\src\ringkasan-slot.ts studio-senja-rekaan
```

### 2. Pemeriksaan tipe (`tsc --noEmit`) & compile ke `dist/`

```powershell
pnpm run typecheck
pnpm run build
node .\dist\halo-booking.js
```

## Menguji

```powershell
pnpm test
# atau jalankan seluruh pemeriksaan kode + latihan-1..4 sekaligus:
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan dari `uji.ps1`:

```text
LULUS  kode/typecheck (tsc --noEmit)
LULUS  kode/build & run dist (tsconfig.build.json)
LULUS  kode/start native type stripping (halo-booking.ts & ringkasan-slot.ts)
LULUS  kode/test (node --test)
LULUS  solusi/latihan-1 (typecheck + node --test)
LULUS  solusi/latihan-2 (typecheck + node --test)
LULUS  solusi/latihan-3 (typecheck + node --test)
LULUS  solusi/latihan-4 (typecheck + node --test)
LULUS  solusi/latihan-4 CLI exit codes (0, 1, 2)
SEMUA LULUS (9/9 pemeriksaan Modul 01 TypeScript).
```

## Struktur

```text
kode/
├── README.md
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── tsconfig.build.json
├── uji.ps1
├── src/
│   ├── format-jadwal.ts
│   ├── halo-booking.ts
│   └── ringkasan-slot.ts
└── test/
    └── format-jadwal.test.ts
```

## Versi dependency

| Package | Versi |
|---|---|
| `@types/node` (dev) | `26.6.11` |
| `typescript` (dev) | `7.0.2` |
