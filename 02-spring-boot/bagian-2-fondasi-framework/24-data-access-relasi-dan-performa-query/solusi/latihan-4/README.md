# Solusi · Latihan 4 · Index, `EXPLAIN (ANALYZE, BUFFERS)`, dan migration `CONCURRENTLY`

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper dari `kode/bank-data` | mengunduh Maven 3.9.3 | `..\..\kode\bank-data\mvnw.cmd -v` |
| Docker Desktop | versi terbaru | `docker compose version` |
| PostgreSQL dari `infra/` | 19 | `docker compose --profile postgres up -d` dari folder `infra/` |

Set `JAVA_HOME` ke JDK 25. Test memakai database `belajar` di `localhost:5432` dengan user dan password default dari `infra/.env.example`; ubah lewat `DB_URL`, `DB_USERNAME`, dan `DB_PASSWORD` bila berbeda. Setiap test membuat schema sementara `m24_l4_*` dan menghapusnya setelah selesai.

## Menjalankan

Solusi ini dibuktikan lewat test, tidak perlu dijalankan sebagai server.

## Menguji

Dari folder solusi ini:

```powershell
..\..\kode\bank-data\mvnw.cmd -B -f pom.xml clean test
```

Hasil yang diharapkan:

```text
Tests run: 1, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/resources/db/migration/V1__init_installments.sql                 # tabel tanpa index
src/main/resources/db/migration/V2__index_loan_installments_loan_id.sql     # index foreign key CONCURRENTLY
src/main/resources/db/migration/V3__index_loan_installments_pending_due.sql # partial index CONCURRENTLY
src/test/java/.../latihan4/Latihan4IndexTest.java                         # plan sebelum V2 dan sesudah V3
```

## Kenapa solusinya begini

Test menjalankan Flyway sampai V1, mengisi 100.000 angsuran, mengambil plan, lalu menjalankan V2 serta V3 dan mengambil plan lagi. Dua query diuji karena butuh dua jenis index.

Query pertama mencari angsuran satu pinjaman (`loan_id = ?`). Index biasa pada foreign key cukup; setelahnya PostgreSQL memilih Bitmap Index Scan karena satu pinjaman punya 100 angsuran yang tersebar di tabel. Test menerima Index Scan maupun Bitmap Index Scan karena pemilihan di antara keduanya bergantung pada statistik, tetapi menolak Seq Scan.

Query kedua mencari 50 angsuran `PENDING` yang paling dulu jatuh tempo. Hanya 2% angsuran berstatus `PENDING`, jadi index parsial `(due_date, id) WHERE status = 'PENDING'` jauh lebih kecil dari index penuh dan sudah terurut sesuai `ORDER BY`: plan tidak punya node Sort. Predikat query harus mengimplikasikan predikat index; mengganti `status = 'PENDING'` menjadi `status <> 'PAID'` akan membuat index ini tidak dipakai. Test juga memeriksa bahwa query mengembalikan 50 baris, karena plan untuk hasil kosong tidak membuktikan apa pun.

Kedua index dibuat `CONCURRENTLY` dalam file migration terpisah (satu index per file non-transaksional, lengkap dengan konfigurasi `flyway.postgresql.transactional.lock=false` di Flyway) supaya kegagalan dan retry pada index kedua tidak membangun ulang index pertama yang sudah valid. Test juga memeriksa lewat `pg_index` bahwa keduanya valid, bukan `INVALID` sisa percobaan gagal.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `flyway-core` | dikelola parent 4.2.0 (12.11.0) |
| `flyway-database-postgresql` | dikelola parent 4.2.0 (12.11.0) |
| `postgresql` (driver) | dikelola parent 4.2.0 (42.7.14) |
| `spring-boot-starter-test` | dikelola parent 4.2.0 |
