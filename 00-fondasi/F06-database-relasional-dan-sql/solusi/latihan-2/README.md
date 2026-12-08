# Solusi · Latihan 2 · Normalisasi lembar pembelian

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

Service `postgres` dari `infra/` berjalan, folder modul sudah disalin ke container, dan Anda ada di dalam `psql` (lihat [cara menjalankan](../../kode/README.md#menjalankan)).

## Menjalankan dan menguji

```text
\cd /tmp/F06-database-relasional-dan-sql
\i kode/01-skema.sql
\i kode/02-seed.sql
\i kode/latihan-2-data.sql
\i solusi/latihan-2/solusi.sql
\i solusi/latihan-2/test.sql
```

Hasil yang diharapkan:

```text
NOTICE:  Latihan 2 LULUS
```

## Kenapa solusinya begini

- **`suppliers`** berdiri sendiri karena nama dan kota bergantung pada kode pemasok, bukan pada nomor PO (syarat 3NF).
- **`purchase_orders`** menyimpan fakta yang berlaku untuk satu PO: tanggal dan pemasok.
- **`purchase_order_lines`** memakai primary key `(po_no, book_id)`. `book_title` tidak disimpan lagi karena sudah ada di `books` (syarat 2NF).
- **`unit_cost` tetap di baris PO.** Harga beli buku yang sama bisa berbeda antar PO (52.000 lalu 55.000), jadi itu fakta tentang baris PO, bukan tentang buku.
- **Pemindahan data dibungkus transaksi** agar tidak ada keadaan setengah pindah.
