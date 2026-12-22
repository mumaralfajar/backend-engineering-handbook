# Modul 44 — Observability di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian V:** DevOps & operasi · **Level:** Menengah-Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 43 — CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md)

Saat aplikasi core banking berjalan sebagai satu proses di laptop, stack trace terminal cukup untuk mencari error. Begitu layanan **Bank Kenari (PT Bank Kenari Nusantara)** di-containerize dengan banyak replika di Kubernetes dan terhubung lewat HTTP, PostgreSQL, outbox, serta Apache Kafka ke `notification-service`, cara lama tidak lagi memadai.

Modul ini membahas perancangan [observability](../../../05-lampiran/glosarium.md#observability) di Spring Boot 4.2 dan Java 25 memakai `spring-boot-starter-opentelemetry`, [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry) API, dan Micrometer. Anda juga memisahkan [health check](../../../05-lampiran/glosarium.md#health-check) liveness dan readiness, menerapkan [log redaction](../../../05-lampiran/glosarium.md#log-redaction) NIK (`J-17`), serta mengevaluasi [SLI dan SLO](../../../05-lampiran/glosarium.md#sli-slo) posting. Di [`kode/bank-obs`](kode/README.md), eksperimen berjalan offline dengan `InMemorySpanExporter` sebagai pengganti OTLP exporter dan Collector.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. **Merancang** arsitektur tiga pilar observability (structured log, metric, dan trace) yang saling berkorelasi lewat [trace ID](../../../05-lampiran/glosarium.md#trace-id) dan [correlation ID](../../../05-lampiran/glosarium.md#correlation-id) untuk alur transaksi lintas HTTP, PostgreSQL, dan Kafka.
2. **Menginstrumentasi** endpoint Spring Boot 4.2 dengan `spring-boot-starter-opentelemetry`, `OpenTelemetry`, `Tracer`, `TextMapGetter` untuk header W3C `traceparent`, serta Micrometer `Counter` dan `MeterRegistry`.
3. **Mengonfigurasi** pengujian telemetri deterministik menggunakan `InMemorySpanExporter` dan `SimpleSpanProcessor`, lalu membedakannya secara tegas dari pipeline OTLP exporter dan `BatchSpanProcessor` di lingkungan production.
4. **Menerapkan** masking data pribadi (NIK dan PIN) baik pada baris log JSON maupun atribut span agar mematuhi kontrol keamanan `J-17` dan menghindari kebocoran PII ke backend observability.
5. **Membedakan** probe `liveness` dan `readiness` pada Spring Boot Actuator untuk Kubernetes agar kegagalan dependensi eksternal tidak memicu badai restart pod.
6. **Mengevaluasi** kepatuhan [SLI dan SLO](../../../05-lampiran/glosarium.md#sli-slo) transaksi posting serta merumuskan ambang alerting yang relevan bagi operasional Bank Kenari tanpa menimbulkan kelelahan alert.

## Konsep

### Masalah yang diselesaikan

Pukul 14:10 WIB, teller cabang Jakarta melaporkan transfer intrabank melambat melewati empat detik dan sebagian notifikasi nasabah terlambat. Request melewati HTTP ke `corebanking-app`, menulis jurnal dan baris [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) di PostgreSQL, diteruskan ke Apache Kafka, lalu diproses `notification-service`.

Tanpa observability yang berkorelasi, tim on-call menghadapi tiga masalah: gejala tidak terlokalisasi (apakah lock database, GC JVM, thread pool, atau lag Kafka), log antarlayanan terputus karena tidak berbagi pengenal transaksi, dan upaya menyalakan log `DEBUG` saat panik justru berisiko membocorkan NIK 16 digit atau PIN ke penyimpanan log terpusat.

Monitoring tradisional hanya menjawab *apakah* server hidup. **Observability** menjawab *mengapa* perilaku sistem berubah melalui sinyal telemetri yang dipancarkan aplikasi sendiri.

> [!NOTE]
> **Batas laboratorium offline:** Proyek di [`kode/bank-obs`](kode/README.md) berjalan tanpa Docker Engine, OpenTelemetry Collector, Prometheus, Grafana, Loki, Tempo, maupun Kubernetes. Kita memakai `InMemorySpanExporter` pada test JUnit serta endpoint simulasi `/actuator/health/*`, `/actuator/prometheus`, dan `/api/v1/obs/slo` untuk verifikasi lokal yang cepat. Bagian Praktik dan Konvensi Production memetakan pengganti ini ke infrastruktur sungguhan.

### Tiga pilar observability dan arsitektur telemetri

Sistem terdistribusi memadukan tiga sinyal yang saling melengkapi:

| Pilar | Bentuk data | Pertanyaan yang dijawab | Backend umum (LGTM) | Faktor biaya |
|---|---|---|---|---|
| **Log** ([structured logging](../../../05-lampiran/glosarium.md#structured-logging)) | Event JSON diskrit | "Apa detail transaksi yang gagal?" | Grafana Loki | Volume byte dan retensi |
| **[Metric](../../../05-lampiran/glosarium.md#metric)** | Deret waktu numerik | "Berapa rasio error dan p95 selama 1 jam?" | Prometheus / Mimir | Kardinalitas label unik |
| **Trace** ([distributed tracing](../../../05-lampiran/glosarium.md#distributed-tracing)) | Graf span berhierarki | "Di layanan mana 4 detik tadi habis?" | Grafana Tempo | Volume span dan sampling |

Kekuatan ketiganya muncul saat **saling berkorelasi**: alarm berbunyi dari metric, Anda melompat ke trace lambat lewat `traceId` di Tempo, lalu menyalin `traceId` yang sama ke Loki untuk membaca baris log JSON yang tepat.

Untuk endpoint HTTP, gunakan metode **RED**: **Rate** (request/detik), **Errors** (rasio kegagalan), dan **Duration** (persentil `p50`, `p95`, `p99`, bukan rata-rata). Rata-rata menipu: bila 95 request selesai dalam 40 ms dan 5 request terkena lock 4.000 ms, rata-rata terlihat 238 ms padahal 5% nasabah mengalami jeda empat detik.

```mermaid
flowchart LR
    REQ["Request HTTP + traceparent"] --> APP["corebanking-app (Spring Boot 4.2)"]
    APP -- "Metric bisnis + RED" --> OTEL["OpenTelemetry Collector"]
    APP -- "Span OTLP (Batch)" --> OTEL
    APP -- "Log JSON + traceId (masked)" --> LOKI["Grafana Loki"]
    OTEL --> PROM["Prometheus"]
    OTEL --> TEMPO["Grafana Tempo"]
    PROM --> GRAF["Grafana Dashboard & Alert"]
    LOKI --> GRAF
    TEMPO --> GRAF
```

**OpenTelemetry Collector** memisahkan aplikasi dari backend. Layanan Spring Boot cukup mengirim sinyal melalui protokol standar **OTLP** ke Collector. Collector mengurus buffering, retry, penyaringan header sensitif, tail-based sampling, dan pengiriman ke Prometheus maupun Tempo. Pergantian backend tidak menuntut perubahan kode Java.

### OpenTelemetry native di Spring Boot 4.2 dan propagasi W3C Trace Context

Spring Boot `4.2.0` menyediakan starter resmi `spring-boot-starter-opentelemetry` yang menyatukan Micrometer, OpenTelemetry SDK, dan konfigurasi ekspor OTLP di namespace `management.opentelemetry`.

Agar trace tersambung antarlayanan, OpenTelemetry memakai standar **W3C Trace Context** lewat header HTTP `traceparent`:

```text
00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
│  │                                │                └─ trace-flags (01 = sampled)
│  │                                └─ parent-id / span-id (16 hex)
│  └─ trace-id (32 hex)
└─ version (00)
```

Segmen `trace-id` mengikat seluruh perjalanan transaksi dari ujung ke ujung; `parent-id` menunjuk span pemanggil; dan `trace-flags` meneruskan keputusan sampling (`01` = direkam) sehingga trace downstream tidak terputus. Jika header tidak ada, layanan membangkitkan `trace-id` baru sebagai root trace.

Pada [`ObservabilityController.java`](kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java), ekstraksi header memakai `TextMapGetter<String>` agar validasi versi dan format ditangani SDK OpenTelemetry, bukan `split("-")` manual:

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
    private static final TextMapGetter<String> TRACEPARENT_GETTER = new TextMapGetter<>() {
        @Override
        public Iterable<String> keys(String carrier) {
            return java.util.List.of("traceparent");
        }

        @Override
        public String get(String carrier, String key) {
            return "traceparent".equals(key) ? carrier : null;
        }
    };
```

Ekstraksi memakai propagator resmi menjaga validasi spesifikasi W3C dan dukungan `tracestate`. Setelah `parent` diperoleh, `ObservabilityController` membuat span, menempelkan atribut non-PII, menaikkan counter transaksi, dan selalu menutup span di `finally`:

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
        Context parent = Context.root();
        if (traceparent != null) {
            parent = openTelemetry.getPropagators().getTextMapPropagator()
                    .extract(Context.root(), traceparent, TRACEPARENT_GETTER);
        }

        String maskedNik = maskNik(req.nik());
        Span span = tracer.spanBuilder("corebanking.transaction.trace").setParent(parent).startSpan();
        try {
            // Hanya atribut non-PII: NIK mentah tidak pernah dilampirkan ke span.
            span.setAttribute("bank.channel", req.channel());
            span.setAttribute("bank.nik.masked", maskedNik);
            transferSuccessCounter.increment();

            String traceId = span.getSpanContext().isValid()
                    ? span.getSpanContext().getTraceId()
                    : UUID.randomUUID().toString().replace("-", "");
            return Map.of(
                    "traceId", traceId,
                    "channel", req.channel(),
                    "maskedNik", maskedNik,
                    "logLine", "{\"traceId\":\"" + traceId + "\",\"nik\":\"" + maskedNik + "\"}"
            );
        } finally {
            span.end();
        }
```

Pengecekan `span.getSpanContext().isValid()` mencegah kembalian tiga puluh dua nol saat tracing nonaktif atau bersifat no-op.

Pada test integrasi, [`BankObsApplicationTests.java`](kode/bank-obs/src/test/java/com/example/belajar/obs/BankObsApplicationTests.java) mendaftarkan `InMemorySpanExporter` (dari `opentelemetry-sdk-testing`) dan `SimpleSpanProcessor`. `SimpleSpanProcessor` mengekspor span secara sinkron tepat ketika `span.end()` selesai sehingga test tidak memerlukan `Thread.sleep()`. Di production, wajib pakai `BatchSpanProcessor` agar pengiriman OTLP ke Collector berjalan asinkron di background thread.

> [!NOTE]
> **Pola ekuivalen lintas track:** ASP.NET Core memakai `ActivitySource` + `AddOpenTelemetry()` dengan in-memory exporter; NestJS memakai `BasicTracerProvider` v2 (`spanProcessors`) + `InMemorySpanExporter`; Spring Boot 4.2 memakai `spring-boot-starter-opentelemetry`, `Tracer`, Micrometer `Counter`, dan `InMemorySpanExporter` pada `@TestConfiguration`. Di production, ketiganya beralih ke OTLP exporter menuju Collector.

Spring Boot juga menawarkan Micrometer `ObservationRegistry` untuk menggabungkan metric dan span dalam satu instrumen. Modul ini memanggil `Tracer` dan `Counter` secara eksplisit agar alur kerjanya transparan; di production, gunakan `@Observed` untuk kasus standar dan turun ke `Tracer` saat memerlukan kontrol manual context atau span link Kafka.

### Metric bisnis, Micrometer MeterRegistry, dan bahaya kardinalitas tinggi

Metric teknis seperti CPU atau heap JVM tidak cukup menjamin transaksi berjalan benar. Layanan perbankan menerbitkan **metric bisnis** seperti `corebanking_transactions_total{type,channel,status}`, `corebanking_transfer_unknown_total`, dan `corebanking_eod_duration_seconds`.

| Tipe Micrometer | Sifat nilai | Contoh penggunaan | Catatan |
|---|---|---|---|
| `Counter` | Monotonik naik, reset saat restart | Total transaksi sukses/gagal, pesan DLQ | Query Prometheus memakai `rate()` atau `increase()` |
| `Gauge` | Naik-turun saat scrape | Jumlah transfer `UNKNOWN`, panjang antrean outbox | Tidak cocok menghitung total event |
| `Timer` | Hitungan + durasi | Latensi posting jurnal, durasi step EOD | Aktifkan histogram untuk agregasi lintas pod |

Registrasi counter di Micrometer:

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
        this.transferSuccessCounter = Counter.builder("corebanking_transactions")
                .description("Total transaksi core banking")
                .tag("type", "TRANSFER")
                .tag("channel", "TELLER")
                .tag("status", "SUCCESS")
                .register(meterRegistry);
```

Perhatikan perbedaan penamaan antara kode Micrometer dan output format teks Prometheus:

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
    @GetMapping(value = "/actuator/prometheus", produces = MediaType.TEXT_PLAIN_VALUE)
    public String prometheus() {
        return """
                # HELP corebanking_transactions_total Total transaksi core banking
                # TYPE corebanking_transactions_total counter
                corebanking_transactions_total{type="TRANSFER",channel="TELLER",status="SUCCESS"} %d
                """.formatted((long) transferSuccessCounter.count());
    }
```

Micrometer menamai counter tanpa akhiran (`corebanking_transactions`). Saat diekspor oleh `micrometer-registry-prometheus`, sufiks `_total` ditambahkan otomatis sesuai Prometheus Exposition Format. Lab offline menyimulasikan respons teks tersebut tanpa server Prometheus.

Bahaya terbesar pada metric adalah **kardinalitas tinggi**—setiap kombinasi unik label membentuk satu time series tersendiri di memori. Lima `type` × empat `channel` × tiga `status` hanya menghasilkan **60 time series**. Sebaliknya, menambahkan `accountNumber` (1.000.000 rekening) meledakkan jumlahnya menjadi **60.000.000 time series**, memicu pembengkakan heap JVM dan `OOMKilled` di Prometheus. Simpan pengenal unik transaksi hanya di log JSON atau atribut span trace.

### Structured logging, korelasi traceId, dan log redaction PII

Format log teks polos menyulitkan pencarian di Loki. Dengan **structured logging** JSON (tersedia native via `logging.structured.format.console`), setiap baris log memuat skema konsisten: `timestamp` (UTC), `level`, `traceId` dan `spanId` (diisi otomatis ke [MDC](../../../05-lampiran/glosarium.md#mdc)), `correlationId`, serta `businessDate`.

Di perbankan, kebocoran data pribadi ke log merupakan temuan audit serius (**`J-17`**). NIK 16 digit, PIN ATM (DE52), nomor HP, dan signature SNAP tidak boleh tampil utuh di Loki.

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
    private static String maskNik(String nik) {
        if (nik == null || nik.length() < 4) {
            return "****";
        }
        return "*".repeat(nik.length() - 4) + nik.substring(nik.length() - 4);
    }
```

Menyisakan 4 digit terakhir memudahkan verifikasi keluhan tanpa mengungkap NIK penuh, sedangkan input pendek atau `null` langsung menghasilkan `"****"` (fail-closed). Terapkan **defense in depth**: mask di kode aplikasi dan atribut span, pasang filter Logback terpusat sebelum output `stdout`, lalu hapus header sensitif (`Authorization`, `X-SIGNATURE`) di OpenTelemetry Collector.

### Health check Actuator, liveness vs readiness probe di Kubernetes

Di [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes), kubelet memanggil dua [probe](../../../05-lampiran/glosarium.md#probe) dengan dampak berbeda: **liveness** (`/actuator/health/liveness`) menentukan apakah container harus di-restart saat proses macet, sedangkan **readiness** (`/actuator/health/readiness`) menentukan apakah pod layak menerima trafik load balancer. Aktifkan pemisahannya di Spring Boot Actuator melalui `management.endpoint.health.probes.enabled=true` agar `ReadinessState` otomatis berubah menjadi `REFUSING_TRAFFIC` saat [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown).

```mermaid
flowchart TD
    K["Kubelet Kubernetes"] --> LV["GET /actuator/health/liveness"]
    K --> RD["GET /actuator/health/readiness"]
    LV -- "UP (JVM responsif)" --> OK1["Biarkan pod berjalan"]
    LV -- "DOWN (deadlock internal)" --> RST["Restart container pod"]
    RD -- "UP (siap trafik)" --> LB["Masukkan pod ke Load Balancer"]
    RD -- "DOWN (dependensi kritis bermasalah / shutdown)" --> DRN["Keluarkan dari Load Balancer tanpa restart"]
```

Jangan menaruh pemeriksaan PostgreSQL, Kafka, atau simulator BI-FAST di **liveness**. Gangguan jaringan singkat akan memicu restart serentak seluruh pod dan memperburuk beban pemulihan (thundering herd). Dependensi wajib masuk `readiness`; dependensi opsional ditangani dengan [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker) dan outbox.

### SLI, SLO, error budget, dan aturan alerting Bank Kenari

Agar telemetri mendorong tindakan objektif, gunakan tiga tingkatan: **SLI** (indikator kuantitatif terukur), **SLO** (target minimum), dan **error budget** (`100% − SLO`). Bank Kenari menetapkan SLO **sukses posting ≥ 99,5%** dan **p95 ≤ 300 ms** per jendela 1 jam—artinya error budget-nya adalah **0,5%** (5 transaksi gagal per 1.000 request). Saat budget cepat habis, rilis fitur dihentikan sementara demi stabilitas.

| Kondisi alert | Dampak bisnis | Fokus investigasi awal |
|---|---|---|
| SLO posting < 99,5% atau p95 > 300 ms (1 jam) | Transaksi gagal/lambat bagi nasabah | Span lambat di Tempo & lock PostgreSQL |
| EOD belum selesai pukul 23:30 WIB | Risiko keterlambatan `businessDate` esok hari | Step Spring Batch & rekonsiliasi GL |
| Transfer BI-FAST `UNKNOWN` > 10 | Dana tertahan di akun penampungan `2-3000` | Job inquiry & timeout switching |
| Lag consumer Kafka > 1.000 selama 5 menit | Notifikasi & evaluasi fraud tertunda | Throughput `notification-service` |

Endpoint simulasi `/api/v1/obs/slo` di [`ObservabilityController.java`](kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java) menerapkan evaluasi ambang tersebut:

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
    @GetMapping("/api/v1/obs/slo")
    public Map<String, Object> checkSlo(
            @RequestParam(defaultValue = "99.8") double successRatePct,
            @RequestParam(defaultValue = "140") double p95Ms
    ) {
        boolean compliant = successRatePct >= 99.5 && p95Ms <= 300.0;
        return Map.of("successRatePct", successRatePct, "p95Ms", p95Ms, "sloMet", compliant);
    }
```

Perhatikan bahwa di kode Java untuk aturan uang kita wajib memakai `BigDecimal` (bukan `double`). Untuk persentase SLI/SLO dan metrik latensi statistik, tipe `double` sah digunakan karena bukan kalkulasi akuntansi maupun saldo rekening.

## Praktik

Kita akan menelusuri proyek [`kode/bank-obs`](kode/README.md) dari konfigurasi Maven hingga test integrasi OpenTelemetry. Pastikan Anda menjalankan perintah dari root folder `02-spring-boot/bagian-5-devops/44-observability`.

### Langkah 1 · Memeriksa struktur proyek dan dependensi Maven

Buka file `kode/bank-obs/pom.xml` untuk melihat bagaimana Spring Boot 4.2 mengelola dependensi observability:

```xml
<!-- File: kode/bank-obs/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-obs</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-obs</name>
    <description>Observability, Micrometer &amp; SLO untuk Bank Kenari</description>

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
            <artifactId>spring-boot-starter-opentelemetry</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
        <dependency>
            <groupId>io.opentelemetry</groupId>
            <artifactId>opentelemetry-sdk-testing</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
```

Ada dua poin penting pada `pom.xml` ini:

1. **`spring-boot-starter-opentelemetry`** menarik auto-configuration OpenTelemetry, Micrometer, dan OTLP exporter yang versinya sudah diselaraskan oleh BOM `spring-boot-starter-parent` `4.2.0`. Karena alasan itu kita tidak perlu menulis nomor versi manual pada starter.
2. **`opentelemetry-sdk-testing`** wajib ditempatkan pada `<scope>test</scope>`. Artefak ini menyediakan `InMemorySpanExporter`, yang tidak boleh ikut terbawa ke image Docker production karena menyimpan seluruh span di memori heap aplikasi.

### Langkah 2 · Memahami entrypoint aplikasi

File entrypoint [`BankObsApplication.java`](kode/bank-obs/src/main/java/com/example/belajar/obs/BankObsApplication.java) tetap minimalis karena seluruh wiring bean `OpenTelemetry`, `MeterRegistry`, dan dispatcher MVC diurus oleh auto-configuration Spring Boot:

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/BankObsApplication.java
package com.example.belajar.obs;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankObsApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankObsApplication.class, args);
    }
}
```

Tidak adanya anotasi khusus seperti `@EnableOpenTelemetry` disengaja: kehadiran `spring-boot-starter-opentelemetry` di classpath sudah memicu registrasi bean `OpenTelemetry` dan `MeterRegistry` secara otomatis selama properti master-nya aktif (default `true`).

### Langkah 3 · Menelusuri ObservabilityController secara menyeluruh

Pada [`ObservabilityController.java`](kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java), constructor injection menerima `OpenTelemetry` dan `MeterRegistry` dari container Spring, lalu langsung menyiapkan instance `Tracer` dan `Counter` sebagai field `final`:

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
    private final OpenTelemetry openTelemetry;
    private final Tracer tracer;
    private final Counter transferSuccessCounter;

    public record TraceTxRequest(String channel, String nik, long amount) {}

    public ObservabilityController(OpenTelemetry openTelemetry, MeterRegistry meterRegistry) {
        this.openTelemetry = openTelemetry;
        this.tracer = openTelemetry.getTracer("com.example.belajar.obs", "1.0.0");
        this.transferSuccessCounter = Counter.builder("corebanking_transactions")
                .description("Total transaksi core banking")
                .tag("type", "TRANSFER")
                .tag("channel", "TELLER")
                .tag("status", "SUCCESS")
                .register(meterRegistry);
    }
```

Mengapa `Tracer` dan `Counter` dibuat sekali di constructor dan bukan di dalam method endpoint? Pembuatan berulang per request tidak perlu dan menambah beban lookup registry di jalur panas transaksi. Dengan menyimpan referensi `final`, setiap request cukup memanggil `transferSuccessCounter.increment()` (thread-safe secara internal di Micrometer) dan `tracer.spanBuilder(...)`.

Untuk keperluan laboratorium offline tanpa dependency `spring-boot-starter-actuator` penuh, controller menyediakan dua endpoint simulasi probe health:

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
    @GetMapping("/actuator/health/liveness")
    public Map<String, String> liveness() {
        return Map.of("status", "UP");
    }

    @GetMapping("/actuator/health/readiness")
    public Map<String, String> readiness() {
        return Map.of("status", "UP");
    }
```

Endpoint tersebut meniru path default health group Kubernetes di Spring Boot Actuator (`{"status":"UP"}`). Saat Anda menerapkannya di capstone M4 atau layanan production, hapus endpoint manual ini dan gunakan `spring-boot-starter-actuator` sungguhan agar status `UP`/`DOWN`/`OUT_OF_SERVICE` mencerminkan kondisi aktual JVM dan dependensi.

### Langkah 4 · Menyiapkan InMemorySpanExporter pada test integrasi

Sekarang periksa [`BankObsApplicationTests.java`](kode/bank-obs/src/test/java/com/example/belajar/obs/BankObsApplicationTests.java). Karena tidak ada OpenTelemetry Collector yang berjalan saat `./mvnw.cmd test`, test menonaktifkan kedua exporter OTLP lalu menyuntikkan exporter in-memory lewat `@TestConfiguration`:

```java
// File: kode/bank-obs/src/test/java/com/example/belajar/obs/BankObsApplicationTests.java
@SpringBootTest(properties = {
        "management.otlp.metrics.export.enabled=false",
        "management.opentelemetry.tracing.export.otlp.enabled=false"
})
@AutoConfigureMockMvc
@Import(BankObsApplicationTests.InMemoryTracingConfig.class)
class BankObsApplicationTests {

    @TestConfiguration(proxyBeanMethods = false)
    static class InMemoryTracingConfig {
        @Bean
        InMemorySpanExporter inMemorySpanExporter() {
            return InMemorySpanExporter.create();
        }

        @Bean
        SpanProcessor inMemorySpanProcessor(InMemorySpanExporter exporter) {
            return SimpleSpanProcessor.create(exporter);
        }
    }
```

Dua hal krusial yang terjadi di sini:

1. Properti `management.otlp.metrics.export.enabled=false` dan `management.opentelemetry.tracing.export.otlp.enabled=false` mencegah SDK mencoba membuka koneksi HTTP ke `localhost:4318` dan memenuhi log test dengan peringatan koneksi ditolak.
2. Spring Boot secara otomatis mendeteksi bean `SpanProcessor` yang kita daftarkan di `InMemoryTracingConfig` dan memasangnya ke `SdkTracerProvider`. Karena `SimpleSpanProcessor` mengekspor secara sinkron ketika `span.end()` selesai, baris verifikasi di bawahnya bisa langsung membaca `spanExporter.getFinishedSpanItems()`.

Pada bagian assertion, test memverifikasi **empat hal sekaligus**: propagasi `traceId` W3C dari request ke response dan ke `SpanData`, masking NIK pada response `logLine` dan atribut span (tanpa kebocoran `3171000000000001` di nilai atribut mana pun), kenaikan counter di endpoint `/actuator/prometheus` sekaligus di `MeterRegistry`, dan evaluasi kepatuhan SLO.

```java
// File: kode/bank-obs/src/test/java/com/example/belajar/obs/BankObsApplicationTests.java
        SpanData span = spanExporter.getFinishedSpanItems().stream()
                .filter(s -> "corebanking.transaction.trace".equals(s.getName()))
                .findFirst()
                .orElseThrow();
        assertEquals(traceId, span.getTraceId());
        assertEquals("************0001", span.getAttributes().get(AttributeKey.stringKey("bank.nik.masked")));
        assertFalse(span.getAttributes().asMap().values().stream()
                .anyMatch(v -> String.valueOf(v).contains("3171000000000001")));

        assertNotNull(meterRegistry.find("corebanking_transactions").counter());
        assertTrue(meterRegistry.get("corebanking_transactions").counter().count() >= 1.0);
```

Perhatikan pola assertion negatif (`assertFalse(span.getAttributes().asMap().values().stream().anyMatch(...))`). Menulis test negatif seperti ini untuk PII jauh lebih efektif daripada hanya memeriksa satu field `maskedNik`, karena ia langsung menangkap jika seseorang kelak tanpa sengaja menambahkan atribut `span.setAttribute("raw.nik", req.nik())` di dalam controller.

### Langkah 5 · Memetakan laboratorium offline ke konfigurasi production

Saat Anda memindahkan kode ini dari lab offline ke cluster Kubernetes dengan OpenTelemetry Collector dan stack Grafana LGTM, konfigurasi utama di `application.yml` production akan tampak seperti berikut (contoh referensi, bukan file di `kode/bank-obs/`):

```yaml
# Contoh konfigurasi production (referensi, tidak dijalankan di lab offline)
management:
  opentelemetry:
    otlp:
      # Spring Boot 4.2+: endpoint bersama, path /v1/traces, /v1/logs, /v1/metrics ditambahkan otomatis
      endpoint: http://otel-collector.observability.svc:4318
      compression: gzip
    resource-attributes:
      service.name: corebanking-app
      deployment.environment: production
  tracing:
    sampling:
      probability: 0.1 # 10% untuk trafik normal; gunakan tail sampling di Collector untuk error/slow
  observations:
    conventions: open-telemetry # Opsional di Spring Boot 4.2+ untuk semantic conventions OTel stabil
  endpoint:
    health:
      probes:
        enabled: true
```

Perbandingan cepat antara lab offline dan lingkungan production:

| Aspek | Lab offline (`kode/bank-obs`) | Production Bank Kenari |
|---|---|---|
| Exporter trace | `InMemorySpanExporter` + `SimpleSpanProcessor` | OTLP exporter (`gzip`) + `BatchSpanProcessor` ke OpenTelemetry Collector |
| Backend metric | Endpoint simulasi `/actuator/prometheus` | `micrometer-registry-prometheus` atau OTLP metrics ke Prometheus/Mimir |
| Backend log | Field `logLine` pada response JSON | Structured JSON ke `stdout` dengan filter Logback masker PII, dikumpulkan ke Loki |
| Probe health | Handler REST statis `{"status":"UP"}` | Spring Boot Actuator health groups (`livenessState`, `readinessState`) |
| Evaluasi SLO | Query param manual di `/api/v1/obs/slo` | Recording rule PromQL + Alertmanager / Grafana Alerting |

### Menjalankan dan menguji

Dari folder `02-spring-boot/bagian-5-devops/44-observability`, jalankan skrip pengujian utama proyek Spring Boot `bank-obs` di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan (output log Spring Boot diringkas):

```text
 :: Spring Boot ::                (v4.2.0)
...
... Started BankObsApplicationTests in 4.737 seconds ...
LULUS bank-obs
```

Anda juga dapat memverifikasi keempat solusi latihan mandiri yang memakai Java single-file source launcher:

```powershell
$java = Join-Path $env:JAVA_HOME "bin\java.exe"
& $java -ea .\solusi\latihan-1\TraceIdPropagator.java
& $java -ea .\solusi\latihan-2\BankingLogMasker.java
& $java -ea .\solusi\latihan-3\PrometheusBusinessMetrics.java
& $java -ea .\solusi\latihan-4\PostingSloEvaluator.java
```

Hasil yang diharapkan:

```text
LULUS: TraceIdPropagator
LULUS: BankingLogMasker
LULUS: PrometheusBusinessMetrics
LULUS: PostingSloEvaluator
```

Jika `java.exe` gagal ditemukan, pastikan environment variable `$env:JAVA_HOME` sudah mengarah ke instalasi JDK 25 Anda.

## Konvensi & best practice production

Tim backend dan SRE profesional menjaga biaya, keamanan, serta keterbacaan data observability dengan beberapa disiplin berikut:

- **Gunakan sampling berlapis.** Untuk layanan transfer ber-throughput ribuan request per detik, menyimpan 100% trace akan menguras bandwidth dan biaya storage object store. Gunakan head-based sampling (misalnya `0.1` atau 10%) di aplikasi, lalu lengkapi dengan **tail-based sampling** di OpenTelemetry Collector untuk selalu menyimpan 100% trace yang berstatus `ERROR` atau berdurasi di atas ambang `p95` (misalnya `> 300 ms`).
- **Terapkan semantic conventions yang konsisten.** Jika satu tim memberi nama atribut `bank.channel`, tim lain `channel_name`, dan tim ketiga `txChannel`, query lintas layanan di Tempo akan gagal. Sepakati konvensi penamaan metric, atribut span, dan field JSON sejak awal, serta manfaatkan konvensi standar OpenTelemetry (`management.observations.conventions=open-telemetry` pada Spring Boot 4.2+).
- **Pisahkan port management Actuator.** Jangan mengekspos `/actuator/prometheus`, `/actuator/health`, atau `/actuator/env` ke ingress publik. Jalankan endpoint manajemen di port internal terpisah (misalnya `management.server.port=8081`) yang hanya bisa dijangkau oleh kubelet dan scraper Prometheus di dalam jaringan cluster.
- **Pertahankan struktur header propagasi pada messaging asynchronous.** Saat menulis event ke tabel [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) untuk dipublikasikan ke Apache Kafka, simpan nilai `traceparent` saat itu sebagai metadata event. Ketika consumer di `notification-service` memproses pesan beberapa detik kemudian, ia mengekstrak header tersebut sehingga waterfall trace tetap menyambung secara utuh dari HTTP hingga email/SMS terkirim.
- **Uji kebocoran PII secara otomatis di CI.** Perlakukan masking NIK, PIN, dan signature sebagai kontrak keamanan yang wajib punya unit test dan integration test otomatis, bukan sekadar kesepakatan lisan saat code review.

> [!IMPORTANT]
> **Di production:** Jangan pernah memasukkan `accountNumber`, `cifId`, `nik`, `referenceNumber`, atau `idempotencyKey` sebagai tag/label pada metric Micrometer atau Prometheus. Nilai ber-kardinalitas tinggi akan meledakkan jumlah time series, menguras memori JVM dan Prometheus, serta berpotensi melanggar batas kerahasiaan data nasabah. Simpan identitas spesifik transaksi hanya di structured log (dalam bentuk ter-mask) atau atribut span trace.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan yang paling sering menyebabkan sistem observability gagal justru ketika insiden besar sedang terjadi.

### 1. Memasukkan identifier ber-kardinalitas tinggi ke tag metric

```java
// Contoh salah (tidak untuk dijalankan di production)
Counter.builder("corebanking_transactions")
        .tag("accountNumber", req.accountNumber()) // Jutaan nilai unik!
        .tag("traceId", traceId)                   // Unik setiap request!
        .register(meterRegistry)
        .increment();
```

Akibatnya: Setiap nomor rekening atau `traceId` baru membuat satu time series baru di memori `MeterRegistry` dan Prometheus. Setelah beberapa jam trafik normal, penggunaan heap aplikasi dan server Prometheus melonjak tajam hingga memicu `OutOfMemoryError` atau `OOMKilled`, sekaligus membuat query PromQL timeout.

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
        this.transferSuccessCounter = Counter.builder("corebanking_transactions")
                .description("Total transaksi core banking")
                .tag("type", "TRANSFER")
                .tag("channel", "TELLER")
                .tag("status", "SUCCESS")
                .register(meterRegistry);
```

Gunakan himpunan nilai tertutup (enum atau kategori bisnis) pada tag metric, sementara `traceId` dan detail transaksi ditaruh di log JSON atau span trace.

### 2. Menggunakan `SimpleSpanProcessor` di jalur transaksi production

```java
// Contoh salah di kode production (hanya cocok untuk unit/integration test)
@Bean
SpanProcessor spanProcessor(SpanExporter otlpExporter) {
    return SimpleSpanProcessor.create(otlpExporter);
}
```

Akibatnya: `SimpleSpanProcessor` mengirim setiap span secara sinkron di thread HTTP yang sama ketika `span.end()` dipanggil. Jika OpenTelemetry Collector melambat atau jaringan mengalami jitter 500 ms, setiap transaksi transfer nasabah ikut melambat 500 ms dan thread pool web server cepat penuh—sistem monitoring justru menjadi penyebab outage.

```java
// Contoh benar untuk konfigurasi production (referensi)
@Bean
SpanProcessor spanProcessor(SpanExporter otlpExporter) {
    return BatchSpanProcessor.builder(otlpExporter)
            .setMaxQueueSize(2048)
            .setScheduleDelay(Duration.ofSeconds(5))
            .build();
}
```

Gunakan `BatchSpanProcessor` (default auto-configuration Spring Boot saat OTLP diaktifkan) agar pengiriman terjadi di background thread secara batch dan terisolasi dari latensi request nasabah. Cadangkan `SimpleSpanProcessor` khusus untuk `@TestConfiguration` bersama `InMemorySpanExporter`.

### 3. Memasang pemeriksaan dependensi eksternal di liveness probe

```yaml
# Contoh salah di application.yml Kubernetes
management:
  endpoint:
    health:
      group:
        liveness:
          include: livenessState,db,kafka,bifastSimulator
```

Akibatnya: Ketika simulator BI-FAST atau broker Kafka mengalami gangguan jaringan sementara, Kubernetes menganggap pod `corebanking-app` mati total lalu me-restart seluruh replika secara serentak. Trafik transfer intrabank yang sebenarnya tidak bergantung pada BI-FAST ikut tumbang, dan restart massal memperparah beban database saat pulih.

```yaml
# Contoh benar: liveness hanya cek internal, readiness untuk kesiapan trafik
management:
  endpoint:
    health:
      probes:
        enabled: true
      group:
        liveness:
          include: livenessState
        readiness:
          include: readinessState,db
```

Biarkan liveness probe hanya memantau kesehatan internal JVM/Spring context. Dependensi yang mutlak diperlukan untuk melayani trafik (seperti PostgreSQL) dimasukkan ke `readiness`, sedangkan dependensi eksternal opsional atau asynchronous (seperti BI-FAST dan Kafka dengan outbox) ditangani dengan [timeout](../../../05-lampiran/glosarium.md#timeout) dan [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker).

### 4. Mencetak payload request mentah atau NIK ke log dan atribut span

```java
// Contoh salah (melanggar kontrol J-17)
log.info("Menerima request transfer: {}", req); // mencetak record beserta nik mentah
span.setAttribute("bank.nik", req.nik());       // NIK 16 digit tersimpan di Tempo
```

Akibatnya: Data pribadi sensitif (NIK, PIN, nomor HP, signature mitra) tersebar ke console log, Loki, dan Tempo. Mengingat log dan trace direplikasi ke penyimpanan jangka panjang yang dapat diakses banyak engineer, kebocoran ini melanggar kepatuhan privasi dan menghasilkan temuan audit berat.

```java
// File: kode/bank-obs/src/main/java/com/example/belajar/obs/ObservabilityController.java
        String maskedNik = maskNik(req.nik());
        Span span = tracer.spanBuilder("corebanking.transaction.trace").setParent(parent).startSpan();
        try {
            // Hanya atribut non-PII: NIK mentah tidak pernah dilampirkan ke span.
            span.setAttribute("bank.channel", req.channel());
            span.setAttribute("bank.nik.masked", maskedNik);
```

Selalu lakukan masking sebelum string masuk ke logger atau atribut span, dan verifikasi hasilnya dengan assertion negatif di test integrasi seperti pada `BankObsApplicationTests.java`.

### 5. Lupa memanggil `span.end()` di blok `finally`

```java
// Contoh salah (potensi memory leak dan span hilang)
Span span = tracer.spanBuilder("corebanking.transaction.trace").setParent(parent).startSpan();
span.setAttribute("bank.channel", req.channel());
processTransfer(req); // jika melempar exception, span.end() tidak pernah terpanggil!
span.end();
```

Akibatnya: Setiap kali terjadi exception bisnis atau error database, span tersebut tidak pernah selesai dan tidak pernah dikirim ke Collector. Justru transaksi yang gagal—yang paling Anda butuhkan saat menyelidiki insiden—lenyap dari Grafana Tempo, sementara objek span menumpuk di memori.

```java
// Contoh benar: selalu bungkus dalam try / finally (dan catat status error bila perlu)
Span span = tracer.spanBuilder("corebanking.transaction.trace").setParent(parent).startSpan();
try (Scope scope = span.makeCurrent()) {
    processTransfer(req);
} catch (RuntimeException ex) {
    span.recordException(ex);
    span.setStatus(StatusCode.ERROR, ex.getMessage());
    throw ex;
} finally {
    span.end();
}
```

Membungkus logika dengan `try / finally` menjamin setiap span selalu ditutup rapi apa pun jalur keluarnya.

> [!WARNING]
> **Jebakan:** Mengaktifkan `logging.level.org.apache.http.wire=DEBUG` atau `logging.level.org.springframework.web.client=TRACE` di production sebagai jalan pintas debug integrasi pembayaran akan mencetak seluruh header `Authorization`, signature SNAP, dan body JSON mentah berisi 16 digit NIK atau PIN ke Loki (`J-17`). Gunakan tracing span ber-atribut aman dan masker log terpusat alih-alih menyalakan wire logging.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)** yang mengoperasikan tiga kantor cabang—Jakarta (`Asia/Jakarta`), Makassar (`Asia/Makassar`), dan Jayapura (`Asia/Jayapura`)—observability bukan hanya alat bantu tim engineer, tetapi bagian dari kesiapan operasional harian dan dukungan [audit trail](../../../05-lampiran/glosarium.md#audit-trail).

Saat jam sibuk gajian tanggal 25, grafik `corebanking_transactions_total` di Grafana memperlihatkan lonjakan trafik dari channel `QRIS` dan `ATM`. Tiba-tiba alert SLO posting menyala karena rasio sukses turun ke 98,9% dan `p95` melonjak ke 680 ms. Tim on-call mengikuti tiga langkah investigasi singkat:

1. **Melihat ruang lingkup dari metric:** filter label `channel` menunjukkan gangguan hanya terjadi pada `TRANSFER` antarbank, sementara transaksi intrabank dan setor tunai teller tetap di `p95` 45 ms. Counter `corebanking_transfer_unknown_total` ikut naik melewati 10.
2. **Menemukan akar masalah lewat trace:** di Grafana Tempo, engineer menyaring span berdurasi > 500 ms. Grafik waterfall langsung memperlihatkan waktu habis di pemanggilan HTTP outbound ke switching BI-FAST yang terkena timeout koneksi, bukan di lock PostgreSQL.
3. **Memvalidasi dampak nasabah lewat log:** dari satu span lambat, `traceId` disalin ke Grafana Loki untuk menarik seluruh baris log JSON lintas `corebanking-app` dan `notification-service`. Karena log memakai format UTC yang seragam dan NIK sudah ter-mask (`************0001`), engineer bisa memastikan transaksi masuk ke status aman `UNKNOWN` (untuk di-inquiry ulang sesuai aturan `BR-35`) dan membagikan laporan insiden ke back office tanpa membocorkan data pribadi nasabah.

Di malam hari setelah cut-off pukul 21:00 WIB, metric `corebanking_eod_duration_seconds` juga menjadi pegangan operator EOD. Jika pada pukul 23:30 WIB batch belum selesai, alert otomatis memberi waktu darurat agar kendala akrual bunga atau rekonsiliasi GL selesai ditangani sebelum operasional cabang Jayapura dibuka lebih awal pada pukul 08:00 WIT (06:00 WIB).

## Latihan

Kerjakan keempat latihan mandiri berikut tanpa membuka folder `solusi/` terlebih dahulu. Setiap solusi dapat dijalankan langsung memakai Java single-file launcher (`java -ea <NamaFile>.java`).

1. **[Dasar] Latihan 1 — Trace ID Propagator:** Tulis class `TraceIdPropagator` dengan method statis `extractTraceId(String traceparent)` yang mengekstrak `traceId` 32 karakter hex dari header W3C `traceparent` dan melempar `IllegalArgumentException` bila formatnya tidak valid. Bandingkan dengan [`solusi/latihan-1`](solusi/latihan-1/README.md) dan [`TraceIdPropagator.java`](solusi/latihan-1/TraceIdPropagator.java).
   - *Kriteria selesai:* `TraceIdPropagator.java` mengekstrak `4bf92f3577b34da6a3ce929d0e0e4736` dari `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`, menolak input cacat, dan mencetak `LULUS: TraceIdPropagator`.
2. **[Dasar] Latihan 2 — Banking Log Masker:** Tulis class `BankingLogMasker` dengan method `maskNik(String logPayload)` yang menyensor 12 digit awal setiap deret 16 digit numerik (`\b(\d{12})(\d{4})\b`) menjadi tanda bintang sehingga NIK penuh tidak pernah tercetak di log JSON (`J-17`). Bandingkan dengan [`solusi/latihan-2`](solusi/latihan-2/README.md) dan [`BankingLogMasker.java`](solusi/latihan-2/BankingLogMasker.java).
   - *Kriteria selesai:* string `"CIF created nik=3171000000000001"` tidak lagi mengandung `3171000000000001`, berakhiran `************0001`, dan program mencetak `LULUS: BankingLogMasker`.
3. **[Menengah] Latihan 3 — Prometheus Business Metrics:** Tulis class `PrometheusBusinessMetrics` dengan method `formatCounter(String type, String channel, String status, long count)` yang menghasilkan satu baris metrik berformat teks Prometheus memakai label ber-kardinalitas rendah. Bandingkan dengan [`solusi/latihan-3`](solusi/latihan-3/README.md) dan [`PrometheusBusinessMetrics.java`](solusi/latihan-3/PrometheusBusinessMetrics.java).
   - *Kriteria selesai:* pemanggilan `formatCounter("DEPOSIT", "TELLER", "SUCCESS", 42L)` mengembalikan persis `corebanking_transactions_total{type="DEPOSIT",channel="TELLER",status="SUCCESS"} 42` dan mencetak `LULUS: PrometheusBusinessMetrics`.
4. **[Tantangan] Latihan 4 — Posting SLO Evaluator:** Tulis class `PostingSloEvaluator` dengan method `meetsSlo(double successPct, double p95Ms)` yang mengevaluasi kepatuhan SLO Bank Kenari (`successPct >= 99.5` dan `p95Ms <= 300.0`) per jendela 1 jam. Bandingkan dengan [`solusi/latihan-4`](solusi/latihan-4/README.md) dan [`PostingSloEvaluator.java`](solusi/latihan-4/PostingSloEvaluator.java).
   - *Kriteria selesai:* lulus untuk skenario patuh `(99.7, 150.0)`, gagal untuk error tinggi `(99.2, 150.0)` maupun latensi tinggi `(99.8, 350.0)`, dan mencetak `LULUS: PostingSloEvaluator`.

## Ringkasan

- Tiga pilar observability—structured log JSON (Loki), metric deret waktu (Prometheus), dan distributed trace (Tempo)—harus berkorelasi lewat `traceId` yang sama untuk melokalisasi gangguan lintas layanan secara cepat.
- Di Spring Boot 4.2, `spring-boot-starter-opentelemetry` menyatukan konfigurasi OpenTelemetry dan Micrometer di bawah namespace `management.opentelemetry`, termasuk propagasi standar W3C `traceparent` via `TextMapGetter`.
- `InMemorySpanExporter` dan `SimpleSpanProcessor` ideal sebagai pengganti offline di dalam `@TestConfiguration` untuk pengujian deterministik, sedangkan production wajib memakai `BatchSpanProcessor` dan OTLP exporter menuju OpenTelemetry Collector.
- Gunakan metric bisnis ber-kardinalitas rendah (`type`, `channel`, `status`) pada Micrometer `Counter`; jangan pernah memasukkan `accountNumber`, `cifId`, atau `traceId` ke label Prometheus.
- Terapkan defense in depth untuk mencegah kebocoran PII (`J-17`): mask NIK 16 digit sebelum ditulis ke atribut span maupun log, pasang filter di framework logging, dan uji dengan assertion negatif.
- Pisahkan `/actuator/health/liveness` (hanya kesehatan internal proses) dari `/actuator/health/readiness` (kesiapan menerima trafik) agar gangguan dependensi eksternal tidak memicu restart massal di Kubernetes.
- Ukur keandalan layanan lewat SLI/SLO yang konkret (posting ≥ 99,5% sukses dan p95 ≤ 300 ms per jendela 1 jam) serta alert yang berfokus pada dampak bisnis Bank Kenari.

## Referensi resmi

- [Spring Boot Reference: Observability & OpenTelemetry Support](https://docs.spring.io/spring-boot/reference/actuator/observability.html)
- [Spring Boot Reference: Actuator Metrics](https://docs.spring.io/spring-boot/reference/actuator/metrics.html)
- [Spring Boot Reference: Actuator Tracing](https://docs.spring.io/spring-boot/reference/actuator/tracing.html)
- [Spring Boot Reference: Kubernetes Probes & Health Groups](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html)
- [Micrometer Observation API Reference](https://docs.micrometer.io/micrometer/reference/observation/)
- [OpenTelemetry Java API Documentation](https://opentelemetry.io/docs/languages/java/api/)
- [OpenTelemetry Protocol (OTLP) Specification](https://opentelemetry.io/docs/specs/otlp/)
- [W3C Trace Context Specification](https://www.w3.org/TR/trace-context/)
- [Prometheus Exposition Formats](https://prometheus.io/docs/instrumenting/exposition_formats/)
- [Grafana Loki Documentation](https://grafana.com/docs/loki/)
- [Grafana Tempo Documentation](https://grafana.com/docs/tempo/)
- [Google SRE Book: Service Level Objectives](https://sre.google/sre-book/service-level-objectives/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini Core Banking M4](../../capstone-core-banking/README.md):

- [ ] `corebanking-app` dan `notification-service` memakai `spring-boot-starter-opentelemetry` dan mengorelasikan `traceId`, `spanId`, `correlationId`, serta `businessDate` pada log JSON lintas HTTP, JDBC, dan Kafka.
- [ ] Log redaction teruji otomatis sehingga NIK 16 digit, PIN, dan signature mitra tidak pernah muncul di log maupun atribut span (`J-17`).
- [ ] Metric bisnis `corebanking_transactions_total`, `corebanking_transfer_unknown_total`, dan `corebanking_eod_duration_seconds` memakai label ber-kardinalitas rendah serta diekspos ke Prometheus.
- [ ] Health group Actuator (`/actuator/health/liveness` dan `/actuator/health/readiness`) aktif dan terpisah sesuai fungsi Kubernetes probe pada port manajemen internal.
- [ ] Dashboard Grafana dan aturan alert operasional (SLO posting ≥ 99,5%, p95 ≤ 300 ms, EOD > 23:30 WIB, transfer `UNKNOWN` > 10, lag Kafka > 1.000 selama 5 menit) terdokumentasi di `docs/operations/`.

---

← [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [45 · Kubernetes](../45-kubernetes/README.md) →
