# Solusi · Latihan 4 · Correlation ID ke thread dan service lain

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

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
src/main/java/.../latihan4/
├── MdcPropagation.java                  # pembungkus Callable
├── CorrelationIdClientInterceptor.java  # header untuk panggilan keluar
└── BalanceGateway.java
src/test/java/.../latihan4/BalanceGatewayTest.java
```

## Kenapa solusinya begini

Ada dua batas yang harus diseberangi. Batas thread: `Executors.newVirtualThreadPerTaskExecutor()` tidak dikelola Spring, jadi bean `TaskDecorator` tidak berlaku dan task dibungkus sendiri. `wrap` dipanggil di thread pemanggil, karena di situlah MDC masih terisi. Batas proses: MDC tidak ikut lewat jaringan, jadi `ClientHttpRequestInterceptor` menuliskannya menjadi header.

Interceptor dipasang pada satu `RestClient` yang memanggil service internal. Jangan memasangnya secara membabi buta pada client ke pihak luar tanpa memutuskan bahwa ID internal boleh keluar.

Server tiruan memakai `HttpServer` bawaan JDK pada port 0, sehingga test tidak butuh library tambahan dan tidak bentrok port.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-webmvc` | dikelola parent 4.2.0 |
| `spring-boot-starter-webmvc-test` | dikelola parent 4.2.0 |
