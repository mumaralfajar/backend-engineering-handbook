# Kode · Modul 40 · GraphQL & real-time (`antrerapi-gql-rt`)

Proyek NestJS 12 / TypeScript 7 untuk GraphQL dashboard dengan DataLoader (50 booking <= 4 query) dan WebSocket multi-instance Redis room `tenant:{tenantId}`.

## Cara menjalankan & menguji

```powershell
cd antrerapi-gql-rt
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
