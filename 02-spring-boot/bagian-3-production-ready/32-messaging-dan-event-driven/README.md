# Modul 32 · Messaging & event-driven

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 25 · Data access: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [Modul 31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md)

Di modul sebelumnya, Anda sudah menjaga konsistensi saldo di dalam satu database melalui transaksi ACID dan memindahkan pekerjaan berat ke background job terjadwal. Namun sistem perbankan modern tidak berhenti di satu service atau satu tabel ledger: setiap kali transaksi setor, tarik, atau transfer berhasil di-posting di **Bank Kenari (PT Bank Kenari Nusantara)**, modul notifikasi harus mengirim email/SMS konfirmasi, modul analisis fraud harus mengevaluasi aturan velocity (`BR-34`), dan modul pelaporan harus memperbarui proyeksi mutasi. Jika semua pihak dipanggil secara sinkron lewat HTTP di dalam request transaksi yang sama, latensi melonjak dan kegagalan satu layanan hilir langsung menggagalkan transaksi nasabah.

Modul ini membahas cara beralih ke arsitektur berbasis [event](../../../05-lampiran/glosarium.md#event) menggunakan Apache Kafka dan Spring for Apache Kafka tanpa mengorbankan keandalan data finansial. Anda akan mempelajari mengapa pola [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) (`outbox_event`) wajib menggantikan pemanggilan broker langsung, bagaimana [partition key](../../../05-lampiran/glosarium.md#partition-key) nomor rekening menjaga urutan kejadian per nasabah, bagaimana membangun [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) (`processed_event`) menghadapi pengiriman [at-least-once](../../../05-lampiran/glosarium.md#at-least-once), serta bagaimana mengarahkan pesan rusak ke Dead Letter Topic (DLT) agar tidak menyumbat partisi.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan komunikasi sinkron HTTP dengan arsitektur berbasis [event](../../../05-lampiran/glosarium.md#event) ([domain event](../../../05-lampiran/glosarium.md#domain-event), pola [pub-sub](../../../05-lampiran/glosarium.md#pub-sub), dan [eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency)), lalu menentukan kapan masing-masing pendekatan tepat dipakai di layanan perbankan.
2. Menganalisis kegagalan [dual write](../../../05-lampiran/glosarium.md#dual-write) antara database relasional dan [message broker](../../../05-lampiran/glosarium.md#message-broker), serta menerapkan [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) (`outbox_event`) agar perubahan ledger dan penyimpanan event bersifat atomik.
3. Mengirim dan mengonsumsi pesan melalui Apache Kafka menggunakan `KafkaTemplate`, `ProducerRecord`, header `X-Event-Id`, dan `@KafkaListener` dengan [partition key](../../../05-lampiran/glosarium.md#partition-key) nomor rekening.
4. Membangun [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) berbasis tabel atau himpunan `processed_event` untuk mencegah eksekusi efek samping ganda saat terjadi pengiriman [at-least-once](../../../05-lampiran/glosarium.md#at-least-once) maupun rebalance consumer group.
5. Merancang mekanisme retry terbatas dan perutean pesan gagal berulang ke Dead Letter Topic (`*.DLT`), lalu memverifikasinya secara otomatis baik dengan simulasi in-memory maupun broker Kafka tertanam (`@EmbeddedKafka`).

## Konsep

### Masalah yang diselesaikan

Bayangkan endpoint `POST /api/v1/transactions/deposit` di Bank Kenari menerima setoran tunai Rp500.000 ke rekening `9010000017`. Setelah saldo rekening dan jurnal double-entry di-commit ke PostgreSQL, sistem perlu memberi tahu tiga subsistem lain:

1. **Layanan Notifikasi** untuk mengirim bukti transaksi ke email atau aplikasi mobile nasabah.
2. **Mesin Deteksi Fraud** untuk menghitung frekuensi dan nominal transaksi dalam jendela waktu singkat (`BR-34` fraud velocity).
3. **Layanan Audit & Pelaporan** untuk mencatat jejak aktivitas lintas kanal secara terpusat.

Jika controller transaksi memanggil ketiga layanan tersebut secara berurutan lewat REST HTTP sebelum mengembalikan respons `200 OK`, tiga masalah langsung muncul. Pertama, latensi endpoint transaksi menjadi penjumlahan dari latensi seluruh layanan hilir; bila layanan email lambat selama 4 detik, teller atau nasabah ikut menunggu 4 detik. Kedua, ketersediaan sistem turun drastis: jika layanan audit sedang restart selama 30 detik, apakah transaksi setor tunai nasabah harus ikut ditolak? Dalam sistem inti perbankan, jawabannya jelas tidak. Ketiga, bila transaksi ledger sudah terlanjur di-commit lalu panggilan HTTP ke layanan fraud gagal karena timeout, sistem berada dalam kondisi tidak konsisten tanpa mekanisme pemulihan otomatis.

Memakai message broker seperti Apache Kafka memecahkan masalah ketergantungan waktu dan ketersediaan tadi, tetapi memunculkan masalah baru yang lebih halus: **dual write**. Apabila service Anda menjalankan `repository.save(ledger)` lalu memanggil `kafkaTemplate.send(...)`, kedua operasi itu berada di dua sistem terpisah tanpa transaksi terdistribusi. Jika database berhasil commit lalu koneksi ke Kafka putus, event transaksi hilang selamanya dan mesin fraud tidak pernah melihat transaksi tersebut. Sebaliknya, jika `kafkaTemplate.send(...)` dipanggil sebelum commit database lalu commit database gagal karena constraint violation atau deadlock, consumer di hilir menerima event transaksi hantu yang sebenarnya tidak pernah terjadi di ledger.

### Komunikasi sinkron HTTP vs arsitektur berbasis event

Sebelum memilih message broker, kita perlu membedakan dua gaya interaksi antar-layanan: **komunikasi sinkron berbasis request-response (HTTP/REST)** dan **komunikasi asinkron berbasis event**.

Pada komunikasi sinkron HTTP, pemanggil mengirim **command** atau **query** dan menunggu jawaban saat itu juga. Pendekatan ini tetap menjadi pilihan terbaik ketika pemanggil membutuhkan hasil langsung untuk melanjutkan alur bisnis, misalnya memeriksa apakah saldo rekening mencukupi sebelum menyetujui penarikan tunai, atau memvalidasi status blokir rekening saat teller membuka layar transaksi. Di sini, konsistensi kuat (strong consistency) pada saat eksekusi lebih penting daripada decoupling waktu.

Sebaliknya, pada arsitektur berbasis event, pengirim menerbitkan **domain event**—fakta yang sudah terjadi di masa lampau, misalnya `TransactionPosted` ke [topic](../../../05-lampiran/glosarium.md#topic) `corebanking.transaction.posted.v1`. Pengirim tidak tahu dan tidak peduli berapa banyak consumer yang mendengarkan. Pola ini dikenal sebagai **publish-subscribe ([pub-sub](../../../05-lampiran/glosarium.md#pub-sub))**. Berbeda dengan antrean point-to-point di mana satu pesan hanya diambil satu pekerja, pada Kafka setiap [consumer group](../../../05-lampiran/glosarium.md#consumer-group) independen (misalnya `kenari-notification-group`, `kenari-fraud-group`, dan `kenari-audit-group`) masing-masing menerima salinan lengkap dari setiap event di topic tersebut.

Konsekuensi utama arsitektur ini adalah **[eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency)**: setelah transaksi di-commit ke ledger, saldo rekening sudah akurat seketika, tetapi notifikasi email dan skor fraud baru diperbarui beberapa milidetik hingga beberapa detik kemudian. Di domain perbankan, jeda milidetik untuk notifikasi dan analitik sangat dapat diterima, asalkan **tidak ada satu pun event yang hilang** dan **urutan event per rekening tetap terjaga**.

| Aspek | Sinkron HTTP/REST | Asinkron Event-Driven (Kafka) |
|---|---|---|
| Keterikatan waktu | Pemanggil dan penerima harus aktif bersamaan | Pengirim tetap sukses walau consumer sedang mati atau lambat |
| Latensi ke user | Akumulasi latensi seluruh layanan hilir | Cepat; cukup sampai penyimpanan lokal selesai |
| Konsistensi | Langsung konsisten dalam satu request | Eventual consistency dengan jaminan retensi broker |
| Penambahan consumer baru | Producer harus mengubah kode untuk memanggil URL baru | Consumer baru cukup subscribe ke topic yang sama |
| Kompleksitas operasional | Rendah, mudah di-trace | Membutuhkan outbox, deduplikasi, DLT, dan monitoring lag |

### Transactional outbox pattern dan atomisitas

Untuk menghilangkan masalah [dual write](../../../05-lampiran/glosarium.md#dual-write) tanpa memakai protokol two-phase commit (2PC) yang lambat dan rapuh, sistem backend modern memakai **transactional outbox pattern**. Gagasan utamanya sederhana: jangan pernah mengirim pesan ke Kafka secara langsung di dalam bisnis transaksi. Sebagai gantinya, simpan payload event ke tabel `outbox_event` di database yang **sama** dan di dalam **transaksi database yang sama** dengan mutasi bisnis (posting jurnal dan pembaruan saldo).

Karena tabel ledger dan tabel `outbox_event` berada di satu instance database relasional yang sama, sifat atomik (ACID) menjamin hanya ada dua kemungkinan: keduanya berhasil di-commit bersamaan, atau keduanya di-rollback bersamaan. Tidak ada lagi cerita saldo bertambah tetapi event hilang, atau event terkirim tetapi saldo batal berubah.

Setelah transaksi database selesai di-commit, komponen terpisah bernama **outbox relay** (atau publisher) bertugas membaca baris `outbox_event` berstatus `PENDING`, mengirimkannya ke topic Kafka, lalu menandai baris tersebut sebagai `PUBLISHED` (atau mencatat `published_at`). Ada dua cara mengimplementasikan relay ini:

1. **Polling publisher (Milestone M2):** Sebuah worker terjadwal (seperti yang Anda pelajari di Modul 31) atau endpoint pemicu membaca baris `PENDING` secara berkala, mengirim ke broker, dan memperbarui statusnya. Pendekatan ini mudah dibangun karena hanya memakai SQL/JPA biasa tanpa infrastruktur tambahan, tetapi menambah beban query periodik ke database dan memiliki latensi sesuai interval polling.
2. **Change Data Capture / CDC (Milestone M3+):** Tool seperti Debezium membaca langsung transaction log (WAL di PostgreSQL) dan mengalirkan setiap baris `INSERT` pada `outbox_event` ke Kafka dengan latensi sub-detik tanpa membebani query `SELECT` di tabel aplikasi.

```mermaid
flowchart LR
    TX["Transaksi Posting Saldo"] --> DB[("DB: Ledger + outbox_event")]
    DB -->|"Polling (M2) / Debezium CDC (M3)"| KFK["Kafka: corebanking.transaction.posted.v1"]
    KFK -->|"Key = accountNumber"| CON["Idempotent Consumer (processed_event)"]
    CON -->|"Sukses"| NTF["Kirim Notifikasi Sekali"]
    CON -->|"Gagal 3x"| DLT["Dead Letter Topic (DLT)"]
```

Trade-off penting dari outbox relay berbasis polling adalah **kemungkinan pengiriman ulang (at-least-once)**. Jika relay sudah berhasil mengirim pesan ke Kafka, tetapi aplikasi crash tepat sebelum sempat menandai baris `outbox_event` menjadi `PUBLISHED`, maka saat aplikasi menyala kembali, relay akan mengirim baris `PENDING` yang sama untuk kedua kalinya. Inilah alasan mengapa jaminan pengiriman outbox selalu bersifat at-least-once, bukan exactly-once secara ajaib.

### Apache Kafka, partisi, dan partition key nomor rekening

Apache Kafka menyimpan pesan di dalam [topic](../../../05-lampiran/glosarium.md#topic) yang dipecah menjadi satu atau lebih **[partition](../../../05-lampiran/glosarium.md#partition)**. Setiap partisi adalah log terurut yang hanya bisa ditambah di bagian akhir (append-only log), dan setiap pesan di dalam satu partisi diberi nomor urut menaik bernama **[offset](../../../05-lampiran/glosarium.md#offset)**.

Pemecahan menjadi banyak partisi memungkinkan skalabilitas horizontal: jika sebuah topic memiliki 3 partisi dan consumer group `kenari-audit-group` menjalankan 3 instance consumer, masing-masing instance membaca tepat 1 partisi secara paralel. Namun paralelisme ini membawa aturan emas yang sangat krusial di sistem perbankan: **Kafka hanya menjamin urutan pesan di dalam satu partisi yang sama, bukan lintas partisi**.

Pertimbangkan skenario di rekening `9010000017`:

1. Pukul `10:00:01.100`: `DEPOSIT:500000` (setor Rp500.000).
2. Pukul `10:00:01.450`: `WITHDRAWAL:450000` (tarik Rp450.000).
3. Pukul `10:00:01.800`: `REVERSAL:450000` (pembatalan penarikan).

Jika producer mengirim ketiga pesan dengan `key = null`, Kafka memakai strategi partisi round-robin atau sticky partitioner. Akibatnya, `DEPOSIT` bisa mendarat di partisi 0, `WITHDRAWAL` di partisi 1, dan `REVERSAL` di partisi 2. Ketika ketiga partisi dibaca paralel oleh consumer yang berbeda kecepatannya, `REVERSAL` bisa diproses lebih dulu sebelum `WITHDRAWAL`, sehingga mesin fraud atau proyeksi saldo melihat urutan kejadian yang terbalik.

Solusinya adalah menetapkan **`accountNumber` sebagai [partition key](../../../05-lampiran/glosarium.md#partition-key)**. Producer menghitung hash deterministik dari `accountNumber` lalu memetakannya ke indeks partisi tertentu (`murmur2` di Kafka client, atau `Math.floorMod(accountNumber.hashCode(), partitionCount)` pada router sederhana). Dengan begitu, seluruh event milik rekening `9010000017` selalu masuk ke partisi yang sama dan selalu dibaca secara berurutan oleh satu consumer pada satu waktu, sementara event milik rekening `9020000015` tetap bisa diproses paralel di partisi lain.

Trade-off yang perlu diwaspadai dari pemilihan partition key adalah **hot partition (skew)**. Jika suatu rekening internal—misalnya rekening penampungan (settlement account) bank—menerima 80% dari seluruh lalu lintas event, satu partisi akan menanggung beban 80% sementara partisi lain menganggur. Untuk event transaksi nasabah individual seperti di Bank Kenari, distribusi rekening nasabah cukup merata sehingga `accountNumber` menjadi partition key yang ideal.

### At-least-once delivery, idempotent consumer, dan Dead Letter Topic

Dalam sistem terdistribusi yang melibatkan database, broker, dan layanan eksternal (seperti SMTP email atau gateway SMS), mencapai **[exactly-once semantics](../../../05-lampiran/glosarium.md#exactly-once)** secara end-to-end sangat mahal dan sering kali tidak mungkin karena sistem eksternal tidak mendukung transaksi terdistribusi bersama Kafka. Oleh karena itu, standar industri yang paling tangguh adalah kombinasi **[at-least-once delivery](../../../05-lampiran/glosarium.md#at-least-once)** di sisi pengiriman dan **[idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer)** di sisi penerima.

Mengapa pesan bisa terkirim lebih dari sekali? Setidaknya ada tiga penyebab nyata di production:

1. **Outbox relay crash** setelah `kafkaTemplate.send()` berhasil tetapi sebelum `UPDATE outbox_event SET status = 'PUBLISHED'` ter-commit.
2. **Producer retry** saat ack dari broker terputus di tengah jalan (meski dengan `enable.idempotence=true` pada Kafka producer, duplikasi di level broker berkurang, duplikasi dari sisi outbox relay tetap bisa terjadi).
3. **Consumer rebalance**: sebuah instance consumer sudah selesai memanggil layanan notifikasi, lalu pod-nya mati atau terjadi rebalance consumer group sebelum offset Kafka sempat di-commit. Consumer pengganti akan membaca ulang dari offset terakhir yang ter-commit.

Untuk menghadapinya, setiap event wajib membawa **`eventId` unik** (misalnya UUID v4 atau ULID yang di-generate saat transaksi dibuat) di dalam header (`X-Event-Id`) atau body pesan. Sebelum mengeksekusi efek samping apa pun, consumer memeriksa tabel `processed_event` (yang memiliki unique constraint pada kolom `event_id`). Jika `eventId` sudah pernah dicatat, consumer langsung mengabaikan pesan tersebut dan meng-commit offset. Dengan cara ini, pengiriman duplikat 2 kali atau 10 kali tetap hanya menghasilkan 1 kali efek samping.

Lalu bagaimana jika sebuah pesan gagal diproses? Kita harus membedakan dua jenis kegagalan:

- **Transient failure (gangguan sementara):** misalnya timeout koneksi ke server SMTP atau deadlock sesaat. Kegagalan ini layak di-retry dengan jeda (*backoff*).
- **Poison pill / permanent failure (kegagalan permanen):** misalnya format JSON rusak, payload korup, atau pelanggaran aturan domain yang tidak akan pernah sembuh meski diulang seribu kali.

Jika consumer terus mengulang pesan poison pill tanpa batas, seluruh pesan valid lain di belakangnya pada partisi yang sama akan macet (**head-of-line blocking**). Oleh karena itu, consumer hanya melakukan retry terbatas (misalnya 3 kali percobaan). Jika pada percobaan ke-3 masih gagal, pesan dipindahkan ke **Dead Letter Topic (DLT)**—lazim dinamai `<nama-topic>.DLT` seperti `corebanking.transaction.posted.v1.DLT`—lalu offset partisi utama di-commit agar pesan berikutnya bisa terus mengalir. Pesan di DLT disimpan untuk diinspeksi, diperbaiki, atau di-replay oleh engineer operasi.

### Pemisahan state machine in-memory dan adapter Kafka

Agar materi ini dapat Anda jalankan dan uji secara cepat tanpa harus menyalakan cluster Kafka dan PostgreSQL eksternal terlebih dahulu, project `kode/bank-messaging` sengaja memisahkan dua lapisan tanggung jawab:

1. **State machine in-memory (`KenariOutboxMessagingService`):** Mensimulasikan tabel `outbox_event` (dengan `ConcurrentHashMap`), tabel `processed_event` (dengan `ConcurrentHashMap.newKeySet()`), daftar DLT (`Collections.synchronizedList`), dan penghitung efek samping (`AtomicInteger`). Layanan ini menjadi inti yang diuji oleh `BankMessagingApplicationTests` menggunakan `MockMvc` secara offline dan deterministik.
2. **Adapter Kafka nyata (`KenariKafkaEventProducer` dan `KenariKafkaEventConsumer`):** Menggunakan `KafkaTemplate<String, String>` dan `@KafkaListener` sungguhan dari Spring for Apache Kafka. Agar test REST controller biasa tidak gagal mencari broker eksternal, `@KafkaListener` memakai `autoStartup = "${kenari.kafka.enabled:false}"`. Saat pengujian integrasi di `BankKafkaIntegrationTests`, anotasi `@EmbeddedKafka` menyalakan broker Kafka KRaft nyata di dalam proses JVM dan mengaktifkan `kenari.kafka.enabled=true` sehingga seluruh alur serialisasi `ProducerRecord`, pengiriman header `X-Event-Id`, pembagian 3 partisi, konsumsi duplikat, hingga perutean poison pill ke DLT berjalan melewati protokol Kafka sungguhan.

Di aplikasi capstone atau production yang sebenarnya, penyimpanan `outbox_event`, `processed_event`, dan DLT tidak disimpan di `ConcurrentHashMap`, melainkan dipersistensikan ke PostgreSQL dan topic DLT Kafka melalui `DefaultErrorHandler` + `DeadLetterPublishingRecoverer`. Pemisahan ini membuat Anda dapat memahami logika state machine terlebih dahulu sebelum menyambungkannya ke infrastruktur terdistribusi.

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot `4.2.0` dengan Java `25` bernama `bank-messaging` (`com.example.belajar.messaging`). Mari kita telusuri setiap berkasnya langkah demi langkah, dari konfigurasi dependency hingga pengujian integrasi `@EmbeddedKafka`.

### Langkah 1 · Memeriksa dependensi Spring for Apache Kafka di `pom.xml`

Buka berkas `kode/bank-messaging/pom.xml`. Selain `spring-boot-starter-webmvc` dan `spring-boot-starter-validation`, proyek ini mendeklarasikan `spring-boot-starter-kafka` untuk producer dan listener Kafka, serta `spring-kafka-test` di scope `test` untuk menjalankan `@EmbeddedKafka`.

```xml
<!-- File: bank-messaging/pom.xml -->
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
            <artifactId>spring-boot-starter-kafka</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
        <dependency>
            <groupId>org.springframework.kafka</groupId>
            <artifactId>spring-kafka-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
```

Perhatikan bahwa di Spring Boot 4.2.0, starter untuk web test memakai `spring-boot-starter-webmvc-test` dan `@AutoConfigureMockMvc` berasal dari package `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`, sedangkan dukungan Kafka test disediakan oleh `org.springframework.kafka:spring-kafka-test` yang versinya dikelola otomatis oleh `spring-boot-starter-parent`.

### Langkah 2 · Membangun state machine outbox, deduplikasi, dan DLT di `KenariOutboxMessagingService`

Selanjutnya kita lihat inti logika outbox, consumer idempoten, dan perutean DLT di `KenariOutboxMessagingService.java`. Kelas ini mendefinisikan konstanta topic `corebanking.transaction.posted.v1` serta Java `record OutboxEvent` yang menyimpan `eventId`, `topic`, `partitionKey`, `payload`, dan status `published`.

```java
// File: bank-messaging/src/main/java/com/example/belajar/messaging/KenariOutboxMessagingService.java
package com.example.belajar.messaging;

import org.springframework.stereotype.Service;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class KenariOutboxMessagingService {
    public static final String TOPIC_TX_POSTED = "corebanking.transaction.posted.v1";

    public record OutboxEvent(String eventId, String topic, String partitionKey, String payload, boolean published) {}

    private final Map<String, OutboxEvent> outbox = new ConcurrentHashMap<>();
    private final Set<String> processedEvents = ConcurrentHashMap.newKeySet();
    private final Set<String> poisonEvents = ConcurrentHashMap.newKeySet();
    private final List<OutboxEvent> dlt = Collections.synchronizedList(new ArrayList<>());
    private final AtomicInteger deliveredSideEffects = new AtomicInteger();

    public OutboxEvent stageTransactionEvent(String eventId, String accountNumber, String payload) {
        OutboxEvent ev = new OutboxEvent(eventId, TOPIC_TX_POSTED, accountNumber, payload, false);
        outbox.put(eventId, ev);
        return ev;
    }

    public int dispatchOutbox(boolean simulateDuplicateDelivery) {
        int dispatched = 0;
        for (Map.Entry<String, OutboxEvent> entry : outbox.entrySet()) {
            OutboxEvent ev = entry.getValue();
            if (!ev.published()) {
                deliverToConsumer(ev);
                if (simulateDuplicateDelivery) {
                    deliverToConsumer(ev);
                }
                outbox.put(ev.eventId(), new OutboxEvent(ev.eventId(), ev.topic(), ev.partitionKey(), ev.payload(), true));
                dispatched++;
            }
        }
        return dispatched;
    }

    public boolean deliverToConsumer(OutboxEvent ev) {
        if (processedEvents.contains(ev.eventId())) {
            return false;
        }
        if (poisonEvents.contains(ev.eventId())) {
            for (int attempt = 1; attempt <= 3; attempt++) {
                if (!poisonEvents.contains(ev.eventId())) {
                    break;
                }
                if (attempt == 3) {
                    dlt.add(ev);
                    return false;
                }
            }
        }
        processedEvents.add(ev.eventId());
        deliveredSideEffects.incrementAndGet();
        return true;
    }
    // ...
```

Ada tiga detail perilaku yang perlu dicermati pada potongan kode di atas:

1. **`stageTransactionEvent`:** Mencatat event baru dengan `published = false` dan `partitionKey = accountNumber`. Di aplikasi nyata dengan JPA, pemanggilan ini terjadi di dalam method `@Transactional` yang sama dengan penyimpanan entitas `LedgerEntry` dan `Account`.
2. **`dispatchOutbox(boolean simulateDuplicateDelivery)`:** Hanya memproses entri dengan `!ev.published()`. Parameter `simulateDuplicateDelivery` sengaja disediakan agar kita bisa meniru kondisi pengiriman at-least-once—di mana pesan yang sama dikirim dua kali berturut-turut ke `deliverToConsumer(ev)`—lalu menandai `published = true`.
3. **`deliverToConsumer(OutboxEvent ev)`:** Pertama-tama mengecek `processedEvents.contains(ev.eventId())`. Jika sudah ada, method langsung mengembalikan `false` tanpa menaikkan `deliveredSideEffects`. Jika event ditandai sebagai `poisonEvents`, loop mencoba hingga `attempt == 3` lalu memindahkannya ke daftar `dlt` dan mengembalikan `false`. Hanya event valid dan belum pernah diproses yang masuk ke `processedEvents` dan mengeksekusi efek samping (`deliveredSideEffects.incrementAndGet()`).

### Langkah 3 · Mengimplementasikan producer Kafka dengan header `X-Event-Id` dan partition key

Untuk mengirim event ke broker Kafka sungguhan, `KenariKafkaEventProducer` membungkus `KafkaTemplate<String, String>`. Alih-alih memanggil `kafkaTemplate.send(topic, payload)` tanpa key, producer ini membangun `ProducerRecord` eksplisit agar dapat menyertakan `partitionKey` (`accountNumber`) sekaligus header `X-Event-Id` dalam byte UTF-8.

```java
// File: bank-messaging/src/main/java/com/example/belajar/messaging/KenariKafkaEventProducer.java
package com.example.belajar.messaging;

import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.header.internals.RecordHeader;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutionException;

@Service
public class KenariKafkaEventProducer {
    public static final String HEADER_EVENT_ID = "X-Event-Id";

    private final KafkaTemplate<String, String> kafkaTemplate;

    public KenariKafkaEventProducer(KafkaTemplate<String, String> kafkaTemplate) {
        this.kafkaTemplate = kafkaTemplate;
    }

    public void publish(KenariOutboxMessagingService.OutboxEvent event) {
        ProducerRecord<String, String> record = new ProducerRecord<>(
                event.topic(),
                event.partitionKey(),
                event.payload()
        );
        record.headers().add(new RecordHeader(HEADER_EVENT_ID, event.eventId().getBytes(StandardCharsets.UTF_8)));
        try {
            kafkaTemplate.send(record).get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted saat mengirim event Kafka", ex);
        } catch (ExecutionException ex) {
            throw new IllegalStateException("Gagal mengirim event Kafka", ex.getCause());
        }
    }
}
```

Perhatikan pemanggilan `.get()` pada `CompletableFuture` yang dikembalikan `kafkaTemplate.send(record)`. Di dalam outbox relay, menunggu konfirmasi ack dari broker secara sinkron sebelum menandai baris `outbox_event` sebagai `PUBLISHED` sangat penting. Jika kita hanya melakukan fire-and-forget tanpa `.get()`, status di database bisa telanjur berubah menjadi `PUBLISHED` padahal pengiriman ke Kafka gagal di background thread. Juga perhatikan `Thread.currentThread().interrupt()` pada blok `InterruptedException` agar status interupsi thread tidak hilang.

### Langkah 4 · Mengonfigurasi consumer `@KafkaListener` dengan toggle `autoStartup`

Di sisi penerima, `KenariKafkaEventConsumer` mendengarkan topic `corebanking.transaction.posted.v1` dengan `groupId = "kenari-audit-group"`. Properti `autoStartup = "${kenari.kafka.enabled:false}"` memastikan listener hanya aktif apabila broker Kafka tersedia (misalnya saat `BankKafkaIntegrationTests` menyalakan `@EmbeddedKafka` atau di environment dengan broker aktif).

```java
// File: bank-messaging/src/main/java/com/example/belajar/messaging/KenariKafkaEventConsumer.java
package com.example.belajar.messaging;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;

@Component
public class KenariKafkaEventConsumer {
    private final KenariOutboxMessagingService messagingService;

    public KenariKafkaEventConsumer(KenariOutboxMessagingService messagingService) {
        this.messagingService = messagingService;
    }

    @KafkaListener(
            topics = KenariOutboxMessagingService.TOPIC_TX_POSTED,
            groupId = "kenari-audit-group",
            autoStartup = "${kenari.kafka.enabled:false}"
    )
    public void onMessage(
            @Payload String payload,
            @Header(name = "kafka_receivedMessageKey", required = false) String partitionKey,
            @Header(name = KenariKafkaEventProducer.HEADER_EVENT_ID, required = false) byte[] eventIdBytes
    ) {
        String eventId = eventIdBytes != null
                ? new String(eventIdBytes, StandardCharsets.UTF_8)
                : "unknown";
        String key = partitionKey != null ? partitionKey : "";
        var event = new KenariOutboxMessagingService.OutboxEvent(
                eventId,
                KenariOutboxMessagingService.TOPIC_TX_POSTED,
                key,
                payload,
                true
        );
        messagingService.deliverToConsumer(event);
    }
}
```

Saat Spring Kafka mengekstrak header kustom dari `ConsumerRecord`, nilai `X-Event-Id` diterima sebagai `byte[]` karena `RecordHeader` menyimpan byte mentah. Karena itu kita mendekodekannya dengan `StandardCharsets.UTF_8`, lalu meneruskan `OutboxEvent` ke `messagingService.deliverToConsumer(event)` yang menegakkan deduplikasi dan perutean DLT.

### Langkah 5 · Mengekspos endpoint simulasi dan statistik di `KenariMessagingController`

Untuk mempermudah pengujian via `MockMvc` maupun eksplorasi manual lewat `curl`/HTTP client, `KenariMessagingController` menyediakan tiga endpoint di bawah `/api/v1`:

```java
// File: bank-messaging/src/main/java/com/example/belajar/messaging/KenariMessagingController.java
package com.example.belajar.messaging;

import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class KenariMessagingController {
    private final KenariOutboxMessagingService messaging;

    public KenariMessagingController(KenariOutboxMessagingService messaging) {
        this.messaging = messaging;
    }

    public record PostEventRequest(String eventId, String accountNumber, String payload) {}

    @PostMapping("/transactions/post-event")
    public KenariOutboxMessagingService.OutboxEvent postEvent(@RequestBody PostEventRequest body) {
        return messaging.stageTransactionEvent(body.eventId(), body.accountNumber(), body.payload());
    }

    @PostMapping("/outbox/dispatch")
    public Map<String, Object> dispatch(@RequestParam(defaultValue = "false") boolean duplicate) {
        int count = messaging.dispatchOutbox(duplicate);
        return Map.of("dispatched", count);
    }

    @GetMapping("/messaging/stats")
    public Map<String, Object> stats() {
        return Map.of(
                "deliveredSideEffects", messaging.getDeliveredSideEffects(),
                "processedCount", messaging.getProcessedCount(),
                "dltCount", messaging.getDlt().size()
        );
    }
}
```

Endpoint `/api/v1/outbox/dispatch?duplicate=true` memungkinkan Anda memverifikasi secara langsung bahwa walaupun dispatcher mengirim pesan yang sama dua kali, metrik `deliveredSideEffects` dan `processedCount` pada `/api/v1/messaging/stats` tetap bernilai `1`.

### Langkah 6 · Menguji alur in-memory dan integrasi `@EmbeddedKafka`

Project ini memiliki dua kelas pengujian yang saling melengkapi:

1. **`BankMessagingApplicationTests.java`** menguji alur REST API + state machine in-memory via `MockMvc` tanpa menyalakan Kafka:
   - `outboxDispatchDanConsumerIdempotenSaatPengirimanDuplikat()` memastikan pengiriman duplikat hanya menghasilkan `1` side-effect dan `1` processed event.
   - `eventGagalTigaKaliMasukDlt()` menandai `ev-poison` sebagai pesan rusak, menjalankan dispatch, dan memastikan `dltCount` menjadi `1` sementara `deliveredSideEffects` tetap `0`.
2. **`BankKafkaIntegrationTests.java`** menguji jalur Kafka sungguhan menggunakan `@EmbeddedKafka(partitions = 3, topics = {KenariOutboxMessagingService.TOPIC_TX_POSTED})`:

```java
// File: bank-messaging/src/test/java/com/example/belajar/messaging/BankKafkaIntegrationTests.java
@SpringBootTest(properties = {
        "kenari.kafka.enabled=true",
        "spring.kafka.bootstrap-servers=${spring.embedded.kafka.brokers}",
        "spring.kafka.consumer.auto-offset-reset=earliest"
})
@EmbeddedKafka(partitions = 3, topics = {KenariOutboxMessagingService.TOPIC_TX_POSTED})
@DirtiesContext
class BankKafkaIntegrationTests {

    @Autowired
    private KenariKafkaEventProducer producer;

    @Autowired
    private KenariOutboxMessagingService messaging;

    @BeforeEach
    void reset() {
        messaging.resetForTest();
    }

    @Test
    void embeddedKafkaMendeliverEventIdempotenDanMeneruskanPoisonKeDlt() throws Exception {
        var valid = new KenariOutboxMessagingService.OutboxEvent(
                "ev-kafka-001",
                KenariOutboxMessagingService.TOPIC_TX_POSTED,
                "9010000017",
                "DEPOSIT:500000",
                true
        );
        producer.publish(valid);
        producer.publish(valid);

        awaitCondition(Duration.ofSeconds(10), () -> messaging.getProcessedCount() == 1);
        // Beri jeda singkat untuk memastikan duplikat sudah dikonsumsi tanpa menambah side-effect.
        Thread.sleep(200);
        assertEquals(1, messaging.getDeliveredSideEffects());
        assertEquals(1, messaging.getProcessedCount());

        messaging.markPoisonForTest("ev-kafka-poison");
        var poison = new KenariOutboxMessagingService.OutboxEvent(
                "ev-kafka-poison",
                KenariOutboxMessagingService.TOPIC_TX_POSTED,
                "9020000015",
                "BROKEN",
                true
        );
        producer.publish(poison);

        awaitCondition(Duration.ofSeconds(10), () -> messaging.getDlt().size() == 1);
        assertEquals("ev-kafka-poison", messaging.getDlt().getFirst().eventId());
        assertEquals(1, messaging.getDeliveredSideEffects());
    }
    // ...
```

Perhatikan penggunaan `spring.kafka.consumer.auto-offset-reset=earliest` pada `@SpringBootTest`. Tanpa pengaturan ini, default consumer Kafka adalah `latest`; jika producer mengirim pesan beberapa milidetik sebelum listener selesai mendapatkan assignment partisi, consumer berisiko melewatkan pesan pertama di dalam test.

### Menjalankan dan menguji

Jalankan seluruh unit test dan test integrasi `@EmbeddedKafka` dari PowerShell:

```powershell
cd 02-spring-boot\bagian-3-production-ready\32-messaging-dan-event-driven\kode\bank-messaging
.\mvnw.cmd test
```

Atau gunakan skrip verifikasi `uji.ps1` dari folder `kode/`:

```powershell
cd 02-spring-boot\bagian-3-production-ready\32-messaging-dan-event-driven\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan saat seluruh test lulus:

```text
LULUS bank-messaging
```

(Output lengkap Maven sebelum baris tersebut menampilkan eksekusi `BankKafkaIntegrationTests` dan `BankMessagingApplicationTests` dengan 0 kegagalan dan 0 error.)

## Konvensi & best practice production

Saat membawa pola messaging dan event-driven dari project latihan ke lingkungan production Bank Kenari, terapkan standar berikut:

- **Versikan nama topic secara eksplisit:** Gunakan penamaan terstruktur seperti `corebanking.transaction.posted.v1` (domain, entitas, kejadian lampau, versi). Saat struktur payload mengalami breaking change, terbitkan topic baru `.v2` agar consumer lama tidak langsung rusak sebelum sempat dimigrasi.
- **Lengkapi envelope event dengan metadata pelacakan:** Setiap event wajib membawa `eventId` (UUID/ULID), `occurredAt` (timestamp UTC), `correlationId` (untuk menautkan request HTTP awal ke seluruh alur asinkron di OpenTelemetry/log), dan `schemaVersion`.
- **Konfigurasikan keandalan producer Kafka dengan ketat:** Jangan mengandalkan pengaturan default yang longgar bila data tidak boleh hilang. Pastikan producer memakai `acks=all` (menunggu replika in-sync mengonfirmasi penulisan) dan `enable.idempotence=true` (mencegah duplikasi akibat retry jaringan di level broker).
- **Pisahkan transient retry dengan DLT menggunakan `DefaultErrorHandler`:** Di Spring for Apache Kafka, daftarkan bean `DefaultErrorHandler` yang dipasangkan dengan `DeadLetterPublishingRecoverer` dan `FixedBackOff` atau `ExponentialBackOff` (misalnya 3 kali percobaan). Untuk exception validasi atau deserialisasi yang pasti gagal selamanya (seperti `DeserializationException` atau `IllegalArgumentException`), tandai sebagai non-retryable (`addNotRetryableExceptions(...)`) agar langsung masuk ke `.DLT` tanpa membuang waktu retry.
- **Pantau consumer lag dan ukuran DLT:** Pasang metric Prometheus/Grafana untuk `kafka_consumer_fetch_manager_records_lag_max` dan jumlah pesan yang masuk ke topic `*.DLT`. Lonjakan lag menandakan consumer kewalahan atau terblokir; pesan di DLT menandakan ada bug skema atau data rusak yang butuh investigasi segera.
- **Perhatikan batas lisensi dependency:** Apache Kafka, client resmi `org.apache.kafka:kafka-clients`, dan Spring for Apache Kafka (`org.springframework.kafka:spring-kafka`) berada di bawah lisensi open-source **Apache License 2.0**, sehingga aman dipakai di jalur utama aplikasi komersial maupun internal. Bila Anda kelak mempertimbangkan komponen berbayar dari ekosistem komersial (misalnya fitur enterprise Confluent Platform seperti multi-region cluster linking atau role-based access control proprietary), periksa kembali ketentuan lisensi komersialnya terlebih dahulu.

> [!IMPORTANT]
> **Di production:** Gunakan `spring-kafka` dengan `acks=all` dan `enable.idempotence=true` pada producer, `DefaultErrorHandler` + `DeadLetterPublishingRecoverer` (maksimal 3 kali percobaan dengan `FixedBackOff` atau `ExponentialBackOff`) di consumer, serta `UNIQUE` constraint pada kolom `event_id` di tabel PostgreSQL `processed_event` agar pengecekan dan penyimpanan deduplikasi bersifat atomik di level database.

## Kesalahan umum (anti-pattern)

### 1. Melakukan dual-write langsung ke database dan Kafka tanpa outbox

```java
// Contoh salah — jangan ditiru (bukan dari kode/)
@Transactional
public void postDeposit(String accountNumber, BigDecimal amount) {
    ledgerRepository.save(new LedgerEntry(accountNumber, amount));
    // Jika baris ini gagal atau timeout setelah DB commit, event hilang.
    // Jika dipanggil sebelum DB commit lalu DB rollback, event hantu terkirim.
    kafkaTemplate.send("corebanking.transaction.posted.v1", accountNumber, "DEPOSIT:" + amount);
}
```

Akibatnya: saat broker Kafka mengalami gangguan sesaat atau network glitch tepat setelah transaksi database berhasil, saldo nasabah sudah berubah tetapi event tidak pernah terbit. Layanan fraud velocity (`BR-34`) dan notifikasi kehilangan data transaksi secara diam-diam tanpa jejak untuk di-replay.

```java
// File: bank-messaging/src/main/java/com/example/belajar/messaging/KenariOutboxMessagingService.java
    public OutboxEvent stageTransactionEvent(String eventId, String accountNumber, String payload) {
        OutboxEvent ev = new OutboxEvent(eventId, TOPIC_TX_POSTED, accountNumber, payload, false);
        outbox.put(eventId, ev);
        return ev;
    }
```

Perbaikannya: simpan event ke `outbox_event` di dalam transaksi database yang sama dengan perubahan ledger, lalu biarkan outbox relay mengirimkannya ke Kafka secara asinkron dan menandainya sebagai `PUBLISHED` hanya setelah pengiriman berhasil.

### 2. Mengirim event transaksi tanpa partition key `accountNumber`

```java
// Contoh salah — jangan ditiru (bukan dari kode/)
public void publishWithoutKey(String topic, String payload) {
    // Key bernilai null: event rekening yang sama tersebar ke partisi berbeda
    kafkaTemplate.send(topic, payload);
}
```

Akibatnya: event `DEPOSIT`, `WITHDRAWAL`, dan `REVERSAL` untuk rekening `9010000017` masuk ke partisi yang berbeda-beda. Ketika beberapa instance consumer membaca partisi tersebut secara paralel, event dapat diproses dalam urutan yang terbalik dan memicu alert fraud palsu atau proyeksi mutasi yang keliru.

```java
// File: bank-messaging/src/main/java/com/example/belajar/messaging/KenariKafkaEventProducer.java
        ProducerRecord<String, String> record = new ProducerRecord<>(
                event.topic(),
                event.partitionKey(),
                event.payload()
        );
```

Perbaikannya: selalu isi key `ProducerRecord` dengan `accountNumber` (`event.partitionKey()`) agar seluruh event milik satu rekening dipetakan ke partisi yang sama secara deterministik.

### 3. Consumer mengeksekusi efek samping tanpa memeriksa `processed_event`

```java
// Contoh salah — jangan ditiru (bukan dari kode/)
@KafkaListener(topics = "corebanking.transaction.posted.v1", groupId = "kenari-notif-group")
public void onMessage(String payload) {
    // Langsung kirim email tanpa cek apakah eventId sudah pernah diproses
    emailGateway.sendTransactionReceipt(payload);
}
```

Akibatnya: setiap kali terjadi rebalance consumer group, pod restart sebelum offset ter-commit, atau outbox relay mengirim ulang pesan, nasabah menerima email dan SMS notifikasi ganda untuk satu transaksi yang sama.

```java
// File: bank-messaging/src/main/java/com/example/belajar/messaging/KenariOutboxMessagingService.java
    public boolean deliverToConsumer(OutboxEvent ev) {
        if (processedEvents.contains(ev.eventId())) {
            return false;
        }
        // ...
        processedEvents.add(ev.eventId());
        deliveredSideEffects.incrementAndGet();
        return true;
    }
```

Perbaikannya: periksa `eventId` di `processed_event` sebelum mengeksekusi efek samping (atau lakukan `INSERT INTO processed_event(event_id) VALUES (?) ON CONFLICT DO NOTHING` di PostgreSQL dalam transaksi yang sama dengan pembaruan state lokal).

> [!WARNING]
> **Jebakan:** Mengirim email, SMS, atau memicu panggilan API eksternal sebelum mencatat `eventId` ke `processed_event` (atau tanpa memeriksa `processed_event`) membuat nasabah menerima notifikasi ganda setiap kali terjadi rebalance consumer group Kafka atau retry jaringan.

### 4. Membiarkan pesan rusak (poison pill) di-retry tanpa batas atau dibuang diam-diam

```java
// Contoh salah — jangan ditiru (bukan dari kode/)
@KafkaListener(topics = "corebanking.transaction.posted.v1", groupId = "kenari-audit-group")
public void onMessage(String payload) {
    // Jika payload tidak valid, exception meledak dan tanpa error handler / DLT
    // consumer bisa terus mengulang pesan yang sama atau menelannya di try-catch kosong.
    auditService.parseAndSave(payload);
}
```

Akibatnya: jika consumer terus melempar exception tanpa batas retry, satu pesan korup menyumbat seluruh partisi sehingga ribuan transaksi valid di belakangnya ikut tertahan. Sebaliknya, jika exception ditelan di blok `catch` kosong tanpa DLT, data audit hilang tanpa jejak dan tim operasi tidak pernah tahu ada transaksi yang gagal diproses.

```java
// File: bank-messaging/src/main/java/com/example/belajar/messaging/KenariOutboxMessagingService.java
        if (poisonEvents.contains(ev.eventId())) {
            for (int attempt = 1; attempt <= 3; attempt++) {
                if (!poisonEvents.contains(ev.eventId())) {
                    break;
                }
                if (attempt == 3) {
                    dlt.add(ev);
                    return false;
                }
            }
        }
```

Perbaikannya: batasi jumlah percobaan ulang (misalnya 3 kali), lalu arahkan pesan yang tetap gagal ke Dead Letter Topic (`*.DLT`) dan commit offset partisi utama agar pesan lain tetap berjalan lancar.

## Di dunia nyata

Pada sistem inti perbankan di **Bank Kenari (PT Bank Kenari Nusantara)**, pemrosesan transaksi finansial memisahkan secara tegas antara **jalur sinkron (posting ledger)** dan **jalur asinkron (efek samping lintas modul)**. Ketika teller atau aplikasi mitra mengirimkan setoran atau transfer, modul `transaction` memvalidasi saldo, mencatat jurnal double-entry, dan menyisipkan baris baru ke tabel `outbox_event` di dalam satu transaksi PostgreSQL yang sama.

Selanjutnya, outbox relay menerbitkan event tersebut ke topic Kafka `corebanking.transaction.posted.v1` dengan `accountNumber` sebagai partition key dan UUID `eventId` di header `X-Event-Id`. Tiga consumer group independen membaca topic yang sama sesuai kebutuhan masing-masing:

- **`kenari-notification-group`** mengirim bukti transaksi ke email atau push notification nasabah, sambil mencatat `eventId` di tabel `processed_event` sehingga gangguan jaringan atau rebalance tidak pernah mengirim struk ganda.
- **`kenari-fraud-group`** mengevaluasi aturan velocity (`BR-34`) per nomor rekening. Karena seluruh event untuk rekening yang sama masuk ke partisi yang sama, urutan antara setoran, penarikan, dan reversal tetap utuh.
- **`kenari-audit-group`** merekam jejak audit terpusat dan memindahkan pesan yang gagal diparsing setelah 3 kali percobaan ke `corebanking.transaction.posted.v1.DLT` untuk ditindaklanjuti tim operasi tanpa mengganggu aliran transaksi nasabah lainnya.

## Latihan

Kerjakan empat latihan berjenjang di bawah ini. Setiap solusi referensi tersedia di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` dan dapat dijalankan langsung dengan `java -ea <NamaFile>.java`.

1. **[Dasar] Outbox Event Relay (`solusi/latihan-1/`):** Implementasikan kelas [`OutboxEventRelay.java`](solusi/latihan-1/OutboxEventRelay.java) yang memindai daftar baris outbox, memproses hanya baris berstatus `PENDING`, dan mengubah statusnya menjadi `PUBLISHED` agar pemanggilan berikutnya tidak mengirim ulang event yang sama.
   - *Kriteria selesai:* Menjalankan `java -ea OutboxEventRelay.java` di folder `solusi/latihan-1/` mencetak `LULUS OutboxEventRelay` tanpa `AssertionError` (pemanggilan pertama mengembalikan `2`, pemanggilan kedua mengembalikan `0`).
2. **[Dasar] Idempotent Event Consumer (`solusi/latihan-2/`):** Implementasikan kelas [`IdempotentEventConsumer.java`](solusi/latihan-2/IdempotentEventConsumer.java) yang mencatat setiap `eventId` ke dalam `Set<String> processed` sehingga pengiriman ulang event dengan ID sama hanya mengeksekusi efek samping (`emailsSent`) satu kali.
   - *Kriteria selesai:* Menjalankan `java -ea IdempotentEventConsumer.java` di folder `solusi/latihan-2/` mencetak `LULUS IdempotentEventConsumer` dengan nilai `emailsSent` tetap `1` meskipun `onMessage("ev-101")` dipanggil dua kali.
3. **[Menengah] Dead Letter Router (`solusi/latihan-3/`):** Implementasikan kelas [`DeadLetterRouter.java`](solusi/latihan-3/DeadLetterRouter.java) yang mengembalikan `"RETRY"` untuk kegagalan ke-1 dan ke-2, lalu memindahkan `eventId` ke daftar `dlt` dan mengembalikan `"DLT"` tepat saat `failureCount >= 3`.
   - *Kriteria selesai:* Menjalankan `java -ea DeadLetterRouter.java` di folder `solusi/latihan-3/` mencetak `LULUS DeadLetterRouter` dengan ukuran `dlt` bertambah menjadi `1` tepat pada kegagalan ke-3.
4. **[Tantangan] Deterministic Account Partition Router (`solusi/latihan-4/`):** Implementasikan kelas [`AccountPartitionRouter.java`](solusi/latihan-4/AccountPartitionRouter.java) menggunakan `Math.floorMod(accountNumber.hashCode(), partitionCount)` untuk memetakan nomor rekening secara deterministik ke indeks partisi non-negatif `[0, partitionCount - 1]`.
   - *Kriteria selesai:* Menjalankan `java -ea AccountPartitionRouter.java` di folder `solusi/latihan-4/` mencetak `LULUS AccountPartitionRouter` dan membuktikan nomor rekening `"9010000017"` selalu dipetakan ke indeks partisi yang identik di antara 6 partisi.

## Ringkasan

- Memanggil broker Kafka langsung di dalam handler transaksi berisiko **dual write**; **transactional outbox pattern** (`outbox_event`) menjamin perubahan ledger dan pencatatan event bersifat atomik di dalam satu transaksi database.
- Arsitektur berbasis event di Apache Kafka memakai pola **pub-sub** dengan **eventual consistency**, sehingga beberapa consumer group independen dapat bereaksi terhadap transaksi yang sama tanpa memperlambat request nasabah.
- Menetapkan **`accountNumber` sebagai partition key** memastikan seluruh event milik satu rekening masuk ke partisi yang sama sehingga urutan kejadian (`DEPOSIT`, `WITHDRAWAL`, `REVERSAL`) tetap terjaga.
- Pengiriman outbox dan broker bersifat **at-least-once**; setiap consumer wajib menerapkan **idempotent consumer** (`processed_event` + header `X-Event-Id`) agar pengiriman duplikat tidak mengeksekusi efek samping ganda.
- Pesan yang gagal permanen (poison pill) harus dibatasi retry-nya (misalnya 3 kali) lalu diarahkan ke **Dead Letter Topic (`*.DLT`)** agar tidak menyumbat partisi utama.
- Pengujian berlapis menggabungkan state machine in-memory (`MockMvc`) untuk kecepatan dan `@EmbeddedKafka` untuk memverifikasi integrasi `KafkaTemplate` serta `@KafkaListener` secara nyata.

## Referensi resmi

- [Spring for Apache Kafka Reference Documentation](https://docs.spring.io/spring-kafka/reference/)
- [Apache Kafka Documentation](https://kafka.apache.org/documentation/)
- [Microservices.io: Pattern Transactional Outbox](https://microservices.io/patterns/data/transactional-outbox.html)

## Checkpoint capstone

Terapkan pola messaging dan event-driven dari modul ini ke [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md):

- [ ] Tabel `outbox_event` menyimpan event transaksi dalam transaksi PostgreSQL yang sama dengan posting ledger (`BR-34` fraud velocity dan notifikasi nasabah).
- [ ] Outbox relay menerbitkan event ke topic Kafka `corebanking.transaction.posted.v1` dengan `accountNumber` sebagai partition key dan `X-Event-Id` pada header.
- [ ] Consumer group audit/notifikasi menegakkan deduplikasi lewat tabel `processed_event` (unique `event_id`) sehingga pengiriman at-least-once hanya memicu efek samping satu kali.
- [ ] `DefaultErrorHandler` + `DeadLetterPublishingRecoverer` mengarahkan pesan yang gagal 3 kali berturut-turut ke `corebanking.transaction.posted.v1.DLT`, terverifikasi oleh integration test `@EmbeddedKafka`.

---

← [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) →
