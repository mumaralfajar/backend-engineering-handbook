# Solusi · Latihan 2 · Pesanan di MongoDB

Jawaban Latihan 2 di [materi modul](../../README.md).

## Prasyarat

Container `belajar-f07-mongo` berjalan (lihat [kode/README.md](../../kode/README.md)).

## Menjalankan

Dari folder ini:

```powershell
docker cp ./pesanan.js belajar-f07-mongo:/tmp/pesanan.js
docker exec belajar-f07-mongo mongosh --quiet /tmp/pesanan.js
```

## Menguji

Hasil yang diharapkan: pesanan `SO-001` dan `SO-002` berisi `MS-02`; total Ani `990000` dan Budi `120000`; dua baris terakhir:

```text
tanpa index: COLLSCAN
dengan index: FETCH <- IXSCAN
```

## Kenapa solusinya begini

- **Item di-embed** karena selalu dibaca bersama pesanan, jumlahnya terbatas, dan seluruh pesanan bisa ditulis secara atomik.
- **Nama dan harga disalin** ke item. Ini duplikasi yang disengaja: kalau harga katalog naik bulan depan, pesanan lama tidak boleh ikut berubah.
- **`$unwind` lalu `$group`** memecah array menjadi satu document per item, baru menjumlahkannya per pelanggan.
- **Harga integer** (rupiah utuh) menghindari galat floating-point.

## Versi dependency

MongoDB 7.0 (image `mongo:7`).
