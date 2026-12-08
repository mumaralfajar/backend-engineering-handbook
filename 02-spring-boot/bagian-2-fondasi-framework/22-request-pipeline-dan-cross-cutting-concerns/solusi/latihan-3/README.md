# Solusi · Latihan 3 · Self-invocation dan urutan aspect

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper dari `kode/bank-pipeline` | mengunduh Maven 3.9.3 | `..\..\kode\bank-pipeline\mvnw.cmd -v` |

Tidak perlu Docker atau service dari `infra/`. Set `JAVA_HOME` ke JDK 25.

## Menjalankan

Solusi ini dibuktikan lewat test, tidak perlu dijalankan sebagai server.

## Menguji

Dari folder solusi ini:

```powershell
..\..\kode\bank-pipeline\mvnw.cmd -f pom.xml test
```

Hasil yang diharapkan:

```text
Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/java/.../latihan3/
├── Latihan3Application.java
├── Traced.java, Journal.java
├── OuterAspect.java, InnerAspect.java
├── StatementService.java
└── StatementBatchService.java
src/test/java/.../latihan3/AspectOrderTest.java
```

## Kenapa solusinya begini

Loop dipindah ke `StatementBatchService`. Panggilan `statementService::generate` mengenai proxy milik bean lain, sehingga aspect berjalan untuk setiap item. Ini opsi yang disarankan dokumentasi Spring dibanding self-injection atau `AopContext.currentProxy()`, yang membuat kode bisnis bergantung pada mekanisme proxy.

`@Order(1)` dan `@Order(2)` ditulis eksplisit karena urutan dua aspect tanpa order tidak dijamin. `Journal` adalah bean biasa agar test bisa memeriksa urutan kejadian tanpa membaca log.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-webmvc` | dikelola parent 4.2.0 |
| `spring-boot-starter-aspectj` | dikelola parent 4.2.0 |
| `spring-boot-starter-webmvc-test` | dikelola parent 4.2.0 |
