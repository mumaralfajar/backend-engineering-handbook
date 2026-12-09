# Solusi · Latihan 3 · Flyway V1/V2 dan repeatable seed

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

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
Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/resources/db/migration/V1__create_atm_cards.sql
src/main/resources/db/migration/V2__add_daily_atm_limit.sql
src/main/resources/db/seed/R__seed_atm_cards.sql
src/test/java/.../latihan3/Latihan3MigrationTest.java
```

## Kenapa solusinya begini

Kolom baru ditambahkan di `V2`, bukan dengan menyunting `V1`, karena `V1` yang sudah pernah dijalankan dikunci oleh checksum. `DEFAULT` membuat `NOT NULL` aman untuk baris lama.

`R__` yang checksum-nya tidak berubah dilewati Flyway, sehingga memanggil `migrate()` dua kali tidak menguji apa pun. Test karena itu mengeksekusi isi script langsung dengan `ResourceDatabasePopulator`, setelah mengubah satu baris. Hasilnya membuktikan dua hal: tidak ada baris ganda dan perubahan tidak tertimpa. Hapus `ON CONFLICT` dan test ini gagal. Nilai yang diubah dikembalikan di `finally` agar test lain tidak terpengaruh.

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
