# Solusi · Latihan 3 · Projection dan `JdbcClient` untuk laporan ATM

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper dari `kode/bank-data` | mengunduh Maven 3.9.3 | `..\..\kode\bank-data\mvnw.cmd -v` |
| Docker Desktop | versi terbaru | `docker compose version` |
| PostgreSQL dari `infra/` | 19 | `docker compose --profile postgres up -d` dari folder `infra/` |

Set `JAVA_HOME` ke JDK 25. Test memakai database `belajar` di `localhost:5432` dengan user dan password default dari `infra/.env.example`; ubah lewat `DB_URL`, `DB_USERNAME`, dan `DB_PASSWORD` bila berbeda. Setiap test membuat schema sementara `m24_l3_*` dan menghapusnya setelah selesai.

## Menjalankan

Solusi ini dibuktikan lewat test, tidak perlu dijalankan sebagai server.

## Menguji

Dari folder solusi ini:

```powershell
..\..\kode\bank-data\mvnw.cmd -B -f pom.xml clean test
```

Hasil yang diharapkan:

```text
Tests run: 5, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/java/.../latihan3/AtmTransactionRepository.java # interface dan record projection
src/main/java/.../latihan3/TerminalReportQuery.java      # JdbcClient, parameter bernama, allow-list
src/main/resources/db/migration/V1__init_atm_transactions.sql
src/test/java/.../latihan3/Latihan3ProjectionAndJdbcTest.java
```

## Kenapa solusinya begini

Interface projection dipakai untuk daftar transaksi satu terminal karena pemanggil hanya butuh tiga kolom; test memeriksa SQL yang dikirim Hibernate tidak memuat kolom lain. Agregat per terminal memakai record projection lewat constructor expression JPQL, jadi penjumlahan dikerjakan database.

Laporan dengan `FILTER` dan ambang nominal ditulis dalam SQL lewat `JdbcClient`, dengan parameter bernama (`:from`, `:to`, dan `:minAmount`). Nama kolom urutan tidak bisa menjadi parameter, jadi `SORTABLE` memetakan kunci dari client ke fragmen SQL milik kita. Kunci di luar allow-list ditolak sebelum SQL dibuat (`IllegalArgumentException` dari method, yang diterjemahkan proxy `@Repository` menjadi `InvalidDataAccessApiUsageException`); test mencoba `null`, `nik`, string berisi `DROP TABLE`, string kosong, dan `TOTALCOUNT` (huruf besar, yang bukan kunci sah), lalu memastikan tabel tetap utuh. Nominal tetap `BigDecimal`, tidak pernah `double`.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-data-jpa`, `-flyway`, `-data-jpa-test`, `-flyway-test` | dikelola parent 4.2.0 (Hibernate 7.4.15.Final) |
| `flyway-database-postgresql` | dikelola parent 4.2.0 (12.11.0) |
| `postgresql` (driver) | dikelola parent 4.2.0 (42.7.14) |
