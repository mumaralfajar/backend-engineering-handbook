# Modul 38 — CQRS & Event Sourcing di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 37 — Modular Monolith](../37-modular-monolith/README.md)

Di sistem core banking **Bank Kenari (PT Bank Kenari Nusantara)**, satu tabel rekening yang sama sering dipaksa melayani dua beban kerja yang saling bertolak belakang. Jalur penulisan transaksi (posting debit dan kredit dengan validasi aturan bisnis `BR-04` dan `BR-08`) menuntut skema ternormalisasi, penguncian baris yang ketat, dan latensi rendah agar saldo tidak pernah negatif atau mengalami lost update. Sebaliknya, jalur pembacaan seperti riwayat mutasi `account_statement_view`, ringkasan arus kas harian, dan pencarian transaksi untuk tim customer service membutuhkan struktur data terdenormalisasi yang siap ditampilkan tanpa join berat ke banyak tabel.

Modul ini memandu Anda memisahkan jalur penulisan dan pembacaan menggunakan pola [CQRS](../../../05-lampiran/glosarium.md#cqrs) (*Command Query Responsibility Segregation*) di Spring Boot 4.2.0 dengan Java 25, membangun proyeksi [Read Model](../../../05-lampiran/glosarium.md#read-model) dari [Domain Event](../../../05-lampiran/glosarium.md#domain-event), serta membedakan kapan cukup memakai CQRS ringan dan kapan harus menerapkan [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing) lengkap dengan mekanisme replay dan [Snapshot](../../../05-lampiran/glosarium.md#snapshot).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memisahkan jalur command (operasi tulis yang mengubah state) dan jalur query (operasi baca terhadap read model) secara eksplisit di aplikasi Spring Boot tanpa bergantung pada library mediator berlisensi komersial.
2. Merancang proyektor berbasis domain event yang menyusun `StatementView` (`account_statement_view`) dari mutasi debit dan kredit rekening Bank Kenari dengan `BigDecimal` dan timestamp UTC (`Instant`).
3. Membandingkan arsitektur CQRS tanpa Event Sourcing penuh dengan Event Sourcing murni, serta menjustifikasi keputusan Bank Kenari mempertahankan write model relasional untuk saldo inti.
4. Mengimplementasikan replay stream event secara deterministik dan mengoptimalkan waktu rehidrasi menggunakan snapshot versi tertentu.
5. Mengidentifikasi risiko [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency), proyektor non-idempoten, dan jebakan arsitektur pada proyeksi asinkron, lalu merancang mitigasinya untuk lingkungan production.

## Konsep

### Masalah yang diselesaikan

Pada arsitektur CRUD tradisional (*Create, Read, Update, Delete*), satu model entity JPA atau satu service yang sama melayani permintaan tulis dan permintaan baca sekaligus. Di awal pengembangan, pendekatan ini terasa cepat karena kita hanya memelihara satu struktur tabel dan satu set DTO. Namun, begitu volume transaksi Bank Kenari meningkat hingga ratusan ribu mutasi per hari, konflik kepentingan antara jalur tulis dan jalur baca mulai terlihat jelas:

1. **Kontensi lock pada tabel inti:** Endpoint mutasi rekening perlu mengunci baris rekening (`SELECT ... FOR UPDATE` atau [Optimistic Locking](../../../05-lampiran/glosarium.md#optimistic-locking)) untuk menjaga aturan bisnis `BR-04` (saldo mencukupi) dan `BR-08` (limit harian). Jika query laporan mutasi dan dashboard analitik juga memindai tabel `accounts` dan `journal_entries` yang sama dengan `JOIN` kompleks, pembacaan panjang dapat memicu lock contention atau memperlambat transaksi finansial yang sedang berjalan.
2. **Kebutuhan bentuk data yang berbeda:** Saat teller memposting debit, sistem hanya butuh nomor rekening, nominal, jenis mutasi, dan saldo terakhir untuk verifikasi. Namun, saat nasabah membuka halaman mutasi, aplikasi harus menampilkan daftar kronologis lengkap dengan saldo berjalan (*running balance*), keterangan transaksi, dan waktu kejadian dalam satu kali query tanpa agregasi ulang di runtime.
3. **Skalabilitas asimetris:** Di sistem perbankan ritel, rasio pembacaan (cek saldo, lihat mutasi, filter riwayat) jauh lebih tinggi daripada rasio penulisan (posting transaksi), sering kali mencapai perbandingan 10:1 hingga 50:1. Dengan model tunggal, kita tidak bisa mengoptimalkan indeks atau replika baca secara terpisah tanpa memengaruhi performa insert/update di jalur tulis.

[CQRS](../../../05-lampiran/glosarium.md#cqrs) menyelesaikan ketegangan ini dengan memecah model aplikasi menjadi dua jalur tanggung jawab yang tegas: **Command side** yang bertugas memvalidasi aturan bisnis dan mengubah state, serta **Query side** yang membaca representasi data teroptimasi ([Read Model](../../../05-lampiran/glosarium.md#read-model)).

### Pemisahan jalur Command dan Query (CQRS)

Akar konsep CQRS berasal dari prinsip *Command-Query Separation* (CQS) yang dirumuskan oleh Bertrand Meyer: setiap method seharusnya hanya menjadi *command* yang mengubah state tanpa mengembalikan data domain, atau menjadi *query* yang mengembalikan data tanpa menimbulkan efek samping (*side effect*) pada state. Greg Young kemudian memperluas prinsip level method ini ke level arsitektur menjadi CQRS, di mana model objek, skema penyimpanan, dan jalur eksekusi untuk menulis benar-benar dipisahkan dari model untuk membaca.

```mermaid
flowchart LR
    CLIENT["Client / Teller"] -->|"POST /api/cqrs/mutations"| CTRL["CqrsController"]
    CTRL -->|"PostMutationCommand"| CMD["Command Handler: handleCommand"]
    CMD -->|"Validasi BR-04 & Update Saldo"| WRITE["Write Model: writeBalances"]
    CMD -->|"Publish AccountMutationEvent"| PUB["ApplicationEventPublisher"]
    PUB -->|"EventListener"| PROJ["Projector: projectToReadModel"]
    PROJ -->|"Append StatementView"| READ["Read Model: readStatements"]
    CLIENT -->|"GET /api/cqrs/statements/{no}"| CTRL
    CTRL -->|"queryStatements"| READ
```

Perhatikan alur pada diagram di atas:

- **Command (`PostMutationCommand`):** Menyatakan niat (*intent*) pengguna untuk mengubah sistem, selalu diberi nama dalam bentuk kata kerja imperatif (*PostMutation*, *OpenAccount*, *ReverseTransaction*). Command dapat ditolak bila melanggar invariant bisnis, misalnya nominal nol/negatif atau saldo tidak mencukupi (`BR-04`). Saat berhasil, command handler cukup mengembalikan acknowledgement ringan seperti `eventId` atau ID transaksi (`CommandAck`), bukan seluruh daftar mutasi rekening.
- **Domain Event (`AccountMutationEvent`):** Menyatakan fakta yang sudah terjadi di masa lampau (*MutationPosted*, *AccountDebited*, *AccountCredited*). Karena merupakan fakta historis, domain event bersifat immutable (tidak dapat diubah atau dibatalkan secara diam-diam; koreksi di perbankan dilakukan dengan event baru seperti *ReversalPosted*).
- **Projector (`projectToReadModel`):** Komponen yang mendengarkan domain event lalu menerjemahkannya menjadi baris siap baca di read model (`StatementView`).
- **Query (`queryStatements`):** Operasi read-only yang langsung mengambil data dari read model tanpa melewati logika validasi saldo atau menyentuh write model.

Di ekosistem .NET atau Java, sebagian tim tergoda memasang library mediator pihak ketiga untuk mengirim command dan query melalui satu bus internal. Perlu dicatat bahwa beberapa library mediator dan object mapper populer di ekosistem lain telah beralih ke lisensi komersial untuk penggunaan di atas ambang pendapatan tertentu. Di Spring Boot, kita tidak membutuhkan library mediator eksternal sama sekali: constructor injection Spring dan `record` Java 25 sudah cukup untuk membuat dispatcher atau handler eksplisit yang bertipe statis, mudah dilacak dengan *Find Usages* di IDE, dan bebas biaya lisensi.

### CQRS ringan vs Event Sourcing penuh

Kesalahan konseptual yang paling sering terjadi di lapangan adalah menganggap CQRS dan [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing) sebagai satu paket yang tidak terpisahkan. Keduanya adalah pola yang berbeda dan dapat diterapkan secara independen:

| Aspek | CQRS Ringan (State-Stored Write Model) | Event Sourcing Penuh |
|---|---|---|
| [Source of Truth](../../../05-lampiran/glosarium.md#source-of-truth) | Tabel state terkini (misalnya tabel `accounts` menyimpan saldo terakhir) | Append-only Event Store (urutan event `AccountOpened`, `AccountCredited`, `AccountDebited`) |
| Cara mengetahui saldo saat ini | Baca langsung satu baris di write model | Putar ulang (replay) semua event pada stream rekening, atau baca dari snapshot + event setelahnya |
| Concurrency control | `SELECT ... FOR UPDATE` atau `@Version` pada baris rekening | Optimistic concurrency berbasis nomor versi stream (`expectedVersion`) saat append event |
| Auditabilitas dan time-travel | Membutuhkan tabel audit/mutasi terpisah | Bawaan arsitektur; state pada titik waktu mana pun dapat direkonstruksi persis |
| Kompleksitas migrasi skema | Migrasi kolom SQL standar (Flyway/Liquibase) | Membutuhkan strategi *upcasting* atau versioning event karena event lama tidak boleh di-edit |

Pada **CQRS ringan** (yang dipilih oleh Bank Kenari untuk saldo inti rekening tabungan), write model tetap menyimpan saldo terkini di tabel relasional sebagai sumber kebenaran utama. Saat transaksi terjadi, aplikasi memperbarui saldo tersebut dalam transaksi ACID, lalu menerbitkan domain event untuk memperbarui read model `account_statement_view`. Mengapa Bank Kenari menolak Event Sourcing penuh untuk saldo inti? Ada tiga alasan rekayasa yang pragmatis:

1. **Validasi saldo real-time dan rekonsiliasi EOD:** Pemeriksaan aturan `BR-04` (saldo cukup) dan proses rekonsiliasi tutup hari (*End of Day*) jauh lebih sederhana, cepat, dan mudah diaudit oleh tim akuntansi ketika saldo akhir tersedia langsung sebagai satu angka deterministik di baris rekening dengan constraint database.
2. **Beban replay pada rekening aktif tinggi:** Rekening penampungan atau rekening merchant dengan ratusan ribu transaksi per bulan akan memerlukan manajemen snapshot yang ketat jika setiap validasi debit harus merehidrasi state dari event store.
3. **Kurva kompleksitas evolusi event:** Mengubah struktur payload event yang sudah tersimpan bertahun-tahun menuntut disiplin *event upcaster* agar kode replay versi baru tetap mampu membaca event versi lama.

Sebaliknya, **Event Sourcing penuh** sangat tepat dipakai ketika sejarah perubahan jauh lebih berharga daripada sekadar state akhir—misalnya pada sistem investigasi sengketa transaksi (*dispute resolution*), log kepatuhan yang tidak boleh diubah (*immutable compliance ledger*), atau fitur simulasi ulang perhitungan bunga historis.

### Proyeksi Read Model dan Eventual Consistency

Setelah command berhasil mengubah write model dan menerbitkan `AccountMutationEvent`, projector bertugas memperbarui read model. Cara projector menerima event menentukan karakteristik konsistensi sistem:

- **Proyeksi sinkron (in-process):** Menggunakan `@EventListener` di dalam proses dan transaksi yang sama. Keuntungannya, begitu request `POST /api/cqrs/mutations` selesai, data di `GET /api/cqrs/statements/{accountNumber}` langsung mutakhir (*strong consistency*). Kelemahannya, jika proses proyeksi lambat atau gagal (misalnya tabel read model sedang terkunci), transaksi penulisan utama ikut terhambat atau ikut rollback.
- **Proyeksi asinkron (eventual consistency):** Write model hanya menyimpan state dan menulis event ke tabel **Outbox** dalam satu transaksi database lokal ([Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern)). Selanjutnya, worker terpisah atau tool [CDC](../../../05-lampiran/glosarium.md#cdc) seperti Debezium mengalirkan event tersebut ke Apache Kafka, lalu consumer di sisi query memperbarui read model (bisa ke PostgreSQL terpisah, Elasticsearch, atau Redis).

Model asinkron memberikan ketahanan (*resilience*) dan isolasi performa yang jauh lebih baik: lonjakan traffic query atau rebuild read model tidak akan pernah mengganggu proses posting debit/kredit nasabah. Namun, konsekuensi langsungnya adalah [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency): ada jeda beberapa milidetik hingga detik antara selesainya command dan munculnya baris baru di read model.

Untuk menangani jeda ini secara profesional di production, tim backend dan frontend biasanya menggabungkan tiga teknik:

1. Mengembalikan versi atau `eventId` hasil command (`CommandAck`) ke client sehingga UI dapat menampilkan indikator sinkronisasi atau melakukan *optimistic UI update* sementara.
2. Menyediakan mekanisme *read-your-own-writes* untuk request kritis (misalnya menyertakan header versi minimum yang diharapkan atau mengarahkan pembacaan sesaat ke sumber primer jika proyeksi tertinggal).
3. Memastikan projector bersifat [idempotent](../../../05-lampiran/glosarium.md#idempotent-consumer): karena message broker menjamin pengiriman *at-least-once*, event dengan `eventId` yang sama dapat terkirim dua kali saat terjadi retry jaringan. Projector wajib mengecek apakah `eventId` tersebut sudah pernah diproses sebelum menambahkan baris mutasi baru.

### Event Store, Replay, dan Optimasi Snapshot

Ketika Anda menerapkan Event Sourcing (seperti yang disimulasikan pada Latihan 3 dan Latihan 4), sebuah [Aggregate](../../../05-lampiran/glosarium.md#aggregate) rekening tidak lagi memiliki kolom `balance` yang di-update. Sebagai gantinya, Event Store menyimpan deretan event terurut berdasarkan nomor versi stream (`version = 1, 2, 3, ...`) untuk setiap `aggregateId` (nomor rekening).

Untuk memvalidasi command baru—misalnya penarikan sebesar Rp400.000—sistem melakukan **rehidrasi**:

1. Membaca seluruh event milik rekening tersebut dari Event Store secara berurutan.
2. Memulai dari state awal (`BigDecimal.ZERO`) lalu menerapkan setiap event satu per satu (`Opened` menetapkan saldo awal, `Credited` menambah saldo, `Debited` mengurangi saldo).
3. Menjalankan aturan bisnis pada state hasil rehidrasi. Jika valid, event baru di-append dengan syarat `expectedVersion` masih sama dengan versi terakhir yang dibaca. Jika ada transaksi lain yang lebih dulu meng-append event di versi tersebut, Event Store menolak penulisan dengan `OptimisticLockingFailureException`.

Masalah muncul ketika sebuah rekening sudah berumur 5 tahun dan mengumpulkan 50.000 event. Memutar ulang 50.000 event dari versi 1 hanya untuk memproses satu tarikan ATM tentu tidak efisien. Solusinya adalah **Snapshot**:

```mermaid
flowchart LR
    S["Snapshot (version = 2, balance = 2.500.000)"] --> R["Rehydrator"]
    E1["Event v1 (diabaikan)"] -.-> R
    E2["Event v2 (diabaikan)"] -.-> R
    E3["Event v3 (delta = -400.000)"] --> R
    R --> OUT["Saldo Terkini: 2.100.000"]
```

Snapshot adalah salinan state aggregate yang disimpan secara berkala (misalnya setiap kelipatan 100 atau 1.000 event) lengkap dengan nomor versi terakhir yang tercakup di dalamnya. Saat rehidrasi, sistem cukup memuat snapshot terbaru (misalnya `version = 2`, saldo `2.500.000`), lalu hanya memutar ulang event dengan `version > snapshot.version()` (misalnya `version = 3`). Snapshot hanyalah optimasi performa, bukan pengganti Event Store; apabila snapshot rusak atau dihapus, state tetap bisa dibangun ulang 100% akurat dari stream event aslinya.

### Simulasi in-memory di lab vs arsitektur terdistribusi production

Penting untuk membedakan secara tegas batas antara laboratorium offline di folder `./kode/` serta `./solusi/` dengan infrastruktur distributed production yang sesungguhnya:

| Komponen | Implementasi Lab (`./kode/` & `./solusi/`) | Arsitektur Production Bank Kenari |
|---|---|---|
| Penyimpanan Write Model | `ConcurrentHashMap<String, BigDecimal>` di memori JVM | PostgreSQL dengan tabel relasional ACID, constraint check, dan `SELECT ... FOR UPDATE` / `@Version` |
| Penyimpanan Read Model | `ConcurrentHashMap<String, List<StatementView>>` dengan `CopyOnWriteArrayList` | Tabel terdenormalisasi `account_statement_view` di PostgreSQL terindeks atau read-replica terpisah |
| Transport Event | Spring `ApplicationEventPublisher` sinkron di dalam satu proses | Outbox table + Debezium CDC + Apache Kafka antar-service terisolasi jaringan |
| Event Store & Snapshot | `List<AccountEvent>` / `List<StoredEvent>` statis dalam program Java | Event Store persisten (PostgreSQL append-only table dengan unique `(stream_id, version)` atau KurrentDB/EventStoreDB) |
| Konsistensi | Langsung konsisten dalam memori tunggal (tidak bertahan saat restart) | Tahan restart, mendukung replay lintas node, dan menghadapi eventual consistency lintas jaringan |

Simulasi in-memory di modul ini sengaja dirancang agar Anda dapat menguji logika CQRS, proyeksi, dan snapshot replay tanpa harus menyalakan broker Kafka atau container database terlebih dahulu. Namun, jangan pernah membawa `ConcurrentHashMap` atau `CopyOnWriteArrayList` sebagai penyimpanan utama ke lingkungan production karena seluruh state akan hilang saat container di-restart dan tidak dapat di-scale ke lebih dari satu instance pod.

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek Spring Boot `bank-cqrs` di folder `kode/bank-cqrs/` langkah demi langkah, memahami peran setiap file, lalu menjalankan suite pengujiannya bersama keempat latihan mandiri di `solusi/`.

### Langkah 1 · Memeriksa konfigurasi build dan dependency (`pom.xml`)

Proyek `bank-cqrs` menggunakan Spring Boot 4.2.0 dan Java 25 LTS. Perhatikan bahwa proyek ini hanya mengimpor starter web dan validasi standar tanpa dependency mediator atau event-sourcing framework komersial.

```xml
// File: kode/bank-cqrs/pom.xml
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
    <artifactId>bank-cqrs</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-cqrs</name>
    // ...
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
    // ...
</project>
```

Penggunaan `spring-boot-starter-webmvc-test` merupakan konvensi modul testing web di Spring Boot 4.2.0 yang menyediakan dukungan `MockMvc` dan `@AutoConfigureMockMvc` secara terisolasi.

### Langkah 2 · Memahami entrypoint aplikasi (`BankCqrsApplication.java`)

Kelas utama Spring Boot berada di package `com.example.belajar.cqrs` dan mengaktifkan auto-configuration serta component scanning untuk bean `StatementCqrsService` dan `CqrsController`.

```java
// File: kode/bank-cqrs/src/main/java/com/example/belajar/cqrs/BankCqrsApplication.java
package com.example.belajar.cqrs;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankCqrsApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankCqrsApplication.class, args);
    }
}
```

### Langkah 3 · Memisahkan Write Model, Event Publisher, dan Read Model (`StatementCqrsService.java`)

Di dalam `StatementCqrsService`, kita memisahkan struktur penyimpanan untuk tulis (`writeBalances`) dan baca (`readStatements`). Rekening seed `"9010000017"` diinisialisasi dengan saldo awal Rp10.000.000 (`new BigDecimal("10000000")`) dan daftar statement kosong. Semua kontrak data memakai Java `record` yang immutable.

```java
// File: kode/bank-cqrs/src/main/java/com/example/belajar/cqrs/StatementCqrsService.java
package com.example.belajar.cqrs;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

@Service
public class StatementCqrsService {
    private final Map<String, BigDecimal> writeBalances = new ConcurrentHashMap<>();
    private final Map<String, List<StatementView>> readStatements = new ConcurrentHashMap<>();
    private final ApplicationEventPublisher eventPublisher;

    public StatementCqrsService(ApplicationEventPublisher eventPublisher) {
        this.eventPublisher = eventPublisher;
        writeBalances.put("9010000017", new BigDecimal("10000000"));
        readStatements.put("9010000017", new CopyOnWriteArrayList<>());
    }

    public enum MutationType {
        DEBIT,
        CREDIT
    }

    public record PostMutationCommand(String accountNumber, MutationType type, BigDecimal amount, String note) {
    }

    public record AccountMutationEvent(
            String eventId,
            String accountNumber,
            MutationType type,
            BigDecimal amount,
            BigDecimal balanceAfter,
            String note,
            Instant occurredAt
    ) {
    }

    public record StatementView(
            String eventId,
            MutationType type,
            BigDecimal amount,
            BigDecimal balanceAfter,
            String note,
            Instant occurredAt
    ) {
    }
```

Selanjutnya, perhatikan bagaimana jalur command (`handleCommand`), projector (`projectToReadModel`), dan jalur query (`queryStatements`) bekerja secara terpisah:

```java
// File: kode/bank-cqrs/src/main/java/com/example/belajar/cqrs/StatementCqrsService.java
    public String handleCommand(PostMutationCommand cmd) {
        if (cmd.amount() == null || cmd.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal mutasi harus positif");
        }
        BigDecimal current = writeBalances.get(cmd.accountNumber());
        if (current == null) {
            throw new IllegalArgumentException("Rekening tidak ditemukan: " + cmd.accountNumber());
        }
        BigDecimal updated = cmd.type() == MutationType.DEBIT
                ? debit(current, cmd.amount())
                : current.add(cmd.amount());
        writeBalances.put(cmd.accountNumber(), updated);

        String eventId = UUID.randomUUID().toString();
        eventPublisher.publishEvent(new AccountMutationEvent(
                eventId, cmd.accountNumber(), cmd.type(), cmd.amount(), updated, cmd.note(), Instant.now()
        ));
        return eventId;
    }

    private BigDecimal debit(BigDecimal current, BigDecimal amount) {
        if (current.compareTo(amount) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
        }
        return current.subtract(amount);
    }

    @EventListener
    public void projectToReadModel(AccountMutationEvent event) {
        readStatements
                .computeIfAbsent(event.accountNumber(), k -> new CopyOnWriteArrayList<>())
                .add(new StatementView(
                        event.eventId(),
                        event.type(),
                        event.amount(),
                        event.balanceAfter(),
                        event.note(),
                        event.occurredAt()
                ));
    }

    public List<StatementView> queryStatements(String accountNumber) {
        return List.copyOf(readStatements.getOrDefault(accountNumber, List.of()));
    }
}
```

Ada tiga detail penting pada implementasi di atas:
1. Validasi aturan bisnis `BR-04` (`current.compareTo(amount) < 0`) hanya terjadi di jalur command sebelum state berubah dan sebelum event diterbitkan. Event tidak pernah merepresentasikan transaksi yang gagal.
2. `handleCommand` tidak pernah menyentuh `readStatements` secara langsung. Ia hanya memperbarui `writeBalances` lalu mempublikasikan `AccountMutationEvent` melalui `ApplicationEventPublisher`.
3. `queryStatements` mengembalikan salinan immutable (`List.copyOf(...)`) dari `readStatements` tanpa menyentuh `writeBalances`.

### Langkah 4 · Mengekspos endpoint Command dan Query (`CqrsController.java`)

Di layer HTTP, pemisahan terlihat pada kontrak endpoint: endpoint `POST /api/cqrs/mutations` menerima `PostMutationCommand` dan hanya mengembalikan `CommandAck(eventId)`, sedangkan endpoint `GET /api/cqrs/statements/{accountNumber}` mengembalikan proyeksi `List<StatementView>`.

```java
// File: kode/bank-cqrs/src/main/java/com/example/belajar/cqrs/CqrsController.java
package com.example.belajar.cqrs;

import com.example.belajar.cqrs.StatementCqrsService.PostMutationCommand;
import com.example.belajar.cqrs.StatementCqrsService.StatementView;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cqrs")
public class CqrsController {
    private final StatementCqrsService cqrsService;

    public CqrsController(StatementCqrsService cqrsService) {
        this.cqrsService = cqrsService;
    }

    public record CommandAck(String eventId) {
    }

    @PostMapping("/mutations")
    public CommandAck postMutation(@RequestBody PostMutationCommand command) {
        return new CommandAck(cqrsService.handleCommand(command));
    }

    @GetMapping("/statements/{accountNumber}")
    public List<StatementView> getStatements(@PathVariable String accountNumber) {
        return cqrsService.queryStatements(accountNumber);
    }
}
```

### Langkah 5 · Memverifikasi alur Command-Event-Projection melalui Integration Test (`BankCqrsApplicationTests.java`)

Test integrasi menggunakan `MockMvc` untuk mengirim dua command berurutan—debit Rp1.250.000 (`Tarik ATM`) lalu kredit Rp500.000 (`Setor Tunai`)—dan memverifikasi bahwa read model `GET /api/cqrs/statements/9010000017` merekam dua baris mutasi dengan `balanceAfter` berturut-turut `8750000` dan `9250000`.

```java
// File: kode/bank-cqrs/src/test/java/com/example/belajar/cqrs/BankCqrsApplicationTests.java
package com.example.belajar.cqrs;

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
class BankCqrsApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void commandMutasiMemproyeksikanReadModelStatement() throws Exception {
        mockMvc.perform(post("/api/cqrs/mutations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\",\"type\":\"DEBIT\",\"amount\":1250000,\"note\":\"Tarik ATM\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eventId").isNotEmpty());

        mockMvc.perform(post("/api/cqrs/mutations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\",\"type\":\"CREDIT\",\"amount\":500000,\"note\":\"Setor Tunai\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/cqrs/statements/9010000017"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].balanceAfter").value(8750000))
                .andExpect(jsonPath("$[1].balanceAfter").value(9250000));
    }
}
```

### Menjalankan dan menguji

Pastikan Anda berada di direktori modul `02-spring-boot/bagian-4-arsitektur/38-cqrs-dan-event-sourcing/` dan Java 25 sudah terkonfigurasi di `JAVA_HOME`. Jalankan skrip pengujian PowerShell untuk project `bank-cqrs`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan langsung melalui Maven Wrapper dari dalam folder `kode\bank-cqrs`:

```powershell
cd .\kode\bank-cqrs
.\mvnw.cmd test
```

Hasil yang diharapkan:

```text
 :: Spring Boot ::                (v4.2.0)
...
INFO ... Started BankCqrsApplicationTests in 4.419 seconds
LULUS bank-cqrs
```

Untuk menjalankan masing-masing file solusi latihan mandiri dengan Java 25 single-file launcher (dengan flag `-ea` agar statement `assert` aktif), gunakan perintah berikut:

```powershell
$java = Join-Path $env:JAVA_HOME "bin\java.exe"
& $java -ea .\solusi\latihan-1\StatementReadProjector.java
& $java -ea .\solusi\latihan-2\CommandQuerySeparator.java
& $java -ea .\solusi\latihan-3\EventStoreBalanceReplay.java
& $java -ea .\solusi\latihan-4\BalanceSnapshotRehydrator.java
```

Hasil yang diharapkan:

```text
LULUS: StatementReadProjector
LULUS: CommandQuerySeparator
LULUS: EventStoreBalanceReplay
LULUS: BalanceSnapshotRehydrator
```

## Konvensi & best practice production

Saat membawa pola CQRS dan Event Sourcing dari lingkungan lab ke sistem production seperti core banking, terapkan konvensi berikut secara konsisten:

1. **Bedakan command dan event dari penamaannya:** Command selalu berbentuk kata kerja imperatif (`PostMutationCommand`, `ApproveTransferCommand`) karena masih bisa ditolak oleh validasi bisnis. Event selalu berbentuk lampau (`AccountMutationEvent`, `TransferPostedEvent`) karena merepresentasikan fakta historis yang sudah sah terjadi.
2. **Gunakan [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern) untuk proyeksi asinkron:** Jangan pernah menulis ke database write model lalu memanggil `kafkaTemplate.send(...)` secara terpisah tanpa outbox. Jika database berhasil di-commit tetapi pengiriman ke broker gagal (atau aplikasi crash di antara keduanya), read model akan tertinggal permanen dari write model. Simpan event ke tabel `outbox_events` dalam transaksi database yang sama, lalu biarkan Debezium CDC atau polling worker meneruskannya ke broker.
3. **Pastikan setiap projector bersifat idempoten:** Message broker di production hampir selalu memberikan jaminan *at-least-once delivery*. Simpan `event_id` yang sudah diproses pada tabel tracking `processed_events` atau manfaatkan `UNIQUE (event_id)` di tabel read model `account_statement_view` (dengan `INSERT ... ON CONFLICT DO NOTHING` di PostgreSQL) sehingga event duplikat tidak pernah menggandakan baris mutasi.
4. **Lindungi write model dari race condition:** Di `StatementCqrsService` versi lab, `writeBalances.get(...)` yang diikuti `writeBalances.put(...)` pada `ConcurrentHashMap` tidak atomik jika ada dua thread memposting debit bersamaan ke rekening yang sama. Di production, gunakan transaksi PostgreSQL dengan `SELECT ... FOR UPDATE` atau `@Version` ([Optimistic Locking](../../../05-lampiran/glosarium.md#optimistic-locking)) agar dua mutasi paralel tidak menghasilkan lost update.
5. **Presisi uang dan zona waktu:** Seluruh nominal mutasi dan saldo wajib menggunakan `BigDecimal` dengan pembulatan eksplisit saat diperlukan, bukan `double` atau `float`. Seluruh timestamp event (`occurredAt`) wajib disimpan dalam UTC (`Instant`) dan hanya dikonversi ke zona waktu Indonesia (`Asia/Jakarta`, `Asia/Makassar`, atau `Asia/Jayapura`) di layer presentasi.
6. **Pertahankan kontrak explicit handler tanpa dependency komersial:** Di Spring Boot, pemisahan handler cukup dilakukan dengan class/interface service atau komponen Spring standar yang di-inject lewat constructor. Hindari ketergantungan pada library mediator berlisensi komersial yang tidak menambah nilai tipe statis.

> [!IMPORTANT]
> **Di production:** Untuk core banking saldo real-time, Bank Kenari memilih **CQRS tanpa Event Sourcing penuh pada saldo** (tercatat di ADR Capstone) karena pengecekan saldo `SELECT ... FOR UPDATE` atau optimistic locking langsung pada baris saldo jauh lebih sederhana untuk rekonsiliasi harian dibandingkan replay jutaan event.

## Kesalahan umum (anti-pattern)

### 1. Command mengembalikan data lengkap Read Model atau Query mengubah state

```java
// Contoh salah: command side melakukan query berat & query side mengubah state
public List<StatementView> handleCommand(PostMutationCommand cmd) {
    // ... update saldo & publish event ...
    return queryStatements(cmd.accountNumber()); // mencampur tanggung jawab command & query
}

public List<StatementView> getStatements(String accountNumber) {
    auditService.recordLastViewed(accountNumber); // efek samping penulisan di jalur query
    return cqrsService.queryStatements(accountNumber);
}
```

Akibatnya: Pada proyeksi asinkron, mengembalikan `queryStatements(...)` tepat setelah command berisiko mengembalikan data lama (*stale read*) sebelum projector selesai berjalan, sehingga client bingung. Sementara itu, menyisipkan operasi tulis di jalur query menghancurkan sifat idempoten dan read-only dari endpoint `GET`, membuatnya tidak aman di-cache atau diarahkan ke database read-replica.

```java
// File: kode/bank-cqrs/src/main/java/com/example/belajar/cqrs/CqrsController.java
    public record CommandAck(String eventId) {
    }

    @PostMapping("/mutations")
    public CommandAck postMutation(@RequestBody PostMutationCommand command) {
        return new CommandAck(cqrsService.handleCommand(command));
    }

    @GetMapping("/statements/{accountNumber}")
    public List<StatementView> getStatements(@PathVariable String accountNumber) {
        return cqrsService.queryStatements(accountNumber);
    }
```

### 2. Memaksakan Event Sourcing penuh untuk seluruh aplikasi CRUD

```java
// Contoh salah: seluruh master data sederhana (parameter cabang, profil user) dipaksa memakai Event Store
public record BranchAddressUpdatedEvent(String branchId, String newAddress, long version) {}
public record BranchPhoneUpdatedEvent(String branchId, String newPhone, long version) {}
// Setiap kali membaca profil cabang, sistem harus replay puluhan event perubahan alamat
```

Akibatnya: Kompleksitas sistem meledak tanpa manfaat bisnis yang sepadan. Tim harus menulis event upcaster untuk setiap perubahan skema kecil, query pencarian lintas entitas menjadi sulit tanpa read model tambahan, dan waktu onboarding developer baru meningkat drastis.

```java
// Contoh benar: gunakan Event Sourcing hanya pada aggregate yang butuh audit historis/temporal penuh,
// dan pertahankan CQRS ringan atau CRUD standar untuk master data referensi.
```

### 3. Projector tidak idempoten saat menerima event duplikat

```java
// Contoh salah: langsung append ke read model tanpa mengecek eventId
@EventListener
public void projectToReadModel(AccountMutationEvent event) {
    // Jika broker mengirim ulang event yang sama akibat retry timeout,
    // baris mutasi akan tercatat dua kali di account_statement_view!
    statementRepository.insertRow(event.accountNumber(), event.amount(), event.balanceAfter());
}
```

Akibatnya: Nasabah melihat mutasi debit atau kredit ganda di halaman mutasi rekening (`account_statement_view`), meskipun saldo sebenarnya di write model hanya terpotong satu kali. Di perbankan, ketidaksinkronan antara laporan mutasi dan saldo inti langsung memicu tiket komplain nasabah dan temuan audit.

```java
// Contoh benar (pseudo-code production dengan deduplikasi eventId):
@Transactional
public void projectToReadModel(AccountMutationEvent event) {
    if (processedEventRepository.existsById(event.eventId())) {
        return; // Abaikan duplicate delivery dengan aman
    }
    statementRepository.insertRow(event);
    processedEventRepository.save(new ProcessedEvent(event.eventId(), Instant.now()));
}
```

### 4. Mengabaikan race condition pada Write Model saat mutasi konkuren

```java
// Contoh salah: pola check-then-act tidak atomik di memori maupun database tanpa lock
BigDecimal current = writeBalances.get(cmd.accountNumber());
BigDecimal updated = debit(current, cmd.amount());
writeBalances.put(cmd.accountNumber(), updated); // Thread B bisa menimpa hasil Thread A
```

Akibatnya: Dua request tarik tunai sebesar Rp6.000.000 yang masuk bersamaan pada rekening bersaldo Rp10.000.000 bisa sama-sama membaca saldo `10.000.000`, keduanya lolos validasi `BR-04`, dan saldo akhir tercatat `4.000.000` (kehilangan satu potongan Rp6.000.000 atau terjadi *lost update*). Di production, mutasi harus dijalankan di dalam transaksi database dengan `SELECT ... FOR UPDATE` atau `writeBalances.compute(...)` yang atomik jika berada di memori tunggal.

> [!WARNING]
> **Jebakan:** Jika proyeksi read model dijalankan asinkron, aplikasi menghadapi [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency): sesaat setelah transfer berhasil, halaman mutasi mungkin belum menampilkan baris terbaru selama beberapa milidetik. Pastikan UI atau client menangani jeda sinkronisasi tersebut dengan tepat, dan jangan menganggap error sementara pada projector sebagai kegagalan transaksi finansial yang sudah ter-commit.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)**, pemisahan jalur tulis dan baca menjadi fondasi arsitektur saat volume transaksi channel mobile banking, ATM, dan teller mulai bersaing di database yang sama. Pada jam sibuk gajian (tanggal 25 hingga akhir bulan), ribuan nasabah mengecek mutasi rekening secara bersamaan tepat setelah notifikasi gaji masuk.

Dengan menerapkan CQRS pada modul `transaction` dan `account`:

1. **Jalur Write (`transaction`):** Tetap fokus menjaga integritas jurnal *double-entry* dan validasi `BR-04` (saldo cukup) serta `BR-08` (limit harian) pada tabel relasional yang ramping. Setiap posting transaksi yang sah menyimpan saldo terbaru secara atomik dan menuliskan event `TransactionPosted` ke tabel outbox dalam transaksi database yang sama.
2. **Jalur Read (`account_statement_view`):** Diperbarui dari aliran event `TransactionPosted` (melalui outbox dan Debezium CDC di lingkungan terdistribusi). Tabel read model ini sudah menyimpan kolom terdenormalisasi seperti `running_balance`, `channel`, dan `description` sehingga endpoint `GET /api/v1/accounts/{accountNumber}/statements` cukup melakukan satu query indeks sederhana tanpa `JOIN` ke tabel jurnal atau nasabah.
3. **Rebuild Read Model:** Ketika tim produk Bank Kenari menambahkan kolom baru pada tampilan e-statement (misalnya kategori transaksi otomatis), tim engineering tidak perlu memodifikasi tabel inti `accounts`. Mereka cukup membuat skema read model baru lalu memutar ulang event historis untuk mengisi proyeksi baru tersebut tanpa downtime pada layanan posting transaksi.

## Latihan

Kerjakan empat latihan berjenjang berikut secara mandiri menggunakan Java 25, lalu bandingkan pendekatan Anda dengan solusi di folder `solusi/`. Setiap file solusi dapat dijalankan langsung dengan `java -ea <NamaFile>.java`.

1. **[Dasar]** **Proyektor Read Model Mutasi** ([solusi/latihan-1](solusi/latihan-1/README.md))
   Bangun proyektor `StatementReadProjector` yang menerima daftar domain event `Credited` dan `Debited` (menggunakan `sealed interface` Java) lalu menyusun daftar baris mutasi (`StatementRow`) lengkap dengan *running balance* dimulai dari saldo awal tertentu.
   - *Kriteria selesai:* Menjalankan `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-1\StatementReadProjector.java` mencetak `LULUS: StatementReadProjector` tanpa `AssertionError` dan saldo berjalan pada baris kedua bernilai `1300000`.

2. **[Menengah]** **Pemisahan Command & Query Handler** ([solusi/latihan-2](solusi/latihan-2/README.md))
   Pisahkan handler `DepositCommand` (yang memperbarui write store lalu menyinkronkan read store tanpa mengembalikan data domain) dari `BalanceQuery` (yang membaca saldo secara read-only dari read store) pada `CommandQuerySeparator`.
   - *Kriteria selesai:* Menjalankan `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-2\CommandQuerySeparator.java` mencetak `LULUS: CommandQuerySeparator` dan query mengembalikan saldo `2500000` setelah setoran `500000`.

3. **[Menengah]** **Event Store Replay Saldo** ([solusi/latihan-3](solusi/latihan-3/README.md))
   Simulasikan Event Sourcing sederhana pada `EventStoreBalanceReplay` dengan daftar `AccountEvent` (`Opened`, `Credited`, `Debited`) dan hitung saldo akhir secara deterministik lewat fungsi `replay` yang memutar seluruh stream dari awal.
   - *Kriteria selesai:* Menjalankan `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-3\EventStoreBalanceReplay.java` mencetak `LULUS: EventStoreBalanceReplay` dengan saldo akhir `1500000`.

4. **[Tantangan]** **Rehidrasi dengan Snapshot** ([solusi/latihan-4](solusi/latihan-4/README.md))
   Optimalkan proses replay Event Store pada `BalanceSnapshotRehydrator` dengan memulai perhitungan dari `Snapshot(version = 2, balance = 2500000)` sehingga hanya event dengan `version > snapshot.version()` yang diputar ulang.
   - *Kriteria selesai:* Menjalankan `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-4\BalanceSnapshotRehydrator.java` mencetak `LULUS: BalanceSnapshotRehydrator`, `replayedCount` bernilai tepat `1`, dan hasil rehidrasi bernilai `2100000`.

## Ringkasan

- **CQRS memisahkan model tulis dan model baca:** Jalur command bertugas memvalidasi aturan bisnis (`BR-04`, `BR-08`) dan mengubah state, sedangkan jalur query membaca read model terdenormalisasi (`StatementView`) tanpa efek samping.
- **CQRS dan Event Sourcing adalah dua pola berbeda:** Anda dapat menerapkan CQRS tanpa Event Sourcing penuh. Bank Kenari memilih write model relasional untuk saldo inti agar validasi concurrency dan rekonsiliasi EOD tetap sederhana.
- **Proyeksi asinkron menghadirkan Eventual Consistency:** Pemisahan transaksi lewat Outbox Pattern + CDC menjaga ketahanan jalur tulis, namun menuntut projector yang idempoten (`eventId` deduplication) serta penanganan jeda sinkronisasi di sisi client.
- **Snapshot membatasi biaya replay Event Sourcing:** Dengan menyimpan state berkala pada versi tertentu, proses rehidrasi hanya perlu memutar ulang event setelah versi snapshot tersebut.
- **Lab in-memory vs production:** Implementasi `ConcurrentHashMap` dan `ApplicationEventPublisher` di `./kode/` cocok untuk memahami mekanika pola secara cepat, sementara production wajib memakai database ACID, outbox, dan broker persisten.

## Referensi resmi

- [Spring Framework Documentation — Standard and Custom Events (`ApplicationEventPublisher` & `@EventListener`)](https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html#context-functionality-events)
- [Spring Boot Reference Documentation](https://docs.spring.io/spring-boot/index.html)
- [Java Language Specification — Records and Sealed Classes (Java 25)](https://docs.oracle.com/en/java/javase/25/language/records.html)
- [Martin Fowler — CQRS (Command Query Responsibility Segregation)](https://martinfowler.com/bliki/CQRS.html)
- [Martin Fowler — Event Sourcing](https://martinfowler.com/eaaDev/EventSourcing.html)
- [PostgreSQL Documentation — Concurrency Control & Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html)

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone Core Banking](../../capstone-core-banking/README.md) pada milestone **M3**:

- [ ] Pisahkan endpoint dan service command posting transaksi dari endpoint query riwayat mutasi rekening (`account_statement_view`) pada modul `transaction` / `account`.
- [ ] Pastikan read model `account_statement_view` diperbarui melalui domain event (atau mekanisme outbox/projector yang idempoten berdasarkan `eventId`) tanpa memblokir jalur posting inti.
- [ ] Dokumentasikan keputusan arsitektur (ADR) di capstone yang menjelaskan mengapa saldo inti Bank Kenari tetap memakai write model relasional (CQRS ringan) alih-alih Event Sourcing penuh.
- [ ] Verifikasi seluruh test suite modul `bank-cqrs` (`.\kode\uji.ps1`) dan keempat latihan di `.\solusi\latihan-1..4\` lulus tanpa error.

---

← [37 · Modular monolith](../37-modular-monolith/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [39 · Microservices](../39-microservices/README.md) →
