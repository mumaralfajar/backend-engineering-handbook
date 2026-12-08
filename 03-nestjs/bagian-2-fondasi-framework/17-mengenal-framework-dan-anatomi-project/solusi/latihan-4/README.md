# Solusi Latihan 4 · Lifecycle Bootstrap & Graceful Shutdown Hooks

## Kenapa solusi ini didesain demikian

1. Mengimplementasikan `OnModuleInit`, `BeforeApplicationShutdown`, dan `OnApplicationShutdown` memungkinkan provider mengelola resource seperti pool koneksi atau timer latar dengan rapi.
2. Pemanggilan `app.enableShutdownHooks()` pada fase bootstrap (`main.ts`) memastikan proses Node.js mendengarkan sinyal `SIGTERM` dari orchestrator container lalu memicu hook pembersihan sebelum keluar.

## Cara menguji

```powershell
pnpm --dir .\solusi exec tsc -p .\latihan-4\tsconfig.json --noEmit
pnpm --dir .\solusi exec vitest run latihan-4
```
