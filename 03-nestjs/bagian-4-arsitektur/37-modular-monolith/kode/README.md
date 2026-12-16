# Kode · Modul 37 · Modular monolith (`antrerapi-modmon`)

Proyek NestJS 12 / TypeScript 7 untuk public barrel (`index.ts`), isolasi folder `internal/`, dan pengecekan batas impor antarmodul.

## Cara menjalankan & menguji

```powershell
cd antrerapi-modmon
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
