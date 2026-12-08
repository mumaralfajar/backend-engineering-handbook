# Solusi · Latihan 1 · JOIN dan agregasi

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Prasyarat

Service `postgres` dari `infra/` berjalan, folder modul sudah disalin ke container, dan Anda ada di dalam `psql` (lihat [cara menjalankan](../../kode/README.md#menjalankan)).

## Menjalankan dan menguji

```text
\cd /tmp/F06-database-relasional-dan-sql
\i kode/01-skema.sql
\i kode/02-seed.sql
\i solusi/latihan-1/solusi.sql
\i solusi/latihan-1/test.sql
```

Hasil yang diharapkan:

```text
NOTICE:  Latihan 1 LULUS
```

## Kenapa solusinya begini

- **Kondisi `status` ada di `ON`, bukan `WHERE`.** Pada `LEFT JOIN`, kondisi di `WHERE` membuang baris yang kolom kanannya `NULL`, sehingga Rina (tanpa pesanan) hilang.
- **`coalesce(..., 0)`** karena `sum` atas nol baris menghasilkan `NULL`, bukan 0.
- **`NOT EXISTS`** menyatakan maksudnya langsung ("tidak ada penjualan PAID") dan tidak terjebak `NULL` seperti `NOT IN`.
- **`HAVING`** menyaring hasil agregasi. `WHERE` berjalan sebelum `GROUP BY` sehingga belum mengenal `sum`.
- **View** dipakai agar `test.sql` bisa memeriksa hasil tanpa menyalin query.
