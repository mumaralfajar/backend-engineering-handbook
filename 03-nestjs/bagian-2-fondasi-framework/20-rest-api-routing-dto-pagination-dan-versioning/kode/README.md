# Kode Modul 20 · REST API: Routing, DTO, Pagination & Versioning (NestJS 12 ESM)

Direktori `antrerapi-rest/` memuat proyek runnable NestJS 12 ESM (`"type": "module"`) untuk domain **AntreRapi** (tenant `salon-melati` WIB dan `studio-senja` WITA) yang mendemonstrasikan:

- Routing controller (`@Controller`, `@Get`, `@Post`, `@Param`, `@Query`, `@Body`), `@HttpCode`, `@Header`, dan `@Res({ passthrough: true })`
- Explicit DTO shaping (`ServiceDtoV1` vs `ServiceDtoV2`) dengan serialisasi `bigint` rupiah utuh (`priceIdr`) dan pencegahan mass assignment field internal (`internalMarginBps`)
- Offset pagination dengan filtering + sort allow-list (`ALLOWED_SORTS`) serta cursor pagination keyset Base64Url (`limit + 1`)
- API Versioning (`URI`, `HEADER`, `MEDIA_TYPE`, dan `VERSION_NEUTRAL`)

## Cara menjalankan

```powershell
cd antrerapi-rest
pnpm install
pnpm typecheck
pnpm build
pnpm smoke
pnpm test
```

Untuk menjalankan seluruh verifikasi proyek utama dan `solusi/` sekaligus:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
