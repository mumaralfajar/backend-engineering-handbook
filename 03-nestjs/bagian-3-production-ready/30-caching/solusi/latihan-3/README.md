# Solusi · Latihan 3 · Single-Flight Anti Cache Stampede

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\single-flight.test.ts
```

## Kenapa solusinya begini

- Menyimpan promise yang sedang berjalan dalam `Map` per kunci sehingga request paralel yang tiba bersamaan cukup menunggu hasil satu pemanggilan loader saja.
- Berkas: `single-flight.test.ts`.
