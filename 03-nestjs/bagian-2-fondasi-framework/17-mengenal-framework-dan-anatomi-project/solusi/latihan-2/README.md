# Solusi Latihan 2 · Menjalankan Modul yang Sama di Atas `FastifyAdapter`

## Kenapa solusi ini didesain demikian

1. Controller dan Service NestJS tidak pernah menyentuh objek spesifik Express (`req`/`res`), sehingga cukup mengganti adapter boot menjadi `new FastifyAdapter()`.
2. Untuk menguji route Fastify secara cepat di memori tanpa membuka soket jaringan, kita memanggil `await app.getHttpAdapter().getInstance().ready()` lalu menggunakan metode `app.inject(...)`.

## Cara menguji

```powershell
pnpm --dir .\solusi exec tsc -p .\latihan-2\tsconfig.json --noEmit
pnpm --dir .\solusi exec vitest run latihan-2
```
