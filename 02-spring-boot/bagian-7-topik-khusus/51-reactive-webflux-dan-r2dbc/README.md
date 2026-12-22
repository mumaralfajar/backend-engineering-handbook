# Modul 51 — Reactive dengan WebFlux & R2DBC di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 50 · Spring Batch lanjutan](../50-spring-batch-lanjutan/README.md)

Di sistem perbankan **Bank Kenari (PT Bank Kenari Nusantara)**, tidak semua endpoint memiliki pola beban yang sama. Layanan posting jurnal, transfer antarrekening, dan proses akhir hari (EOD) mengutamakan konsistensi transaksi ACID, kemudahan audit, serta kode bisnis sekuensial. Sebaliknya, proxy API mitra yang menahan banyak koneksi lambat atau dashboard pemantauan fraud berbasis [Server-Sent Events](../../../05-lampiran/glosarium.md#sse) (SSE) harus menangani ribuan koneksi simultan tanpa menghabiskan thread sistem operasi. Modul ini membahas [reactive programming](../../../05-lampiran/glosarium.md#reactive-programming) dengan Project Reactor (`Mono`, `Flux`, dan [backpressure](../../../05-lampiran/glosarium.md#backpressure)), arsitektur non-blocking Spring WebFlux dan R2DBC, serta evaluasi objektif melawan Spring MVC + [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) di Java 25.

Perlu ditegaskan sejak awal: project `kode/bank-reactive/` di modul ini adalah **simulasi offline** berbasis Spring Boot 4.2.0, Java 25, dan `spring-boot-starter-webmvc`. Project ini tidak menyalakan Netty, driver R2DBC live, atau database eksternal, melainkan memodelkan kontrak inti reactive (demand `request(n)`, guard anti-blocking pada thread `reactor-http-nio-*`, advisor pemilihan stack, dan fallback error via `CompletableFuture`) agar seluruh pengujian lulus deterministik di lokal. Potongan API Reactor, WebFlux, dan R2DBC pada bagian Konsep diberi label ilustratif dan tidak di-build oleh `kode/bank-reactive/`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan model eksekusi `Mono`, `Flux`, dan lazy subscription di Project Reactor beserta dampak tidak adanya pemanggilan `subscribe()`.
2. Merancang kontrol aliran berbasis [backpressure](../../../05-lampiran/glosarium.md#backpressure) (`Subscription.request(n)`) agar producer cepat tidak memicu `OutOfMemoryError` pada consumer lambat.
3. Membedakan arsitektur non-blocking Spring WebFlux (event loop Netty) dan driver R2DBC dari model servlet thread-per-request beserta [JDBC](../../../05-lampiran/glosarium.md#jdbc) dan [JPA](../../../05-lampiran/glosarium.md#jpa).
4. Mendiagnosis bahaya pemanggilan operasi blocking (`.block()`, `Thread.sleep()`, atau JDBC) di thread event loop Netty serta menentukan isolasi dengan `Schedulers.boundedElastic()` dan BlockHound.
5. Mengimplementasikan penanganan error asinkron ber-fallback aman (pola `onErrorResume`) sambil memisahkan kasus read-only dari mutasi finansial yang wajib fail-closed.
6. Mengevaluasi pilihan antara Spring WebFlux + R2DBC dan Spring MVC + [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) di Java 25 berdasarkan beban kerja, dukungan driver, dan kesiapan tim Bank Kenari.

## Konsep

### Masalah yang diselesaikan

Sebelum Java 21 meresmikan [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) (JEP 444), Spring MVC klasik terikat batas fisik: satu request HTTP menempati satu platform thread sejak diterima sampai response dikirim, lengkap dengan stack memori sekitar 1 MB di luar heap. Pada bank dengan ratusan request per detik yang mayoritas menunggu I/O—seperti respons switching BI-FAST, pengecekan limit eksternal, atau query database—platform thread lebih banyak menganggur dalam status `WAITING`.

Saat layanan hilir melambat dari 50 ms menjadi 5 detik, seluruh 200 thread Tomcat segera penuh. Request ke endpoint sehat lain seperti cek saldo atau health check ikut tertahan walau pemakaian CPU hanya sekitar 5%. Memperbesar [thread pool](../../../05-lampiran/glosarium.md#thread-pool) hingga ribuan thread justru menaikkan pemakaian memori, context switching kernel, dan tail latency.

Spring WebFlux dan Project Reactor mengatasi pemborosan itu lewat **non-blocking I/O** di atas event loop. Dengan sedikit thread (setara core CPU), Netty dapat mengelola puluhan ribu koneksi konkuren selama tidak ada operasi yang menahan thread tersebut. Konsekuensinya berat: seluruh rantai dari controller hingga database wajib non-blocking (memakai **R2DBC**), gaya kode berubah menjadi operator fungsional, dan library blocking tidak boleh menyusup ke event loop.

Di era Java 24–25 (dengan JEP 491 yang menghapus pinning pada blok `synchronized`), dilema bergeser. Pertanyaannya bukan lagi sekadar menghindari kehabisan platform thread, melainkan apakah layanan tersebut benar-benar membutuhkan kontrak backpressure dan streaming reactive, atau lebih sehat memakai Spring MVC + virtual threads.

### Project Reactor: `Mono`, `Flux`, dan lazy subscription

**Project Reactor** adalah implementasi **Reactive Streams** di JVM yang menopang Spring WebFlux. Ia memodelkan aliran asynchronous lewat dua publisher utama:

- **`Mono<T>`** memancarkan **0 atau 1 elemen**, diikuti sinyal selesai (`onComplete`) atau error (`onError`). Cocok untuk inquiry satu rekening atau hasil otorisasi pembayaran.
- **`Flux<T>`** memancarkan **0 hingga N elemen** (bisa tak terbatas), diikuti `onComplete` atau `onError`. Cocok untuk aliran mutasi rekening, pemrosesan event, atau SSE ke dashboard operasional.

Karakteristik terpenting Reactor adalah **lazy execution** (*nothing happens until you subscribe*). Memanggil operator seperti `map`, `filter`, atau `flatMap` baru merakit blueprint pipeline, belum menembakkan request HTTP atau SQL. Eksekusi baru berjalan saat `Subscriber` memanggil `subscribe()`. Di controller Spring WebFlux, framework otomatis men-subscribe `Mono` atau `Flux` yang Anda kembalikan.

```java
// Ilustrasi API Reactor/WebFlux (konseptual, tidak di-build di kode/bank-reactive)
Mono<String> inquiryPipeline = webClient.get()
        .uri("/partners/{code}/status", "MITRA-01")
        .retrieve()
        .bodyToMono(String.class)
        .timeout(Duration.ofSeconds(2))
        .onErrorResume(TimeoutException.class, ex -> Mono.just("STATUS_UNKNOWN"));
// Belum ada HTTP call sampai Netty memanggil subscribe().
```

Pemisahan fase **assembly** dan **subscription** memudahkan komposisi timeout, retry, dan fallback secara deklaratif. Namun saat terjadi exception di production, stack trace sering terputus karena sinyal berpindah operator dan thread.

Pahami juga beda **cold publisher** dan **hot publisher**. Cold publisher (query R2DBC, panggilan `WebClient`) memulai eksekusi baru untuk setiap subscriber. Hot publisher (stream kurs valas atau alert fraud via `Sinks.Many`) memancarkan event tanpa menunggu subscriber, sehingga subscriber baru hanya menerima data sejak bergabung.

### Backpressure dan kontrak Reactive Streams (`request(n)`)

**Backpressure** adalah mekanisme agar penerima lambat (subscriber) meminta pengirim cepat (publisher) membatasi laju data. Tanpa kontrol ini, endpoint ekspor mutasi yang membaca 50.000 baris/detik dari database ke client seluler berkecepatan 500 baris/detik akan menumpuk data di antrean heap tanpa batas hingga pod Kubernetes mati terkena `OutOfMemoryError`.

Reactive Streams menyelesaikannya lewat pola push-pull hybrid `Subscription.request(n)`:

1. `Subscriber` memanggil `subscribe()` ke `Publisher`, lalu menerima `onSubscribe(Subscription s)`.
2. `Subscriber` meminta kapasitas eksplisit via `s.request(n)`.
3. `Publisher` mengirim paling banyak `n` item lewat `onNext(item)`.
4. Saat siap, `Subscriber` meminta batch berikutnya (`s.request(m)`). Bila client menutup koneksi SSE, ia memanggil `s.cancel()` agar cursor database dan socket segera dilepas.

```mermaid
sequenceDiagram
    participant SUB as Subscriber (Client SSE Lambat)
    participant PUB as Publisher (Flux / R2DBC)
    SUB->>PUB: subscribe()
    PUB-->>SUB: onSubscribe(subscription)
    SUB->>PUB: request(n = 2)
    PUB-->>SUB: onNext(TX-1)
    PUB-->>SUB: onNext(TX-2)
    Note over SUB,PUB: TX-3 dan TX-4 ditahan sampai demand baru
    SUB->>PUB: request(n = 2)
    PUB-->>SUB: onNext(TX-3)
    PUB-->>SUB: onNext(TX-4)
    PUB-->>SUB: onComplete()
```

Bila hot publisher tetap mengirim lebih cepat daripada demand downstream, pilih satu dari empat strategi berikut:

| Strategi | Perilaku saat penuh | Cocok untuk | Risiko |
|---|---|---|---|
| Buffer terbatas (`onBackpressureBuffer(max)`) | Tahan sampai `max` item, lalu `OverflowException` | Stream mutasi penting dengan lonjakan sesaat | `max` kekecilan memutus request sah; tanpa batas memicu OOM |
| Drop (`onBackpressureDrop()`) | Buang event baru saat downstream belum siap | Telemetri UI dan indikator non-finansial | Dilarang untuk jurnal atau event transaksi |
| Latest (`onBackpressureLatest()`) | Simpan hanya elemen terbaru | Kurs indikatif dan status koneksi | Riwayat perubahan antara hilang |
| Error (`onBackpressureError()`) | Langsung kirim sinyal error | Aliran ketat yang wajib seimbang | Client harus siap reconnect |

Perlu diingat, backpressure penuh hanya bekerja bila sumber datanya ikut mendukungnya (misalnya socket TCP dan cursor PostgreSQL R2DBC). Membungkus `List` besar yang sudah berada di RAM dengan `Flux.fromIterable(list)` tidak menghemat memori awal.

### Arsitektur Spring WebFlux dan event loop Netty

Starter `spring-boot-starter-webflux` secara default memakai **Netty** dengan event loop Java NIO. Berbeda dari Tomcat servlet tradisional (misalnya `max = 200` thread), Netty biasanya hanya menjalankan sedikit thread `reactor-http-nio-*` (sebanding jumlah core CPU). Pada pod 4 vCPU, seluruh request HTTP bisa ditangani oleh 4 sampai 8 thread event loop saja.

```mermaid
flowchart LR
    C1["Client 1..N (Konkuren)"] --> EL["Event Loop Netty (Sedikit Thread)"]
    EL --> DH["DispatcherHandler (WebFlux)"]
    DH --> CTRL["Controller / RouterFunction"]
    CTRL --> SVC["Service Pipeline (Mono / Flux)"]
    SVC --> WC["WebClient (Non-Blocking)"]
    SVC --> R2["R2DBC Driver (Non-Blocking)"]
    SVC -.->|"Isolasi legacy"| BE["Schedulers.boundedElastic()"]
    BE -.-> JDBC["Library Blocking / JDBC"]
```

Saat request masuk, thread `reactor-http-nio-*` membaca socket yang siap melalui selector OS (`epoll`), merakit pipeline, lalu memicu I/O ke `WebClient` atau R2DBC. Begitu paket terkirim, thread **langsung dilepas** untuk melayani request lain. Ketika respons tiba, event loop melanjutkan eksekusi operator dan menulis JSON kembali ke client.

WebFlux mendukung **Annotated Controllers** (`@RestController`) dan **Functional Endpoints** (`RouterFunction`/`HandlerFunction`). Pada keamanan, WebFlux memakai `SecurityWebFilterChain` berbasis `WebFilter`, bukan Servlet `Filter` atau `OncePerRequestFilter`. Artinya library lama berbasis `HttpServletRequest` dan `ThreadLocal` tidak kompatibel langsung.

Untuk komunikasi antarlayanan HTTP di sisi client, WebFlux menyediakan **`WebClient`** di atas Reactor Netty `HttpClient`. Di production, client ini perlu dikonfigurasi dengan **timeout berlapis** yang berbeda fungsi: `connectTimeout` membatasi waktu pembukaan koneksi TCP (misalnya 2 detik), `responseTimeout` membatasi waktu tunggu byte pertama jawaban HTTP (misalnya 3 detik), serta `ReadTimeoutHandler` / `WriteTimeoutHandler` membatasi jeda antar paket agar koneksi yang terputus diam-diam (half-open socket) tidak menggantung selamanya. Selain itu, Netty memakai connection pool internal (`ConnectionProvider`) dengan idle eviction: di Kubernetes, pastikan `maxIdleTime` dan `maxLifeTime` diset lebih pendek daripada batas idle load balancer atau proxy agar `WebClient` tidak melempar `PrematureCloseException` saat memakai ulang koneksi yang sudah diputus sepihak.

> [!NOTE]
> **WebFlux tidak mempercepat satu request tunggal.** Bila query database butuh 100 ms, latensi satu request tetap ~100 ms. Kekuatan WebFlux adalah menjaga throughput dan kestabilan memori ketika jumlah koneksi I/O konkuren melampaui jumlah core CPU secara drastis.

### R2DBC: akses database relasional non-blocking dan batasannya

Mengganti Tomcat dengan Netty tidak menghasilkan non-blocking penuh bila lapisan SQL masih memakai [JDBC](../../../05-lampiran/glosarium.md#jdbc), karena `ResultSet.next()` dan `executeQuery()` menahan thread pemanggil sampai paket TCP jawaban tiba. **R2DBC (Reactive Relational Database Connectivity)** menawarkan API SQL non-blocking dari ujung ke ujung melalui Spring Data R2DBC:

- **`DatabaseClient`**: API fluent tingkat rendah (serupa `JdbcClient`) untuk SQL eksplisit dengan binding parameter aman.
- **`R2dbcEntityTemplate`**: API menengah untuk operasi CRUD entity dan criteria query tanpa magic berlebihan.
- **`ReactiveCrudRepository` / `R2dbcRepository`**: repository deklaratif yang mengembalikan `Mono<T>` dan `Flux<T>`.

Keputusan memakai R2DBC di domain perbankan membawa trade-off signifikan dibandingkan Spring Data [JPA](../../../05-lampiran/glosarium.md#jpa):

| Aspek | Spring Data JPA (JDBC) | Spring Data R2DBC |
|---|---|---|
| Model I/O | Blocking (optimal bersama virtual threads) | Non-blocking penuh berbasis Reactive Streams |
| 1st-level cache / dirty checking | Ada di `EntityManager` | Tidak ada; mapping langsung ke baris hasil |
| Relasi & lazy loading | Mendukung `@OneToMany`, cascade otomatis | Tidak ada lazy loading; relasi di-query eksplisit |
| Manajemen transaksi | `@Transactional` berbasis `ThreadLocal` | `TransactionalOperator` atau `@Transactional` berbasis Reactor `Context` |
| Migration schema (Flyway/Liquibase) | Memakai koneksi JDBC yang sama | Tetap butuh driver JDBC terpisah saat startup |
| Kematangan driver | Sangat matang di semua RDBMS besar | Tersedia (PostgreSQL, Oracle, SQL Server, MySQL, H2), namun fitur driver bervariasi antar vendor |

Ketiadaan lazy loading adalah desain yang disengaja agar getter biasa tidak menyembunyikan I/O blocking. Untuk [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling), R2DBC memakai `r2dbc-pool` (`ConnectionPool`), bukan HikariCP. Aturan kapasitas database tetap sama: non-blocking di JVM tidak menambah core CPU atau mengurangi kontensi lock di PostgreSQL. Untuk migrasi skema, Flyway dan Liquibase tetap membutuhkan koneksi JDBC terpisah.

Satu detail penting lain pada R2DBC adalah **batas transaksi**. Di dunia JDBC/JPA, `@Transactional` menyimpan koneksi aktif di `ThreadLocal` selama eksekusi satu thread. Di dunia reactive, satu transaksi dapat dimulai di thread `reactor-http-nio-1` lalu di-resume di thread `reactor-http-nio-2` setelah query pertama selesai. Karena itu, `R2dbcTransactionManager` menyimpan koneksi transaksi di dalam **Reactor `Context`**—peta key-value immutable yang mengalir dari downstream ke upstream saat subscription berlangsung. Anda dapat memakai anotasi `@Transactional` (selama method mengembalikan `Mono`/`Flux`) atau `TransactionalOperator` secara programatis untuk mempersempit batas transaksi tepat di sekitar operasi SQL saja.

Perhatikan jebakan penempatan `onErrorResume` terhadap batas transaksi: apabila Anda meletakkan `.onErrorResume(...)` **di dalam** lambda `transactionalOperator.transactional(...)`, exception berubah menjadi nilai normal sehingga `TransactionalOperator` mengira transaksi sukses dan tetap melakukan `COMMIT` atas baris-baris sebelumnya! Selalu letakkan penanganan fallback error **di luar** batas transaksi agar rollback tetap berjalan penuh ketika salah satu langkah tulis gagal.

### Risiko blocking di event loop Netty dan isolasi scheduler

Aturan emas WebFlux: **jangan memblokir thread `reactor-http-nio-*`**. Pada Tomcat dengan 200 thread, satu `Thread.sleep(2000)` menahan 0,5% kapasitas. Pada Netty 4 vCPU dengan 4 thread event loop, satu operasi blocking selama 2 detik melumpuhkan **25% kapasitas seluruh server** sekaligus, termasuk request sehat lain yang dipetakan ke thread yang sama.

Pelaku blocking yang sering lolos ke code review antara lain `.block()` atau `.blockOptional()` di dalam operator, memakai `RestTemplate`/`RestClient`, memanggil repository JPA/JDBC, pembacaan file sinkron (`Files.readAllBytes`), SDK kriptografi/HSM sinkron, dan `Future.get()`.

Jika terpaksa memanggil dependency blocking warisan (misalnya client SOAP lama), isolasikan eksekusinya ke `Schedulers.boundedElastic()`:

```java
// Ilustrasi API Reactor (konseptual, tidak di-build di kode/bank-reactive)
Mono<String> legacyResult = Mono.fromCallable(() -> legacySoapClient.checkAccount(accountNo))
        .subscribeOn(Schedulers.boundedElastic())
        .timeout(Duration.ofSeconds(3));
```

`Schedulers.boundedElastic()` mengelola pool thread pekerja terbatas (default `10 × jumlah CPU`) khusus untuk tugas blocking. Gunakan **`subscribeOn`** untuk menggeser sumber kerja blocking ke scheduler tersebut. Bila sebagian besar endpoint akhirnya dibungkus `boundedElastic()`, artinya arsitektur reactive sudah kehilangan manfaatnya dan lebih baik kembali ke Spring MVC + virtual threads.

Untuk deteksi otomatis, **BlockHound** bekerja sebagai Java agent yang menginstrumentasi method JDK blocking dan langsung melempar `IllegalStateException` / `BlockingOperationError` jika terpanggil dari thread non-blocking. Di modul ini, konsep tersebut disimulasikan oleh `ReactiveAdvisoryService.guardEventLoopBlocking(...)`.

### WebFlux + R2DBC vs Spring MVC + Virtual Threads di era Java 25

**Virtual threads** adalah thread ringan kelolaan JVM. Ketika virtual thread melakukan I/O blocking standar JDK (JDBC, `RestClient`, atau `Thread.sleep()`), JVM meng-unmount-nya dari platform **carrier thread** agar carrier thread segera melayani virtual thread lain.

Pembaruan krusial di Java 24–25 adalah **JEP 491 (*Synchronize Virtual Threads without Pinning*)**. Pada Java 21–23, blocking di dalam blok `synchronized` menahan carrier thread (*pinning*). Di Java 25, virtual thread dapat dilepas dari carrier thread meskipun sedang berada di dalam monitor `synchronized`. Pinning kini hanya tersisa pada native method atau Foreign Function & Memory (FFM) API.

Di Spring Boot, virtual threads cukup diaktifkan lewat properti berikut:

```properties
spring.threads.virtual.enabled=true
# Mencegah JVM keluar otomatis pada aplikasi worker/scheduler murni (virtual thread bersifat daemon)
spring.main.keep-alive=true
```

| Kriteria | Spring MVC + Virtual Threads (Java 25) | Spring WebFlux + R2DBC |
|---|---|---|
| Gaya kode | Imperatif, mudah dibaca tim | Deklaratif (`Mono`/`Flux`), kurva belajar lebih curam |
| Debugging | Stack trace linier, mudah dilacak di IDE | Stack trace lintas thread; butuh tracing/debug agent |
| Ekosistem | Penuh: JDBC, JPA, Flyway, Spring Batch, Servlet Security | Wajib R2DBC/`WebClient`; tanpa JPA/Hibernate |
| Skalabilitas I/O | Sangat baik untuk request-response konkuren tinggi | Sangat baik, sedikit lebih hemat RAM pada skala ekstrem |
| Backpressure end-to-end | Tidak native (butuh queue manual) | Native lewat `request(n)` Reactive Streams |
| Streaming / SSE / Proxy | Didukung (`SseEmitter`), kurang luwes untuk komposisi | Sangat ideal untuk multiplexing, SSE, dan proxy |
| Risiko insiden | Saturasi DB pool atau native pinning | Satu `.block()` atau JDBC membekukan event loop |

```mermaid
flowchart TD
    START["Evaluasi Layanan Baru Bank Kenari"] --> Q1{"Butuh backpressure eksplisit atau streaming/proxy masif?"}
    Q1 -->|Tidak| Q2{"Mayoritas CRUD, ACID, JPA/JDBC?"}
    Q1 -->|Ya| WF["Pilih Spring WebFlux + WebClient (+ R2DBC bila baca streaming)"]
    Q2 -->|Ya| MVC["Pilih Spring MVC + Virtual Threads (Java 25)"]
    Q2 -->|Tidak| Q3{"Tim siap disiplin non-blocking & BlockHound?"}
    Q3 -->|Ya| WF
    Q3 -->|Tidak| MVC
```

Untuk **Bank Kenari**, mayoritas layanan transaksi inti (ledger, rekening, bunga, CIF, EOD) paling tepat menggunakan **Spring MVC + Virtual Threads**. **Spring WebFlux** (+ `WebClient` dan secara selektif R2DBC) tetap relevan untuk API gateway bertrafik sangat tinggi, fan-out agregator non-blocking, serta stream SSE/event yang membutuhkan backpressure eksplisit.

## Praktik

Project `kode/bank-reactive/` adalah **simulasi offline** di atas Spring Boot 4.2.0, Java 25, dan `spring-boot-starter-webmvc` (`MockMvc`). Dengan desain ini, kontrak inti reactive—pembatasan demand `request(n)`, guard event loop, advisor stack, dan fallback error—bisa diverifikasi cepat tanpa setup Netty atau database R2DBC eksternal.

### Langkah 1 · Memeriksa `pom.xml` dan baseline Spring Boot 4.2.0

```xml
<!-- File: kode/bank-reactive/pom.xml -->
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-reactive</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-reactive</name>
    <description>Reactive Backpressure, WebFlux &amp; R2DBC vs Virtual Threads Bank Kenari</description>

    <properties>
        <java.version>25</java.version>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

Starter parent dipin di `4.2.0` dengan `<java.version>25</java.version>` dan starter test modular `spring-boot-starter-webmvc-test` (konvensi Spring Boot 4.x). Bila Anda membuat layanan WebFlux + R2DBC live pada eksperimen terpisah (opsi M5), ganti ke `spring-boot-starter-webflux`, `spring-boot-starter-data-r2dbc`, driver `org.postgresql:r2dbc-postgresql`, serta `spring-boot-starter-webflux-test` dan `reactor-test`.

### Langkah 2 · Memahami entrypoint aplikasi

```java
// File: kode/bank-reactive/src/main/java/com/example/belajar/BankReactiveApplication.java
package com.example.belajar;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankReactiveApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankReactiveApplication.class, args);
    }
}
```

`@SpringBootApplication` otomatis memindai package `com.example.belajar`, mendaftarkan `ReactiveAdvisoryService`, dan meng-inject-nya lewat constructor ke `ReactiveController`.

### Langkah 3 · Membedah logika simulasi di `ReactiveAdvisoryService`

```java
// File: kode/bank-reactive/src/main/java/com/example/belajar/ReactiveAdvisoryService.java
package com.example.belajar;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReactiveAdvisoryService {

    public Map<String, Object> deliverWithBackpressure(List<String> items, int demandN) {
        if (demandN < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Demand tidak boleh negatif");
        }
        int take = Math.min(demandN, items.size());
        return Map.of(
                "delivered", items.subList(0, take),
                "bufferedRemaining", items.size() - take);
    }

    public void guardEventLoopBlocking(String threadName, boolean isBlockingOperation) {
        if (isBlockingOperation && threadName != null && threadName.startsWith("reactor-http-nio")) {
            throw new IllegalStateException("Operasi blocking dilarang di event-loop thread " + threadName);
        }
    }

    public String recommendStack(String workload) {
        return switch (workload) {
            case "streaming-backpressure", "high-concurrency-sse-proxy" -> "WEBFLUX_R2DBC";
            default -> "MVC_VIRTUAL_THREADS";
        };
    }

    public CompletableFuture<String> asyncWithFallback(boolean failUpstream) {
        CompletableFuture<String> future = failUpstream
                ? CompletableFuture.failedFuture(new RuntimeException("Upstream timeout"))
                : CompletableFuture.completedFuture("LIVE_BALANCE");
        return future.exceptionally(ex -> "CACHED_FALLBACK");
    }
}
```

Empat kontrak utama yang dimodelkan:

1. **`deliverWithBackpressure`**: Menolak `demandN < 0` dengan HTTP `400 Bad Request` dan membatasi item terkirim ke `Math.min(demandN, items.size())`, menyisakan sisanya di `bufferedRemaining`.
2. **`guardEventLoopBlocking`**: Memodelkan deteksi runtime ala BlockHound dengan melempar `IllegalStateException` fail-fast jika operasi blocking berjalan di thread `reactor-http-nio*`.
3. **`recommendStack`**: Mengarahkan `"streaming-backpressure"` dan `"high-concurrency-sse-proxy"` ke `"WEBFLUX_R2DBC"`, sementara beban kerja lain diarahkan ke `"MVC_VIRTUAL_THREADS"`.
4. **`asyncWithFallback`**: Memodelkan operator `onErrorResume` memakai `CompletableFuture.exceptionally(...)` untuk pulih ke `"CACHED_FALLBACK"` saat upstream timeout (hanya aman untuk tampilan read-only).

Pada pengujian unit untuk pipeline Project Reactor sungguhan, Anda tidak memakai `.join()` atau `.block()` melainkan **`StepVerifier`** dari `io.projectreactor:reactor-test` (dan `WebTestClient` untuk lapisan HTTP). `StepVerifier` memungkinkan Anda mensimulasikan permintaan demand bertahap (`thenRequest(2)`), memverifikasi item yang dipancarkan (`expectNext("TX-1", "TX-2")`), memastikan tidak ada item berlebih sebelum demand berikutnya, serta menguji operator waktu seperti `.timeout(...)` menggunakan virtual time tanpa menunggu `Thread.sleep()`. Perhatikan pula edge case `demandN == 0` pada simulator di atas: nilai nol saat ini mengembalikan `delivered: []` tanpa error; dalam kontrak ketat Reactive Streams rule 3.9, `request(0)` wajib memicu sinyal error `IllegalArgumentException` karena permintaan tidak boleh kurang dari atau sama dengan nol.

### Langkah 4 · Mengekspos endpoint di `ReactiveController`

```java
// File: kode/bank-reactive/src/main/java/com/example/belajar/ReactiveController.java
package com.example.belajar;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reactive")
public class ReactiveController {

    private final ReactiveAdvisoryService service;

    public ReactiveController(ReactiveAdvisoryService service) {
        this.service = service;
    }

    @PostMapping("/backpressure")
    public Map<String, Object> backpressure(@RequestBody Map<String, Object> req) {
        @SuppressWarnings("unchecked")
        List<String> items = (List<String>) req.getOrDefault("items", List.of("TX-1", "TX-2", "TX-3"));
        int demand = ((Number) req.getOrDefault("demand", 2)).intValue();
        return service.deliverWithBackpressure(items, demand);
    }

    @GetMapping("/advise")
    public Map<String, String> advise(@RequestParam(defaultValue = "core-crud") String workload) {
        return Map.of("workload", workload, "recommended", service.recommendStack(workload));
    }
}
```

Controller memakai constructor injection dengan field `final`. Catatan penting untuk kode production: endpoint `/backpressure` memakai `Map<String, Object>` demi keringkasan simulasi; pada aplikasi nyata (Modul 20–21), gunakan Java `record` DTO dengan Bean Validation (`@NotNull`, `@Min(1)`) agar payload bertipe salah mengembalikan `400 Bad Request` (`ProblemDetail`), bukan `ClassCastException`.

### Langkah 5 · Memverifikasi dengan `@SpringBootTest` dan `MockMvc`

```java
// File: kode/bank-reactive/src/test/java/com/example/belajar/BankReactiveApplicationTests.java
package com.example.belajar;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankReactiveApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ReactiveAdvisoryService service;

    @Test
    void backpressureDemandDanStackAdvisorBerfungsi() throws Exception {
        mockMvc.perform(post("/api/reactive/backpressure")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[\"A\",\"B\",\"C\",\"D\"],\"demand\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.delivered.length()").value(2))
                .andExpect(jsonPath("$.bufferedRemaining").value(2));

        mockMvc.perform(get("/api/reactive/advise?workload=streaming-backpressure"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommended").value("WEBFLUX_R2DBC"));

        assertThrows(
                IllegalStateException.class,
                () -> service.guardEventLoopBlocking("reactor-http-nio-1", true));
        assertEquals("CACHED_FALLBACK", service.asyncWithFallback(true).join());
    }
}
```

Perhatikan package Spring Boot 4 untuk `@AutoConfigureMockMvc` berada di `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`.

### Langkah 6 · Script uji otomatis (`uji.ps1`)

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-reactive')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-reactive" }
    Write-Host "LULUS bank-reactive"
} finally {
    Pop-Location
}
```

### Menjalankan dan menguji

Dari folder `02-spring-boot/bagian-7-topik-khusus/51-reactive-webflux-dan-r2dbc/`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan (di luar baris peringatan JVM dari Maven Wrapper/Mockito):

```text
LULUS bank-reactive
```

Untuk mencoba endpoint secara interaktif:

```powershell
Push-Location .\kode\bank-reactive
.\mvnw.cmd spring-boot:run
```

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/reactive/backpressure `
    -ContentType 'application/json' `
    -Body '{"items":["TX-1","TX-2","TX-3","TX-4"],"demand":2}'
Invoke-RestMethod -Uri 'http://localhost:8080/api/reactive/advise?workload=core-crud'
```

Hasil yang diharapkan:

```text
delivered    bufferedRemaining
---------    -----------------
{TX-1, TX-2}                 2

workload  recommended
--------  -----------
core-crud MVC_VIRTUAL_THREADS
```

## Konvensi & best practice production

> [!IMPORTANT]
> **Di production:** Jangan mencampur Spring Data JPA (JDBC blocking) ke dalam endpoint WebFlux tanpa isolasi scheduler; gunakan R2DBC untuk akses SQL non-blocking atau pertahankan Spring MVC + Virtual Threads.

Praktik operasional wajib saat menjalankan WebFlux atau virtual threads di production:

- **Aktifkan BlockHound di CI dan staging:** Jalankan test integrasi dengan `BlockHound.install()` agar build gagal otomatis saat satu panggilan blocking lolos ke thread `reactor-http-nio-*` atau `Schedulers.parallel()`. Bila ada allowlist, batasi sesempit mungkin dengan alasan tertulis.
- **Batasi concurrency dan buffer operator:** Default `flatMap` menjalankan `256` inner publisher paralel—dikalikan 10 pod bisa membanjiri switching eksternal dengan 2.560 request simultan. Tetapkan angka concurrency eksplisit (misalnya `.flatMap(fn, 16)`) dan batasi ukuran buffer backpressure.
- **Pasang timeout dan [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker) pada `WebClient`:** Tanpa connection, read, dan response timeout di Netty `HttpClient`, koneksi yang menggantung menguras file descriptor. Padukan `.timeout(...)` dengan Resilience4j agar kegagalan upstream diputus cepat.
- **Aktifkan propagasi konteks [observability](../../../05-lampiran/glosarium.md#observability):** Karena eksekusi Reactor berpindah thread, `MDC` berbasis `ThreadLocal` (`traceId`, `correlationId`) tidak ikut otomatis. Aktifkan `Hooks.enableAutomaticContextPropagation()` bersama Micrometer `ContextRegistry` agar log JSON dan trace OpenTelemetry tersambung utuh.
- **Sesuaikan ukuran `r2dbc-pool` dengan kapasitas DB:** Mulai dari ukuran konservatif (misalnya `10–30` per instance) dan pantau metrik `r2dbc.pool.pending` saat load test.
- **Jaga keamanan retry:** Hanya pasang `.retryWhen(...)` otomatis pada operasi baca (`GET`) atau operasi tulis yang sudah memiliki [idempotency key](../../../05-lampiran/glosarium.md#idempotency-key) persisten dan penanganan `409 Conflict` / status ambigu.
- **Aturan virtual threads di Java 25:** Aktifkan `spring.threads.virtual.enabled=true` (tambahkan `spring.main.keep-alive=true` untuk worker tanpa HTTP server agar JVM tidak keluar karena virtual thread bersifat daemon). Pantau potensi native/FFM pinning lewat JFR (`jcmd <pid> JFR.start`) sesuai bahasan Modul 52.
- **Hindari `Hooks.onOperatorDebug()` di production:** Hook ini merekam stack trace penuh pada setiap tahap assembly operator sehingga membebani alokasi memori dan CPU secara drastis saat trafik tinggi. Gunakan `reactor-tools` (`ReactorDebugAgent.init()`) saat startup bila membutuhkan stack trace lebih jelas, atau andalkan span OpenTelemetry dan penamaan `.name("inquiry-saldo")` yang ringan.
- **Rancang graceful shutdown untuk koneksi streaming/SSE:** Koneksi streaming jangka panjang tidak selesai seinstan request REST biasa saat Kubernetes mengirim `SIGTERM`. Aktifkan `server.shutdown=graceful`, atur `spring.lifecycle.timeout-per-shutdown-phase`, dan kirim sinyal penutup terjadwal atau heartbeat SSE agar client segera reconnect ke pod baru tanpa memicu lonjakan `502 Bad Gateway` saat rolling deployment.

## Kesalahan umum (anti-pattern)

### 1. Memanggil `.block()` atau JDBC di thread event loop Netty

```java
// Pseudo-code ilustratif (salah) — di WebFlux controller (reactor-http-nio-*)
@GetMapping("/accounts/{no}/balance")
public Mono<BigDecimal> getBalance(@PathVariable String no) {
    AccountEntity acc = jpaAccountRepository.findByAccountNumber(no).orElseThrow();
    String status = fxWebClient.get().uri("/status").retrieve().bodyToMono(String.class).block();
    return Mono.just("OK".equals(status) ? acc.getLedgerBalance() : BigDecimal.ZERO);
}
```

Akibatnya: Thread event loop `reactor-http-nio-*` membeku menunggu JDBC dan `.block()`. Request sehat lain di thread yang sama ikut antre sehingga tail latency melonjak drastis.

```java
// Pseudo-code ilustratif (benar) — non-blocking penuh dengan R2DBC & WebClient
@GetMapping("/accounts/{no}/balance")
public Mono<BigDecimal> getBalance(@PathVariable String no) {
    return r2dbcAccountRepository.findByAccountNumber(no)
            .zipWith(fxWebClient.get().uri("/status").retrieve().bodyToMono(String.class)
                    .timeout(Duration.ofSeconds(2)))
            .map(tuple -> tuple.getT1().ledgerBalance());
}
```

> [!WARNING]
> **Jebakan:** Memanggil `.block()` di tengah operator `flatMap` pada thread Netty (`reactor-http-nio-*`) dapat memicu `IllegalStateException` dari BlockHound atau membuat latensi ekor (tail latency) melonjak drastis.

### 2. Membuat `Mono` atau `Flux` tanpa di-subscribe

```java
// Pseudo-code ilustratif (salah) — Mono dibangun lalu dibuang tanpa subscribe
public Mono<Void> publishAuditAsync(String accountNo, String action) {
    auditWebClient.post().uri("/audit")
            .bodyValue(Map.of("accountNo", accountNo, "action", action))
            .retrieve().toBodilessEntity();
    return Mono.empty();
}
```

Akibatnya: Karena sifat lazy Reactor, tidak ada HTTP request yang pernah dikirim dan audit trail transaksi hilang diam-diam tanpa error.

```java
// Pseudo-code ilustratif (benar) — rangkai ke Mono return agar framework men-subscribe
public Mono<Void> publishAuditAsync(String accountNo, String action) {
    return auditWebClient.post().uri("/audit")
            .bodyValue(Map.of("accountNo", accountNo, "action", action))
            .retrieve().toBodilessEntity()
            .then();
}
```

### 3. Memakai `onBackpressureBuffer()` tanpa batas

```java
// Pseudo-code ilustratif (salah) — antrean heap tanpa batas
public Flux<String> streamMutations(Flux<String> fastDatabaseFlux) {
    return fastDatabaseFlux.onBackpressureBuffer().delayElements(Duration.ofMillis(50));
}
```

Akibatnya: Selisih kecepatan producer dan consumer menumpuk di heap tanpa henti hingga container terkena `OutOfMemoryError`.

```java
// Pseudo-code ilustratif (benar) — batasi ukuran buffer dan tetapkan strategi overflow
public Flux<String> streamMutations(Flux<String> fastDatabaseFlux) {
    return fastDatabaseFlux
            .onBackpressureBuffer(1_000,
                    dropped -> log.warn("Buffer mutasi penuh, memutus stream"),
                    BufferOverflowStrategy.ERROR)
            .delayElements(Duration.ofMillis(50));
}
```

### 4. Fallback cache `onErrorResume` untuk otorisasi debit

```java
// Pseudo-code ilustratif (salah) — saldo cache usang dipakai mengotorisasi debit
public Mono<BigDecimal> authorizeDebit(String accountNo, BigDecimal debitAmount) {
    return r2dbcAccountRepository.findBalance(accountNo)
            .timeout(Duration.ofSeconds(1))
            .onErrorResume(ex -> Mono.just(cachedBalanceStore.getOrDefault(accountNo, BigDecimal.ZERO)))
            .flatMap(balance -> processDebitIfEnough(accountNo, balance, debitAmount));
}
```

Akibatnya: Saat DB melambat, saldo cache lama dapat meloloskan penarikan ganda sehingga rekening overdraft dan merusak konsistensi buku besar.

```java
// Pseudo-code ilustratif (benar) — transaksi finansial wajib fail-closed
public Mono<BigDecimal> authorizeDebit(String accountNo, BigDecimal debitAmount) {
    return r2dbcAccountRepository.findBalanceForUpdate(accountNo)
            .timeout(Duration.ofSeconds(1))
            .flatMap(balance -> processDebitIfEnough(accountNo, balance, debitAmount))
            .onErrorMap(TimeoutException.class,
                    ex -> new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT, "Core DB timeout, transaksi ditolak", ex));
}
```

> [!CAUTION]
> **Keamanan:** Fallback ke nilai cache (`CACHED_FALLBACK`) hanya aman untuk endpoint read-only informasional. Untuk otorisasi debit, validasi limit, dan keputusan keamanan, selalu terapkan prinsip **fail-closed**.

### 5. Migrasi penuh Core Banking ke WebFlux tanpa bottleneck thread

Menulis ulang layanan ledger, posting jurnal, dan EOD dari Spring MVC ke WebFlux + R2DBC sering menurunkan kecepatan tim tanpa menaikkan throughput, karena bottleneck sesungguhnya berada pada row lock database (`SELECT ... FOR UPDATE`), bukan thread pool HTTP. Aktifkan virtual threads pada Spring MVC untuk core transaksi dan batasi WebFlux hanya pada gateway atau stream yang terukur membutuhkan non-blocking penuh.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)** (cabang Jakarta, Makassar, Jayapura; kode bank fiktif `990`), arsitektur yang matang bersifat hibrida berdasarkan profil beban dan risiko konsistensi:

- **Core Posting, Ledger, Rekening, dan EOD** bertahan di **Spring MVC + Virtual Threads (Java 25)** dengan **JDBC/JPA** dan PostgreSQL. Satu transaksi transfer memakai `SELECT ... FOR UPDATE` berurut nomor rekening untuk mencegah [deadlock](../../../05-lampiran/glosarium.md#deadlock), aritmatika `BigDecimal`, update limit harian, audit trail, dan outbox dalam satu [transaksi](../../../05-lampiran/glosarium.md#transaksi) ACID. Kejelasan stack trace dan dukungan Flyway/JPA jauh lebih bernilai daripada selisih memori kecil.
- **API Gateway Mitra (SNAP BI) dan SSE Dashboard Fraud** menjadi kandidat kuat **Spring WebFlux + `WebClient`**. Gateway mengelola ribuan koneksi HTTPS konkuren dengan timeout ketat dan agregasi paralel, sedangkan stream SSE langsung melepas resource saat analis fraud menutup browser.
- **Eksperimen read-only R2DBC (opsional):** Untuk ekspor riwayat mutasi berskala besar, tim bisa menguji service read-only terpisah lalu membandingkan metrik p95/p99 latency, heap, error rate saat mitra lambat, serta kemudahan investigasi on-call pukul 02:00 WIB.

Faktor ekosistem vendor juga menentukan. Bila bank memakai Oracle atau SQL Server enterprise, driver JDBC dan tooling diagnostik DBA sudah matang puluhan tahun, sedangkan driver R2DBC kadang tertinggal pada fitur tertentu. Keputusan produksi selalu dihitung dari biaya operasional jangka panjang, bukan tren semata.

## Latihan

Kerjakan 4 latihan mandiri berikut tanpa melihat folder `solusi/`. Jalankan langsung di Java 25 dengan flag `-ea`:

1. **[Dasar]** **Backpressure Demand Buffer (`BackpressureDemandBuffer.java`):** Buat buffer FIFO yang menerima item lewat `publishAll(List<String> items)` dan mengirim maksimal `n` item per panggilan `request(int n)` sambil menahan sisanya. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-1\BackpressureDemandBuffer.java` lulus semua `assert` dan mencetak `LULUS BackpressureDemandBuffer`.
2. **[Dasar]** **Blocking Call Detector (`BlockingCallDetector.java`):** Buat guard `checkSafe(String threadName, boolean blocking)` yang mengizinkan blocking di `boundedElastic-1` tetapi melempar `IllegalStateException("BLOCKING_ON_EVENT_LOOP")` di thread `reactor-http-nio-*`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-2\BlockingCallDetector.java` lulus `assert` dan mencetak `LULUS BlockingCallDetector`.
3. **[Menengah]** **WebFlux vs Virtual Thread Advisor (`WebFluxVsVirtualThreadAdvisor.java`):** Implementasikan `advise(String workload)` yang mengembalikan `"WEBFLUX_R2DBC"` untuk `"streaming-proxy"` dan `"MVC_VIRTUAL_THREADS"` untuk `"core-transfer-jpa"`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-3\WebFluxVsVirtualThreadAdvisor.java` lulus semua `assert` dan mencetak `LULUS WebFluxVsVirtualThreadAdvisor`.
4. **[Tantangan]** **Reactive Pipeline Error Fallback (`ReactivePipelineErrorFallback.java`):** Implementasikan fallback ala `onErrorResume` memakai `CompletableFuture.failedFuture(...)` dan `.exceptionally(...)` untuk mengembalikan `"FALLBACK_RATE"` saat upstream melempar error `503`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-4\ReactivePipelineErrorFallback.java` lulus `assert` dan mencetak `LULUS ReactivePipelineErrorFallback`.

## Ringkasan

- `Mono<T>` (0..1 item) dan `Flux<T>` (0..N item) di Project Reactor bersifat lazy: tidak ada eksekusi I/O sebelum ada pemanggilan `subscribe()`.
- **Backpressure** (`request(n)`) membatasi laju kirim dari publisher cepat ke subscriber lambat agar memori tidak meluap menjadi `OutOfMemoryError`.
- Spring WebFlux memakai sedikit thread event loop Netty (`reactor-http-nio-*`); satu panggilan blocking (`.block()`, `Thread.sleep()`, atau JDBC) melumpuhkan seluruh request lain di thread yang sama.
- **R2DBC** menyediakan akses SQL non-blocking tanpa lazy loading maupun 1st-level cache ORM, dan tetap membutuhkan koneksi JDBC terpisah untuk Flyway/Liquibase.
- Isolasi library blocking ke `Schedulers.boundedElastic()`, pasang **BlockHound** di test/staging, dan aktifkan propagasi konteks otomatis untuk menjaga `MDC` dan tracing lintas thread.
- Di **Java 25** (JEP 444 & JEP 491), **Spring MVC + Virtual Threads** menjadi default yang lebih sederhana dan aman untuk mayoritas microservice transaksi perbankan.
- Project `kode/bank-reactive/` adalah simulasi offline Spring Boot 4.2.0 WebMVC untuk menguji kontrak backpressure, deteksi blocking, advisor stack, dan fallback error secara deterministik.

## Referensi resmi

- [Spring Framework — WebFlux Reference Documentation](https://docs.spring.io/spring-framework/reference/web/webflux.html)
- [Spring Data Relational — R2DBC Reference Guide](https://docs.spring.io/spring-data/relational/reference/r2dbc.html)
- [Project Reactor — Reactor Core Reference Guide](https://projectreactor.io/docs/core/release/reference/index.html)
- [Reactive Streams Specification](https://www.reactive-streams.org/)
- [R2DBC — Reactive Relational Database Connectivity Specification](https://r2dbc.io/)
- [Reactor BlockHound (Official GitHub Repository)](https://github.com/reactor/BlockHound)
- [OpenJDK JEP 444 — Virtual Threads](https://openjdk.org/jeps/444)
- [OpenJDK JEP 491 — Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [Spring Boot — SpringApplication & Virtual Threads Configuration](https://docs.spring.io/spring-boot/reference/features/spring-application.html)

## Checkpoint capstone

Terapkan hasil modul ini pada bagian opsional **M5** di [Capstone Mini Core Banking](../../capstone-core-banking/README.md):

- [ ] Mekanisme backpressure demand (`request(n)`), guard anti-blocking di event loop, dan fallback read-only telah diverifikasi lewat `kode/uji.ps1` serta keempat latihan.
- [ ] Keputusan arsitektur Bank Kenari terdokumentasi: Core Posting/Ledger/EOD tetap di Spring MVC + Virtual Threads, sedangkan kandidat streaming SSE/gateway dievaluasi terpisah.
- [ ] *(Opsional M5)* Implementasikan ulang satu endpoint read-only (misalnya inquiry mutasi atau streaming) dengan WebFlux + R2DBC pada eksperimen terpisah, lalu bandingkan p95/p99 latency dan pemakaian memorinya terhadap versi Spring MVC + Virtual Threads.

---

← [50 · Spring Batch lanjutan](../50-spring-batch-lanjutan/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [52 · JVM internals & troubleshooting production](../52-jvm-internals-dan-troubleshooting-production/README.md) →
