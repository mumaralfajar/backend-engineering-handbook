# Solusi · Latihan 4 · Persistence context, dirty checking, dan REST

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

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
Tests run: 5, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/java/.../latihan4/SavingsGoal.java
src/main/java/.../latihan4/SavingsGoalService.java      # transaksi dan penerjemahan 23505
src/main/java/.../latihan4/SavingsGoalController.java   # validasi input
src/main/java/.../latihan4/SavingsGoalResponse.java     # DTO response
src/test/java/.../latihan4/Latihan4ApiTest.java         # 3 test
src/test/java/.../latihan4/Latihan4PersistenceStateTest.java   # 2 test
```

## Kenapa solusinya begini

`updateDailyAutoDebit` tidak memanggil `save()`: entity yang dimuat di dalam `@Transactional` berstatus Managed. Karena response `PATCH` dibentuk dari object di memory, test membaca ulang lewat `GET`. Tanpa itu, menghapus `@Transactional` tidak ketahuan.

Service mengembalikan `SavingsGoalResponse`, bukan entity, agar bentuk API tidak ikut berubah saat tabel berubah. `spring.mvc.problemdetails.enabled: true` membuat `ResponseStatusException` dan error validasi dijawab sebagai `application/problem+json` tanpa menulis exception handler.

Input diperiksa sebelum transaksi. Nomor rekening hanya digit karena ikut membentuk header `Location`; nominal dibatasi sesuai `NUMERIC(19, 2)`; dan `produces` pada mapping menolak `Accept` XML atau ber-charset selain UTF-8 sebelum ada data tersimpan. Perlindungan itu tidak menyeluruh; batasnya dijelaskan di Langkah 5 materi.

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
| `spring-boot-starter-webmvc` | dikelola parent 4.2.0 |
| `spring-boot-starter-validation` | dikelola parent 4.2.0 |
| `spring-boot-starter-webmvc-test` | dikelola parent 4.2.0 |
