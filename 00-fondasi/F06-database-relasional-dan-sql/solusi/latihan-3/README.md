# Solusi · Latihan 3 · CTE dan window function

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Prasyarat

Service `postgres` dari `infra/` berjalan, folder modul sudah disalin ke container, dan Anda ada di dalam `psql` (lihat [cara menjalankan](../../kode/README.md#menjalankan)).

## Menjalankan dan menguji

```text
\cd /tmp/F06-database-relasional-dan-sql
\i kode/01-skema.sql
\i kode/02-seed.sql
\i solusi/latihan-3/solusi.sql
\i solusi/latihan-3/test.sql
```

Hasil yang diharapkan:

```text
NOTICE:  Latihan 3 LULUS
```

## Kenapa solusinya begini

- **CTE bertahap** (`sold` lalu `ranked`) membuat tiap langkah bisa dijalankan dan diperiksa sendiri.
- **Filter `pos <= 2` ada di query luar** karena window function tidak boleh dipakai di `WHERE`.
- **`row_number` dengan `ORDER BY qty DESC, title`** menjamin tepat dua baris dan hasil yang sama setiap dijalankan. Bila buku yang seri harus ikut semua, pakai `rank`.
- **Bulan dihitung setelah konversi ke `Asia/Jakarta`.** Pesanan pukul 18:30 UTC tanggal 30 November sudah masuk Desember di Jakarta. Pesanan itu berstatus `PENDING` sehingga tidak mengubah angka di sini, tetapi aturannya tetap harus benar.
