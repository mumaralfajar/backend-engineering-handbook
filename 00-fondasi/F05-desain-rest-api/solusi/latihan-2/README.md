# Solusi · F05 · Latihan 2 · PUT produk

Jawaban Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

Node.js 26.x (`node --version`). Tanpa package pihak ketiga. Memakai kode dari `../../kode/src/`.

## Menguji

Dari folder ini:

```powershell
npm test
```

Hasil yang diharapkan: `pass 3` dan `fail 0`.

## Kenapa solusinya begini

- `PUT` mengganti seluruh representasi, jadi field yang hilang ditolak (`422`), bukan dipertahankan diam-diam. `id` tidak dikirim di body karena sudah ditentukan URI.
- Aturan validasi dan pemeriksaan `If-Match` dipakai ulang dari route `PATCH`, agar keduanya tidak melenceng.
- Isi body dibaca (`await`) sebelum ETag diperiksa. Setelah pemeriksaan tidak ada `await`, sehingga request lain tidak bisa menyelinap.
- Latihan ini hanya mengganti produk yang sudah ada. `PUT` juga boleh membuat resource di URI pilihan client (dibalas `201`), tetapi ID di mock ini ditentukan server.
- Mengulang `PUT` dengan ETag **lama** menghasilkan `412`. State server tetap sama, jadi sifat idempotent tidak dilanggar.
