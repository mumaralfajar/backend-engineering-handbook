# Kode Modul 21 · Validation, Error Handling & Dokumentasi API (NestJS 12 ESM)

Direktori `antrerapi-validation/` memuat aplikasi **AntreRapi** (`salon-melati` WIB dan `studio-senja` WITA) berbasis NestJS 12 ESM yang mendemonstrasikan:

- Validasi skema modern menggunakan Standard Schema native (`StandardSchemaValidationPipe`) bersama Zod v4 (`createBookingSchema` lintas-field, `listBookingsQuerySchema`, `bookingIdParamSchema`)
- Dukungan endpoint legacy (`/legacy/coupons`) memakai `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`, `errorFormat: 'grouped'`) bersama `class-validator` untuk skenario migrasi bertahap
- Global `@Catch()` filter `ProblemDetailsExceptionFilter` yang menstandarkan seluruh error (`400`, `404`, `409`, `422`, dan `500` tersanitasi) ke RFC 9457 `application/problem+json` dengan `timestamp` deterministik via `CLOCK_TOKEN`
- Generasi dokumen OpenAPI dan Swagger UI via `@nestjs/swagger` (`12.1.3`) beserta `z.toJSONSchema(...)`

## Cara menjalankan

```powershell
cd antrerapi-validation
pnpm install
pnpm typecheck
pnpm build
pnpm smoke
pnpm test
```

Atau jalankan seluruh pemeriksaan otomatis proyek utama dan keempat latihan:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
