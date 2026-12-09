# Solusi · Latihan 1 · Relasi `@OneToMany`, `@ManyToOne`, dan `@ManyToMany`

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper dari `kode/bank-data` | mengunduh Maven 3.9.3 | `..\..\kode\bank-data\mvnw.cmd -v` |
| Docker Desktop | versi terbaru | `docker compose version` |
| PostgreSQL dari `infra/` | 19 | `docker compose --profile postgres up -d` dari folder `infra/` |

Set `JAVA_HOME` ke JDK 25. Test memakai database `belajar` di `localhost:5432` dengan user dan password default dari `infra/.env.example`; ubah lewat `DB_URL`, `DB_USERNAME`, dan `DB_PASSWORD` bila berbeda. Setiap test membuat schema sementara `m24_l1_*` dan menghapusnya setelah selesai.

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
src/main/java/.../latihan1/Branch.java        # sisi inverse, cascade, orphanRemoval
src/main/java/.../latihan1/Officer.java       # sisi pemilik, LAZY, Set
src/main/java/.../latihan1/Certification.java # data referensi
src/main/resources/db/migration/V1__init_officers.sql
src/test/java/.../latihan1/Latihan1RelationTest.java
```

## Kenapa solusinya begini

Satu cabang punya banyak petugas (`@OneToMany` dan `@ManyToOne`), dan satu petugas punya banyak sertifikasi yang dipakai banyak petugas (`@ManyToMany`).

`Officer.branch` adalah sisi pemilik karena kolom `branch_id` ada di tabel `officers`. `Branch.officers` memakai `mappedBy`, jadi hanya cermin. Test membuktikannya: menambahkan petugas ke `List` milik cabang lain tanpa mengubah `Officer.branch` tidak menghasilkan UPDATE, sedangkan `moveTo` memindahkan foreign key. `@ManyToOne` ditulis `LAZY` secara eksplisit karena bawaannya `EAGER`; test memeriksa default tiap anotasi lewat reflection, bukan hanya menyatakannya.

`Branch` memakai `cascade = ALL` dan `orphanRemoval = true` karena petugas tidak punya hidup di luar cabangnya. `Certification` tidak di-cascade: ia data referensi bersama, jadi menghapus petugas tidak boleh menghapus sertifikasinya. Test `orphanRemoval` memeriksa urutan DELETE (baris penghubung dulu, baru petugas) dan test lain memastikan melepas satu sertifikasi dari `Set` menghapus tepat satu baris penghubung, bukan semuanya.

Kedua sisi relasi diisi lewat `addOfficer`, dan constructor `Officer` sengaja package-private supaya tidak ada petugas yang terhubung hanya di satu sisi. Index untuk `officers.branch_id` ditulis sendiri di migration karena PostgreSQL tidak membuatnya.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-data-jpa`, `-flyway`, `-data-jpa-test`, `-flyway-test` | dikelola parent 4.2.0 (Hibernate 7.4.15.Final) |
| `flyway-database-postgresql` | dikelola parent 4.2.0 (12.11.0) |
| `postgresql` (driver) | dikelola parent 4.2.0 (42.7.14) |
