# Solusi · F05 · Latihan 4 · Idempotency store dengan TTL

Jawaban Latihan 4 di [materi modul ini](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tanpa package pihak ketiga. Memakai kode dari `../../kode/src/`.

## Menguji

Dari folder ini:

```powershell
npm test
```

Hasil yang diharapkan: `pass 2` dan `fail 0`.

## Kenapa solusinya begini

- Store bawaan dibungkus, bukan disalin: aturan reservasi dan fingerprint tetap satu sumber.
- Masa berlaku dihitung sejak response selesai disimpan, sehingga request yang masih berjalan tidak kedaluwarsa lalu diproses dua kali.
- `clock` di-inject agar test bisa memajukan waktu tanpa menunggu.
- Pemisahan per client memakai header `X-Client-Id` **hanya untuk latihan**. Header itu bisa dipalsukan; di API sungguhan identitas diambil dari authentication.
- Record yang kedaluwarsa baru dibuang saat key-nya dipakai lagi, jadi memory terus tumbuh. Di production, pakai penyimpanan dengan pembersihan terjadwal atau TTL bawaan.
