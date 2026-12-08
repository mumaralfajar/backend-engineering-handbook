<!-- status:draft -->
# Modul 22 · Request pipeline & cross-cutting concerns

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md), JDK 25

Teller cabang Makassar melapor bahwa transfer pukul 10.15 gagal, sementara server mencatat ribuan baris log pada menit yang sama. Modul ini membangun lapisan yang membuat satu request bisa ditelusuri dari awal sampai akhir: filter, interceptor, aspect, log JSON, correlation ID, dan CORS untuk aplikasi teller PT Bank Kenari Contoh (Bank Kenari).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memilih antara Servlet filter, `HandlerInterceptor`, dan aspect AOP untuk sebuah kebutuhan, beserta alasannya.
2. Menuliskan urutan eksekusi ketiganya pada request yang sukses, gagal validasi, gagal bisnis, dan ditolak filter.
3. Mengonfigurasi log JSON bawaan Spring Boot dan menambahkan field lewat SLF4J.
4. Membuat filter correlation ID yang mengisi dan membersihkan MDC, lalu meneruskannya ke thread lain.
5. Mengonfigurasi CORS sehingga preflight tidak diblokir filter Anda sendiri.
6. Men-debug aspect yang diam-diam tidak berjalan karena self-invocation.

## Konsep

### Masalah yang diselesaikan

