# Modul 39 — Microservices di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±10 jam
>
> **Prasyarat:** [Modul 38 — CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md)

Di **Bank Kenari (PT Bank Kenari Nusantara)**, memisahkan seluruh modul core banking menjadi puluhan [microservices](../../../05-lampiran/glosarium.md#microservices) sejak hari pertama justru menciptakan bencana operasional: mutasi saldo dan jurnal pembukuan terpisah oleh jaringan, latensi antar-layanan melonjak, dan satu gangguan kecil di jalur notifikasi bisa menyeret proses transfer jika batasnya tidak dirancang dengan benar. Modul ini membahas kapan modular monolith di Spring Boot layak dipecah menjadi service terpisah, bagaimana mengekstrak `notification-service` secara aman sebagai langkah pertama, serta bagaimana menjaga konsistensi data lintas batas proses menggunakan [API Gateway](../../../05-lampiran/glosarium.md#api-gateway), [Transactional Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern) dengan Debezium CDC, [Service Discovery](../../../05-lampiran/glosarium.md#service-discovery) di Kubernetes, komunikasi internal berlatensi rendah via Spring gRPC, dan [Saga](../../../05-lampiran/glosarium.md#saga) kompensasi untuk transfer antarbank BI-FAST.

Seluruh contoh kode di folder `kode/bank-micro/` dan `solusi/` dirancang sebagai laboratorium simulasi *in-memory* yang berjalan offline tanpa Docker, Kafka, atau database terpisah. Pemisahan ini disengaja agar Anda dapat menguji logika Saga, Outbox, dan Gateway routing dalam hitungan detik di mesin lokal, sambil memahami dengan jelas komponen infrastruktur terdistribusi apa saja yang menggantikan struktur *in-memory* tersebut saat sistem dijalankan di lingkungan production.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengevaluasi kelayakan pemecahan modular monolith menjadi microservices di sistem perbankan berdasarkan kopling transaksi, kebutuhan skalabilitas independen, dan risiko konsistensi neraca (`J-19`).
2. Merancang arsitektur [API Gateway](../../../05-lampiran/glosarium.md#api-gateway) menggunakan pola routing berbasis prefix path serta menjamin propagasi header `X-Trace-Id` untuk [distributed tracing](../../../05-lampiran/glosarium.md#distributed-tracing).
3. Membandingkan mekanisme [Service Discovery](../../../05-lampiran/glosarium.md#service-discovery) dan manajemen konfigurasi berbasis Kubernetes DNS + ConfigMap/Secret dengan pendekatan klasik Eureka dan Spring Cloud Config Server, serta memilih protokol Spring gRPC atau REST JSON sesuai karakteristik jalur komunikasi.
4. Mengimplementasikan [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern) untuk mencegah kegagalan [dual write](../../../05-lampiran/glosarium.md#dual-write) (`J-12`) dan menjelaskan peran Debezium Change Data Capture (CDC) serta [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) (`J-13`).
5. Mengimplementasikan pola [Saga](../../../05-lampiran/glosarium.md#saga) orchestration beserta langkah kompensasi (`RELEASE_HOLD`) dan penanganan status ambigu (`UNKNOWN`) untuk integrasi eksternal seperti BI-FAST (`BR-35`, `J-14`).

## Konsep

### Masalah yang diselesaikan

Pada tahap awal pengembangan **Bank Kenari (PT Bank Kenari Nusantara)**, pendekatan modular monolith dengan Spring Modulith memberikan keseimbangan terbaik: setiap [bounded context](../../../05-lampiran/glosarium.md#bounded-context) seperti `customer`, `account`, `transaction`, `approval`, dan `notification` memiliki batas paket yang jelas, namun masih berjalan dalam satu proses JVM dan berbagi satu transaksi ACID database. Masalah mulai muncul ketika beban sistem tumbuh tidak merata atau siklus rilis tim saling menghambat.

Bayangkan dua skenario nyata di operasional harian Bank Kenari. Pertama, saat kampanye gajian atau promo akhir bulan, volume pengiriman notifikasi email, push notification, dan SMS OTP melonjak sepuluh kali lipat dibandingkan mutasi rekening. Jika modul notifikasi masih menempel di dalam `corebanking-app`, lonjakan antrean atau kebocoran thread di modul notifikasi ikut menghabiskan pool koneksi dan memori JVM yang seharusnya melayani posting transaksi nasabah. Tim notifikasi juga terpaksa menunggu jadwal rilis *change-freeze* core banking hanya untuk memperbarui template pesan.

Kedua, ketika Bank Kenari menghubungkan sistem internalnya ke jaringan eksternal seperti BI-FAST, transaksi tidak lagi selesai dalam satu commit database lokal. Proses transfer antarbank harus menahan saldo nasabah terlebih dahulu, mengirim instruksi ke gateway BI-FAST melalui jaringan publik atau leased line, lalu mencatat jurnal final setelah menerima konfirmasi. Jika komunikasi jaringan ke BI-FAST putus di tengah jalan atau mengalami timeout, database lokal tidak bisa melakukan *rollback* otomatis seperti pada transaksi tunggal. Tanpa desain arsitektur terdistribusi yang tepat, tim bisa terjebak dalam dua bahaya ekstrem: memisahkan `account` dan `transaction` terlalu dini sehingga neraca tidak seimbang (`J-19`), atau menganggap timeout jaringan sebagai kegagalan definitif sehingga saldo dikembalikan padahal dana sudah terkirim ke bank tujuan (`J-14`).

### Kapan memecah modular monolith menjadi microservices

Kesalahan paling mahal dalam adopsi microservices adalah memecah sistem berdasarkan jumlah tabel atau nama entitas, bukan berdasarkan kopling transaksi dan batas kepemilikan data. Sebelum mengekstrak sebuah modul keluar dari `corebanking-app`, arsitek sistem harus memeriksa empat pertanyaan mendasar:

1. **Apakah dua modul harus berada dalam satu transaksi ACID?** Modul `account` (pengelola saldo rekening) dan `transaction` (pengelola jurnal pembukuan double-entry) memiliki invarian finansial yang ketat: setiap perubahan saldo nasabah harus berpasangan dengan entri jurnal yang seimbang pada saat yang sama. Memisahkan keduanya menjadi `account-service` dan `transaction-service` di jaringan yang berbeda akan menghilangkan jaminan atomisitas lokal (`J-19`). Selama belum ada alasan skalabilitas ekstrem yang memaksa dan mekanisme Saga kompensasi belum matang, keduanya wajib bertahan dalam satu unit deployment (`corebanking-app`).
2. **Apakah beban skalabilitasnya berbeda jauh?** Modul `notification` hanya bereaksi terhadap event transaksi yang sudah terjadi. Sifatnya *eventual consistency*: keterlambatan pengiriman notifikasi selama 1–2 detik masih dapat ditoleransi oleh bisnis, sementara lonjakan trafik notifikasi tidak boleh mengganggu latensi transfer.
3. **Apakah dependensi datanya bisa diputus total?** Dalam microservices, setiap service memiliki database atau skema privatnya sendiri (*database-per-service*). Service lain dilarang melakukan `JOIN` SQL langsung ke tabel milik service tetangga. Jika sebuah modul masih membutuhkan query `JOIN` lintas puluhan tabel milik modul lain setiap milidetik, modul tersebut belum siap diekstrak.
4. **Apakah tim siap menanggung biaya operasional terdistribusi?** Setiap service baru berarti pipeline CI/CD tambahan, pemantauan health check, pengelolaan kontrak API/event, dan debugging lintas jaringan.

Berdasarkan kriteria tersebut, Bank Kenari mengekstrak `notification-service` sebagai kandidat pertama karena keterkaitannya paling longgar. Ia hanya berperan sebagai konsumen pasif atas event transaksi yang diterbitkan ke Apache Kafka melalui mekanisme Outbox CDC.

Sebaliknya, memecah modul secara terburu-buru hanya demi mengikuti tren akan melahirkan **distributed monolith**: sebuah sistem yang sudah menanggung seluruh biaya kompleksitas jaringan, serialisasi, dan deployment terpisah, tetapi tetap tidak bisa di-deploy secara independen karena service A dan service B masih saling mengunci kontrak internal atau berbagi skema database yang sama. Jika sebuah perubahan fitur di modul `transaction` memaksa tim men-deploy ulang `account-service` dan `approval-service` secara bersamaan pada malam hari, artinya pemecahan tersebut gagal memberikan otonomi dan justru menurunkan reliabilitas.

```mermaid
flowchart LR
    CLIENT["Client / Teller"] --> GW["Spring Cloud Gateway"]
    GW -- "/api/v1/transfers/**" --> CORE["corebanking-app (Account + Transaction)"]
    GW -- "/api/v1/notifications/**" --> NOTIF["notification-service"]
    CORE -- "Outbox + Debezium CDC" --> KAFKA["Kafka"]
    KAFKA --> NOTIF
    CORE -- "Saga + Circuit Breaker" --> BIFAST["BI-FAST Simulator"]
```

Penting untuk membedakan ruang lingkup laboratorium di folder `kode/bank-micro/` dengan arsitektur production di atas. Di dalam `kode/bank-micro/`, seluruh simulasi Saga, penyimpanan saldo sementara, antrean event Outbox, dan evaluasi rute Gateway berjalan di dalam satu proses Spring Boot menggunakan struktur memori (`ConcurrentHashMap` dan `CopyOnWriteArrayList`). Pendekatan *in-memory* ini memungkinkan Anda memverifikasi aturan bisnis dan urutan langkah tanpa ketergantungan infrastruktur eksternal. Sebaliknya, di lingkungan production Bank Kenari, `corebanking-app` dan `notification-service` berjalan sebagai container terpisah pada node berbeda, berkomunikasi melalui jaringan via Kafka atau HTTP/gRPC, serta menyimpan state masing-masing ke instance PostgreSQL yang terisolasi.

### API Gateway dan propagasi trace ID

Begitu sebuah sistem dipecah menjadi lebih dari satu service, membiarkan aplikasi frontend mobile, web teller, atau mitra B2B memanggil alamat IP dan port masing-masing service secara langsung akan menciptakan kekacauan. Setiap perubahan lokasi service akan mematahkan client, kebijakan otentikasi JWT harus diduplikasi di setiap backend, dan pembatasan trafik (*rate limiting*) sulit ditegakkan secara seragam.

**API Gateway** bertindak sebagai pintu masuk tunggal (*single entry point*) bagi seluruh trafik eksternal menuju ekosistem backend. Di ekosistem Spring Boot, peran ini dijalankan oleh **Spring Cloud Gateway**. Tugas utama gateway meliputi:

- **Routing berbasis path dan predikat:** Meneruskan `/api/v1/transfers/**` ke `corebanking-app`, sedangkan `/api/v1/notifications/**` ke `notification-service`. Client cukup mengenal satu domain publik, misalnya `https://api.bankkenari.test`.
- **Cross-cutting concerns terpusat:** Validasi token OAuth2/JWT, terminasi TLS, *rate limiting* per nasabah atau per IP menggunakan Redis, serta normalisasi header keamanan sebelum request menyentuh service internal.
- **Injeksi dan propagasi Trace ID:** Dalam arsitektur terdistribusi, satu klik tombol "Transfer" dari aplikasi nasabah bisa memicu request ke gateway, berlanjut ke `corebanking-app`, menulis event ke Kafka, lalu diproses oleh `notification-service`. Tanpa pengenal unik yang ikut mengalir di setiap lompatan (*hop*), tim engineer tidak dapat menyatukan baris log yang tersebar di berbagai container.

Karena itulah gateway wajib memeriksa header pelacakan yang masuk (seperti `X-Trace-Id` atau standar W3C `traceparent` dari OpenTelemetry). Jika client tidak mengirimkan header tersebut, gateway langsung membangkitkan UUID baru dan menyuntikkannya ke request hilir. Service di belakangnya kemudian meneruskan `X-Trace-Id` yang sama ke log terstruktur (MDC), header panggilan HTTP/gRPC berikutnya, hingga ke metadata event Outbox di database.

Pada proyek simulasi `kode/bank-micro/`, logika pemilihan service tujuan dan penjaminan `X-Trace-Id` dimodelkan secara ringkas pada `GatewayRoutePolicy`:

```java
// File: kode/bank-micro/src/main/java/com/example/belajar/micro/GatewayRoutePolicy.java
package com.example.belajar.micro;

import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class GatewayRoutePolicy {
    public record ResolvedRoute(String targetService, String rewrittenPath, String traceId) {
    }

    public ResolvedRoute resolve(String requestPath, String incomingTraceId) {
        String traceId = (incomingTraceId == null || incomingTraceId.isBlank())
                ? UUID.randomUUID().toString()
                : incomingTraceId;

        if (requestPath.startsWith("/api/v1/notifications")) {
            return new ResolvedRoute("notification-service", requestPath, traceId);
        }
        if (requestPath.startsWith("/api/v1/transfers") || requestPath.startsWith("/api/v1/micro")) {
            return new ResolvedRoute("corebanking-app", requestPath, traceId);
        }
        throw new IllegalArgumentException("Rute gateway tidak dikenal: " + requestPath);
    }
}
```

Di production dengan Spring Cloud Gateway, aturan di atas tidak ditulis dengan blok `if` manual, melainkan dideklarasikan melalui `RouteLocator` atau konfigurasi `spring.cloud.gateway.server.webmvc.routes` (pada Spring Cloud Gateway Server WebMVC/WebFlux) yang dipadukan dengan *filter* global untuk menyuntikkan header pelacakan serta *circuit breaker* per rute agar kegagalan `notification-service` tidak memblokir worker thread milik gateway.

### Service Discovery, konfigurasi terpusat, dan Spring gRPC vs REST

Ketika `corebanking-app` atau `payment-gateway` berjalan dalam cluster dengan banyak replika container yang alamat IP-nya terus berubah saat *autoscaling* atau *rolling update*, hardcode alamat IP adalah anti-pattern. Sistem membutuhkan [Service Discovery](../../../05-lampiran/glosarium.md#service-discovery) untuk memetakan nama logis service ke alamat jaringan yang aktif saat itu.

Pada generasi awal Spring Cloud, tim harus menjalankan komponen tambahan berupa **Netflix Eureka** sebagai registry service dan **Spring Cloud Config Server** sebagai server konfigurasi terpusat berbasis Git. Namun, ketika Bank Kenari men-deploy aplikasi ke atas **Kubernetes** (yang akan dibahas mendalam di Bagian V), platform orkestrasi tersebut sudah menyediakan kedua kapabilitas itu secara bawaan:

| Aspek | Pendekatan Klasik (Spring Cloud) | Pendekatan Cloud-Native (Kubernetes) | Pertimbangan Pemilihan |
|---|---|---|---|
| Service Discovery | Eureka Server + Eureka Client di tiap JVM | Kubernetes `Service` DNS internal (mis. `http://notification-service:8080`) | DNS Kubernetes menghilangkan komponen registry tambahan yang harus dipelihara dan di-scale |
| Load Balancing | Client-side load balancing via Spring Cloud LoadBalancer | `kube-proxy` / eBPF / Service Mesh (Istio/Linkerd) | Pendekatan Kubernetes berlaku seragam lintas bahasa, tidak terikat library Java saja |
| Konfigurasi | Spring Cloud Config Server + refresh scope | Kubernetes `ConfigMap` dan `Secret` (atau External Secrets Operator) | Konfigurasi disuntikkan sebagai environment variable atau mounted file saat pod start |

Pemilihan pendekatan Kubernetes DNS dan ConfigMap membuat arsitektur Spring Boot jauh lebih ramping karena setiap microservice tidak perlu membawa dependency Eureka client maupun melakukan *heartbeat polling* ke registry server terpisah.

Selain penemuan alamat dan konfigurasi, arsitek juga harus menentukan protokol komunikasi sinkron antar-service internal. API publik yang dikonsumsi oleh aplikasi mobile, browser teller, atau mitra eksternal tetap menggunakan **REST JSON** karena sifatnya yang mudah dibaca manusia, didukung luas oleh firewall dan proxy HTTP, serta memiliki kontrak OpenAPI yang standar. Sebaliknya, untuk komunikasi sinkron internal berfrekuensi tinggi dan sensitif terhadap latensi—misalnya panggilan dari `payment-gateway` ke modul `transaction` untuk validasi limit atau otorisasi cepat—**Spring gRPC** berbasis [Protocol Buffers](../../../05-lampiran/glosarium.md#protocol-buffers) (Protobuf) menawarkan keunggulan signifikan:

- **Payload biner yang ringkas:** Protobuf men-serialize data jauh lebih kecil dibandingkan teks JSON, sehingga menghemat bandwidth jaringan internal dan beban CPU saat parsing.
- **Multiplexing HTTP/2:** Banyak panggilan paralel dapat dikirim melalui satu koneksi TCP persisten tanpa overhead *handshake* berulang.
- **Kontrak skema yang ketat:** File `.proto` menghasilkan kode client dan server secara otomatis dengan tipe data yang kuat (*strongly typed*), meminimalkan bug ketidakcocokan field saat tim berbeda melakukan deployment.

Meski demikian, jangan memaksakan komunikasi sinkron (baik REST maupun gRPC) untuk alur yang tidak membutuhkan jawaban detik itu juga. Setiap rantai panggilan sinkron antar-service mengalikan probabilitas kegagalan: jika 4 service saling memanggil secara sinkron dan masing-masing punya ketersediaan 99,9%, ketersediaan gabungan turun menjadi $0.999^4 \approx 99.6\%$. Untuk proses yang bisa dipisahkan secara waktu, gunakan komunikasi asinkron berbasis event.

### Transactional Outbox Pattern dan Debezium CDC

Salah satu jebakan paling sering terjadi saat beralih ke arsitektur berbasis event adalah **dual write** (`J-12`). Developer sering menulis kode service yang terlihat masuk akal: pertama menyimpan transaksi ke PostgreSQL (`accountRepository.save(...)`), lalu tepat di baris berikutnya memanggil `kafkaTemplate.send(...)`.

Mengapa pola ini berbahaya di production? Karena database relasional dan Apache Kafka adalah dua sistem terpisah tanpa transaksi terdistribusi di antara keduanya. Dua skenario kegagalan fatal bisa terjadi:

1. **Commit database berhasil, pengiriman Kafka gagal:** Tepat setelah `COMMIT` PostgreSQL selesai, jaringan ke broker Kafka putus atau pod aplikasi mati mendadak. Saldo nasabah sudah terpotong di database, tetapi `notification-service` dan sistem deteksi fraud tidak pernah menerima event transaksi tersebut.
2. **Pengiriman Kafka berhasil, commit database gagal:** Jika `kafkaTemplate.send(...)` dipanggil sebelum transaksi database di-commit, lalu terjadi *constraint violation* atau deadlock saat `COMMIT`, database melakukan rollback. Akibatnya, nasabah menerima notifikasi bahwa transfer berhasil padahal saldonya tidak pernah berubah.

Solusi standar industri untuk masalah ini adalah [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern). Alih-alih mengirim pesan langsung ke Kafka dari dalam kode bisnis, service menyimpan **perubahan state bisnis** dan **baris event baru ke tabel `outbox`** di dalam **satu transaksi ACID database yang sama**. Jika transaksi berhasil di-commit, keduanya pasti tersimpan secara atomik; jika gagal, keduanya ikut di-rollback.

Selanjutnya, bagaimana baris di tabel `outbox` berpindah ke Kafka? Ada dua mekanisme utama:

- **Polling Publisher:** Sebuah background job menjalankan query `SELECT ... FROM outbox WHERE published = false` secara berkala (misalnya setiap 500 ms), mengirim event ke Kafka, lalu menandai baris sebagai terkirim. Cara ini mudah diimplementasikan, tetapi menambah beban query berulang ke database utama dan menimbulkan latensi sesuai interval polling.
- **Change Data Capture (CDC) dengan Debezium:** Debezium membaca langsung *transaction log* (Write-Ahead Log / WAL pada PostgreSQL) tanpa membebani tabel bisnis dengan query polling. Ketika ada `INSERT` ke tabel `outbox`, komponen *Outbox Event Router* milik Debezium langsung mengekstrak payload, menentukan topic tujuan, menetapkan `aggregate_id` (seperti nomor rekening) sebagai Kafka partition key, lalu menerbitkannya ke Kafka secara near real-time. Jika connector Debezium sempat berhenti atau di-pause untuk maintenance, seluruh event tetap aman tersimpan di WAL/tabel `outbox` dan akan dialirkan berurutan begitu connector aktif kembali. Pola populer di PostgreSQL adalah langsung menjalankan `DELETE` pada baris `outbox` segera setelah `INSERT` dalam transaksi yang sama atau secara periodik: karena WAL merekam kedua operasi tersebut, Debezium tetap menangkap event `INSERT`-nya sementara ukuran tabel `outbox` di disk tetap mendekati nol baris.

Penggunaan Outbox + CDC memberikan jaminan **at-least-once delivery**: sebuah event dijamin pasti terkirim minimal satu kali ke Kafka, tetapi pada kondisi restart connector atau gangguan jaringan, event yang sama bisa terkirim lebih dari satu kali. Oleh karena itu, sisi konsumen seperti `notification-service` wajib menerapkan pola [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) (`J-13`) dengan mencatat `event_id` ke tabel `processed_event` dalam satu transaksi bersama aksi pemrosesannya. Selain itu, menetapkan nomor rekening sebagai key partisi Kafka (`J-20`) menjamin seluruh event milik rekening yang sama diproses secara berurutan oleh satu consumer partition.

### Saga Pattern: Orchestration vs Choreography dan jebakan timeout

Saat sebuah proses bisnis Bank Kenari melintasi batas layanan internal dan sistem eksternal—seperti transfer antarbank melalui jaringan **BI-FAST**—kita tidak bisa menggunakan transaksi database tunggal maupun protokol *Two-Phase Commit (2PC)* yang lambat dan rentan mengunci resource lintas jaringan. Di sinilah pola [Saga](../../../05-lampiran/glosarium.md#saga) digunakan. Saga memecah satu proses bisnis panjang menjadi rangkaian transaksi lokal berurutan, di mana setiap langkah memiliki **langkah kompensasi** (*compensating transaction*) untuk membatalkan dampak bisnisnya jika langkah berikutnya gagal.

Ada dua gaya koordinasi Saga:

1. **Choreography:** Tidak ada koordinator pusat. Setiap service mendengarkan event dari Kafka, menjalankan transaksi lokalnya, lalu menerbitkan event baru untuk memicu service berikutnya. Gaya ini cocok untuk alur pendek dengan 2–3 service yang longgar, tetapi menjadi sangat sulit dilacak dan rentan terhadap ketergantungan melingkar jika alurnya berkembang menjadi 6–7 langkah.
2. **Orchestration:** Sebuah komponen koordinator pusat (*Saga Orchestrator*) mengarahkan setiap langkah secara eksplisit dan memutuskan kapan harus menjalankan kompensasi. Untuk transaksi finansial kritis seperti transfer BI-FAST, **orchestration lebih disarankan** karena alur status, batas waktu, dan jejak auditnya tersentralisasi dan mudah dibaca oleh tim engineer maupun auditor perbankan.

Pada alur transfer BI-FAST di `BiFastTransferSagaService`, orchestrator menjalankan tiga langkah utama:
- `RESERVE_BALANCE`: Mengurangi saldo tersedia (*available balance*) dan memindahkan nominal ke saldo tertahan (*held balance*) agar dana tidak bisa dipakai ganda untuk transfer lain selama proses berlangsung.
- `SEND_BIFAST`: Mengirim instruksi transfer ke gateway BI-FAST.
- `CONFIRM_POSTING`: Jika BI-FAST merespons sukses, saldo tertahan dibebaskan sebagai posting final dan event `corebanking.transaction.posted.v1` dicatat ke `outbox` untuk memicu notifikasi. Jika BI-FAST mengembalikan penolakan bisnis yang definitif (misalnya rekening tujuan tidak ditemukan atau limit harian terlampaui), orchestrator segera menjalankan kompensasi `RELEASE_HOLD` untuk mengembalikan dana dari *held balance* ke *available balance*.

```mermaid
sequenceDiagram
    participant C as Client / Teller
    participant S as Saga Orchestrator
    participant B as BI-FAST Gateway
    participant O as Outbox / Kafka

    C->>S: POST /api/v1/micro/saga/bifast
    S->>S: RESERVE_BALANCE (hold dana)
    alt Gateway Sukses
        S->>B: SEND_BIFAST
        B-->>S: ACK Sukses
        S->>S: CONFIRM_POSTING
        S->>O: Tulis OutboxEvent
        S-->>C: SagaStatus.COMPLETED
    else Gateway Gagal Definitif
        S->>B: SEND_BIFAST
        B-->>S: NACK / Error Definitif
        S->>S: RELEASE_HOLD (kompensasi)
        S-->>C: SagaStatus.COMPENSATED
    end
```

Berikut implementasi inti di `BiFastTransferSagaService.java` yang memodelkan langkah reservasi, konfirmasi, kompensasi, dan pencatatan Outbox beserta propagasi `traceId`:

```java
// File: kode/bank-micro/src/main/java/com/example/belajar/micro/BiFastTransferSagaService.java
        // Langkah 1: Reserve balance
        availableBalances.put(cmd.accountNumber(), current.subtract(cmd.amount()));
        heldBalances.put(cmd.accountNumber(), heldBalances.getOrDefault(cmd.accountNumber(), BigDecimal.ZERO).add(cmd.amount()));

        String sagaId = UUID.randomUUID().toString();
        if (cmd.simulateGatewayFailure()) {
            // Kompensasi: Release hold agar saldo kembali utuh
            heldBalances.put(cmd.accountNumber(), heldBalances.get(cmd.accountNumber()).subtract(cmd.amount()));
            availableBalances.put(cmd.accountNumber(), availableBalances.get(cmd.accountNumber()).add(cmd.amount()));
            return new SagaResult(
                    sagaId,
                    SagaStatus.COMPENSATED,
                    List.of("RESERVE_BALANCE", "SEND_BIFAST_FAILED", "RELEASE_HOLD"),
                    availableBalances.get(cmd.accountNumber()),
                    traceId
            );
        }

        // Langkah 3: Confirm posting & tulis Outbox untuk notification-service
        heldBalances.put(cmd.accountNumber(), heldBalances.get(cmd.accountNumber()).subtract(cmd.amount()));
        outboxEvents.add(new OutboxEvent(
                UUID.randomUUID().toString(),
                "corebanking.transaction.posted.v1",
                cmd.accountNumber(),
                "BIFAST_SUCCESS:" + cmd.targetBankCode() + ":" + cmd.amount(),
                traceId,
                Instant.now()
        ));
        return new SagaResult(
                sagaId,
                SagaStatus.COMPLETED,
                List.of("RESERVE_BALANCE", "SEND_BIFAST", "CONFIRM_POSTING"),
                availableBalances.get(cmd.accountNumber()),
                traceId
        );
```

Namun, ada satu perbedaan krusial antara kegagalan bisnis yang definitif dengan **timeout jaringan**. Jika panggilan ke BI-FAST mengalami `SocketTimeoutException` atau HTTP 504 Gateway Timeout, orchestrator **tidak tahu** apakah instruksi transfer tersebut tidak pernah sampai ke BI-FAST atau sebenarnya sudah diproses sukses di bank tujuan namun responsnya terputus di jalan. Memicu kompensasi `RELEASE_HOLD` saat timeout akan "menciptakan uang" (`BR-35`, `J-14`): pengirim mendapat uangnya kembali sementara penerima juga menerima dana tersebut. Di production, kondisi timeout harus menghentikan Saga pada status `UNKNOWN` (dana tetap dalam status *hold*), dilindungi oleh [Circuit Breaker](../../../05-lampiran/glosarium.md#circuit-breaker) agar antrean thread tidak habis menunggu gateway yang sedang lambat, dan diselesaikan melalui job rekonsiliasi (*status inquiry*) ke BI-FAST sebelum memutuskan `CONFIRM_POSTING` atau `RELEASE_HOLD`.

Selain timeout, arsitek juga harus memahami bahwa Saga **tidak menyediakan properti Isolation (huruf I dalam ACID)**. Karena transaksi lokal `RESERVE_BALANCE` langsung di-commit ke database sebelum `SEND_BIFAST` selesai, request lain yang berjalan paralel bisa melihat perubahan saldo tersebut. Itulah alasan mengapa pemisahan antara `availableBalances` dan `heldBalances` (sering disebut pola *semantic lock*) wajib diterapkan: nasabah tidak dapat menarik atau mentransfer ulang dana yang sedang berada di `heldBalances` oleh Saga lain, dan mutasi final baru diakui setelah langkah `CONFIRM_POSTING` selesai.

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek `kode/bank-micro/` dari struktur build Maven hingga pengujian integrasi menggunakan `MockMvc`. Ingat kembali bahwa proyek ini adalah laboratorium *in-memory* untuk memvalidasi logika Saga, Outbox, dan Gateway routing secara cepat di lokal sebelum diintegrasikan dengan PostgreSQL, Debezium, dan Kafka pada capstone.

### Langkah 1 · Memahami struktur proyek bank-micro

Buka file `kode/bank-micro/pom.xml` untuk melihat baseline versi dan dependency yang digunakan. Proyek ini memakai Spring Boot `4.2.0` dan Java `25`, dengan starter web MVC, validasi, serta test starter `spring-boot-starter-webmvc-test`.

```xml
<!-- File: kode/bank-micro/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-micro</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-micro</name>
    <description>Microservices &amp; Saga Transfer BI-FAST untuk Bank Kenari</description>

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

Entry point aplikasi berada di `BankMicroApplication.java` yang mengaktifkan auto-configuration dan component scan standar pada package `com.example.belajar.micro`:

```java
// File: kode/bank-micro/src/main/java/com/example/belajar/micro/BankMicroApplication.java
package com.example.belajar.micro;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankMicroApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankMicroApplication.class, args);
    }
}
```

### Langkah 2 · Mengimplementasikan Saga Orchestrator dan Outbox

Perhatikan file lengkap `BiFastTransferSagaService.java`. Pada konstruktor, layanan menginisialisasi rekening contoh `9010000017` dengan saldo tersedia Rp10.000.000 (`BigDecimal("10000000")`) dan saldo tertahan `BigDecimal.ZERO`. Sesuai aturan domain finansial, nilai uang selalu memakai `BigDecimal` tanpa tipe floating-point.

```java
// File: kode/bank-micro/src/main/java/com/example/belajar/micro/BiFastTransferSagaService.java
package com.example.belajar.micro;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Service;

@Service
public class BiFastTransferSagaService {
    private final Map<String, BigDecimal> availableBalances = new ConcurrentHashMap<>();
    private final Map<String, BigDecimal> heldBalances = new ConcurrentHashMap<>();
    private final List<OutboxEvent> outboxEvents = new CopyOnWriteArrayList<>();

    public BiFastTransferSagaService() {
        availableBalances.put("9010000017", new BigDecimal("10000000"));
        heldBalances.put("9010000017", BigDecimal.ZERO);
    }

    public enum SagaStatus {
        COMPLETED,
        COMPENSATED
    }

    public record SagaCommand(String accountNumber, String targetBankCode, BigDecimal amount, boolean simulateGatewayFailure, String traceId) {
    }

    public record OutboxEvent(String eventId, String topic, String key, String payload, String traceId, Instant createdAt) {
    }

    public record SagaResult(String sagaId, SagaStatus status, List<String> steps, BigDecimal availableBalance, String traceId) {
    }

    public SagaResult executeBiFastSaga(SagaCommand cmd) {
        if (cmd.amount() == null || cmd.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal transfer harus positif");
        }
        String traceId = (cmd.traceId() == null || cmd.traceId().isBlank())
                ? UUID.randomUUID().toString()
                : cmd.traceId();
        BigDecimal current = availableBalances.get(cmd.accountNumber());
        if (current == null || current.compareTo(cmd.amount()) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
        }

        // Langkah 1: Reserve balance
        availableBalances.put(cmd.accountNumber(), current.subtract(cmd.amount()));
        heldBalances.put(cmd.accountNumber(), heldBalances.getOrDefault(cmd.accountNumber(), BigDecimal.ZERO).add(cmd.amount()));

        String sagaId = UUID.randomUUID().toString();
        if (cmd.simulateGatewayFailure()) {
            // Kompensasi: Release hold agar saldo kembali utuh
            heldBalances.put(cmd.accountNumber(), heldBalances.get(cmd.accountNumber()).subtract(cmd.amount()));
            availableBalances.put(cmd.accountNumber(), availableBalances.get(cmd.accountNumber()).add(cmd.amount()));
            return new SagaResult(
                    sagaId,
                    SagaStatus.COMPENSATED,
                    List.of("RESERVE_BALANCE", "SEND_BIFAST_FAILED", "RELEASE_HOLD"),
                    availableBalances.get(cmd.accountNumber()),
                    traceId
            );
        }

        // Langkah 3: Confirm posting & tulis Outbox untuk notification-service
        heldBalances.put(cmd.accountNumber(), heldBalances.get(cmd.accountNumber()).subtract(cmd.amount()));
        outboxEvents.add(new OutboxEvent(
                UUID.randomUUID().toString(),
                "corebanking.transaction.posted.v1",
                cmd.accountNumber(),
                "BIFAST_SUCCESS:" + cmd.targetBankCode() + ":" + cmd.amount(),
                traceId,
                Instant.now()
        ));
        return new SagaResult(
                sagaId,
                SagaStatus.COMPLETED,
                List.of("RESERVE_BALANCE", "SEND_BIFAST", "CONFIRM_POSTING"),
                availableBalances.get(cmd.accountNumber()),
                traceId
        );
    }

    public List<OutboxEvent> outboxEvents() {
        return List.copyOf(outboxEvents);
    }
}
```

Beberapa detail penting pada kode di atas:
- Validasi awal memastikan nominal positif dan saldo mencukupi sesuai aturan bisnis `BR-04` sebelum dana ditahan.
- Jika `traceId` kosong, layanan otomatis membuat UUID agar jejak eksekusi tidak pernah terputus.
- Saat transfer sukses, `OutboxEvent` memakai `cmd.accountNumber()` sebagai field `key` agar di Kafka seluruh event rekening tersebut masuk ke partisi yang sama (`J-20`), dan menyertakan `traceId` agar `notification-service` dapat melanjutkan konteks pelacakan yang sama.
- Saat `simulateGatewayFailure` bernilai `true`, tidak ada `OutboxEvent` transaksi sukses yang ditulis, dan `heldBalances` langsung dikembalikan ke `availableBalances` melalui langkah kompensasi `RELEASE_HOLD`.

### Langkah 3 · Menambahkan kebijakan routing API Gateway dan Trace ID

`GatewayRoutePolicy.java` memetakan prefix path permintaan ke nama service tujuan melalui method `resolve(String requestPath, String incomingTraceId)` yang mengembalikan record `ResolvedRoute(targetService, rewrittenPath, traceId)`. Jika permintaan datang dengan prefix `/api/v1/notifications`, rute diarahkan ke `notification-service`; sedangkan `/api/v1/transfers` dan `/api/v1/micro` diarahkan ke `corebanking-app`. Apabila path tidak cocok dengan daftar yang terdaftar, method melempar `IllegalArgumentException` sehingga gateway menolak trafik liar lebih awal sebelum menyentuh layanan internal. Header `X-Trace-Id` yang bernilai `null` atau `isBlank()` otomatis diisi UUID baru agar setiap request tetap memiliki identitas pelacakan.

### Langkah 4 · Mengekspos endpoint simulasi lewat MicroController

`MicroController.java` menyuntikkan `BiFastTransferSagaService` dan `GatewayRoutePolicy` melalui constructor injection, lalu menyediakan tiga endpoint REST di bawah prefix `/api/v1/micro`:
- `POST /api/v1/micro/saga/bifast` menerima body `BiFastRequest` dan header opsional `@RequestHeader(value = "X-Trace-Id", required = false)` untuk memicu eksekusi Saga transfer BI-FAST.
- `GET /api/v1/micro/outbox` mengembalikan salinan daftar `OutboxEvent` yang telah tercatat di memori untuk memverifikasi bahwa event hanya diterbitkan ketika Saga berstatus `COMPLETED`.
- `GET /api/v1/micro/gateway/resolve` menerima parameter query `@RequestParam String path` dan header opsional `X-Trace-Id` untuk menguji keputusan routing dari `GatewayRoutePolicy`.

```java
// File: kode/bank-micro/src/main/java/com/example/belajar/micro/MicroController.java
package com.example.belajar.micro;

import com.example.belajar.micro.BiFastTransferSagaService.OutboxEvent;
import com.example.belajar.micro.BiFastTransferSagaService.SagaCommand;
import com.example.belajar.micro.BiFastTransferSagaService.SagaResult;
import com.example.belajar.micro.GatewayRoutePolicy.ResolvedRoute;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/micro")
public class MicroController {
    private final BiFastTransferSagaService sagaService;
    private final GatewayRoutePolicy gatewayPolicy;

    public MicroController(BiFastTransferSagaService sagaService, GatewayRoutePolicy gatewayPolicy) {
        this.sagaService = sagaService;
        this.gatewayPolicy = gatewayPolicy;
    }

    public record BiFastRequest(String accountNumber, String targetBankCode, BigDecimal amount, boolean simulateFailure) {
    }

    @PostMapping("/saga/bifast")
    public SagaResult triggerBiFast(
            @RequestHeader(value = "X-Trace-Id", required = false) String traceId,
            @RequestBody BiFastRequest req
    ) {
        return sagaService.executeBiFastSaga(
                new SagaCommand(req.accountNumber(), req.targetBankCode(), req.amount(), req.simulateFailure(), traceId)
        );
    }

    @GetMapping("/outbox")
    public List<OutboxEvent> listOutbox() {
        return sagaService.outboxEvents();
    }

    @GetMapping("/gateway/resolve")
    public ResolvedRoute resolveRoute(
            @RequestParam String path,
            @RequestHeader(value = "X-Trace-Id", required = false) String traceId
    ) {
        return gatewayPolicy.resolve(path, traceId);
    }
}
```

### Langkah 5 · Menulis integration test dengan MockMvc

Kelas uji `BankMicroApplicationTests.java` memverifikasi tiga perilaku inti dalam satu skenario berurutan:
1. Transfer BI-FAST sebesar Rp1.500.000 dengan `simulateFailure: false` dan header `X-Trace-Id: trace-kenari-001` menghasilkan status `COMPLETED`, sisa saldo Rp8.500.000, serta menulis 1 `OutboxEvent` dengan `traceId` yang sama.
2. Transfer berikutnya sebesar Rp2.000.000 dengan `simulateFailure: true` menghasilkan status `COMPENSATED` dan saldo tetap utuh Rp8.500.000.
3. Resolusi path `/api/v1/notifications/email` mengembalikan target `notification-service` dengan `traceId` tetap terjaga.

```java
// File: kode/bank-micro/src/test/java/com/example/belajar/micro/BankMicroApplicationTests.java
package com.example.belajar.micro;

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
class BankMicroApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void sagaSuksesMencatatOutboxDenganTraceIdDanKompensasiMengembalikanSaldo() throws Exception {
        mockMvc.perform(post("/api/v1/micro/saga/bifast")
                        .header("X-Trace-Id", "trace-kenari-001")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\",\"targetBankCode\":\"991\",\"amount\":1500000,\"simulateFailure\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.availableBalance").value(8500000))
                .andExpect(jsonPath("$.traceId").value("trace-kenari-001"));

        mockMvc.perform(get("/api/v1/micro/outbox"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].traceId").value("trace-kenari-001"));

        mockMvc.perform(post("/api/v1/micro/saga/bifast")
                        .header("X-Trace-Id", "trace-kenari-002")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\",\"targetBankCode\":\"991\",\"amount\":2000000,\"simulateFailure\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPENSATED"))
                .andExpect(jsonPath("$.availableBalance").value(8500000));
    }

    @Test
    void gatewayRouteResolverMemetakanServiceTujuan() throws Exception {
        mockMvc.perform(get("/api/v1/micro/gateway/resolve")
                        .param("path", "/api/v1/notifications/email")
                        .header("X-Trace-Id", "trace-gw-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetService").value("notification-service"))
                .andExpect(jsonPath("$.traceId").value("trace-gw-1"));
    }
}
```

### Menjalankan dan menguji

Jalankan skrip uji otomatis dari folder modul `39-microservices` menggunakan PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan pada akhir log pengujian:

```text
:: Spring Boot ::                (v4.2.0)
...
Started BankMicroApplicationTests in ... seconds
LULUS bank-micro
```

Anda juga dapat menjalankan aplikasi secara interaktif lalu menguji endpoint-nya memakai PowerShell `Invoke-RestMethod`:

```powershell
Push-Location .\kode\bank-micro
.\mvnw.cmd spring-boot:run
```

Di jendela PowerShell lain:

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/v1/micro/saga/bifast" `
  -Headers @{ "X-Trace-Id" = "trace-manual-01" } `
  -ContentType "application/json" `
  -Body '{"accountNumber":"9010000017","targetBankCode":"991","amount":500000,"simulateFailure":false}'
```

## Konvensi & best practice production

Tim backend perbankan yang mengoperasikan microservices di production menegakkan beberapa konvensi ketat agar kompleksitas terdistribusi tetap terkendali:

1. **Database-per-service dan larangan akses lintas skema:** Setiap microservice memiliki kredensial database atau skema tersendiri. Service lain hanya boleh berinteraksi melalui API publik (REST/gRPC) atau event Kafka, tidak pernah melakukan query SQL langsung ke tabel milik service lain.
2. **Enforce batas modul sebelum ekstraksi dengan ArchUnit / Spring Modulith:** Sebelum memisah sebuah modul menjadi repo atau service baru, pastikan dependensi antar-paket di dalam monolith sudah bersih dari siklus dan pelanggaran akses internal menggunakan tes arsitektur otomatis.
3. **Outbox + CDC dan Idempotency Key wajib di jalur transaksi:** Setiap proses bisnis yang memicu event lintas service harus menulis ke tabel outbox dalam transaksi database lokal yang sama, lalu konsumennya harus menjaga idempotency. Pada sisi penerima request HTTP dari client atau mitra, endpoint mutasi seperti transfer wajib menerima header `Idempotency-Key` yang disimpan bersama hash payload dan responsnya selama periode retensi tertentu. Jika jaringan terputus dan client mengirim ulang request dengan key yang sama, server mengembalikan respons pertama tanpa memotong saldo nasabah untuk kedua kalinya.

> [!IMPORTANT]
> **Di production:** Selalu gunakan [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern) (Debezium CDC atau polling) dan [Idempotency Key](../../../05-lampiran/glosarium.md#idempotency-key) pada setiap langkah Saga. Jangan melakukan dual write (simpan DB lalu panggil Kafka langsung) karena crash di antara keduanya menyebabkan kehilangan event permanen (`J-12`).

4. **Propagasi konteks pelacakan dan log terstruktur:** Gunakan standar OpenTelemetry (`traceparent` / `X-Trace-Id`) pada setiap HTTP client, gRPC interceptor, dan Kafka record header. Di Kubernetes, log JSON dari berbagai pod dikumpulkan ke satu agregator (seperti Loki atau Elasticsearch) sehingga seluruh perjalanan satu transaksi dapat ditelusuri dengan satu query `traceId`. Pastikan setiap baris log menyertakan `traceId`, `sagaId`, dan nama service, tetapi tetap menyamarkan (masking) data sensitif nasabah seperti NIK atau nomor rekening penuh.
5. **Skema event yang kompatibel ke belakang (*backward-compatible*):** Saat menambah field baru pada payload event Outbox seperti `corebanking.transaction.posted.v1`, jadikan field tersebut opsional bagi consumer lama, atau terbitkan versi topic baru (`.v2`) jika ada perubahan yang memecah kontrak.
6. **Liveness dan readiness probe yang terpisah:** Di Kubernetes, pisahkan endpoint `/actuator/health/liveness` (menandakan proses JVM hidup dan tidak deadlock) dari `/actuator/health/readiness` (menandakan service siap menerima trafik karena koneksi database dan Kafka sudah siap). Gateway hanya boleh merutekan trafik ke pod yang status readiness-nya `UP`, sehingga proses *rolling deployment* tidak menjatuhkan request nasabah.

## Kesalahan umum (anti-pattern)

### 1. Memisah account dan transaction tanpa Saga kompensasi (J-19)

```java
// File: Pseudo-code, tidak untuk dijalankan (salah)
public void transferAcrossServices(String fromAccount, String toAccount, BigDecimal amount) {
    accountClient.debit(fromAccount, amount);       // Panggilan HTTP ke account-service (berhasil)
    transactionClient.postJournal(fromAccount, toAccount, amount); // Gagal timeout / 500!
}
```

Akibatnya: Saldo rekening nasabah sudah berkurang di `account-service`, tetapi jurnal double-entry gagal tercatat di `transaction-service`. Neraca bank menjadi tidak seimbang dan audit harian gagal melakukan rekonsiliasi.

```java
// File: Pseudo-code, tidak untuk dijalankan (benar)
// Pertahankan account & transaction dalam satu transaksi ACID di corebanking-app,
// atau terapkan Saga orchestration dengan langkah kompensasi eksplisit bila dipisah.
@Transactional
public void transferWithinCoreBanking(String fromAccount, String toAccount, BigDecimal amount) {
    accountLedger.debit(fromAccount, amount);
    journalRepository.postBalancedEntry(fromAccount, toAccount, amount);
}
```

### 2. Dual write ke database dan Kafka secara langsung (J-12)

```java
// File: Pseudo-code, tidak untuk dijalankan (salah)
@Transactional
public void confirmPosting(Transaction tx) {
    transactionRepository.save(tx);
    kafkaTemplate.send("corebanking.transaction.posted.v1", tx.getAccountNumber(), tx.toEvent());
}
```

Akibatnya: Jika broker Kafka sedang tidak dapat dijangkau sesaat setelah database di-commit, atau sebaliknya jika `COMMIT` database gagal setelah pesan terlanjur dikirim ke Kafka, data antara database core banking dan service konsumen (`notification-service`, `fraud-service`) menjadi tidak sinkron secara permanen.

```java
// File: Pseudo-code, tidak untuk dijalankan (benar)
@Transactional
public void confirmPosting(Transaction tx) {
    transactionRepository.save(tx);
    // Disimpan dalam transaksi PostgreSQL yang sama; Debezium CDC menerbitkan ke Kafka
    outboxRepository.save(OutboxEvent.from(tx));
}
```

### 3. Menganggap timeout ke gateway eksternal sebagai kegagalan definitif (J-14)

```java
// File: Pseudo-code, tidak untuk dijalankan (salah)
try {
    biFastClient.sendTransfer(cmd);
    confirmPosting(cmd);
} catch (ResourceAccessException timeoutEx) {
    // BAHAYA: Timeout diperlakukan sama seperti penolakan bisnis!
    releaseHold(cmd.accountNumber(), cmd.amount());
}
```

Akibatnya: Jika instruksi transfer sebenarnya sudah masuk dan diproses sukses oleh bank tujuan tetapi respons ACK terputus di jaringan, pengembalian saldo (`releaseHold`) membuat dana nasabah tetap utuh di Bank Kenari sekaligus bertambah di bank tujuan—secara efektif "menciptakan uang" (`BR-35`).

```java
// File: Pseudo-code, tidak untuk dijalankan (benar)
try {
    biFastClient.sendTransfer(cmd);
    confirmPosting(cmd);
} catch (BiFastBusinessRejectedException rejected) {
    releaseHold(cmd.accountNumber(), cmd.amount()); // Aman dikompensasi: penolakan definitif
} catch (ResourceAccessException timeoutEx) {
    markSagaUnknownAndScheduleInquiry(cmd); // Dana tetap di-hold hingga inquiry rekonsiliasi jelas
}
```

> [!WARNING]
> **Jebakan:** Menganggap timeout jaringan ke BI-FAST sebagai kegagalan (`FAILED`) lalu langsung mengembalikan dana nasabah dapat "menciptakan uang" jika transaksi ternyata sukses di bank tujuan (`BR-35`, `J-14`). Gunakan status `UNKNOWN` + rekonsiliasi inquiry, serta lindungi jalur keluar dengan [Circuit Breaker](../../../05-lampiran/glosarium.md#circuit-breaker).

### 4. Mengabaikan idempotency key dan ordering key di Kafka (J-13, J-20)

```java
// File: Pseudo-code, tidak untuk dijalankan (salah)
@KafkaListener(topics = "corebanking.transaction.posted.v1")
public void onTransactionPosted(TransactionEvent event) {
    // Tidak cek apakah event.eventId() sudah pernah diproses!
    notificationSender.sendEmail(event.accountNumber(), event.message());
}
```

Akibatnya: Saat terjadi *rebalance* consumer Kafka atau retry dari Outbox CDC, nasabah menerima email dan SMS notifikasi ganda untuk satu transaksi yang sama. Selain itu, jika event diterbitkan ke Kafka tanpa partition key berupa nomor rekening, dua mutasi beruntun pada rekening yang sama bisa mendarat di partisi berbeda dan diproses terbalik urutannya.

```java
// File: Pseudo-code, tidak untuk dijalankan (benar)
@KafkaListener(topics = "corebanking.transaction.posted.v1")
@Transactional
public void onTransactionPosted(TransactionEvent event) {
    if (processedEventRepository.existsById(event.eventId())) {
        return; // Abaikan duplikat dengan aman
    }
    notificationSender.sendEmail(event.accountNumber(), event.message());
    processedEventRepository.save(new ProcessedEvent(event.eventId(), Instant.now()));
}
```

## Di dunia nyata

Pada sistem perbankan modern di Indonesia seperti **Bank Kenari (PT Bank Kenari Nusantara)**, evolusi arsitektur hampir selalu berjalan dari monolith terstruktur ke modular monolith, lalu berlanjut ke *selective microservices*—bukan langsung memecah semua fitur menjadi puluhan layanan kecil. Di dunia nyata, tim core banking mempertahankan modul `customer`, `account`, `transaction`, `approval`, dan `audit` di dalam satu runtime terpadu agar konsistensi pembukuan double-entry tetap dijamin oleh transaksi ACID lokal serta mudah diaudit oleh regulator seperti OJK dan Bank Indonesia.

Sebaliknya, komponen yang paling sering dipisahkan menjadi microservice tersendiri adalah layanan yang berhadapan dengan kanal eksternal bervolume tinggi atau bersifat *event-driven*:
- **Notification Service:** Menangani pengiriman email, push notification mobile banking, dan gateway SMS/WhatsApp OTP yang sangat sensitif terhadap lonjakan trafik saat promo atau jam sibuk.
- **Payment Gateway Adapter (BI-FAST / QRIS / SNAP BI):** Menangani protokol eksternal spesifik, penandatanganan digital asimetris/simetris, pembatasan rate mitra, serta pola Circuit Breaker dan status `UNKNOWN` ketika jaringan antarbank mengalami latensi tinggi.
- **Statement / Reporting Service:** Membaca proyeksi data transaksi dari event Kafka (selaras dengan pola CQRS di Modul 38) untuk menghasilkan mutasi bulanan PDF tanpa membebani database transaksi inti.

Dengan pemisahan selektif ini, Bank Kenari memperoleh fleksibilitas deployment independen pada layanan yang paling sering berubah dan paling berisiko mengalami lonjakan beban, tanpa mengorbankan integritas neraca keuangan inti. Saat audit operasional atau investigasi keluhan nasabah berlangsung, tim operasi cukup memasukkan satu nilai `X-Trace-Id` ke dasbor log terpusat untuk melihat seluruh rangkaian: mulai dari masuknya request di API Gateway, reservasi saldo di `corebanking-app`, pengiriman ke jaringan BI-FAST, hingga konsumsi event oleh `notification-service`. Sementara itu, rekonsiliasi akhir hari (End-of-Day) membandingkan total mutasi di jurnal `corebanking-app` terhadap laporan settlement BI-FAST agar setiap transaksi berstatus `UNKNOWN` dapat dituntaskan secara deterministik.

## Latihan

Kerjakan 4 latihan berikut di direktori terpisah tanpa melihat folder `solusi/` terlebih dahulu, lalu jalankan masing-masing file menggunakan Java 25 single-file launcher (`& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea <NamaFile>.java`):

1. **[Dasar]** Implementasikan `BiFastSagaOrchestrator` yang menjalankan langkah `RESERVE_BALANCE -> SEND_BIFAST -> CONFIRM_POSTING` pada transfer sukses dan memicu langkah kompensasi `RELEASE_HOLD` bila pengiriman ke gateway BI-FAST gagal. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* Eksekusi `java -ea BiFastSagaOrchestrator.java` mencetak `LULUS: BiFastSagaOrchestrator`, saldo akhir kembali utuh pada skenario gagal dengan `hold == 0`, dan saldo berkurang pada skenario sukses.
2. **[Menengah]** Buat `OutboxCdcRouter` yang mensimulasikan jeda (*pause*) pada connector Debezium CDC sehingga event baru tetap tersimpan aman di daftar outbox, lalu otomatis terkirim lengkap ke log Kafka saat `resumeCdc()` dipanggil tanpa kehilangan atau menggandakan event. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Eksekusi `java -ea OutboxCdcRouter.java` mencetak `LULUS: OutboxCdcRouter`, log Kafka tetap kosong selama CDC di-pause, dan tepat berisi seluruh event tertunda setelah `resumeCdc()`.
3. **[Menengah]** Rancang `GatewayPathRouter` yang memetakan prefix `/api/v1/notifications` ke `notification-service`, `/api/v1/transfers` ke `corebanking-app`, melempar `IllegalArgumentException` untuk rute tidak dikenal, serta mengisi `X-Trace-Id` secara otomatis bila header belum ada. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Eksekusi `java -ea GatewayPathRouter.java` mencetak `LULUS: GatewayPathRouter` dan seluruh assertion untuk penerusan `traceId` yang ada maupun pembangkitan UUID baru lulus.
4. **[Tantangan]** Buat `ServiceDecompositionGuard` yang mengevaluasi proposal pemecahan service: mengizinkan ekstraksi `notification-service` dari `corebanking-app`, tetapi menolak pemisahan `account-service` dan `transaction-service` bila proposal belum menyertakan mekanisme Saga kompensasi (`J-19`). Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Eksekusi `java -ea ServiceDecompositionGuard.java` mencetak `LULUS: ServiceDecompositionGuard` dan melempar `IllegalStateException` ketika `account-service` dan `transaction-service` dipisah tanpa Saga kompensasi.

## Ringkasan

- Jangan memecah modular monolith menjadi microservices terlalu dini; pertahankan modul yang terikat transaksi ACID ketat seperti `account` dan `transaction` dalam satu unit deployment (`corebanking-app`), dan ekstrak modul yang longgar seperti `notification-service` terlebih dahulu.
- API Gateway (Spring Cloud Gateway) menyediakan pintu masuk tunggal untuk routing path, otentikasi terpusat, rate limiting, serta injeksi dan propagasi `X-Trace-Id` guna mendukung distributed tracing.
- Di lingkungan Kubernetes, DNS internal `Service` serta `ConfigMap`/`Secret` menggantikan kebutuhan Eureka dan Spring Cloud Config Server, sementara Spring gRPC berbasis Protobuf cocok untuk komunikasi sinkron internal berlatensi rendah.
- Pola Transactional Outbox yang dipadukan dengan Debezium CDC mencegah kegagalan dual write (`J-12`), selama sisi consumer menerapkan `processed_event` untuk idempotency (`J-13`) dan memakai nomor rekening sebagai partition key Kafka (`J-20`).
- Untuk transaksi lintas batas seperti transfer BI-FAST, gunakan Saga orchestration dengan kompensasi eksplisit (`RELEASE_HOLD`) hanya pada penolakan bisnis definitif; perlakukan timeout jaringan sebagai status `UNKNOWN` yang diselesaikan lewat rekonsiliasi inquiry (`BR-35`, `J-14`).

## Referensi resmi

- [Spring Cloud Gateway Documentation](https://docs.spring.io/spring-cloud-gateway/reference/index.html)
- [Spring gRPC Reference Documentation](https://docs.spring.io/spring-grpc/reference/index.html)
- [Spring Modulith Reference Documentation](https://docs.spring.io/spring-modulith/reference/)
- [Spring for Apache Kafka Reference](https://docs.spring.io/spring-kafka/reference/index.html)
- [Debezium Documentation: Outbox Event Router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html)
- [Kubernetes Documentation: DNS for Services and Pods](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/)
- [Resilience4j Documentation: CircuitBreaker](https://resilience4j.readme.io/docs/circuitbreaker)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini Core Banking Milestone M3](../../capstone-core-banking/README.md):

- [ ] Mengekstrak `notification-service` sebagai service terpisah yang mengonsumsi event transaksi dari Kafka secara idempoten (`processed_event`), sambil mempertahankan `account` dan `transaction` tetap terpadu di `corebanking-app` (atau mendokumentasikan ADR risikonya jika dipisah).
- [ ] Mengonfigurasi Outbox Pattern + Debezium CDC untuk menerbitkan event transaksi tanpa dual write (`J-12`) dengan key partisi berupa nomor rekening (`J-20`).
- [ ] Menerapkan routing API Gateway beserta propagasi header `X-Trace-Id` ke seluruh service hilir.
- [ ] Mengimplementasikan alur Saga kompensasi dan penanganan status `UNKNOWN` (`BR-35`, `J-14`) untuk simulasi transfer eksternal BI-FAST.

---

← [38 · CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [40 · GraphQL & Real-time](../40-graphql-dan-real-time/README.md) →
