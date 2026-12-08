# Kode · Modul F06 · Database relasional & SQL

Skrip SQL contoh untuk [materi modul ini](../README.md). Domainnya toko buku fiktif, semua data karangan.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Docker Desktop | versi yang mendukung `docker compose` v2 | `docker compose version` |
| Service `postgres` dari `infra/` | PostgreSQL 19 (image `pgvector/pgvector:0.8.7-pg19-trixie`) | `docker compose --profile postgres ps` dari folder `infra/` |

`psql` dan `pgbench` dipakai dari dalam container, jadi Anda tidak perlu memasang PostgreSQL di Windows.

## Menjalankan

Dari folder `infra/`:

```powershell
docker compose --profile postgres up -d
docker compose --profile postgres cp ..\00-fondasi\F06-database-relasional-dan-sql postgres:/tmp/
docker compose --profile postgres exec postgres psql -U postgres -d belajar
```

Perintah `cp` menyalin folder modul ke dalam container. Ulangi perintah itu setiap kali Anda mengubah file `.sql` di Windows.

Di dalam `psql`:

```text
\cd /tmp/F06-database-relasional-dan-sql/kode
\i 01-skema.sql
\i 02-seed.sql
\i 03-join-agregasi.sql
```

Tekan `q` bila hasil query dibuka di pager, dan ketik `\q` untuk keluar dari `psql`.

## Daftar skrip

| File | Isi | Mengubah data seed? |
|---|---|---|
| `01-skema.sql` | Membuat ulang schema `toko` | Menghapus semua isi schema `toko` |
| `02-seed.sql` | Data contoh; jalankan sekali setelah `01` | Mengisi |
| `03-join-agregasi.sql` | DML, `JOIN`, `GROUP BY`, `HAVING` | Tidak (di-`ROLLBACK`) |
| `04-subquery-cte-window.sql` | Subquery, CTE, window function, zona waktu | Tidak |
| `05-normalisasi.sql` | 1NF sampai 3NF dengan temporary table | Tidak |
| `06-index-explain.sql` | Tabel uji 200.000 baris dan `EXPLAIN` | Menambah tabel `stock_movements` |
| `07-transaksi.sql` | Atomicity, constraint, `SAVEPOINT` | Tidak. Dua `ERROR` di keluarannya memang disengaja |
| `08-kesalahan-umum.sql` | Pasangan query salah dan benar | Tidak |
| `latihan-2-data.sql` | Bahan Latihan 2 | Menambah tabel `purchase_sheet` |
| `isolation/` | Demo dua sesi | Memakai tabel `demo_*` sendiri |

## Demo isolation level

Manual (disarankan): buka **dua** terminal PowerShell, masuk ke `psql` di keduanya (perintah `exec` di atas), sebut terminal A dan B. Sebelum setiap skenario, jalankan ini dari salah satu terminal:

```text
\i /tmp/F06-database-relasional-dan-sql/kode/isolation/00-siapkan.sql
```

Lalu buka salah satu file `1-…`, `2-…`, atau `3-…` di editor, dan salin tiap blok ke terminal sesuai labelnya. Jangan menjalankan file itu dengan `\i`, karena semua perintah akan masuk ke satu sesi.

## Menguji

Demo otomatis memutar ulang anomali dari satu sesi dan memeriksa hasilnya dengan `ASSERT`. Dari folder `infra/`:

```powershell
docker compose --profile postgres exec postgres psql -U postgres -d belajar -v ON_ERROR_STOP=1 -f /tmp/F06-database-relasional-dan-sql/kode/isolation/demo-otomatis.sql
```

Hasil yang diharapkan (di antara baris keluaran lain):

```text
NOTICE:  dirty read        : B membaca 10, bukan 0 yang belum di-commit
NOTICE:  read committed    : 10 lalu 7
NOTICE:  repeatable read   : 7 lalu 7
NOTICE:  lost update       : 2 buku terjual, stok akhir 9
NOTICE:  update atomik     : stok akhir 8
NOTICE:  write skew REPEATABLE READ: petugas tersisa 0, error -
NOTICE:  write skew SERIALIZABLE   : petugas tersisa 1, error 40001
```

Di output sebenarnya, `psql -f` menambahkan awalan nama file dan nomor baris di depan `NOTICE`.

Pengujian latihan ada di folder `solusi/latihan-N/`.

## Struktur

```text
kode/
├── 01-skema.sql … 08-kesalahan-umum.sql
├── latihan-2-data.sql
└── isolation/
    ├── 00-siapkan.sql
    ├── 1-non-repeatable-read.sql
    ├── 2-lost-update.sql
    ├── 3-write-skew.sql
    └── demo-otomatis.sql
```

## Versi dependency

| Komponen | Versi |
|---|---|
| Image PostgreSQL di `infra/` | `pgvector/pgvector:0.8.7-pg19-trixie` |
| Extension `dblink` | bawaan PostgreSQL |