Ada pekerjaan yang dibutuhkan hampir semua endpoint tetapi bukan bagian dari aturan bisnisnya: memberi ID pada request, mencatat siapa memanggil apa dan berapa lama, memeriksa header wajib, mengizinkan origin browser tertentu, dan merekam jejak audit. Pekerjaan seperti ini disebut [cross-cutting concern](../../../05-lampiran/glosarium.md#cross-cutting-concern), karena memotong banyak fitur sekaligus.

Kalau ditulis langsung di controller, setiap endpoint baru harus mengingatnya. Cepat atau lambat ada yang lupa, dan yang lupa biasanya endpoint yang justru bermasalah di production. Spring menyediakan tiga tempat untuk meletakkannya sekali saja. Ketiganya bagian dari [request pipeline](../../../05-lampiran/glosarium.md#request-pipeline), tetapi berada di kedalaman yang berbeda sehingga melihat hal yang berbeda.

### Tiga lapisan: filter, interceptor, aspect

| | [Servlet filter](../../../05-lampiran/glosarium.md#servlet-filter) | [`HandlerInterceptor`](../../../05-lampiran/glosarium.md#handler-interceptor) | Aspect [AOP](../../../05-lampiran/glosarium.md#aop) |
|---|---|---|---|
| Milik siapa | Spesifikasi Jakarta Servlet | Spring MVC | Spring AOP |
| Membungkus | Seluruh request HTTP | Eksekusi handler | Pemanggilan method bean |
| Yang diketahui | Request dan response mentah | Ditambah handler yang terpilih | Method, argumen, hasil, exception |
| Berlaku di luar HTTP | Tidak | Tidak | Ya (scheduler, consumer) |
| Cocok untuk | Correlation ID, [access log](../../../05-lampiran/glosarium.md#access-log), CORS, penolakan dini | Metadata per endpoint | Audit operasi bisnis, timing, retry |

Cara memilihnya: tanyakan informasi apa yang dibutuhkan. Kalau cukup header dan URL, pakai filter. Kalau perlu membaca annotation pada method controller, pakai interceptor. Kalau perilakunya melekat pada operasi bisnis, dari mana pun operasi itu dipanggil, pakai aspect.

Pilih lapisan paling luar yang masih memiliki informasi yang Anda butuhkan. Semakin luar, semakin banyak request yang tercakup, termasuk yang gagal sebelum sampai ke kode Anda.

### Urutan eksekusi

Diagram berikut menggambarkan request transfer yang sukses di project contoh.

```mermaid
sequenceDiagram
    participant C as Client
    participant F as Filter
    participant D as DispatcherServlet
    participant I as Interceptor
    participant A as Aspect
    participant S as Service
    C->>F: POST /api/v1/transfers
    F->>D: chain.doFilter
    D->>I: preHandle
    D->>D: baca body dan validasi
    D->>A: controller memanggil service
    A->>S: proceed
    S-->>A: hasil
    A-->>D: hasil dikembalikan lewat controller
    D->>I: postHandle
    D->>I: afterCompletion
    D-->>F: kembali dari doFilter
```

Bentuknya seperti lapisan bawang: yang masuk paling dulu keluar paling akhir. Ini penerapan [Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility). Yang sering mengejutkan adalah jalur gagal. Tabel ini bukan hafalan teori. Setiap barisnya dipastikan oleh `PipelineOrderTest` terhadap server sungguhan.

| Skenario | interceptor `preHandle` | aspect | `postHandle` | `afterCompletion` |
|---|---|---|---|---|
| Sukses (`201`) | Ya | Ya | Ya | Ya |
| Gagal validasi (`400`) | Ya | Tidak | Tidak | Ya |
| Exception bisnis (`422`) | Ya | Ya, melihat exception | Tidak | Ya |
| Ditolak filter (`400`) | Tidak | Tidak | Tidak | Tidak |
| Path tidak dikenal (`404`) | Ya | Tidak | Tidak | Ya |

Filter tetap berjalan di kelima skenario. Tiga akibat praktisnya:

- Validasi argumen terjadi sebelum method controller dipanggil, jadi aspect pada service tidak pernah melihat request yang tidak valid. Jangan mengandalkan aspect untuk menghitung seluruh percobaan transfer.
- `postHandle` dilewati ketika handler melempar exception. Pembersihan harus di `afterCompletion`.
- Path yang tidak ada pun melewati interceptor. Request itu jatuh ke handler resource statis, sehingga handler-nya bukan `HandlerMethod`. Selalu periksa tipe handler sebelum melakukan cast.

### Servlet filter

[Servlet filter](../../../05-lampiran/glosarium.md#servlet-filter) menerima request sebelum `DispatcherServlet`. Ia boleh mengubah request atau response, meneruskan lewat `filterChain.doFilter`, atau berhenti di situ ([short-circuit](../../../05-lampiran/glosarium.md#pipeline-short-circuit)). Ini padanan [middleware](../../../05-lampiran/glosarium.md#middleware) di framework lain.

Spring Boot mendaftarkan setiap bean `Filter` ke embedded server dengan pola `/*`. Urutannya diatur dengan `@Order` pada class filter, interface `Ordered`, atau `FilterRegistrationBean.setOrder`. Angka lebih kecil berjalan lebih dulu. Perhatikan bahwa `@Order` pada method `@Bean` tidak berpengaruh pada urutan filter.

Kita hampir selalu memakai `OncePerRequestFilter` sebagai class dasar. Satu request HTTP bisa di-dispatch lebih dari sekali di dalam container, misalnya saat diteruskan ke halaman error atau diselesaikan secara asynchronous. Class ini mencegah logika Anda berjalan dua kali untuk request yang sama, dan secara default melewati dispatch async maupun error.

Spring Boot juga memasang filter sendiri, antara lain `characterEncodingFilter` (urutan `HIGHEST_PRECEDENCE`), `formContentFilter` (`-9900`), dan `requestContextFilter` (`-105`). Filter kita diletakkan tidak jauh setelah character encoding. Dengan `logging.level.web=debug`, startup menampilkan nilai `order` tiap filter. Bacalah angkanya, bukan posisi namanya di dalam baris log itu.

Bentuk short-circuit terlihat pada filter kanal di project contoh. Cabang yang menolak langsung `return`, sehingga `doFilter` tidak pernah dipanggil:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/ChannelHeaderFilter.java
        String channel = request.getHeader(HEADER);
        // Set.of menolak contains(null), jadi null diperiksa lebih dulu.
        if (channel == null || !CHANNELS.contains(channel)) {
            reject(response);
            return; // short-circuit: DispatcherServlet tidak pernah dipanggil
        }
        filterChain.doFilter(request, response);
```

Satu batas penting: `@RestControllerAdvice` dari modul 21 bekerja di dalam `DispatcherServlet`. Exception atau penolakan di filter tidak sampai ke sana, jadi filter harus menulis response error-nya sendiri.

### HandlerInterceptor

[`HandlerInterceptor`](../../../05-lampiran/glosarium.md#handler-interceptor) hidup di dalam Spring MVC, setelah handler ditentukan. Ia punya tiga callback:

- `preHandle` sebelum handler. Mengembalikan `false` menghentikan rantai.
- `postHandle` setelah handler berhasil.
- `afterCompletion` setelah request selesai, untuk semua hasil, asalkan `preHandle` milik interceptor itu mengembalikan `true`.

Kalau ada beberapa interceptor, `postHandle` dan `afterCompletion` dipanggil dalam urutan terbalik. Parameter `ex` pada `afterCompletion` tidak memuat exception yang sudah ditangani exception handler. Jadi pada skenario `422` di atas nilainya `null`, dan Anda tidak boleh menyimpulkan sukses darinya.

Karena itu pembersihan ditaruh di callback terakhir:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/OperationNameInterceptor.java
    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler,
            Exception ex) {
        log.debug("pipeline: interceptor afterCompletion");
        MDC.remove(MDC_KEY);
    }
```

Untuk controller yang mengembalikan `ResponseEntity` atau memakai `@ResponseBody`, response sudah ditulis dan di-commit sebelum `postHandle`. Menambah header di sana sudah terlambat. Pakai filter, atau `ResponseBodyAdvice` bila isi body yang perlu diubah.

Dokumentasi Spring juga menyarankan tidak menjadikan interceptor sebagai lapisan keamanan, karena pola path interceptor bisa tidak persis sama dengan pemetaan controller. Authorization dikerjakan di Spring Security (modul 26 dan seterusnya).

### AOP, aspect, dan proxy

**Aspect-oriented programming** ([AOP](../../../05-lampiran/glosarium.md#aop)) memisahkan cross-cutting concern ke dalam [aspect](../../../05-lampiran/glosarium.md#aspect). Dua istilah di dalamnya perlu dibedakan. [Pointcut](../../../05-lampiran/glosarium.md#pointcut) adalah ekspresi yang memilih method mana yang terkena, misalnya "semua method ber-annotation `@Audited`". [Advice](../../../05-lampiran/glosarium.md#advice) adalah kode yang dijalankan di sana: `@Before`, `@After`, `@AfterReturning`, `@AfterThrowing`, atau `@Around` yang membungkus penuh dan memanggil `proceed()`.

Bentuk minimalnya dari aspect audit project ini:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/audit/AuditAspect.java
    @Around("@annotation(audited)")
    public Object audit(ProceedingJoinPoint joinPoint, Audited audited) throws Throwable {
        // ...
            Object result = joinPoint.proceed();
        // ...
    }
```

Isi `@Around` adalah pointcut, method di bawahnya adalah advice, dan `proceed()` menjalankan method asli. Class lengkapnya dibahas di Langkah 7.

Spring AOP tidak mengubah class Anda. Ia membuat [proxy](../../../05-lampiran/glosarium.md#proxy), yaitu object pengganti yang menjalankan advice lalu meneruskan panggilan ke object asli. Bean lain menerima proxy itu lewat dependency injection. Di Spring Boot, proxy secara default berupa subclass buatan [CGLIB](../../../05-lampiran/glosarium.md#cglib), dan project contoh memastikannya lewat `AopUtils.isCglibProxy`.

Dari mekanisme ini muncul batasannya:

- Method `private` dan `final` tidak bisa di-advise, dan class `final` tidak bisa dibuatkan proxy subclass.
- Hanya panggilan yang melewati proxy yang terkena. Method yang memanggil method lain di object yang sama lewat `this` langsung menuju object asli. Ini disebut [self-invocation](../../../05-lampiran/glosarium.md#self-invocation), dan tidak ada error maupun peringatan saat terjadi.
- Yang berlaku untuk aspect Anda juga berlaku untuk `@Async` dan `@Transactional` dalam mode proxy.

`AopProxyTest` memperagakan self-invocation: `runAll()` tidak menghasilkan satu pun log audit, sedangkan `runOne()` yang dipanggil dari luar menghasilkannya.

```java
// File: kode/bank-pipeline/src/test/java/com/example/belajar/pipeline/AopProxyTest.java
        public void runAll() {
            this.runOne(); // memanggil object asli, bukan proxy
        }

        @Audited("SELF")
        public void runOne() {
        }
```

Pointcut ditulis dengan beberapa bentuk. Tiga yang paling sering Anda temui:

| Bentuk | Memilih | Catatan |
|---|---|---|
| `@annotation(...)` | Method yang diberi annotation tertentu | Terlihat jelas di kode yang terkena |
| `within(com.example..*)` | Semua method pada type di package itu | Luas, cocok untuk pengukuran sementara |
| `execution(* ..Service.*(..))` | Method yang cocok dengan pola signature | Fleksibel, tetapi mudah salah sasaran |

Pointcut yang tidak cocok dengan apa pun tidak menghasilkan error. Mengganti nama package bisa mematikan aspect berbasis pola string secara diam-diam, satu alasan lagi untuk lebih memilih annotation. Perlu diingat juga bahwa `@Around` memegang kendali penuh: ia bisa tidak memanggil `proceed()`, memanggilnya berulang, mengganti argumen, atau menelan exception. Pakai advice yang lebih sempit bila cukup.

Kalau beberapa aspect mengenai method yang sama, atur urutannya dengan `@Order`. Angka lebih kecil berada paling luar: masuk paling dulu dan keluar paling akhir. Tanpa order, urutannya tidak dijamin. Advisor transaksi Spring secara default berada di `LOWEST_PRECEDENCE`, sehingga aspect audit dengan `@Order(100)` kelak membungkus transaksi dan mencatat hasil setelah commit atau rollback.

### SLF4J, Logback, dan structured logging

[SLF4J](../../../05-lampiran/glosarium.md#slf4j) adalah API [logging](../../../05-lampiran/glosarium.md#logging) yang Anda panggil di kode. [Logback](../../../05-lampiran/glosarium.md#logback) adalah implementasi yang menulis hasilnya, dan sudah ikut dalam starter Spring Boot. Karena kode hanya bergantung pada SLF4J, implementasi bisa diganti tanpa menyentuh class bisnis.

Log teks biasa enak dibaca manusia tetapi sulit dicari mesin. [Structured logging](../../../05-lampiran/glosarium.md#structured-logging) menulis satu kejadian sebagai satu object JSON dengan field bernama. Spring Boot mendukungnya tanpa library tambahan lewat `logging.structured.format.console`, dengan tiga format bawaan: `ecs` ([Elastic Common Schema](../../../05-lampiran/glosarium.md#elastic-common-schema)), `gelf`, dan `logstash`. Kita memakai `ecs`. Pilih format yang dipahami platform log tim Anda.

Field tambahan berasal dari dua sumber, dan keduanya otomatis masuk ke JSON:

- **Per kejadian**, lewat fluent API SLF4J: `log.atInfo().addKeyValue("referenceId", id).log("Transfer dibukukan")`.
- **Per konteks**, lewat MDC yang dibahas berikut.

Level log dipakai konsisten: `ERROR` untuk kegagalan yang perlu ditindaklanjuti, `WARN` untuk keadaan janggal yang masih tertangani, `INFO` untuk kejadian bisnis dan access log, `DEBUG` untuk penelusuran yang dimatikan secara default. Penolakan karena saldo kurang adalah perilaku normal sistem, bukan `ERROR`.

### MDC dan correlation ID

[Correlation ID](../../../05-lampiran/glosarium.md#correlation-id) adalah ID yang menempel pada satu request dan muncul di setiap log-nya. Bank Kenari menerimanya lewat header `X-Correlation-Id` dan membuatnya sendiri bila tidak ada. ID itu juga dikembalikan di response, sehingga teller bisa menyebutkannya saat melapor.

Menyelipkan ID sebagai parameter ke setiap method jelas tidak praktis. [MDC](../../../05-lampiran/glosarium.md#mdc) (Mapped Diagnostic Context) adalah map milik SLF4J yang melekat pada thread yang sedang berjalan. Apa pun yang Anda `put` di filter ikut tertulis pada semua log di thread itu, termasuk log dari Spring sendiri.

Karena melekat pada thread, ada dua risiko yang berlawanan:

1. **Terbawa.** Thread dari pool dipakai ulang. Nilai yang tidak dibuang muncul di log request berikutnya, yang lebih berbahaya daripada tidak ada ID sama sekali karena menyesatkan. Buang dengan `MDC.remove` di blok `finally`, atau pakai `MDC.putCloseable` dengan try-with-resources.
2. **Hilang.** Thread lain tidak mewarisi MDC. Ini berlaku untuk thread pool, `@Async`, dan [virtual thread](../../../05-lampiran/glosarium.md#virtual-threads) baru.

`MdcThreadTest` memperlihatkan keduanya, dengan thread baru lalu dengan pool berisi satu thread:

```java
// File: kode/bank-pipeline/src/test/java/com/example/belajar/pipeline/MdcThreadTest.java
        Thread.ofVirtual().start(() -> seen.set(MDC.get("correlationId"))).join();

        assertThat(seen.get()).isNull();
        // ...
            executor.submit(() -> MDC.put("correlationId", "request-A")).get();

            String leaked = executor.submit(() -> MDC.get("correlationId")).get();

            assertThat(leaked).isEqualTo("request-A");
```

Pakai `remove` untuk key yang Anda pasang sendiri. `MDC.clear()` menghapus semuanya, termasuk milik komponen lain di lapisan luar, jadi ia hanya pantas di batas thread yang Anda kuasai penuh.

Project contoh mengaktifkan `spring.threads.virtual.enabled=true`, sehingga Tomcat menjalankan request di virtual thread. Risiko sisa antar-request mengecil, tetapi pembersihan tetap wajib: konfigurasi bisa berubah, dan kode Anda bisa dipanggil dari pool biasa.

Correlation ID bukan pengganti [distributed tracing](../../../05-lampiran/glosarium.md#distributed-tracing). Trace punya struktur induk dan anak serta durasi per langkah, dan dibahas di Bagian V. Correlation ID adalah versi murah yang sudah berguna sejak hari pertama.

### CORS dasar

Aplikasi teller berjalan di `https://teller.bankkenari.test`, sedangkan API di host lain. Browser secara default tidak membiarkan JavaScript membaca response dari origin berbeda. [Origin](../../../05-lampiran/glosarium.md#origin) adalah gabungan skema, host, dan port. [CORS](../../../05-lampiran/glosarium.md#cors) adalah cara server menyatakan origin mana yang diizinkan.

Untuk request yang bukan "simple", misalnya `Content-Type: application/json` atau header buatan seperti `X-Channel`, browser lebih dulu mengirim [preflight](../../../05-lampiran/glosarium.md#preflight-request): request `OPTIONS` berisi `Access-Control-Request-Method` dan `Access-Control-Request-Headers`. Request asli baru dikirim bila jawabannya mengizinkan. Preflight tidak membawa header buatan Anda maupun kredensial.

Untuk aplikasi teller, pertukarannya terlihat seperti ini:

```text
OPTIONS /api/v1/transfers
Origin: https://teller.bankkenari.test
Access-Control-Request-Method: POST
Access-Control-Request-Headers: content-type,x-channel

HTTP/1.1 200
Access-Control-Allow-Origin: https://teller.bankkenari.test
Access-Control-Allow-Methods: GET,POST
Access-Control-Allow-Headers: content-type, x-channel
Access-Control-Max-Age: 1800
```

Di sinilah filter sering merusak CORS. Filter yang mewajibkan header akan menolak preflight, dan di console browser yang terlihat hanya pesan error CORS, bukan penyebab aslinya.

Spring menyediakan dua tempat konfigurasi:

- **Di Spring MVC** (`addCorsMappings` atau `@CrossOrigin`). Preflight dan header CORS diurus saat pemetaan handler, jadi setelah semua filter. Response yang ditulis filter tidak mendapat header CORS.
- **Di lapisan filter** (`CorsFilter`). Preflight dijawab dan tidak diteruskan ke rantai. Filter sesudahnya mewarisi header CORS pada response-nya.

Karena Bank Kenari punya filter yang bisa menolak request, kita memakai `CorsFilter`. Saat Spring Security masuk, gunakan dukungan CORS bawaannya.

Tiga hal yang perlu diingat. Pertama, `addCorsMappings` tanpa konfigurasi method hanya mengizinkan `GET`, `HEAD`, dan `POST`. Kedua, `allowCredentials` tidak boleh digabung dengan origin `*`. Ketiga, CORS adalah aturan yang ditegakkan browser. `curl` atau service lain tidak terikat sama sekali, sehingga CORS bukan pengganti [authentication](../../../05-lampiran/glosarium.md#authentication).

## Praktik

Project lengkap ada di [`kode/bank-pipeline`](kode/README.md). Domainnya transfer sederhana dengan saldo di memori. Persistence baru masuk di modul 23.

Langkah-langkah di bawah menelusuri project yang sudah jadi, bukan mengetik ulang dari folder kosong. Buka `kode/bank-pipeline` di IDE dan baca file yang disebut. Bagian yang tidak dibahas sebagai langkah tersendiri memakai teknik dari modul sebelumnya:

- `domain/`: `TransferService` (saldo dan pembukuan), `TransferBatchService`, `TransferDtos` (record request dan response beserta validasinya), `InsufficientBalanceException`.
- `web/`: `TransferController` dan annotation `OperationName`.
- `audit/Audited` dan `config/ClockConfig`.

Kalau ingin menyusun sendiri, buat project Maven lewat [Spring Initializr](https://start.spring.io/) dengan group `com.example.belajar` dan artifact `bank-pipeline`, lalu pindahkan semua file itu bertahap mengikuti urutan langkah.

### Langkah 1 · Menyiapkan project dan dependency

Project memakai Spring Boot 4.2.0 dan Java 25 dengan Web MVC serta Validation. Untuk AOP, nama starter di Spring Boot 4 adalah `spring-boot-starter-aspectj`. Tutorial lama menyebut `spring-boot-starter-aop`, yang tidak dilanjutkan setelah milestone 4.0.0-M2. Di `kode/bank-pipeline/pom.xml`:

```xml
<!-- File: kode/bank-pipeline/pom.xml -->
<!-- Di Spring Boot 4 starter AOP bernama spring-boot-starter-aspectj -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-aspectj</artifactId>
</dependency>
```

Versinya dikelola parent 4.2.0, jadi tidak ditulis ulang.

### Langkah 2 · Mengaktifkan log JSON

```yaml
# File: kode/bank-pipeline/src/main/resources/application.yml
spring:
  application:
    name: bank-pipeline
  threads:
    virtual:
      enabled: true
  mvc:
    problemdetails:
      enabled: true

logging:
  structured:
    format:
      console: ecs

bank:
  cors:
    allowed-origins:
      - https://teller.bankkenari.test
```

Satu baris `logging.structured.format.console` cukup untuk mengubah seluruh output, termasuk log framework. Nama service diambil dari `spring.application.name`. Kalau Anda punya `logback-spring.xml` sendiri, property ini hanya berlaku bila encoder di file itu diganti dengan `StructuredLogEncoder`, jadi mulailah tanpa file tersebut.

Contoh satu baris dari aplikasi yang berjalan (dipecah agar terbaca, aslinya satu baris):

```json
{"@timestamp":"2026-12-08T18:43:04.037348700Z",
 "log":{"level":"INFO","logger":"com.example.belajar.pipeline.domain.TransferService"},
 "process":{"pid":33604,"thread":{"name":"tomcat-handler-0"}},
 "service":{"name":"bank-pipeline","version":"0.1.0-SNAPSHOT"},
 "message":"Transfer dibukukan",
 "correlationId":"demo-0001","operation":"transfer.create","referenceId":"TRX-DEMO-1",
 "ecs":{"version":"8.11"}}
```

`correlationId` dan `operation` datang dari MDC, `referenceId` dari `addKeyValue`. `@timestamp` dalam UTC. Konversi ke WIB, WITA, atau WIT dilakukan oleh tool yang menampilkan log.

### Langkah 3 · Filter correlation ID

Aturan ID dipisah ke class kecil. Nilai dari client dipakai hanya bila karakternya wajar dan panjangnya paling banyak 64:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/logging/CorrelationId.java
    // Nilai dari client tidak dipercaya: batasi karakter dan panjangnya.
    private static final Pattern ALLOWED = Pattern.compile("[A-Za-z0-9._-]{1,64}");

    private CorrelationId() {
    }

    public static String resolve(String headerValue) {
        if (headerValue != null && ALLOWED.matcher(headerValue).matches()) {
            return headerValue;
        }
        return UUID.randomUUID().toString();
    }
```

Tanpa batas ini, client bisa mengisi log Anda dengan teks sepanjang apa pun atau karakter yang membingungkan tool pencarian. Filter-nya sendiri:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/logging/CorrelationIdFilter.java
@Component
@Order(FilterOrder.CORRELATION_ID)
public class CorrelationIdFilter extends OncePerRequestFilter {
    // ...
    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String correlationId = CorrelationId.resolve(request.getHeader(CorrelationId.HEADER));
        // Header dipasang sebelum chain berjalan: setelah response committed sudah terlambat.
        response.setHeader(CorrelationId.HEADER, correlationId);
        MDC.put(CorrelationId.MDC_KEY, correlationId);
        try {
            filterChain.doFilter(request, response);
        } catch (Exception ex) {
            // Dicatat di sini selagi MDC masih terisi; Tomcat baru mencatat setelah finally.
            log.error("Exception lolos dari rantai filter", ex);
            if (response.isCommitted()) {
                throw ex; // response sudah terkirim sebagian, tidak bisa diganti
            }
            writeProblem(response, correlationId);
        } finally {
            // Thread bisa dipakai ulang oleh request lain, jadi nilainya wajib dibuang.
            MDC.remove(CorrelationId.MDC_KEY);
        }
    }
    // ...
}
```

Blok `catch` menutup celah yang mudah terlewat. Exception dari filter lain tidak sampai ke `@RestControllerAdvice`. Tanpa blok ini, ia naik sampai Tomcat, yang mencatat stack trace setelah `finally` membuang MDC, dan client menerima JSON error bawaan Spring Boot. Log yang paling Anda butuhkan saat insiden justru tidak bisa dicari lewat ID. Dengan blok ini, `writeProblem` membalas `500` berbentuk Problem Details yang memuat `correlationId`, tanpa membocorkan pesan exception. `FilterExceptionTest` memastikannya dengan filter yang sengaja melempar.

Batasnya: bila response sudah committed, exception dilempar ulang, dan log Tomcat sesudahnya tidak memuat ID. Baris `ERROR` dari filter kita tetap memuatnya. Kegagalan sebelum request mencapai filter ini juga berada di luar jangkauannya.

### Langkah 4 · Urutan filter dan access log

Angka urutan dikumpulkan di satu class supaya relasinya terlihat, bukan tersebar sebagai angka ajaib:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/config/FilterOrder.java
    public static final int CORRELATION_ID = Ordered.HIGHEST_PRECEDENCE + 10;
    public static final int ACCESS_LOG = Ordered.HIGHEST_PRECEDENCE + 20;
    public static final int CORS = Ordered.HIGHEST_PRECEDENCE + 30;
    public static final int CHANNEL_HEADER = Ordered.HIGHEST_PRECEDENCE + 40;
```

Correlation ID paling luar agar semua log sesudahnya, termasuk penolakan, membawa ID. Access log di urutan kedua agar mengukur hampir seluruh perjalanan request. Perhatikan penanganan statusnya:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/logging/AccessLogFilter.java
        try {
            filterChain.doFilter(request, response);
            completed = true;
        } finally {
            log.debug("pipeline: filter keluar");
            // Bila exception lolos sebelum response committed, status response belum diisi container.
            int status = (completed || response.isCommitted()) ? response.getStatus() : 500;
            // Query string sengaja tidak dicatat karena bisa memuat data nasabah.
            log.atInfo()
                    .addKeyValue("httpMethod", request.getMethod())
                    .addKeyValue("path", request.getRequestURI())
                    .addKeyValue("status", status)
                    .addKeyValue("durationMs", Duration.ofNanos(System.nanoTime() - start).toMillis())
                    .log("Request selesai");
        }
```

Tanpa variabel `completed`, request yang meledak akan tercatat `200`. Durasi diukur dengan `System.nanoTime()` karena yang dibutuhkan adalah selisih waktu. Untuk waktu kejadian bisnis, project memakai bean `Clock` UTC.

Log `DEBUG` berawalan `pipeline:` di berbagai komponen dipakai test untuk membuktikan urutan. Secara default tidak tercetak.

### Langkah 5 · Filter yang menolak dan menulis error sendiri

Setiap pemanggil API wajib menyebut kanalnya, `TELLER` atau `MOBILE`. Ini kontrak API, bukan bukti identitas.

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/ChannelHeaderFilter.java
    // @RestControllerAdvice tidak menjangkau filter, jadi response ditulis sendiri.
    private void reject(HttpServletResponse response) throws IOException {
        response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", "Kanal tidak dikenal");
        body.put("status", 400);
        body.put("detail", "Header X-Channel wajib berisi TELLER atau MOBILE.");
        String correlationId = MDC.get(CorrelationId.MDC_KEY);
        if (correlationId != null) {
            body.put(CorrelationId.MDC_KEY, correlationId);
        }
        jsonMapper.writeValue(response.getOutputStream(), body);
    }
```

Bentuknya mengikuti [Problem Details](../../../05-lampiran/glosarium.md#problem-details) agar client tidak perlu menangani dua format error. Untuk error yang ditangani Spring MVC, `ApiExceptionHandler` menambahkan `correlationId` yang sama, termasuk pada error validasi bawaan:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/ApiExceptionHandler.java
    // Menambahkan correlationId juga ke ProblemDetail bawaan (validasi, 404, 415, dan lainnya).
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception ex, Object body, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ResponseEntity<Object> response = super.handleExceptionInternal(ex, body, headers, status, request);
        if (response != null && response.getBody() instanceof ProblemDetail problem) {
            withCorrelationId(problem);
        }
        return response;
    }
```

Satu hal lagi di jalur input. `referenceId` dipakai controller untuk menyusun header `Location` setelah transfer dibukukan. Kalau karakternya tidak dibatasi, nilai berspasi membuat `URI.create` melempar exception: saldo sudah berpindah, tetapi client menerima `500` dan wajar bila mengulang. Karena itu penolakan dilakukan oleh validasi, sebelum ada perubahan apa pun:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/domain/TransferDtos.java
            // Ikut menjadi bagian URI di header Location, jadi karakternya dibatasi.
            @NotNull @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9._-]{0,39}") String referenceId,
```

Karakter pertama wajib huruf atau angka, karena `.` dan `..` bermakna khusus di path URI sehingga `Location` bisa menunjuk resource lain. Pada batch, elemen `null` ditolak lewat `List<@NotNull @Valid TransferRequest>`. `@Valid` saja melewatkan `null`, sehingga item sebelumnya sudah dibukukan ketika `NullPointerException` muncul.

Validasi tidak membuat batch menjadi atomik. `TransferBatchService` memproses item satu per satu, jadi bila item kedua ditolak aturan bisnis (misalnya saldo tidak cukup), item pertama tetap terbukukan walaupun client menerima error. Sistem sungguhan memilih secara sadar antara satu transaksi database untuk seluruh batch dan laporan status per item. Transaksi dibahas di [Modul 25](../25-data-access-transaksi-concurrency-dan-idempotency/README.md).

### Langkah 6 · Interceptor untuk metadata endpoint

Kita ingin setiap log menyebut operasi bisnisnya, misalnya `transfer.create`. Filter tidak tahu method mana yang akan dipanggil, tetapi interceptor tahu. Controller cukup diberi `@OperationName("transfer.create")`.

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/OperationNameInterceptor.java
    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        // Berbeda dengan filter, interceptor tahu method controller mana yang akan dipanggil.
        if (handler instanceof HandlerMethod method) {
            OperationName operation = method.getMethodAnnotation(OperationName.class);
            if (operation != null) {
                MDC.put(MDC_KEY, operation.value());
            }
        }
        log.debug("pipeline: interceptor preHandle");
        return true;
    }
```

Key `operation` dibuang di `afterCompletion`, bukan `postHandle`, karena yang terakhir dilewati saat gagal. Akibatnya access log, yang ditulis filter sesudah itu, tidak memuat `operation`. Interceptor harus didaftarkan:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/config/WebConfig.java
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new OperationNameInterceptor())
                .addPathPatterns("/api/**");
    }
```

Contoh ini mengasumsikan handler synchronous. Untuk handler yang mengembalikan `Callable` atau `DeferredResult`, pemrosesan berpindah thread dan Anda perlu `AsyncHandlerInterceptor`, yang `afterConcurrentHandlingStarted`-nya dipakai untuk membersihkan MDC di thread awal. Filter correlation ID juga perlu ditinjau, karena `OncePerRequestFilter` secara default tidak dijalankan pada async dispatch.

### Langkah 7 · Aspect audit

Annotation `@Audited("TRANSFER")` ditempel pada `TransferService.transfer`, dan aspect berikut mencatat hasilnya:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/audit/AuditAspect.java
@Aspect
@Component
@Order(100)
public class AuditAspect {

    private static final Logger log = LoggerFactory.getLogger(AuditAspect.class);

    @Around("@annotation(audited)")
    public Object audit(ProceedingJoinPoint joinPoint, Audited audited) throws Throwable {
        long start = System.nanoTime();
        String outcome = "FAILED";
        log.debug("pipeline: aspect masuk");
        try {
            Object result = joinPoint.proceed();
            outcome = "SUCCESS";
            return result; // lupa mengembalikan hasil membuat pemanggil menerima null
        } finally {
            log.debug("pipeline: aspect keluar");
            log.atInfo()
                    .addKeyValue("auditAction", audited.value())
                    .addKeyValue("outcome", outcome)
                    .addKeyValue("durationMs", Duration.ofNanos(System.nanoTime() - start).toMillis())
                    .log("Audit operasi");
        }
    }
}
```

`@Aspect` menyatakan class ini berisi pointcut dan advice. Annotation itu sendiri tidak menjadikannya bean, sehingga `@Component` tetap dibutuhkan. Tanpa salah satunya, aplikasi tetap jalan tetapi tidak ada yang diaudit. `@Order(100)` menentukan posisinya di antara aspect lain.

`outcome` diawali `FAILED` dan baru diubah setelah `proceed()` kembali. Exception tidak ditangkap, hanya diamati lewat `finally`, sehingga tetap sampai ke exception handler.

Ini log operasional, bukan [audit trail](../../../05-lampiran/glosarium.md#audit-trail) menurut `BR-32` di capstone. Audit trail sesungguhnya disimpan di database dalam transaksi yang sama dengan perubahan datanya.

### Langkah 8 · Membawa MDC ke task `@Async`

Bukti transfer dikirim lewat method `@Async`, yang berjalan di thread lain:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/domain/NotificationService.java
    // Berjalan di thread lain; correlationId sampai ke sini lewat MdcTaskDecorator.
    @Async
    public void sendReceipt(String referenceId) {
        log.atInfo().addKeyValue("referenceId", referenceId).log("Bukti transfer dikirim (simulasi)");
    }
```

Agar MDC ikut, [`TaskDecorator`](../../../05-lampiran/glosarium.md#task-decorator) membungkus setiap task sebelum diserahkan ke executor:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/logging/MdcTaskDecorator.java
    @Override
    public Runnable decorate(Runnable task) {
        // Baris ini berjalan di thread pengirim.
        Map<String, String> captured = MDC.getCopyOfContextMap();
        return () -> {
            // Baris di dalam lambda berjalan di thread pelaksana.
            Map<String, String> previous = MDC.getCopyOfContextMap();
            replace(captured);
            try {
                task.run();
            } finally {
                replace(previous);
            }
        };
    }
```

Bagian terpentingnya adalah kapan tiap baris berjalan. Salinan diambil di thread pengirim, dipasang di thread pelaksana, lalu keadaan sebelumnya dipulihkan. Cukup daftarkan sebagai bean, karena Spring Boot memasangnya pada executor bawaannya:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/config/AsyncConfig.java
@Configuration(proxyBeanMethods = false)
@EnableAsync
public class AsyncConfig {

    // Spring Boot memasang bean TaskDecorator pada executor bawaannya.
    @Bean
    TaskDecorator mdcTaskDecorator() {
        return new MdcTaskDecorator();
    }
}
```

`@EnableAsync` yang mengaktifkan `@Async`. Tanpa itu tidak ada error: method berjalan synchronous di thread request, dan pengiriman yang lambat ikut menahan response.

Kalau Anda membuat executor sendiri, misalnya `Executors.newVirtualThreadPerTaskExecutor()`, bean ini tidak berpengaruh dan task harus dibungkus manual (Latihan 4).

### Langkah 9 · CORS di lapisan filter

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/config/CorsFilterConfig.java
    @Bean
    FilterRegistrationBean<CorsFilter> corsFilterRegistration(CorsProperties properties) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(properties.allowedOrigins());
        cors.setAllowedMethods(List.of("GET", "POST"));
        cors.setAllowedHeaders(List.of("Content-Type", "X-Channel", "X-Correlation-Id"));
        cors.setExposedHeaders(List.of("Location", "X-Correlation-Id"));
        cors.setMaxAge(Duration.ofMinutes(30));

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", cors);

        FilterRegistrationBean<CorsFilter> registration =
                new FilterRegistrationBean<>(new CorsFilter(source));
        registration.setOrder(FilterOrder.CORS);
        return registration;
    }
```

`CorsConfiguration` baru berlaku setelah dipasangkan dengan pola path lewat `UrlBasedCorsConfigurationSource`. `FilterRegistrationBean` mendaftarkan `CorsFilter` pada urutan `FilterOrder.CORS`, di depan filter kanal. `CorsProperties` adalah record ber-`@ConfigurationProperties("bank.cors")` yang membaca `allowed-origins`, dan ditemukan karena class aplikasi diberi `@ConfigurationPropertiesScan`.

Daftar `exposedHeaders` sering terlupa. Tanpa itu, JavaScript di origin lain tidak bisa membaca `Location` maupun `X-Correlation-Id`, walaupun keduanya terlihat di tab network. Origin yang diizinkan berasal dari [konfigurasi](../../../05-lampiran/glosarium.md#configuration), sehingga tiap environment punya daftarnya sendiri.

Filter kanal juga melewatkan preflight, sebagai pertahanan bila suatu hari urutan atau cara konfigurasi CORS berubah:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/ChannelHeaderFilter.java
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // Preflight tidak membawa header buatan aplikasi, jadi jangan diperiksa.
        // getServletPath() sudah di-decode dan dinormalisasi container, getRequestURI() belum.
        return CorsUtils.isPreFlightRequest(request)
                || !request.getServletPath().startsWith("/api/");
    }
```

> [!CAUTION]
> **Keamanan:** jangan memutuskan apakah sebuah request diperiksa dari `getRequestURI()`. Nilainya masih mentah, sedangkan Spring MVC memetakan path yang sudah di-decode. Dengan `getRequestURI().startsWith("/api/")`, request ke `/%61pi/v1/transfers` atau `/api;x=1/v1/transfers` melewati filter dan transfernya tetap dibukukan.

`PathBypassTest` mengirim ejaan-ejaan tersebut dan mengharapkan `400`. `getServletPath()` cocok di sini karena `DispatcherServlet` dipetakan ke `/`, yaitu default. Kalau `spring.mvc.servlet.path` diubah, kondisinya harus disesuaikan. Pilihan lain adalah mendaftarkan filter lewat `FilterRegistrationBean.addUrlPatterns("/api/*")`, sehingga container yang mencocokkan path, seperti di solusi Latihan 2.

Untuk membandingkan, project menyertakan `MvcCorsConfig` yang aktif dengan profile `cors-mvc`. `CorsMvcProfileTest` menunjukkan bahwa pada profile itu response `400` dari filter kanal tidak memiliki `Access-Control-Allow-Origin`.

### Langkah 10 · Membuktikan urutan dengan test

Urutan eksekusi mudah berubah diam-diam, misalnya saat seseorang menambah filter atau mengganti angka order. Karena itu ia diuji. Test menyalakan server di port acak, menaikkan level package ke `DEBUG`, menangkap log, lalu membandingkan urutannya secara persis:

```java
// File: kode/bank-pipeline/src/test/java/com/example/belajar/pipeline/PipelineOrderTest.java
        assertThat(response.statusCode()).isEqualTo(201);
        assertThat(logs.pipelineSteps()).containsExactly(
                "filter masuk",
                "interceptor preHandle",
                "aspect masuk",
                "service",
                "aspect keluar",
                "interceptor postHandle",
                "interceptor afterCompletion",
                "filter keluar");
```

Kita memakai server sungguhan, bukan hanya `MockMvc`, karena yang diuji termasuk perilaku container: registrasi filter, urutannya, dan penulisan response. `containsExactly` sengaja ketat. Langkah yang hilang, ganda, atau tertukar sama-sama menggagalkan test.

Field JSON juga diuji dengan cara berbeda. `CorrelationAndJsonLogTest` menangkap stdout dengan `OutputCaptureExtension`, mem-parsing tiap baris sebagai JSON, lalu memeriksa field-nya. Test ini akan gagal bila seseorang mematikan format `ecs` atau menghapus decorator MDC, dua perubahan yang tidak memengaruhi hasil bisnis sama sekali.

### Menjalankan dan menguji

```powershell
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\temurin-25.0.4.1"   # sesuaikan lokasi JDK 25
Set-Location kode\bank-pipeline
.\mvnw.cmd test
.\mvnw.cmd spring-boot:run
```

Di terminal kedua:

```powershell
Invoke-WebRequest http://localhost:8080/api/v1/transfers -Method Post -ContentType 'application/json' `
  -Headers @{ 'X-Channel' = 'TELLER'; 'X-Correlation-Id' = 'demo-0001' } `
  -Body '{"referenceId":"TRX-DEMO-1","sourceAccount":"9010000017","targetAccount":"9020000015","amountIdr":25000.00}'
```

Hasil yang diharapkan: test berakhir dengan ringkasan berikut, request mendapat `201` beserta header `X-Correlation-Id`, dan semua log request itu memuat `"correlationId":"demo-0001"`, termasuk dari thread `task-1`.

```text
Tests run: 39, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

Karena setiap baris adalah JSON, satu request bisa ditelusuri dengan menyaring field, bukan mencari potongan teks. Untuk mencobanya, hentikan dulu `spring-boot:run` dengan Ctrl+C agar port 8080 bebas. Lalu jalankan jar-nya dengan output dialihkan ke file, supaya baris build Maven tidak ikut:

```powershell
.\mvnw.cmd package
$server = Start-Process "$env:JAVA_HOME\bin\java.exe" -ArgumentList '-jar', 'target\bank-pipeline-0.1.0-SNAPSHOT.jar' `
  -RedirectStandardOutput app.log -NoNewWindow -PassThru
```

Redirect `>` tidak dipakai di sini karena PowerShell dapat menahan output, sehingga file masih kosong saat dibaca. Tunggu beberapa detik sampai aplikasi siap, kirim ulang request di atas, lalu saring file-nya dan hentikan server:

```powershell
Get-Content app.log | Where-Object { $_.StartsWith('{') } | ConvertFrom-Json |
  Where-Object correlationId -eq 'demo-0001' |
  Select-Object message, operation, outcome, status, durationMs

Stop-Process -Id $server.Id
Remove-Item app.log
```

Di platform log, saringannya sama: satu kondisi pada `correlationId` menampilkan transfer, audit, notifikasi, dan access log secara berurutan. Itulah jawaban untuk keluhan teller di awal modul.

Untuk menjalankan seluruh pemeriksaan modul, pakai `pwsh -NoProfile -File .\kode\uji.ps1` dari folder modul.

Perhatikan satu detail di test: access log ditulis setelah response terkirim. Test yang langsung memeriksa log setelah menerima response bisa gagal sesekali, sehingga project menunggu dengan Awaitility. `LogCapture` juga memanggil `prepareForDeferredProcessing()` agar isi MDC disalin saat log ditulis, bukan saat test membacanya.

## Konvensi & best practice production

**Tetapkan daftar field log dan pakai konsisten.** `correlationId` di satu service dan `correlation_id` di service lain membuat pencarian lintas service gagal. Tulis kesepakatan namanya: `correlationId`, `operation`, `referenceId`, `outcome`, `durationMs`.

**Pesan log tetap, data di field.** `"Transfer dibukukan"` dengan field `referenceId` bisa dikelompokkan dan dihitung. Pesan yang menyisipkan ID di tengah kalimat menghasilkan jutaan teks unik.

**Data sensitif tidak masuk log.** NIK, PIN, token, signature, nomor kartu, dan isi body tidak dicatat. Kalau nomor rekening memang dibutuhkan, samarkan. Logger framework juga bisa membocorkannya: pada `logging.level.web=debug`, Spring MVC mencatat isi DTO yang dibaca dari body, termasuk nomor rekening.

> [!IMPORTANT]
> **Di production:** jangan menyalakan `DEBUG` untuk logger `web` atau root. Naikkan level hanya pada package yang sedang ditelusuri, untuk waktu terbatas, dan periksa dulu apa yang akan tercetak.

**Tulis ke stdout.** Biarkan platform (container runtime, agent log) yang mengumpulkan dan merotasi, sesuai prinsip [12-factor](../../../05-lampiran/glosarium.md#twelve-factor-app). Aplikasi tidak perlu tahu ke mana log dikirim.

**Level diatur dari luar, per package.** `logging.level.com.example.belajar.pipeline=DEBUG` bisa diberikan lewat environment variable atau argumen startup tanpa build ulang. Spring Boot juga menyediakan [log group](https://docs.spring.io/spring-boot/reference/features/logging.html) seperti `web` dan `sql` untuk menaikkan beberapa logger sekaligus, yang justru karena luasnya perlu dipakai hati-hati.

**Uji cross-cutting concern seperti fitur.** Header yang hilang, ID yang tidak terbawa, atau aspect yang mati tidak membuat endpoint gagal, sehingga tidak ketahuan sampai dibutuhkan saat insiden.

**Satu exception dicatat satu kali**, di tempat ia ditangani. Mencatat lalu melempar ulang di setiap lapisan menghasilkan stack trace berulang yang menenggelamkan penyebabnya.

**Filter harus murah dan tidak melempar.** Ia berjalan pada setiap request. Hindari query database di filter umum, dan jangan membaca body di filter tanpa pembungkus yang menyimpan isinya, karena stream-nya hanya bisa dibaca sekali.

**Aspect dibuat eksplisit.** Pointcut berbasis annotation terlihat di kode yang terkena. Pointcut selebar `execution(* com.example..*(..))` membuat perilaku muncul tanpa jejak, dan menyulitkan orang baru yang men-debug.

**Origin CORS didaftar satu per satu** per environment. Jangan memantulkan balik origin apa pun yang datang.

## Kesalahan umum (anti-pattern)

### 1. Mengisi MDC tanpa membersihkannya

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/logging/CorrelationIdFilter.java (salah)
MDC.put("correlationId", correlationId);
filterChain.doFilter(request, response);
MDC.remove("correlationId"); // dilewati bila doFilter melempar exception
```

Akibatnya: saat exception lolos, nilai tertinggal di thread. Pada pool, request berikutnya yang tidak mengisi ulang key itu tercatat dengan ID milik orang lain. `MdcThreadTest` memperlihatkan sisa nilai di single thread executor.

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/logging/CorrelationIdFilter.java
        try {
            filterChain.doFilter(request, response);
        // ...
        } finally {
            // Thread bisa dipakai ulang oleh request lain, jadi nilainya wajib dibuang.
            MDC.remove(CorrelationId.MDC_KEY);
        }
```

### 2. Memanggil method ber-annotation dari class yang sama

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/domain/TransferService.java (salah)
public List<TransferReceipt> transferAll(List<TransferRequest> requests) {
    return requests.stream().map(this::transfer).toList(); // melewati proxy
}
```

Akibatnya: semua transfer berhasil, tetapi tidak satu pun diaudit. Kalau annotation-nya `@Transactional`, transaksi per item juga tidak terbentuk.

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/domain/TransferBatchService.java
// Bean terpisah agar setiap panggilan transfer() melewati proxy dan ikut diaudit.
@Service
public class TransferBatchService {
    // ...
    public List<TransferReceipt> transferAll(List<TransferRequest> requests) {
        return requests.stream().map(transferService::transfer).toList();
    }
}
```

> [!WARNING]
> **Jebakan:** unit test yang membuat service dengan `new` tidak pernah menjalankan aspect, dan test integrasi yang hanya memeriksa hasil bisnis tetap hijau. Untuk perilaku yang disediakan aspect, tulis test yang memeriksa efeknya lewat bean dari Spring.

Self-injection dan `AopContext.currentProxy()` juga bisa, tetapi keduanya membuat kode bisnis tahu soal proxy. Dokumentasi Spring menyarankan memisahkan bean lebih dulu.

### 3. Filter wajib-header yang menolak preflight

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/ChannelHeaderFilter.java (salah)
@Override
protected boolean shouldNotFilter(HttpServletRequest request) {
    return !request.getServletPath().startsWith("/api/"); // OPTIONS ikut diperiksa
}
```

Akibatnya: dengan CORS di Spring MVC, preflight mendapat `400` tanpa header CORS. Postman dan `curl` tetap berhasil, hanya browser yang gagal, sehingga bug ini lolos sampai frontend dipasang. Perbaikannya adalah menempatkan `CorsFilter` di depan dan melewatkan preflight:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/ChannelHeaderFilter.java
        return CorsUtils.isPreFlightRequest(request)
                || !request.getServletPath().startsWith("/api/");
```

Jangan mengatasinya dengan melewatkan semua `OPTIONS` tanpa berpikir, apalagi mengizinkan origin `*`.

### 4. Menambah header response di `postHandle`

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/web/OperationNameInterceptor.java (salah)
@Override
public void postHandle(HttpServletRequest request, HttpServletResponse response, Object handler,
        ModelAndView modelAndView) {
    response.setHeader("X-Correlation-Id", MDC.get("correlationId")); // terlambat
}
```

Akibatnya: pada `@RestController`, response bisa sudah di-commit sehingga header tidak sampai ke client, tanpa exception. Pada request gagal, method ini bahkan tidak dipanggil. Pasang header di filter, sebelum chain:

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/logging/CorrelationIdFilter.java
        response.setHeader(CorrelationId.HEADER, correlationId);
```

### 5. Merangkai data ke dalam pesan log

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/domain/TransferService.java (salah)
log.info("Transfer " + request + " berhasil dibukukan");
```

Akibatnya: `toString()` record mencetak seluruh field termasuk nomor rekening, string tetap dirakit walaupun level dimatikan, dan tidak ada field yang bisa dicari.

```java
// File: kode/bank-pipeline/src/main/java/com/example/belajar/pipeline/domain/TransferService.java
        // Nomor rekening tidak dicatat; referenceId sudah cukup untuk menelusuri.
        log.atInfo().addKeyValue("referenceId", request.referenceId()).log("Transfer dibukukan");
```

## Di dunia nyata

Di sistem perbankan, satu transaksi biasanya melewati beberapa komponen: kanal, API gateway, service inti, lalu switching atau mitra. Pola yang lazim adalah ID penelusuran dibuat sedekat mungkin dengan pintu masuk dan diteruskan di setiap lompatan, baik sebagai header HTTP maupun metadata pesan. Tanpa itu, penelusuran keluhan nasabah menjadi pencocokan stempel waktu secara manual.

Correlation ID berbeda dari ID bisnis. `referenceId` mengenali transaksinya dan tetap sama walaupun client mengirim ulang. Correlation ID mengenali satu percobaan. Keduanya dicatat, dan pada investigasi Anda biasanya mulai dari `referenceId` untuk menemukan semua percobaannya.

Bank juga memisahkan log operasional dan audit trail. Log boleh dirotasi, disampel, atau hilang saat agent bermasalah. Audit trail tidak boleh hilang dan punya aturan akses serta retensi sendiri. Aspect nyaman untuk keduanya, tetapi untuk audit trail pastikan penulisannya berada di transaksi database yang benar.

Pekerjaan di luar request, seperti proses akhir hari atau consumer pesan, tidak melewati filter maupun interceptor. Di sana Anda perlu membuat ID sendiri di titik masuknya, misalnya satu per eksekusi job atau mengambilnya dari header pesan, lalu membersihkannya dengan pola yang sama. Aspect tetap berlaku karena ia melekat pada method bean, bukan pada HTTP.

Pada banyak arsitektur, CORS, rate limiting, dan sebagian access log ditangani [API gateway](../../../05-lampiran/glosarium.md#api-gateway). Kalau begitu, tentukan satu pemilik untuk header CORS. Dua lapisan yang sama-sama menambahkannya menghasilkan header ganda yang ditolak browser.

## Latihan

1. **[Dasar]** Buat filter yang membaca header sementara `X-User-Id` dan menaruhnya di MDC sebagai `userId`. Nilai tidak sah diabaikan.
   - *Kriteria selesai:* test membuktikan `userId` terlihat di dalam chain, hilang setelah request, tetap hilang saat chain melempar exception, dan nilai berkarakter aneh tidak masuk MDC. Solusi: [`solusi/latihan-1`](solusi/latihan-1/README.md).
2. **[Menengah]** API suku bunga untuk mitra mewajibkan header `X-Client-Id`. Konfigurasikan CORS sehingga preflight lolos dan penolakan `400` tetap bisa dibaca browser.
   - *Kriteria selesai:* preflight mendapat `200` walaupun filter tidak memeriksa `OPTIONS` secara khusus, dan response `400` memuat `Access-Control-Allow-Origin`. Solusi: [`solusi/latihan-2`](solusi/latihan-2/README.md).
3. **[Menengah]** Buat dua aspect pada satu annotation dengan urutan eksplisit, lalu proses batch e-statement tanpa terkena self-invocation.
   - *Kriteria selesai:* test mencatat urutan masuk dan keluar kedua aspect secara persis, dan batch tiga rekening melewati aspect tiga kali. Solusi: [`solusi/latihan-3`](solusi/latihan-3/README.md).
4. **[Tantangan]** Panggil service saldo secara paralel di virtual thread dan teruskan correlation ID sebagai header ke service itu. Petunjuk: panggil lewat [`RestClient`](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html), client HTTP bawaan Spring yang dibahas lebih dalam di modul 33, dan tambahkan header lewat `requestInterceptor` pada builder-nya. Interceptor itu mengimplementasikan [`ClientHttpRequestInterceptor`](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/http/client/ClientHttpRequestInterceptor.html).
   - *Kriteria selesai:* server tiruan pada port acak menerima ID yang sama dari setiap panggilan, MDC pemanggil tidak berubah, dan tanpa ID header tidak dikirim. Solusi: [`solusi/latihan-4`](solusi/latihan-4/README.md).

## Ringkasan

- Filter membungkus seluruh request, interceptor tahu handler-nya, aspect membungkus method bean. Pilih yang paling luar yang masih punya informasi yang dibutuhkan.
- Urutan sukses: filter, `preHandle`, validasi, aspect, service, aspect, `postHandle`, `afterCompletion`, filter. Saat gagal, `postHandle` dilewati.
- `@RestControllerAdvice` tidak menangani penolakan filter.
- Aspect bekerja lewat proxy. Self-invocation melewatinya tanpa peringatan.
- `logging.structured.format.console=ecs` menghasilkan log JSON tanpa library tambahan. MDC dan `addKeyValue` menjadi field.
- Isi MDC di awal, buang di `finally`, dan salin secara eksplisit saat berpindah thread.
- Preflight tidak membawa header Anda. Letakkan `CorsFilter` sebelum filter yang bisa menolak.
- CORS hanya mengatur browser, bukan pengaman API.
- Cocokkan path di filter dengan nilai yang sudah dinormalisasi container, bukan `getRequestURI()`.
- Exception dari filter dicatat dan dijawab selagi MDC masih terisi.

## Referensi resmi

- [Spring Boot 4.0 Migration Guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide)
- [Spring Boot Reference: Logging (termasuk structured logging)](https://docs.spring.io/spring-boot/reference/features/logging.html)
- [Spring Boot Reference: Servlet web applications (registrasi dan urutan filter)](https://docs.spring.io/spring-boot/reference/web/servlet.html)
- [Spring Boot Reference: Task execution and scheduling](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html)
- [Spring Framework: Interception](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/handlermapping-interceptor.html)
- [Spring Framework: Konfigurasi interceptor](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-config/interceptors.html)
- [Javadoc `HandlerInterceptor`](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/web/servlet/HandlerInterceptor.html)
- [Javadoc `AsyncHandlerInterceptor`](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/web/servlet/AsyncHandlerInterceptor.html)
- [Javadoc `OncePerRequestFilter`](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/web/filter/OncePerRequestFilter.html)
- [Spring Framework: Proxying mechanisms dan self-invocation](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)
- [Spring Framework: Declaring advice dan urutannya](https://docs.spring.io/spring-framework/reference/core/aop/ataspectj/advice.html)
- [Javadoc `EnableTransactionManagement`](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/annotation/EnableTransactionManagement.html)
- [Spring Framework: Task execution, `TaskDecorator`, dan `@Async`](https://docs.spring.io/spring-framework/reference/integration/scheduling.html)
- [Jakarta Servlet 6.1: URI path canonicalization](https://jakarta.ee/specifications/servlet/6.1/jakarta-servlet-spec-6.1.html#uri-path-canonicalization)
- [Spring Framework: REST clients (`RestClient`)](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html)
- [Spring Framework: CORS](https://docs.spring.io/spring-framework/reference/web/webmvc-cors.html)
- [Logback: Mapped Diagnostic Context](https://logback.qos.ch/manual/mdc.html)
- [MDN: Cross-Origin Resource Sharing](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)

## Checkpoint capstone

Terapkan modul ini ke [capstone Mini Core Banking](../../capstone-core-banking/README.md), milestone M1: log JSON terstruktur dengan correlation ID dari header `X-Correlation-Id` (dibuat bila tidak ada) di MDC.

- [ ] Log console berformat JSON (`ecs`) dengan nama service dari `spring.application.name`.
- [ ] `X-Correlation-Id` yang sah dipakai ulang, yang kosong atau tidak sah diganti, dan nilainya dikembalikan di response.
- [ ] Setiap log yang ditulis aplikasi selama request memuat `correlationId`, termasuk saat exception lolos dari filter, dan nilainya dibuang di `finally`.
- [ ] Setiap response Problem Details, dari controller maupun filter, memuat `correlationId` yang sama.
- [ ] Access log mencatat HTTP method, path, status, dan durasi tanpa body maupun query string.
- [ ] Format JSON diuji dengan `OutputCaptureExtension`, yang menangkap teks yang benar-benar tercetak.
- [ ] Isi field dan MDC, serta tidak adanya NIK atau nomor rekening utuh, diuji dengan [appender](../../../05-lampiran/glosarium.md#appender) penangkap log, yaitu komponen Logback yang menerima setiap event log. Contohnya `LogCapture` dan `SensitiveDataLogTest`.

Spesifikasi nonfungsional capstone juga meminta `traceId`, `spanId`, dan `businessDate`. Ketiganya menyusul saat tracing dan business date dibangun, jadi jangan mengisinya dengan nilai palsu sekarang.

---

← [21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md) →
