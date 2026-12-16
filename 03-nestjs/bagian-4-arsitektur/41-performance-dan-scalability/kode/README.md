# Kode · Modul 41 · Performance & scalability (`antrerapi-perf`)

Proyek NestJS 12 / TypeScript 7 untuk kalkulasi p50/p95/p99, perbandingan lookup slot terindeks vs scan O(N*M), dan bounded LRU cache.

## Cara menjalankan & menguji

```powershell
cd antrerapi-perf
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
