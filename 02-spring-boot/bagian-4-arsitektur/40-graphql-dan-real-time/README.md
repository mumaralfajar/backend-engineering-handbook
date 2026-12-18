# Modul 40 — GraphQL & Real-time di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian IV:** Arsitektur · **Level:** Menengah-Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 39 · Microservices](../39-microservices/README.md)

Pada sistem perbankan modern, tidak semua kebutuhan pertukaran data cocok dilayani oleh endpoint REST permintaan-balasan biasa. Di **Bank Kenari (PT Bank Kenari Nusantara)**, tim audit internal membutuhkan fleksibilitas untuk menelusuri relasi rekening, profil nasabah (CIF), dan riwayat jurnal dalam satu kueri tanpa mengunduh kolom yang tidak relevan, sementara dashboard supervisor cabang membutuhkan pembaruan antrean persetujuan (*maker-checker*) secara instan begitu teller mengajukan transaksi di atas batas limit. Modul ini membahas kapan Anda perlu memilih [GraphQL](../../../05-lampiran/glosarium.md#graphql), [Server-Sent Events (SSE)](../../../05-lampiran/glosarium.md#sse), atau [WebSocket](../../../05-lampiran/glosarium.md#websocket) STOMP, lalu membedah implementasi nyata bebas [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1) dan mekanisme *real-time streaming* yang aman di Spring Boot.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memilih protokol komunikasi yang tepat antara REST, [GraphQL](../../../05-lampiran/glosarium.md#graphql), [SSE](../../../05-lampiran/glosarium.md#sse), dan [WebSocket](../../../05-lampiran/glosarium.md#websocket) STOMP berdasarkan arah aliran data, kebutuhan skema, dan karakteristik jaringan.
2. Mencegah masalah [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1) pada resolver GraphQL dengan menerapkan pola [DataLoader](../../../05-lampiran/glosarium.md#dataloader) (`@BatchMapping` di Spring for GraphQL) serta memverifikasi jumlah kueri database aktual.
3. Merancang [cursor pagination](../../../05-lampiran/glosarium.md#cursor-pagination) berbasis token Base64 yang stabil untuk menelusuri mutasi jurnal yang terus bertambah tanpa pergeseran baris akibat `OFFSET`.
4. Mengelola siklus hidup koneksi `SseEmitter` di Spring MVC — termasuk pengaturan timeout, pembersihan callback (`onCompletion`, `onTimeout`, `onError`), dan penanganan kegagalan kirim — agar tidak terjadi kebocoran memori dan thread.
5. Menerapkan kontrol akses berbasis role (`AUDITOR`, `SUPERVISOR`) dan pembatasan topik cabang (`/topic/approvals/{branch}`) untuk mencegah kebocoran data lintas cabang pada kanal real-time.

---

## Konsep

### Masalah yang diselesaikan

Ketika core banking Bank Kenari berevolusi dari layanan tunggal menjadi arsitektur modular dan terdistribusi, muncul dua masalah klasik yang tidak efisien jika dipaksa menggunakan endpoint REST tradisional.

Masalah pertama terjadi pada modul audit dan pelaporan internal. Seorang auditor yang memeriksa sepuluh rekening bermasalah sering kali hanya memerlukan nomor rekening, saldo akhir, nama lengkap nasabah dari konteks Customer, dan lima mutasi jurnal terakhir. Jika ia memanggil endpoint REST standar, dua hal buruk terjadi secara bersamaan: **over-fetching** (server mengirimkan puluhan field KYC, metadata cabang, dan flag internal yang sebenarnya tidak dibutuhkan layar audit) dan **under-fetching** (auditor harus melakukan satu panggilan HTTP untuk daftar rekening, sepuluh panggilan lagi untuk mengambil profil nasabah masing-masing rekening, dan sepuluh panggilan tambahan untuk mutasi jurnal). Di sisi server, struktur relasi bersarang yang naif mudah memicu ledakan kueri database berulang (N+1 query).

Masalah kedua terjadi pada dashboard supervisor cabang untuk alur persetujuan transaksi (*maker-checker*). Jika dashboard supervisor melakukan *short polling* setiap dua detik ke endpoint `GET /api/v1/approvals/pending`, maka seratus supervisor yang membuka layar mereka selama delapan jam kerja akan menghasilkan puluhan ribu request HTTP kosong per jam meskipun tidak ada pengajuan baru. Sebaliknya, jika interval polling diperpanjang menjadi tiga puluh detik demi menghemat beban server, nasabah di loket teller harus menunggu terlalu lama hanya untuk mendapatkan persetujuan supervisor.

Untuk memecahkan kedua masalah ini secara tepat sasaran, kita memisahkan kebutuhan *eksplorasi data fleksibel* (diselesaikan dengan GraphQL + DataLoader + cursor pagination) dari kebutuhan *dorongan event berlatensi rendah* (diselesaikan dengan SSE atau WebSocket STOMP).

> [!NOTE]
> **Batasan simulasi lab:** Project contoh di `./kode/bank-realtime` merupakan simulasi offline (*in-memory simulation lab*) menggunakan `spring-boot-starter-webmvc` dengan penyimpanan data `Map` dan `List` di memori serta header `X-Role` untuk mensimulasikan autentikasi. Pendekatan ini sengaja dipilih agar Anda dapat fokus menguji logika batching, cursor pagination, lifecycle `SseEmitter`, dan isolasi topik tanpa harus menyalakan PostgreSQL, Keycloak, atau message broker eksternal. Di bagian produksi dan catatan arsitektur di bawah, kita memetakan langsung pola ini ke infrastruktur terdistribusi nyata (`spring-boot-starter-graphql`, PostgreSQL keyset query, OAuth2/JWT, dan external STOMP broker relay).

### Memilih antara REST, GraphQL, SSE, dan WebSocket STOMP

Keputusan arsitektur yang matang dimulai dari memahami arah komunikasi dan bentuk data yang dibutuhkan klien. Tidak ada satu protokol yang unggul untuk segala situasi.

| Kriteria | REST (HTTP JSON) | GraphQL | Server-Sent Events (SSE) | WebSocket (STOMP) |
|---|---|---|---|---|
| **Arah komunikasi** | Request-response (klien tarik) | Request-response (klien tarik) | Satu arah (server dorong ke klien) | Dua arah penuh (*full-duplex*) |
| **Protokol transport** | HTTP/1.1, HTTP/2, HTTP/3 | Umumnya HTTP POST | HTTP standar (`text/event-stream`) | Upgrade TCP ke `ws://` / `wss://` |
| **Kontrol payload** | Ditentukan server per endpoint | Ditentukan klien sesuai schema | Event stream terstruktur dari server | Frame pesan berbasis topik/tujuan |
| **Reconnect otomatis** | Dilakukan manual oleh klien | Dilakukan manual oleh klien | Bawaan browser (`EventSource`) dengan `Last-Event-ID` | Perlu diimplementasikan atau lewat library STOMP |
| **Kompatibilitas proxy & firewall** | Sangat tinggi | Tinggi | Tinggi (HTTP standar, perhatikan buffering proxy) | Sedang (perlu dukungan WebSocket upgrade di load balancer) |
| **Kasus pakai di Bank Kenari** | Transaksi setor/tarik, transfer, Open API SNAP | Endpoint audit `/graphql` untuk `AUDITOR`/`SUPERVISOR` | Stream antrean persetujuan satu arah ke dashboard supervisor | Kanal interaktif dua arah atau topik cabang `/topic/approvals/{branch}` |

Diagram berikut memperlihatkan bagaimana dua jalur komunikasi utama di modul ini bekerja berdampingan di sistem Bank Kenari:

```mermaid
flowchart LR
    AUD["Auditor / Supervisor"] -->|"POST /api/v1/realtime/graphql"| CTRL["RealtimeController"]
    CTRL -->|"Batch request + role check"| GQL["AuditGraphQlService"]
    GQL -->|"1 query rekening + 1 batch customer"| STORE["In-Memory Store / DB"]
    SPV["Dashboard Supervisor"] -->|"GET /approvals/stream (SSE)"| CTRL
    CTRL -->|"Subscribe SseEmitter"| HUB["SupervisorStreamService"]
    TX["Approval Event"] -->|"POST /approvals/publish"| CTRL
    CTRL -->|"Broadcast ke emitter & topik cabang"| HUB
```

Pilih **GraphQL** ketika klien membutuhkan graf data yang terhubung (rekening -> nasabah -> mutasi) dengan kebutuhan field yang berbeda-beda antar tampilan audit, tetapi tetap berada di dalam batas otorisasi internal. Jangan memakai GraphQL untuk endpoint transaksi mutasi finansial berkecepatan tinggi seperti setor tunai atau transfer antarbank karena caching HTTP standar, idempotency berbasis status code, dan kontrak kaku REST/gRPC jauh lebih mudah diaudit keamanannya.

Pilih **SSE** ketika klien hanya perlu *mendengarkan* aliran pembaruan dari server—seperti daftar pengajuan approval baru yang masuk ke layar supervisor atau status penyelesaian job EOD. SSE bekerja di atas HTTP standar, mendukung reconnect otomatis lewat header `Last-Event-ID`, dan tidak memerlukan protokol upgrade yang sering bermasalah di reverse proxy korporat.

Pilih **WebSocket STOMP** ketika aplikasi membutuhkan komunikasi dua arah berfrekuensi tinggi (misalnya kasir atau agen *live support* yang mengirim dan menerima status secara simultan) atau ketika Anda membutuhkan semantik [Pub/sub](../../../05-lampiran/glosarium.md#pub-sub) berbasis topik terstruktur dengan dukungan broker eksternal (RabbitMQ/ActiveMQ) untuk *fan-out* lintas pod Kubernetes.

### Mencegah N+1 query dengan DataLoader dan `@BatchMapping`

Akar masalah performa paling sering di GraphQL adalah cara kerja [resolver](../../../05-lampiran/glosarium.md#resolver) yang mengeksekusi setiap field secara independen. Bayangkan seorang auditor mengirim kueri untuk 10 rekening beserta data pemiliknya (`customer`). Pada implementasi naif dengan `@SchemaMapping(typeName = "Account", field = "customer")`, mesin GraphQL pertama-tama memanggil resolver utama untuk mengambil daftar 10 rekening (`1` kueri). Setelah itu, untuk setiap objek `Account` dalam daftar tersebut, mesin GraphQL memanggil resolver `customer` secara terpisah (`10` kueri). Totalnya menjadi `1 + 10 = 11` kueri, atau secara umum `1 + N` kueri. Jika auditor menarik 50 rekening, database langsung dihantam 51 kueri terpisah dalam satu request HTTP.

Di ekosistem Spring for GraphQL, solusi standarnya adalah mengganti resolver per-item dengan anotasi `@BatchMapping` (yang di balik layar memanfaatkan mekanisme [DataLoader](../../../05-lampiran/glosarium.md#dataloader) dari `graphql-java`). Alih-alih langsung memanggil database untuk satu rekening, resolver mengumpulkan seluruh key `cifId` dari ke-10 rekening yang sedang diproses, melakukan deduplikasi jika ada rekening berbeda yang dimiliki nasabah yang sama, lalu mengirim **satu kueri batch** ke data store (misalnya `SELECT * FROM customers WHERE cif_id IN (...)`). Hasilnya dipetakan kembali ke masing-masing rekening di memori.

Perhatikan alur eksekusi batching tersebut dalam diagram urutan berikut:

```mermaid
sequenceDiagram
    participant Client as Auditor Client
    participant Ctrl as RealtimeController
    participant Svc as AuditGraphQlService
    participant Store as Account & Customer Store

    Client->>Ctrl: POST /graphql (3 rekening, first=2)
    Ctrl->>Ctrl: Cek header X-Role (AUDITOR / SUPERVISOR)
    Ctrl->>Svc: queryAuditBatch(accountNumbers, first, after)
    Svc->>Store: Query 1: Ambil daftar rekening (dbQueryCount = 1)
    Store-->>Svc: Mapping accountNumber -> cifId
    Svc->>Svc: Kumpulkan & deduplikasi Set<cifId>
    Svc->>Store: Query 2: Batch lookup semua cifId (dbQueryCount = 2)
    Store-->>Svc: Map<cifId, CustomerInfo>
    Svc-->>Ctrl: List<AccountAuditView> + nextCursor
    Ctrl-->>Client: 200 OK (dbQueryCount = 2)
```

Di dalam `./kode/bank-realtime`, `AuditGraphQlService` memodelkan perilaku batching ini secara eksplisit dan menghitung jumlah akses ke penyimpanan data melalui `AtomicInteger dbQueryCount`. Perhatikan bagaimana `Set.copyOf(accountToCif.values())` memastikan bahwa jika dua rekening (`9010000017` dan `9010000025`) sama-sama dimiliki oleh `CIF-001`, maka `CIF-001` hanya diambil satu kali di batch query kedua:

```java
// File: bank-realtime/src/main/java/com/example/belajar/realtime/AuditGraphQlService.java
    public List<AccountAuditView> queryAuditBatch(List<String> accountNumbers, int first, String afterCursor, AtomicInteger dbQueryCount) {
        // Query 1: ambil seluruh rekening dalam satu batch
        dbQueryCount.incrementAndGet();
        Map<String, String> accountToCif = new LinkedHashMap<>();
        for (String acc : accountNumbers) {
            accountToCif.put(acc, acc.startsWith("901") ? "CIF-001" : "CIF-002");
        }

        // Query 2: @BatchMapping mengambil seluruh customer sekaligus (mencegah N+1)
        dbQueryCount.incrementAndGet();
        Set<String> cifIds = Set.copyOf(accountToCif.values());
        Map<String, CustomerInfo> loadedCustomers = new LinkedHashMap<>();
        for (String cif : cifIds) {
            loadedCustomers.put(cif, customerStore.get(cif));
        }
```

Dengan pola ini, berapapun jumlah rekening yang diminta dalam satu halaman (misalnya 3, 10, atau 50 rekening), nilai `dbQueryCount` tetap konstan `<= 2`. Pada aplikasi Spring for GraphQL production dengan JPA/JDBC, struktur yang sama ditulis dengan mendeklarasikan method `@BatchMapping` yang menerima `List<Account>` dan mengembalikan `Map<Account, Customer>` atau `Flux<Customer>` dengan urutan yang terjaga.

### Cursor pagination vs offset pagination untuk data mutasi yang terus bertambah

Rekening bank yang aktif menerima mutasi debit dan kredit setiap detik. Jika endpoint audit menggunakan pagination berbasis halaman tradisional (`LIMIT 20 OFFSET 20`), akan muncul cacat konsistensi data yang serius ketika ada transaksi baru masuk di antara pembacaan halaman pertama dan halaman kedua.

Misalnya auditor membaca halaman 1 berisi 4 mutasi terbaru (`JRN-104`, `JRN-103`, `JRN-102`, `JRN-101`). Satu detik kemudian, nasabah melakukan transfer baru `JRN-105`. Saat auditor meminta halaman 2 dengan `OFFSET 4`, database menggeser seluruh urutan sebesar satu baris sehingga `JRN-101` muncul kembali di halaman 2 sebagai duplikat, atau sebaliknya pada kasus penghapusan/filter ada baris yang terlewat. Selain masalah konsistensi, `OFFSET` yang besar di SQL memaksa database memindai dan membuang ratusan ribu baris awal sebelum mengembalikan halaman yang diminta, membuat latensi merosot seiring kedalaman halaman.

**Cursor pagination** (sering disebut [keyset pagination](../../../05-lampiran/glosarium.md#keyset-pagination) pada level database) menyelesaikan kedua masalah tersebut dengan menandai posisi terakhir yang sudah dibaca menggunakan token *opaque* (tidak dimanipulasi klien) berformat Base64. Klien cukup mengirim parameter `first` (jumlah baris yang diminta) dan `after` (cursor dari halaman sebelumnya). Server menerjemahkan cursor tersebut menjadi batas pencarian yang deterministik.

Pada simulasi in-memory `AuditGraphQlService`, cursor di-encode sebagai string `"idx:<index>"` dalam Base64 dan dibatasi secara ketat (`Math.min(Math.max(first, 1), 50)`) agar klien tidak bisa meminta sejuta baris sekaligus:

```java
// File: bank-realtime/src/main/java/com/example/belajar/realtime/AuditGraphQlService.java
        int offset = decodeCursor(afterCursor);
        int limit = Math.min(Math.max(first, 1), 50);
        int end = Math.min(offset + limit, sampleEntries.size());
        List<JournalRow> page = offset >= sampleEntries.size() ? List.of() : sampleEntries.subList(offset, end);
        String nextCursor = end < sampleEntries.size() ? encodeCursor(end) : null;
```

Perhatikan bagaimana `nextCursor` bernilai `null` ketika `end` sudah mencapai akhir daftar (`sampleEntries.size()`), memberi sinyal jelas kepada klien bahwa tidak ada halaman berikutnya.

Di sistem production berbasis PostgreSQL pada Capstone Bank Kenari, cursor tidak menyandikan nomor indeks array, melainkan kunci komposit yang terindeks unik—misalnya `(posted_at, entry_id)` yang di-encode ke Base64. Query SQL-nya menjadi `WHERE (posted_at, entry_id) < (:lastPostedAt, :lastEntryId) ORDER BY posted_at DESC, entry_id DESC LIMIT :first`. Dengan indeks komposit pada `(account_number, posted_at DESC, entry_id DESC)`, waktu eksekusi tetap stabil di $O(\log N)$ bahkan ketika tabel jurnal sudah menampung puluhan juta baris.

### Server-Sent Events (SSE) dan manajemen siklus hidup `SseEmitter`

Server-Sent Events memungkinkan server menahan koneksi HTTP tetap terbuka dan mendorong event teks berformat `text/event-stream` kapan saja sebuah kejadian bisnis terjadi. Di Spring MVC, mekanisme ini diimplementasikan melalui kelas `SseEmitter`.

Berbeda dengan controller HTTP biasa yang langsung menutup koneksi setelah me-return objek, `SseEmitter` bersifat asinkron dan berumur panjang. Karena itu, ada tiga risiko operasional yang wajib dikelola sejak awal:

1. **Kebocoran referensi emitter:** Jika pengguna menutup tab browser atau jaringan terputus secara mendadak, server belum tentu langsung mengetahuinya sampai ia mencoba menulis data ke soket. Tanpa pembersihan di callback `onCompletion`, `onTimeout`, dan `onError`, daftar `emitters` di memori akan terus membengkak hingga memicu `OutOfMemoryError`.
2. **Thread-safety saat iterasi:** Saat satu event approval disiarkan ke banyak supervisor sekaligus, thread lain bisa saja sedang mendaftarkan atau menghapus `SseEmitter`. Menggunakan `ArrayList` biasa akan melempar `ConcurrentModificationException`.
3. **Timeout koneksi dan proxy buffering:** Reverse proxy seperti Nginx atau cloud load balancer sering memutus koneksi HTTP yang diam (*idle*) selama 60 detik atau menahan (*buffer*) respons kecil sebelum mengirimkannya ke browser.

Di `SupervisorStreamService`, setiap `SseEmitter` dibuat dengan batas timeout eksplisit `30_000L` (30 detik), disimpan di `CopyOnWriteArrayList`, dan langsung didaftarkan ketiga callback pembersihnya serta blok `catch (IOException)` saat pengiriman gagal:

```java
// File: bank-realtime/src/main/java/com/example/belajar/realtime/SupervisorStreamService.java
    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();
    private final Map<String, List<ApprovalNotification>> stompTopicLog = new ConcurrentHashMap<>();

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(30_000L);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(ex -> emitters.remove(emitter));
        return emitter;
    }
```

Ketika supervisor menerima pembaruan melalui `broadcast`, metode tersebut membungkus payload `ApprovalNotification` ke dalam event bernama `"approval-update"`. Jika salah satu koneksi ternyata sudah mati saat `emitter.send(...)` dipanggil, `IOException` ditangkap dan emitter tersebut segera dihapus dari daftar tanpa menggagalkan pengiriman ke supervisor lain yang masih aktif.

### WebSocket STOMP, topik cabang, dan topic-level ACL

Meskipun SSE sangat ringkas untuk aliran satu arah, ada kalanya dashboard internal atau aplikasi multi-tab membutuhkan protokol pesan yang lebih terstruktur dengan *routing* berbasis topik—misalnya setiap cabang Bank Kenari (`901` Jakarta, `902` Makassar, `903` Jayapura) berlangganan hanya ke `/topic/approvals/{branch}`. Di Spring Boot, pola ini diimplementasikan di atas WebSocket menggunakan sub-protokol **STOMP** (Simple Text Oriented Messaging Protocol).

STOMP menambahkan semantik `SUBSCRIBE`, `SEND`, `MESSAGE`, dan `ACK` di atas frame WebSocket mentah. Namun, penggunaan WebSocket STOMP membawa dua konsekuensi arsitektural yang sering terlewat:

Pertama, **isolasi skala horizontal**. Broker bawaan Spring (`enableSimpleBroker("/topic")`) menyimpan daftar langganan di memori masing-masing instance JVM. Jika Anda menjalankan dua pod aplikasi di belakang load balancer, pesan yang di-broadcast oleh Pod A tidak akan pernah sampai ke supervisor yang koneksi WebSocket-nya terhubung ke Pod B. Di production dengan lebih dari satu instance, Anda harus mengganti simple broker dengan *external STOMP broker relay* (seperti RabbitMQ atau ActiveMQ Artemis) atau menyiarkan event melalui Redis Pub/Sub / Kafka ke seluruh pod agar semua pod meneruskannya ke klien masing-masing.

Kedua, **otorisasi di level topik (Topic ACL)**. Spring Security yang hanya memeriksa autentikasi saat proses HTTP handshake (`/ws`) belum cukup. Setelah koneksi WebSocket terbuka, klien bebas mengirim frame STOMP `SUBSCRIBE` ke destinasi mana saja jika tidak ada pemeriksaan ulang. Tanpa guard di `ChannelInterceptor` (`preSend` pada frame `StompCommand.SUBSCRIBE`), seorang supervisor dari cabang `901` bisa dengan mudah mengirim frame `SUBSCRIBE /topic/approvals/902` dan mengintip antrean transaksi cabang lain. Prinsip yang sama kita terapkan pada latihan ke-4 (`StompTopicAclGuard`), di mana role `SUPERVISOR` hanya boleh berlangganan ke `/topic/approvals/<branchCode-miliknya>`, sedangkan `AUDITOR` boleh memantau seluruh `/topic/approvals/*` secara read-only, dan `TELLER` ditolak sepenuhnya.

---

## Praktik

Pada bagian praktik ini, kita membedah proyek `kode/bank-realtime` yang dibangun di atas **Spring Boot 4.2.0** dan **Java 25**, lalu menjalankannya untuk memverifikasi perilaku batching, cursor pagination, guard otorisasi, SSE stream, dan pencatatan topik cabang.

### Langkah 1 · Memahami struktur project simulasi `bank-realtime`

Struktur berkas di dalam `kode/` dirancang ringkas agar seluruh alur dari controller hingga test integrasi mudah ditelusuri:

```text
kode/
├── README.md
├── uji.ps1
└── bank-realtime/
    ├── pom.xml
    ├── mvnw / mvnw.cmd
    └── src/
        ├── main/java/com/example/belajar/realtime/
        │   ├── BankRealtimeApplication.java
        │   ├── AuditGraphQlService.java
        │   ├── SupervisorStreamService.java
        │   └── RealtimeController.java
        └── test/java/com/example/belajar/realtime/
            └── BankRealtimeApplicationTests.java
```

Mari kita lihat konfigurasi dependency di `pom.xml`. Proyek ini menggunakan `spring-boot-starter-parent` versi `4.2.0` dengan `<java.version>25</java.version>` serta tiga starter inti: `spring-boot-starter-webmvc`, `spring-boot-starter-validation`, dan `spring-boot-starter-webmvc-test` (perhatikan perubahan nama artifact test di Spring Boot 4 dari starter web lama).

```xml
<!-- File: bank-realtime/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-realtime</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-realtime</name>
    <description>GraphQL Audit &amp; Real-time Approval Stream untuk Bank Kenari</description>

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
```

### Langkah 2 · Membangun layanan audit GraphQL bebas N+1 (`AuditGraphQlService`)

Di `AuditGraphQlService.java`, kita mendefinisikan tiga immutable `record` untuk merepresentasikan DTO hasil kueri audit: `CustomerInfo`, `JournalRow` (menggunakan `BigDecimal` untuk nominal uang sesuai konvensi finansial), dan `AccountAuditView`.

Perhatikan bagaimana `queryAuditBatch` melakukan dua langkah terpisah: mengambil seluruh rekening pada kueri pertama, mengekstrak `Set<String> cifIds` yang unik, lalu mengambil seluruh profil nasabah pada kueri kedua. Selain itu, pagination mutasi menggunakan `encodeCursor` dan `decodeCursor` berbasis Base64 dengan batas maksimum `first` sebesar `50` baris.

```java
// File: bank-realtime/src/main/java/com/example/belajar/realtime/AuditGraphQlService.java
package com.example.belajar.realtime;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Service;

@Service
public class AuditGraphQlService {
    public record CustomerInfo(String cifId, String fullName) {
    }

    public record JournalRow(String entryId, String direction, BigDecimal amount) {
    }

    public record AccountAuditView(String accountNumber, BigDecimal balance, CustomerInfo customer, List<JournalRow> entries, String nextCursor) {
    }

    private final Map<String, CustomerInfo> customerStore = Map.of(
            "CIF-001", new CustomerInfo("CIF-001", "Budi Santoso"),
            "CIF-002", new CustomerInfo("CIF-002", "Siti Rahmawati")
    );

    private final List<JournalRow> sampleEntries = List.of(
            new JournalRow("JRN-101", "CREDIT", new BigDecimal("500000")),
            new JournalRow("JRN-102", "DEBIT", new BigDecimal("150000")),
            new JournalRow("JRN-103", "CREDIT", new BigDecimal("300000")),
            new JournalRow("JRN-104", "DEBIT", new BigDecimal("100000"))
    );

    public List<AccountAuditView> queryAuditBatch(List<String> accountNumbers, int first, String afterCursor, AtomicInteger dbQueryCount) {
        // Query 1: ambil seluruh rekening dalam satu batch
        dbQueryCount.incrementAndGet();
        Map<String, String> accountToCif = new LinkedHashMap<>();
        for (String acc : accountNumbers) {
            accountToCif.put(acc, acc.startsWith("901") ? "CIF-001" : "CIF-002");
        }

        // Query 2: @BatchMapping mengambil seluruh customer sekaligus (mencegah N+1)
        dbQueryCount.incrementAndGet();
        Set<String> cifIds = Set.copyOf(accountToCif.values());
        Map<String, CustomerInfo> loadedCustomers = new LinkedHashMap<>();
        for (String cif : cifIds) {
            loadedCustomers.put(cif, customerStore.get(cif));
        }

        int offset = decodeCursor(afterCursor);
        int limit = Math.min(Math.max(first, 1), 50);
        int end = Math.min(offset + limit, sampleEntries.size());
        List<JournalRow> page = offset >= sampleEntries.size() ? List.of() : sampleEntries.subList(offset, end);
        String nextCursor = end < sampleEntries.size() ? encodeCursor(end) : null;

        return accountNumbers.stream()
                .map(acc -> new AccountAuditView(
                        acc,
                        new BigDecimal("10000000"),
                        loadedCustomers.get(accountToCif.get(acc)),
                        page,
                        nextCursor
                ))
                .toList();
    }

    public static String encodeCursor(int index) {
        return Base64.getEncoder().encodeToString(("idx:" + index).getBytes(StandardCharsets.UTF_8));
    }

    public static int decodeCursor(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return 0;
        }
        String decoded = new String(Base64.getDecoder().decode(cursor), StandardCharsets.UTF_8);
        return Integer.parseInt(decoded.replace("idx:", ""));
    }
}
```

### Langkah 3 · Membangun hub SSE dan pencatat topik STOMP (`SupervisorStreamService`)

Selanjutnya, `SupervisorStreamService` berperan sebagai pusat distribusi event persetujuan. Metode `subscribe()` mendaftarkan `SseEmitter` baru dengan timeout 30 detik dan tiga callback pembersihan. Metode `broadcast(...)` mencatat event ke `stompTopicLog` berdasarkan kunci `/topic/approvals/{branchCode}` sekaligus mengirim event `"approval-update"` ke semua subscriber SSE yang terhubung.

```java
// File: bank-realtime/src/main/java/com/example/belajar/realtime/SupervisorStreamService.java
package com.example.belajar.realtime;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class SupervisorStreamService {
    public record ApprovalNotification(String ticketId, String branchCode, String status, Instant timestamp) {
    }

    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();
    private final Map<String, List<ApprovalNotification>> stompTopicLog = new ConcurrentHashMap<>();

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(30_000L);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(ex -> emitters.remove(emitter));
        return emitter;
    }

    public ApprovalNotification broadcast(String ticketId, String branchCode, String status) {
        ApprovalNotification event = new ApprovalNotification(ticketId, branchCode, status, Instant.now());
        String topic = "/topic/approvals/" + branchCode;
        stompTopicLog.computeIfAbsent(topic, k -> new CopyOnWriteArrayList<>()).add(event);

        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().name("approval-update").data(event));
            } catch (IOException ex) {
                emitters.remove(emitter);
            }
        }
        return event;
    }

    public List<ApprovalNotification> topicHistory(String branchCode) {
        return List.copyOf(stompTopicLog.getOrDefault("/topic/approvals/" + branchCode, List.of()));
    }
}
```

### Langkah 4 · Mengekspos endpoint dan guard role (`RealtimeController`)

`RealtimeController` menyatukan kedua service di bawah path `/api/v1/realtime` menggunakan *constructor injection*. Endpoint `POST /api/v1/realtime/graphql` memeriksa header `X-Role` dan langsung melempar `ResponseStatusException(HttpStatus.FORBIDDEN)` jika pemanggil bukan `AUDITOR` maupun `SUPERVISOR`. Endpoint `GET /api/v1/realtime/approvals/stream` menghasilkan `MediaType.TEXT_EVENT_STREAM_VALUE` untuk klien SSE, sementara `POST /api/v1/realtime/approvals/publish` memicu broadcast event baru.

```java
// File: bank-realtime/src/main/java/com/example/belajar/realtime/RealtimeController.java
package com.example.belajar.realtime;

import com.example.belajar.realtime.AuditGraphQlService.AccountAuditView;
import com.example.belajar.realtime.SupervisorStreamService.ApprovalNotification;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1/realtime")
public class RealtimeController {
    private final AuditGraphQlService graphQlService;
    private final SupervisorStreamService streamService;

    public RealtimeController(AuditGraphQlService graphQlService, SupervisorStreamService streamService) {
        this.graphQlService = graphQlService;
        this.streamService = streamService;
    }

    public record GraphQlAuditRequest(List<String> accountNumbers, int first, String after) {
    }

    public record GraphQlAuditResponse(List<AccountAuditView> accounts, int dbQueryCount) {
    }

    public record PublishApprovalRequest(String ticketId, String branchCode, String status) {
    }

    @PostMapping("/graphql")
    public GraphQlAuditResponse executeAuditGraphQl(
            @RequestHeader(value = "X-Role", defaultValue = "TELLER") String role,
            @RequestBody GraphQlAuditRequest req
    ) {
        if (!"AUDITOR".equalsIgnoreCase(role) && !"SUPERVISOR".equalsIgnoreCase(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hanya role AUDITOR atau SUPERVISOR yang diizinkan");
        }
        AtomicInteger counter = new AtomicInteger(0);
        List<AccountAuditView> views = graphQlService.queryAuditBatch(req.accountNumbers(), req.first(), req.after(), counter);
        return new GraphQlAuditResponse(views, counter.get());
    }

    @GetMapping(value = "/approvals/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamApprovals() {
        return streamService.subscribe();
    }

    @PostMapping("/approvals/publish")
    public ApprovalNotification publishApproval(@RequestBody PublishApprovalRequest req) {
        return streamService.broadcast(req.ticketId(), req.branchCode(), req.status());
    }
}
```

### Langkah 5 · Verifikasi otomatis dengan `MockMvc` (`BankRealtimeApplicationTests`)

Kelas test `BankRealtimeApplicationTests` memverifikasi dua skenario inti menggunakan `MockMvc`:

1. `graphqlAuditBebasNPlusOneDanMenolakRoleTeller`: memastikan role `TELLER` mendapat HTTP `403 Forbidden`, sedangkan role `AUDITOR` yang meminta 3 rekening sekaligus tetap menghasilkan `dbQueryCount` bernilai `2`, mengembalikan 2 entri per halaman sesuai `first: 2`, serta menyertakan `nextCursor` yang tidak kosong.
2. `sseDanBroadcastApprovalCabangBerjalan`: memastikan endpoint SSE memulai request asinkron (`request().asyncStarted()`), lalu memanggil endpoint publish untuk tiket `APR-01` cabang `901` dan memastikan riwayat topik `901` tercatat di `SupervisorStreamService`.

```java
// File: bank-realtime/src/test/java/com/example/belajar/realtime/BankRealtimeApplicationTests.java
package com.example.belajar.realtime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankRealtimeApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SupervisorStreamService streamService;

    @Test
    void graphqlAuditBebasNPlusOneDanMenolakRoleTeller() throws Exception {
        mockMvc.perform(post("/api/v1/realtime/graphql")
                        .header("X-Role", "TELLER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumbers\":[\"9010000017\"],\"first\":2}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/realtime/graphql")
                        .header("X-Role", "AUDITOR")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumbers\":[\"9010000017\",\"9020000015\",\"9010000025\"],\"first\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dbQueryCount").value(2))
                .andExpect(jsonPath("$.accounts.length()").value(3))
                .andExpect(jsonPath("$.accounts[0].entries.length()").value(2))
                .andExpect(jsonPath("$.accounts[0].nextCursor").isNotEmpty());
    }

    @Test
    void sseDanBroadcastApprovalCabangBerjalan() throws Exception {
        mockMvc.perform(get("/api/v1/realtime/approvals/stream"))
                .andExpect(request().asyncStarted());

        mockMvc.perform(post("/api/v1/realtime/approvals/publish")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketId\":\"APR-01\",\"branchCode\":\"901\",\"status\":\"PENDING_APPROVAL\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketId").value("APR-01"));

        assertThat(streamService.topicHistory("901")).hasSize(1);
    }
}
```

### Menjalankan dan menguji

Masuk ke direktori modul `40-graphql-dan-real-time`, lalu jalankan skrip pengujian PowerShell yang sudah disediakan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan langsung melalui Maven Wrapper di dalam folder `kode\bank-realtime`:

```powershell
Push-Location .\kode\bank-realtime
.\mvnw.cmd -B test
Pop-Location
```

Hasil yang diharapkan:

```text
...
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
...
LULUS bank-realtime
```

Jika Anda ingin menjalankan aplikasi secara interaktif sebagai server lokal (`.\mvnw.cmd spring-boot:run`), Anda bisa menguji endpoint SSE dan publish dari terminal PowerShell terpisah menggunakan `curl.exe -N http://localhost:8080/api/v1/realtime/approvals/stream` (opsi `-N` menonaktifkan buffering `curl` agar event tampil seketika saat di-publish).

---

## Konvensi & best practice production

Menerapkan GraphQL dan koneksi persisten di lingkungan perbankan menuntut pengamanan tambahan dibandingkan endpoint REST biasa karena klien memiliki kendali lebih besar atas bentuk kueri maupun durasi koneksi.

1. **Batasi kedalaman dan kompleksitas kueri GraphQL:** Karena tipe GraphQL dapat saling merujuk (misalnya `Account -> Customer -> Accounts -> Entries`), penyerang atau bug di frontend dapat mengirim kueri bersarang sedalam 15 tingkat yang melumpuhkan CPU dan database. Pasang `MaxQueryDepthInstrumentation` (misalnya batas kedalaman `5`–`7`) dan `MaxQueryComplexityInstrumentation` pada konfigurasi `GraphQlSourceBuilderCustomizer`.
2. **Wajibkan batas halaman (`first <= 50`) dan matikan introspection di production:** Jangan pernah mengizinkan kueri koleksi tanpa batas ukuran halaman. Selain itu, nonaktifkan *GraphQL introspection* (`spring.graphql.schema.introspection.enabled=false`) di lingkungan production agar pihak luar yang berhasil melewati perimeter tidak dapat memetakan seluruh struktur skema internal secara otomatis.
3. **Kirim heartbeat SSE dan matikan proxy buffering:** Banyak reverse proxy (seperti Nginx atau AWS ALB) menutup koneksi yang tidak mengirim byte selama 60 detik. Kirimkan komentar SSE berkala (`SseEmitter.event().comment("heartbeat")`) setiap 15–20 detik melalui scheduler ringan, dan pastikan header respons `X-Accel-Buffering: no` terpasang bila berada di balik Nginx agar event tidak tertahan di buffer proxy.
4. **Gunakan Virtual Threads atau WebFlux dengan bijak pada koneksi persisten:** Pada Spring Boot dengan Tomcat tradisional tanpa Virtual Threads, setiap request yang menunggu tidak masalah selama `SseEmitter` melepaskan thread servlet setelah controller me-return emitter (asynchronous servlet processing). Namun, hindari melakukan operasi I/O blocking yang lama di dalam thread pengirim broadcast; gunakan thread pool terpisah atau antrean pesan asinkron agar satu klien yang lambat tidak menghambat pengiriman event ke supervisor lain.

> [!IMPORTANT]
> **Di production:** Selalu batasi kedalaman dan kompleksitas query GraphQL (`maxQueryDepth`), wajibkan pagination pada koleksi (`first <= 50`), dan terapkan otorisasi berbasis token JWT/OAuth2 di level method (`@PreAuthorize("hasAnyRole('AUDITOR', 'SUPERVISOR')")`) serta validasi kepemilikan cabang pada setiap langganan topik real-time.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai `@SchemaMapping` per item tanpa `@BatchMapping`

```java
// Pseudo-code, tidak untuk dijalankan (salah)
@SchemaMapping(typeName = "Account", field = "customer")
public CustomerInfo customer(Account account) {
    // Dipanggil 1 kali untuk SETIAP rekening di hasil query!
    return customerRepository.findByCifId(account.cifId());
}
```

Akibatnya: Jika auditor meminta 50 rekening dalam satu kueri GraphQL, Spring mengeksekusi 1 kueri untuk daftar rekening ditambah 50 kueri terpisah ke database nasabah (`51` round-trip). Latensi meningkat linear terhadap jumlah baris dan connection pool HikariCP cepat habis saat beberapa auditor bekerja bersamaan.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
@BatchMapping(typeName = "Account", field = "customer")
public Map<Account, CustomerInfo> customers(List<Account> accounts) {
    Set<String> cifIds = accounts.stream()
            .map(Account::cifId)
            .collect(Collectors.toSet());
    Map<String, CustomerInfo> byCif = customerRepository.findAllByCifIdIn(cifIds);
    return accounts.stream()
            .collect(Collectors.toMap(Function.identity(), acc -> byCif.get(acc.cifId())));
}
```

### 2. Memakai `OFFSET` pagination pada tabel jurnal yang aktif ditulis

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public List<JournalRow> fetchEntries(String accountNumber, int page, int size) {
    // OFFSET bergeser saat transaksi baru masuk di halaman sebelumnya
    return journalRepository.findByAccountOrderByPostedAtDesc(
            accountNumber, PageRequest.of(page, size));
}
```

Akibatnya: Saat transaksi baru masuk di antara permintaan halaman 1 dan halaman 2, mutasi di batas halaman akan muncul ganda di dua halaman berturut-turut. Untuk keperluan audit keuangan, duplikasi baris pada laporan mutasi dapat memicu kesalahan rekonsiliasi. Selain itu, query dengan `OFFSET` besar (misalnya halaman ke-500) memaksa PostgreSQL memindai dan membuang ribuan baris sebelum mengambil hasil.

```java
// File: bank-realtime/src/main/java/com/example/belajar/realtime/AuditGraphQlService.java
        int offset = decodeCursor(afterCursor);
        int limit = Math.min(Math.max(first, 1), 50);
        int end = Math.min(offset + limit, sampleEntries.size());
        List<JournalRow> page = offset >= sampleEntries.size() ? List.of() : sampleEntries.subList(offset, end);
        String nextCursor = end < sampleEntries.size() ? encodeCursor(end) : null;
```

Di database SQL nyata, ganti `offset` indeks tersebut dengan kondisi keyset pada kolom terurut unik (`WHERE (posted_at, entry_id) < (:cursorTime, :cursorId)`).

### 3. Membuat `SseEmitter` tanpa batas timeout dan tanpa pembersihan callback

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public SseEmitter subscribe() {
    SseEmitter emitter = new SseEmitter(0L); // 0L = tidak pernah timeout!
    emitters.add(emitter);
    // Tidak ada onCompletion, onTimeout, atau onError
    return emitter;
}
```

Akibatnya: Koneksi yang ditutup paksa oleh browser atau terputus di jaringan seluler tetap tinggal di dalam list `emitters` selamanya. Setiap kali `broadcast` berjalan, server membuang waktu CPU mencoba menulis ke soket mati dan memori heap aplikasi perlahan penuh hingga crash.

```java
// File: bank-realtime/src/main/java/com/example/belajar/realtime/SupervisorStreamService.java
    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(30_000L);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(ex -> emitters.remove(emitter));
        return emitter;
    }
```

> [!WARNING]
> **Jebakan:** Menggunakan `SseEmitter` tanpa batas timeout atau tanpa membersihkan emitter yang sudah terputus (`onCompletion`, `onTimeout`, `onError`) akan membocorkan memori dan koneksi HTTP di production.

### 4. Mengizinkan klien STOMP berlangganan topik cabang tanpa validasi ACL

```java
// Pseudo-code, tidak untuk dijalankan (salah)
@Override
public Message<?> preSend(Message<?> message, MessageChannel channel) {
    // Hanya cek apakah user sudah login, tidak cek cabang pada destination!
    return message;
}
```

Akibatnya: Terjadi celah keamanan *Broken Object Level Authorization* (BOLA/IDOR) di kanal real-time. Seorang supervisor di cabang Jakarta (`901`) dapat memodifikasi payload JavaScript di browser-nya untuk berlangganan ke `/topic/approvals/902` dan memantau seluruh antrean transaksi bernilai besar milik cabang Makassar.

```java
// File: solusi/latihan-4/StompTopicAclGuard.java
    static boolean canSubscribe(Principal user, String destinationTopic) {
        if (!"SUPERVISOR".equals(user.role()) && !"AUDITOR".equals(user.role())) {
            return false;
        }
        if ("AUDITOR".equals(user.role())) {
            return destinationTopic.startsWith("/topic/approvals/");
        }
        return destinationTopic.equals("/topic/approvals/" + user.branchCode());
    }
```

---

## Di dunia nyata

Pada sistem inti **Bank Kenari (PT Bank Kenari Nusantara)**, pemisahan jalur komunikasi antara transaksi finansial dan pemantauan internal sangat penting untuk menjaga keandalan sistem:

- **Pemisahan jalur tulis dan jalur baca audit:** Semua transaksi mutasi saldo (setor tunai, tarik tunai, transfer BI-FAST, pembayaran QRIS) tetap masuk melalui REST API atau adapter ISO 8583 yang ketat, tervalidasi idempotency-nya, dan dilindungi kunci transaksi database. Sebaliknya, tim audit internal mengakses endpoint `/graphql` secara *read-only* (ideal jika diarahkan ke *read replica* PostgreSQL di production) untuk menelusuri relasi rekening, data CIF nasabah, dan mutasi jurnal dengan beban kueri yang terkendali berkat `@BatchMapping` dan cursor pagination.
- **Kecepatan respons persetujuan cabang (Milestone M3):** Ketika seorang teller memproses penarikan tunai di atas limit harian atau perubahan data sensitif nasabah, sistem *maker-checker* menerbitkan event persetujuan. Melalui integrasi `SupervisorStreamService`, dashboard supervisor cabang menerima notifikasi pembaruan antrean dalam hitungan milidetik (jauh di bawah target acceptance criteria Milestone M3 sebesar `<= 2 detik`), tanpa membebani database dengan polling berulang.
- **Skalabilitas multi-pod di Kubernetes:** Saat Bank Kenari men-deploy layanan notifikasi dan portal internal ke beberapa pod Kubernetes (dibahas lebih lanjut pada Milestone M4), daftar `SseEmitter` lokal di setiap pod tidak lagi cukup jika event hanya dipublikasikan ke memori satu pod. Di arsitektur production, event approval dipublikasikan ke Apache Kafka atau Redis Pub/Sub terlebih dahulu, lalu setiap pod meneruskannya ke `SseEmitter` atau sesi WebSocket STOMP yang sedang terhubung ke pod tersebut.

---

## Latihan

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/` terlebih dahulu. Setiap latihan berupa program Java mandiri yang dapat langsung dijalankan menggunakan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **[Dasar]** **GraphQL Batch Loader:** Buat program yang mensimulasikan pengambilan 4 rekening yang merujuk ke 3 `cifId` unik, lalu kumpulkan seluruh `cifId` tersebut menjadi satu himpunan unik untuk diambil dalam satu batch lookup agar total pemanggilan data store `<= 2` (`1` kueri rekening + `1` batch customer). Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* Menjalankan `java -ea GraphQlBatchLoader.java` mencetak `LULUS: GraphQlBatchLoader` tanpa `AssertionError` dan `queryCount.get() <= 2`.
2. **[Menengah]** **Cursor Pagination Encoder:** Implementasikan fungsi `encode(int index)`, `decode(String cursor)`, dan `paginate(List<String> source, int first, String after)` berbasis Base64 untuk menelusuri daftar jurnal `["J1", "J2", "J3", "J4", "J5"]` per 2 item secara konsisten hingga cursor berakhir (`null`). Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Menjalankan `java -ea CursorPaginationEncoder.java` mencetak `LULUS: CursorPaginationEncoder` dan halaman kedua mengembalikan `["J3", "J4"]` saat diberi `nextCursor` dari halaman pertama.
3. **[Menengah]** **SSE Approval Hub:** Implementasikan hub subscriber sederhana (`register`, `unregister`, dan `publish`) yang menyimpan daftar listener, menyiarkan payload menggunakan salinan aman saat iterasi (`List.copyOf(...)`), serta mengembalikan jumlah subscriber yang berhasil menerima event. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Menjalankan `java -ea SseApprovalHub.java` mencetak `LULUS: SseApprovalHub`, dengan hasil `publish` turun dari `2` menjadi `1` setelah salah satu subscriber di-unregister.
4. **[Tantangan]** **STOMP Topic ACL Guard:** Buat fungsi `canSubscribe(Principal user, String destinationTopic)` yang menolak `TELLER`, mengizinkan `AUDITOR` pada seluruh `/topic/approvals/*`, dan membatasi `SUPERVISOR` agar hanya dapat berlangganan tepat ke `/topic/approvals/<branchCode>` miliknya sendiri. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Menjalankan `java -ea StompTopicAclGuard.java` mencetak `LULUS: StompTopicAclGuard` dengan supervisor cabang `901` ditolak saat mencoba mengakses `/topic/approvals/902`.

---

## Ringkasan

- Gunakan **GraphQL** untuk kebutuhan baca relasional yang fleksibel (seperti layar audit), **SSE** untuk dorongan pembaruan satu arah dari server ke klien, dan **WebSocket STOMP** untuk komunikasi dua arah atau routing topik Pub/Sub terstruktur.
- Hindari ledakan **N+1 query** di GraphQL dengan mengumpulkan ID relasi lalu memuatnya dalam satu batch (`@BatchMapping` / DataLoader), sehingga jumlah akses database tetap konstan terlepas dari banyaknya item induk.
- Terapkan **cursor pagination** berbasis token opaque (dan keyset `WHERE (col1, col2) < (...)` di SQL) agar halaman mutasi jurnal tidak bergeser atau terduplikasi ketika transaksi baru masuk.
- Selalu tetapkan timeout eksplisit pada `SseEmitter` dan pasang callback `onCompletion`, `onTimeout`, serta `onError` untuk mencegah kebocoran memori dan koneksi HTTP.
- Validasi otorisasi tidak hanya di endpoint HTTP awal, tetapi juga pada level field/query GraphQL serta destinasi topik STOMP (`Topic ACL`) agar data cabang tetap terisolasi.

---

## Referensi resmi

- [Spring for GraphQL Documentation](https://docs.spring.io/spring-graphql/reference/index.html) — Dokumentasi resmi Spring untuk `@QueryMapping`, `@BatchMapping`, DataLoader, dan keamanan GraphQL.
- [Spring Framework Web MVC · Asynchronous Requests (`SseEmitter`)](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-async.html#mvc-ann-async-sse) — Panduan resmi pengelolaan `SseEmitter`, timeout, dan callback lifecycle di Spring MVC.
- [Spring Framework WebSockets · STOMP Support](https://docs.spring.io/spring-framework/reference/web/websocket/stomp.html) — Dokumentasi resmi arsitektur broker STOMP, `ChannelInterceptor`, dan external broker relay.
- [GraphQL Specification](https://spec.graphql.org/) — Spesifikasi resmi bahasa query, tipe skema, dan eksekusi GraphQL.
- [GraphQL Pagination Best Practices](https://graphql.org/learn/pagination/) — Panduan resmi pola cursor pagination (*Connections* & *Edges*) di GraphQL.

---

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone Mini Core Banking (Milestone M3)](../../capstone-core-banking/README.md):

- [ ] Endpoint `/graphql` khusus role `AUDITOR` dan `SUPERVISOR` tersedia untuk menelusuri `account(accountNumber)`, `customer`, dan `entries(first, after)` dengan cursor pagination serta `@BatchMapping` bebas N+1 (terverifikasi lewat hitungan query).
- [ ] Pembatasan kedalaman/kompleksitas query GraphQL dan batas ukuran halaman (`first <= 50`) aktif di konfigurasi capstone.
- [ ] Stream real-time antrean persetujuan (*maker-checker*) via SSE atau WebSocket STOMP mengirimkan pembaruan ke dashboard supervisor dalam `<= 2 detik` setelah request approval dibuat, lengkap dengan cleanup emitter/subscriber dan validasi akses cabang.

---

← [39 · Microservices](../39-microservices/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [41 · Performance & Scalability](../41-performance-dan-scalability/README.md) →
