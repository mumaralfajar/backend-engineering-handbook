# Kode · Modul 23 · Data access 1: ORM & migrations

Project contoh untuk [materi modul ini](../README.md): `bank-data`, API rekening fiktif **PT Bank Kenari Contoh** dengan Spring Data JPA, Hibernate 7, dan Flyway di PostgreSQL 19.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper (disertakan) | mengunduh Maven 3.9.3 | `.\mvnw.cmd -v` |
| PowerShell | 7 | `$PSVersionTable.PSVersion` |
| Docker Desktop | versi terbaru | `docker compose version` |
| PostgreSQL dari `infra/` | 19, port `5432`, database `belajar` | `docker compose --profile postgres ps` |

Nyalakan database dari folder `infra/` di root repository:

```powershell
docker compose --profile postgres up -d
```

Set `JAVA_HOME` ke JDK 25 sebelum menjalankan Maven.

## Menjalankan

`src/main/resources/application.yml` sengaja tidak berisi kredensial. Konfigurasi dev diletakkan di `bank-data\config\`, yang dibaca Spring Boot dari working directory dan tidak ikut masuk JAR. File `application-dev.yml` diabaikan Git lewat `bank-data/.gitignore`. Dari folder `kode/`:

```powershell
Set-Location bank-data
Copy-Item .\config\application-dev.yml.example .\config\application-dev.yml
$env:DB_PASSWORD = "isi-password-postgres-lokal-anda"
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Profile `dev` membuat schema `m23_bank_data` di database `belajar` dan mengisinya dengan seed. Di terminal kedua:

```powershell
Invoke-RestMethod http://localhost:8080/api/v1/accounts/9010000017
```

Hasil yang diharapkan: `accountNumber` bernilai `9010000017`, `balance` `15000000.00`, dan `status` `ACTIVE`.

Log startup dapat memuat peringatan Flyway bahwa PostgreSQL 19 lebih baru dari versi yang sudah diverifikasi (18). Migration dan validasi schema di modul ini tetap lulus.

## Menguji

Test project contoh, dari folder `kode/`:

```powershell
Set-Location bank-data
.\mvnw.cmd test
Set-Location ..
```

Test memakai user dan password default dari `infra/.env.example`; ubah lewat `DB_URL`, `DB_USERNAME`, dan `DB_PASSWORD` bila berbeda. `ProductionDefaultsTest` menguji `application.yml` apa adanya, jadi jangan menyetel `SPRING_FLYWAY_LOCATIONS` atau `SPRING_PROFILES_ACTIVE` di shell yang sama.

Semua pemeriksaan modul (kode, smoke test JAR, dan empat solusi), juga dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
LULUS  kode/bank-data (30 test)
LULUS  kode/bank-data (smoke: jar + Flyway seed + GET account)
LULUS  solusi/latihan-1 (4 test)
LULUS  solusi/latihan-2 (4 test)
LULUS  solusi/latihan-3 (3 test)
LULUS  solusi/latihan-4 (5 test)
LULUS  Komentar '// File:' di setiap berkas Java tulisan tangan
SEMUA LULUS (7/7 pemeriksaan Modul 23 Spring Boot).
```

Smoke test menjalankan JAR di port acak. Ia membuang schema sementaranya lewat `psql` di container `belajar-backend-postgres-1`, sehingga hanya menerima `DB_URL` berbentuk `jdbc:postgresql://localhost:5432/<database>`.

## Struktur

```text
bank-data/
├── config/application-dev.yml.example
└── src/
    ├── main/java/com/example/belajar/bankdata/
    │   ├── config/       # bean Clock
    │   ├── domain/       # entity dan enum
    │   ├── repository/   # JpaRepository dan projection
    │   ├── service/      # transaksi dan exception domain
    │   └── web/          # controller, DTO, validasi, ProblemDetail
    ├── main/resources/db/
    │   ├── migration/    # V1, V2
    │   └── seed/         # R__ khusus dev dan test
    └── test/java/        # 30 test terhadap PostgreSQL
```

Folder `operasional/`, di sebelah `bank-data/`, berisi SQL rujukan untuk [materi](../README.md): pemisahan akun database dan contoh migration non-transaksional. Aplikasi, test, dan `uji.ps1` tidak menjalankannya.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-webmvc`, `-validation`, `-data-jpa`, `-flyway` | dikelola parent 4.2.0 |
| `flyway-database-postgresql` | dikelola parent 4.2.0 (Flyway 12.11.0) |
| `postgresql` (driver) | dikelola parent 4.2.0 (42.7.14) |
| Hibernate ORM | dikelola parent 4.2.0 (7.4.15.Final) |
| HikariCP | dikelola parent 4.2.0 (7.1.0) |
| `spring-boot-starter-data-jpa-test`, `-webmvc-test`, `-flyway-test` | dikelola parent 4.2.0 |
