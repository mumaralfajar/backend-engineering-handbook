# Penjelasan Solusi Latihan 4 — Guard Production Ketat via `.superRefine()`

## Kenapa pendekatan ini dipilih

Validasi skema dasar tidak cukup bila aturan keamanan bergantung pada mode lingkungan (`NODE_ENV`). Dengan `.superRefine()` di Zod 4 bersama `ConfigModule.forRoot({ validate })`, aplikasi menolak menyala saat `NODE_ENV=production` apabila `PUBLIC_ORIGIN` masih HTTP biasa atau panjang `WEBHOOK_SECRET` di bawah 32 karakter, sementara mode development lokal tetap nyaman berjalan.
