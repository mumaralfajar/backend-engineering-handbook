# Kode · Modul 24 · Data access 2: relasi & performa query

Project contoh untuk [materi modul ini](../README.md): `bank-data`, lanjutan Modul 23 dengan relasi (`@OneToMany`, `@ManyToOne`, `@ManyToMany`), pengukuran N+1 lewat test yang menghitung statement SQL, projection, `JdbcClient`, index, dan `EXPLAIN` di PostgreSQL 19.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper (disertakan) | mengunduh Maven 3.9.3 | `.\mvnw.cmd -v` |
| PowerShell | 7 | `$PSVersionTable.PSVersion` |
| Docker Desktop | versi terbaru | `docker compose version` |
| PostgreSQL dari `infra/` | 19, port `5432`, database `belajar`, container `belajar-backend-postgres-1` | `docker compose --profile postgres ps` |

Nyalakan database dari folder `infra/` di root repository:

```powershell
docker compose --profile postgres up -d
```

Set `JAVA_HOME` ke JDK 25 sebelum menjalankan Maven.

## Menjalankan

`application.yml` sengaja tidak berisi kredensial. Konfigurasi dev diletakkan di `bank-data\config\`, dibaca Spring Boot dari working directory dan tidak ikut masuk JAR; `application-dev.yml` diabaikan Git lewat `bank-data/.gitignore`. Dari folder `kode/`:

```powershell
Set-Location bank-data
Copy-Item .\config\application-dev.yml.example .\config\application-dev.yml
$env:DB_PASSWORD = "isi-password-postgres-lokal-anda"
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Profile `dev` membuat schema `m24_bank_data` di database `belajar`, menjalankan migration V1 sampai V4, lalu mengisi seed. `show-sql` menyala, sehingga setiap query Hibernate tampak di terminal. Di terminal kedua:

```powershell
Invoke-RestMethod http://localhost:8080/api/v1/customers/CIF-20260001
Invoke-RestMethod "http://localhost:8080/api/v1/branches/1/accounts?size=5"
Invoke-RestMethod "http://localhost:8080/api/v1/accounts/9010000017/entries?size=2"
Invoke-RestMethod "http://localhost:8080/api/v1/branches/1/activity-report?from=2026-01-01&to=2026-12-31&sort=totalDebit&direction=desc"
```

Hasil yang diharapkan: nasabah `Budi Santoso` dengan satu rekening dan dua kontak; satu rekening cabang dengan layanan `E_STATEMENT` dan `MOBILE_BANKING`; dua mutasi terbaru dari tiga; satu baris laporan dengan `totalDebit` `5000000.00`. Parameter `sort=nik` menghasilkan HTTP 400.

Setelah selesai, hentikan aplikasi dengan Ctrl+C dan hapus schema-nya:

```powershell
docker exec belajar-backend-postgres-1 psql -U postgres -d belajar -c "DROP SCHEMA IF EXISTS m24_bank_data CASCADE"
Remove-Item .\config\application-dev.yml
```

Log startup dapat memuat peringatan Flyway bahwa PostgreSQL 19 lebih baru dari versi yang sudah diverifikasi (18). Migration dan validasi schema tetap lulus.

## Menguji

Test project contoh, dari folder `kode/`:

```powershell
Set-Location bank-data
.\mvnw.cmd test
Set-Location ..
```

Test memakai user dan password default dari `infra/.env.example`; ubah lewat `DB_URL`, `DB_USERNAME`, dan `DB_PASSWORD` bila berbeda. Setiap test class membuat schema sementara `m24_*` dan menghapusnya di akhir. `ProductionDefaultsTest` menguji `application.yml` apa adanya, jadi jangan menyetel `SPRING_FLYWAY_LOCATIONS` atau `SPRING_PROFILES_ACTIVE` di shell yang sama.

Semua pemeriksaan modul (50 test, smoke test JAR, skrip `EXPLAIN` lewat `psql`, dan empat solusi), juga dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
LULUS  kode/bank-data (50 test)
LULUS  kode/bank-data (smoke: jar + Flyway seed + V4 CONCURRENTLY + endpoint)
LULUS  kode/operasional (EXPLAIN sebelum dan sesudah index lewat psql)
LULUS  solusi/latihan-1 (6 test)
LULUS  solusi/latihan-2 (6 test)
LULUS  solusi/latihan-3 (5 test)
LULUS  solusi/latihan-4 (1 test)
LULUS  Komentar '// File:' di setiap berkas Java tulisan tangan
LULUS  Tanpa BOM atau byte NUL
SEMUA LULUS (9/9 pemeriksaan Modul 24 Spring Boot).
```

Smoke test dan skrip `EXPLAIN` membuang schema sementaranya lewat `psql` di container `belajar-backend-postgres-1`, sehingga smoke test hanya menerima `DB_URL` berbentuk `jdbc:postgresql://localhost:<port>/<database>`.

## Struktur

```text
bank-data/
├── config/application-dev.yml.example
└── src/
    ├── main/java/com/example/belajar/bankdata/
    │   ├── config/       # bean Clock
    │   ├── domain/       # entity: Customer, Account, AccountEntry, DigitalService, ...
    │   ├── repository/   # JpaRepository, projection, JdbcClient (BranchActivityQuery)
    │   ├── service/      # query read-only dan exception domain
    │   └── web/          # controller, DTO, validasi, ProblemDetail
    ├── main/resources/db/
    │   ├── migration/    # V1, V2 (Modul 23); V3 relasi, V4 index CONCURRENTLY
    │   └── seed/         # R__ khusus dev dan test
    └── test/java/        # 50 test terhadap PostgreSQL; mappingprobe/ berisi mapping sengaja salah
operasional/
├── load-explain-data.sql # 200.000 mutasi fiktif
├── explain-mutasi.sql    # query yang diukur
└── fk-tanpa-index.sql    # mendeteksi foreign key tanpa index
```

Folder `operasional/` dijalankan lewat `psql` di [materi](../README.md) dan oleh `uji.ps1`; `IndexAndExplainTest` memakai skrip yang sama. Package `mappingprobe` di folder test berisi entity dan repository yang sengaja salah untuk membuktikan perilaku `@ManyToOne` EAGER dan projection; ia tidak dipindai aplikasi.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-webmvc`, `-validation`, `-data-jpa`, `-flyway` | dikelola parent 4.2.0 |
| Spring Data JPA | dikelola parent 4.2.0 (4.2.0) |
| Spring JDBC (`JdbcClient`) | dikelola parent 4.2.0 (7.1.0) |
| `flyway-database-postgresql` | dikelola parent 4.2.0 (Flyway 12.11.0) |
| `postgresql` (driver) | dikelola parent 4.2.0 (42.7.14) |
| Hibernate ORM | dikelola parent 4.2.0 (7.4.15.Final) |
| HikariCP | dikelola parent 4.2.0 (7.1.0) |
| `spring-boot-starter-data-jpa-test`, `-webmvc-test`, `-flyway-test` | dikelola parent 4.2.0 |
