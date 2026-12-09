# Solusi · Latihan 1 · Entity mapping, generation strategy, dan constraint

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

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
src/main/java/.../latihan1/BankProduct.java        # SEQUENCE
src/main/java/.../latihan1/Beneficiary.java        # UUID v7
src/main/resources/db/migration/V1__init_products_and_beneficiaries.sql
src/test/java/.../latihan1/Latihan1MappingTest.java
```

## Kenapa solusinya begini

`BankProduct` adalah data referensi yang jarang bertambah, sehingga ID angka dari sequence mudah dibaca operator. `Beneficiary` dibuat oleh nasabah dan bisa banyak; UUID v7 dibuat di aplikasi dan tetap terurut di index.

Keunikan beneficiary diletakkan di database sebagai `UNIQUE (bank_code, account_number)`, bukan dicek dengan `SELECT` lebih dulu. Dua request bersamaan bisa sama-sama lolos dari `SELECT`, tetapi tidak dari constraint. Test mencoba kombinasi yang sama dan yang berbeda bank, lalu memeriksa SQLState, bukan hanya jenis exception.

`CHECK (min_opening_deposit >= 0)` diuji lewat entity agar terlihat bahwa database tetap menolak walaupun constructor Java tidak memeriksanya.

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
