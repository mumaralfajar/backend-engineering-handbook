# Penjelasan Solusi Latihan 1 — Injection Token `Symbol` & `useValue` Fake Clock

## Kenapa pendekatan ini dipilih

Di TypeScript, `interface Clock` hilang sepenuhnya saat kode dikompilasi ke JavaScript sehingga `emitDecoratorMetadata` tidak bisa menjadikannya kunci lookup runtime untuk NestJS IoC container. Dengan mendeklarasikan `CLOCK_TOKEN = Symbol('CLOCK_TOKEN')` lalu memasang `@Inject(CLOCK_TOKEN)` di constructor `ScheduleStampService`, metadata runtime tetap stabil di Pure ESM dan test dapat menukar `useValue` menjadi jam deterministik tanpa menyentuh waktu sistem.
