# Solusi · Latihan 2 · Derived query, JPQL projection, dan `@Modifying`

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper dari `kode/bank-data` | mengunduh Maven 3.9.3 | `..\..\kode\bank-data\mvnw.cmd -v` |
| Docker Desktop | versi terbaru | `docker compose version` |
| PostgreSQL dari `infra/` | 19 | `docker compose --profile postgres up -d` dari folder `infra/` |

Set `JAVA_HOME` ke JDK 25. Test memakai database `belajar` di `localhost:5432` dengan user dan password default dari `infra/.env.example`; ubah lewat `DB_URL`, `DB_USERNAME`, dan `DB_PASSWORD` bila berbeda. Setiap test class membuat schema sementara `m23_*` dan menghapusnya setelah selesai.

## Menjalankan

Solusi ini dibuktikan lewat test, tidak perlu dijalankan sebagai server.

## Menguji

Dari folder solusi ini:

```powershell
..\..\kode\bank-data\mvnw.cmd -B -f pom.xml clean test
```

Hasil yang diharapkan:

```text
Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/java/.../latihan2/CustomerAccountRepository.java
src/main/java/.../latihan2/CustomerAccountSummary.java   # record projection
src/main/resources/db/migration/V1__init_customer_accounts.sql
src/test/java/.../latihan2/Latihan2RepositoryTest.java
```

## Kenapa solusinya begini

Filter sederhana ditulis sebagai derived query karena nama method-nya masih terbaca dan divalidasi saat startup. Daftar per segmen memakai constructor projection supaya hasilnya tidak masuk persistence context. `COALESCE` membuat CIF tanpa rekening aktif menghasilkan `0`, bukan `null`.

Pembekuan massal memakai satu `UPDATE`, bukan memuat lalu mengubah entity satu per satu. Karena bulk update melewati persistence context, `clearAutomatically = true` wajib: tanpanya test membaca ulang status `ACTIVE` yang basi. Data test sengaja memuat rekening beku milik CIF yang diuji dan rekening aktif milik CIF lain; tanpa keduanya, filter status atau CIF bisa terhapus tanpa ada test yang gagal. Setiap test mengisi ulang tabel di `@BeforeEach`, sehingga urutan eksekusi tidak memengaruhi hasil.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-data-jpa` | dikelola parent 4.2.0 |
| `spring-boot-starter-flyway` | dikelola parent 4.2.0 |
| `flyway-database-postgresql` | dikelola parent 4.2.0 (12.11.0) |
| `postgresql` (driver) | dikelola parent 4.2.0 (42.7.14) |
| `spring-boot-starter-data-jpa-test` | dikelola parent 4.2.0 |
| `spring-boot-starter-flyway-test` | dikelola parent 4.2.0 |
