# Solusi · Latihan 4 · Graceful Worker Shutdown Drainer

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\graceful-drain.test.ts
```

## Kenapa solusinya begini

- Saat sinyal shutdown diterima, worker langsung menolak job baru tetapi tetap membiarkan job yang sudah berjalan selesai dengan aman.
- Berkas: `graceful-drain.test.ts`.
