# Solusi Latihan 1 · `TenantsModule` pada Express 5

## Kenapa solusi ini didesain demikian

1. `TenantsModule` mengelompokkan `TenantsService` dan `TenantsController` ke dalam satu modul fitur terpisah yang siap di-import oleh `AppModule`.
2. Zona waktu tenant mengikuti konvensi IANA resmi capstone AntreRapi (`Asia/Jakarta` untuk `salon-melati` dan `Asia/Makassar` untuk `studio-senja`).
3. Melempar `NotFoundException` saat slug tidak ditemukan membuat adapter HTTP NestJS otomatis mengembalikan status `404` berformat JSON seragam.

## Cara menguji

```powershell
pnpm --dir .\solusi exec tsc -p .\latihan-1\tsconfig.json --noEmit
pnpm --dir .\solusi exec vitest run latihan-1
```
