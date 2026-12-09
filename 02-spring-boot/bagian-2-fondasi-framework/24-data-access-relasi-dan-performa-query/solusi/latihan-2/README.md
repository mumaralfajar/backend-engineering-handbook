# Solusi · Latihan 2 · N+1 pada daftar pinjaman: fetch join, entity graph, dan batch size

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper dari `kode/bank-data` | mengunduh Maven 3.9.3 | `..\..\kode\bank-data\mvnw.cmd -v` |
| Docker Desktop | versi terbaru | `docker compose version` |
| PostgreSQL dari `infra/` | 19 | `docker compose --profile postgres up -d` dari folder `infra/` |

Set `JAVA_HOME` ke JDK 25. Test memakai database `belajar` di `localhost:5432` dengan user dan password default dari `infra/.env.example`; ubah lewat `DB_URL`, `DB_USERNAME`, dan `DB_PASSWORD` bila berbeda. Setiap test membuat schema sementara `m24_l2_*` dan menghapusnya setelah selesai.

## Menjalankan

Solusi ini dibuktikan lewat test, tidak perlu dijalankan sebagai server.

## Menguji

Dari folder solusi ini:

```powershell
..\..\kode\bank-data\mvnw.cmd -B -f pom.xml clean test
```

Hasil yang diharapkan:

```text
Tests run: 6, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/java/.../latihan2/Loan.java            # LAZY + @BatchSize pada koleksi
src/main/java/.../latihan2/LoanRepository.java  # versi naif, fetch join, entity graph, halaman
src/main/resources/db/migration/V1__init_loans.sql
src/test/java/.../latihan2/Latihan2QueryCountTest.java
```

## Kenapa solusinya begini

Test menghitung statement SQL lewat `SqlRecorder`, bukan menebak. Versi naif menghasilkan 1 + 6 query untuk enam pinjaman; fetch join dan entity graph menghasilkan satu query. Keduanya benar, dan keduanya sah dipakai: fetch join cocok bila query-nya memang khusus, entity graph cocok bila Anda ingin tetap memakai derived query.

Untuk halaman, `borrower` (`@ManyToOne`) di-fetch join karena tidak menggandakan baris, sehingga `LIMIT` tetap dikerjakan database. Agunan (`@OneToMany`) tidak di-join: `@BatchSize(size = 20)` memuat agunan seluruh halaman dalam satu query `= any (?)`, jadi totalnya tiga query (halaman, hitungan, agunan) berapa pun isi halamannya sampai 20 baris.

Dua test terakhir menjaga jebakan pagination: mengurutkan menurut kolom agunan memaksa Hibernate melakukan pagination di memori JVM, dan karena `fail_on_pagination_over_collection_fetch` bernilai `true`, query itu ditolak keras. Mengurutkan menurut kolom induk tetap bisa di-paginate di database.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-data-jpa`, `-flyway`, `-data-jpa-test`, `-flyway-test` | dikelola parent 4.2.0 (Hibernate 7.4.15.Final) |
| `flyway-database-postgresql` | dikelola parent 4.2.0 (12.11.0) |
| `postgresql` (driver) | dikelola parent 4.2.0 (42.7.14) |
