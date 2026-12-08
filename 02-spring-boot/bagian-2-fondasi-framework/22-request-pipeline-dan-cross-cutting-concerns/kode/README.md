# Kode · Modul 22 · Request pipeline & cross-cutting concerns

Project contoh untuk [materi modul ini](../README.md): aplikasi transfer fiktif **PT Bank Kenari Contoh** dengan filter correlation ID, access log, CORS, `HandlerInterceptor`, aspect audit, log JSON, dan propagasi MDC ke task `@Async`.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper (disertakan) | mengunduh Maven 3.9.3 | `.\mvnw.cmd -v` |
| PowerShell | 7 | `$PSVersionTable.PSVersion` |

Tidak perlu Docker atau service dari `infra/`. Set `JAVA_HOME` ke JDK 25 sebelum menjalankan Maven.

## Menjalankan

```powershell
Set-Location bank-pipeline
.\mvnw.cmd spring-boot:run
```

Di terminal kedua:

```powershell
Invoke-WebRequest http://localhost:8080/api/v1/transfers -Method Post -ContentType 'application/json' `
  -Headers @{ 'X-Channel' = 'TELLER'; 'X-Correlation-Id' = 'demo-0001' } `
  -Body '{"referenceId":"TRX-DEMO-1","sourceAccount":"9010000017","targetAccount":"9020000015","amountIdr":25000.00}'
```

Hasil yang diharapkan: status `201`, header `X-Correlation-Id: demo-0001`, dan di terminal server beberapa baris JSON yang semuanya memuat `"correlationId":"demo-0001"`.

Untuk membandingkan CORS di lapisan Spring MVC:

```powershell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=cors-mvc"
```

## Menguji

Test project contoh, dari folder `kode/`:

```powershell
Set-Location bank-pipeline
.\mvnw.cmd test
Set-Location ..
```

Semua pemeriksaan modul (kode, smoke test jar, dan 4 solusi), juga dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
LULUS  kode/bank-pipeline (38 test)
LULUS  kode/bank-pipeline (smoke: jar, header, log JSON)
LULUS  solusi/latihan-1 (3 test)
LULUS  solusi/latihan-2 (4 test)
LULUS  solusi/latihan-3 (2 test)
LULUS  solusi/latihan-4 (2 test)
SEMUA LULUS (6/6 pemeriksaan Modul 22 Spring Boot).
```

Smoke test menjalankan jar dengan `--server.port=0` sehingga tidak bentrok dengan aplikasi lain.

## Struktur

```text
bank-pipeline/src/main/java/com/example/belajar/pipeline/
├── audit/     # @Audited dan AuditAspect
├── config/    # urutan filter, CORS, interceptor, async, clock
├── domain/    # transfer, batch, notifikasi
├── logging/   # correlation ID, access log, MdcTaskDecorator
└── web/       # controller, exception handler, filter kanal, interceptor
```

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-webmvc` | dikelola parent 4.2.0 |
| `spring-boot-starter-validation` | dikelola parent 4.2.0 |
| `spring-boot-starter-aspectj` | dikelola parent 4.2.0 (membawa `aspectjweaver` 1.9.27) |
| `spring-boot-starter-webmvc-test` | dikelola parent 4.2.0 |
