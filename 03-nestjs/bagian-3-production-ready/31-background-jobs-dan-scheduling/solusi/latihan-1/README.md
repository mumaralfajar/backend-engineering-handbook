# Solusi · Latihan 1 · Pencocokan Cron Zona Waktu WIB

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\cron-window.test.ts
```

## Kenapa solusinya begini

- Mengonversi timestamp UTC ke WIB (`+07:00`) secara eksplisit membuat evaluasi cron konsisten di server mana pun tanpa bergantung pada timezone host OS.
- Berkas: `cron-window.test.ts`.
