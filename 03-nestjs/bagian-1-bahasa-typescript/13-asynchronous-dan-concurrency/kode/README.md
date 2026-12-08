# Kode Modul 13 · Asynchronous & concurrency (NestJS / TypeScript 7)

Direktori ini memuat kode praktik **salon-melati-rekaan & studio-senja-rekaan** pada Node.js 26 + TypeScript 7: urutan event loop (`sync -> microtask -> macrotask`), promisifikasi callback, `Promise.all` / `allSettled` / `race`, pembatalan lewat `AbortController`, dan offloading CPU-bound ke `node:worker_threads`.

## Menjalankan verifikasi otomatis

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```
