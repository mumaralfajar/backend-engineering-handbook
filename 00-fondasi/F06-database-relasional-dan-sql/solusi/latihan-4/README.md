# Solusi · Latihan 4 · Index untuk query gudang

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Prasyarat

Service `postgres` dari `infra/` berjalan, folder modul sudah disalin ke container, dan Anda ada di dalam `psql` (lihat [cara menjalankan](../../kode/README.md#menjalankan)).

## Menjalankan dan menguji

```text
\cd /tmp/F06-database-relasional-dan-sql
\i kode/01-skema.sql
\i kode/02-seed.sql
\i kode/06-index-explain.sql
\i solusi/latihan-4/solusi.sql
\i solusi/latihan-4/test.sql
```

Hasil yang diharapkan:

```text
NOTICE:  Latihan 4 LULUS
```

## Kenapa solusinya begini

- **Sebelum:** planner memakai index `moved_at`, membaca seluruh bulan Maret, lalu membuang lebih dari 22.000 baris dengan `Filter`.
- **Sesudah:** index `(warehouse_code, moved_at)` membuat kedua kondisi menjadi `Index Cond`, jadi yang dibaca hanya baris yang memang dibutuhkan.
- **Urutan kolom:** kolom dengan `=` di depan, kolom rentang di belakang. Dengan urutan terbalik, rentang waktu di depan tetap memaksa database menyusuri semua gudang pada rentang itu.
- Angka `cost` dan waktu di mesin Anda akan berbeda. Yang dinilai adalah nama index di plan.
