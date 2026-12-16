# Modul 32 · Messaging & event-driven

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 25 & 31 (Transaksi, background jobs)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan komunikasi sinkron HTTP dengan arsitektur berbasis [event](../../../05-lampiran/glosarium.md#event) ([domain event](../../../05-lampiran/glosarium.md#domain-event), pola [pub-sub](../../../05-lampiran/glosarium.md#pub-sub), dan [eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency)).
2. Mengirim dan mengonsumsi pesan melalui [message broker](../../../05-lampiran/glosarium.md#message-broker) Apache Kafka menggunakan Spring for Apache Kafka (`KafkaTemplate` dan `@KafkaListener`) dengan partition key nomor rekening.
3. Menerapkan [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) (`outbox_event`) untuk menjamin pesan tidak hilang meski broker sempat tidak terjangkau saat commit database.
4. Membangun [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) (`processed_event`) menghadapi pengiriman [at-least-once](../../../05-lampiran/glosarium.md#at-least-once) dan mengarahkan pesan gagal berulang ke Dead Letter Topic (DLT).

---

## Konsep

### 1. Transactional Outbox & Kafka Partitioning

```mermaid
flowchart LR
    TX["Transaksi Posting Saldo"] --> DB[("DB: Ledger + outbox_event")]
    DB -->|"Polling (M2) / Debezium CDC (M3)"| KFK["Kafka: corebanking.transaction.posted.v1"]
    KFK -->|"Key = accountNumber"| CON["Idempotent Consumer (processed_event)"]
    CON -->|"Sukses"| NTF["Kirim Notifikasi Sekali"]
    CON -->|"Gagal 3x"| DLT["Dead Letter Topic (DLT)"]
```

- **Mengapa Outbox Pattern?** Memanggil `kafkaTemplate.send()` langsung di dalam handler transaksi berisiko inkonsistensi: jika database berhasil commit tetapi Kafka timeout, event hilang; sebaliknya jika Kafka terkirim tetapi database rollback, consumer menerima event palsu. Menyimpan baris `outbox_event` di transaksi database yang sama menjamin atomisitas.
- **Partition key `accountNumber`:** seluruh event milik rekening `9010000017` masuk ke partisi Kafka yang sama sehingga urutan kejadian terjaga untuk analisis fraud velocity (`BR-34`).

### 2. At-Least-Once, Idempotent Consumer & DLT

- **At-least-once delivery:** broker dapat mengirim event yang sama lebih dari satu kali saat consumer restart sebelum offset ter-commit. Consumer wajib mencatat `eventId` ke tabel `processed_event` sebelum mengirim notifikasi.
- **Dead Letter Topic (DLT):** jika pemrosesan gagal 3 kali berturut-turut, Spring Kafka `DefaultErrorHandler` + `DeadLetterPublishingRecoverer` memindahkan pesan ke topic `*.DLT` agar partisi tidak tersumbat.

> [!IMPORTANT]
> **Di production:** Gunakan `spring-kafka` dengan `acks=all`, `enable.idempotence=true` pada producer, `DeadLetterPublishingRecoverer` (3 kali percobaan dengan `FixedBackOff` atau `ExponentialBackOff`), serta unique constraint `event_id` di tabel `processed_event`.

> [!WARNING]
> **Jebakan:** Mengirim email notifikasi atau memicu mutasi eksternal tanpa memeriksa `processed_event` membuat nasabah menerima SMS/email ganda setiap kali terjadi rebalance consumer group Kafka.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-messaging`) yang mendemonstrasikan:

- `KenariOutboxMessagingService`: menyimpan `outbox_event` atomik, mendistribusikan ke topic `corebanking.transaction.posted.v1` dengan partition key `accountNumber`, menegakkan deduplikasi via `processed_event`, dan memindahkan event gagal 3x ke DLT.
- `KenariMessagingController`: `POST /api/v1/transactions/post-event`, `POST /api/v1/outbox/dispatch`, dan `GET /api/v1/messaging/stats`.
- `BankMessagingApplicationTests`: menguji dispatch outbox, pengiriman duplikat yang hanya memicu notifikasi satu kali, dan pemindahan ke DLT setelah 3 kali gagal.

```powershell
cd kode\bank-messaging
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Versikan nama topic:** gunakan format `corebanking.transaction.posted.v1` agar evolusi skema tidak memutus consumer lama.
- **Sertakan `eventId`, `occurredAt`, dan `correlationId`:** memudahkan pelacakan lintas service dan deduplikasi.
- **Monitor lag dan ukuran DLT:** pasang alert bila ada pesan masuk ke topic `.DLT`.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Mengirim ke Kafka langsung sebelum/sesudah commit DB tanpa outbox | Event hilang atau event hantu terkirim | Simpan ke tabel `outbox_event` dalam transaksi DB yang sama |
| Tidak memakai partition key `accountNumber` | Event debit dan reversal tiba tidak berurutan | Gunakan nomor rekening sebagai message key Kafka |
| Membuang pesan gagal tanpa DLT | Data transaksi atau notifikasi hilang diam-diam | Terapkan retry terbatas lalu kirim ke Dead Letter Topic |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, setiap transaksi setor atau transfer yang berhasil di-posting ke ledger juga menulis baris `outbox_event` dalam transaksi PostgreSQL yang sama. Publisher meneruskannya ke Kafka topic `corebanking.transaction.posted.v1` ber-key nomor rekening, sehingga service notifikasi mengirim email tepat satu kali meski broker mengirim ulang pesan.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `OutboxEventRelay` yang menandai status `PENDING` menjadi `PUBLISHED` setelah pengiriman berhasil.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `IdempotentEventConsumer` dengan himpunan `processed_event` untuk menjamin efek samping hanya berjalan sekali.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `DeadLetterRouter` yang memindahkan event ke DLT tepat pada kegagalan ke-3.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `AccountPartitionRouter` untuk memetakan `accountNumber` secara deterministik ke indeks partisi Kafka.

---

## Ringkasan dan Referensi resmi

- **Outbox pattern + Kafka partition key** menjamin event transaksi terbit atomik dan berurutan per rekening.
- **Idempotent consumer + DLT** menjaga pemrosesan at-least-once tetap aman dan dapat diaudit.
- Referensi resmi:
  - [Spring for Apache Kafka Reference](https://docs.spring.io/spring-kafka/reference/)
  - [Microservices.io: Transactional Outbox Pattern](https://microservices.io/patterns/data/transactional-outbox.html)

---

## Checkpoint capstone

- [x] Outbox event `outbox_event`, publisher ke topic `corebanking.transaction.posted.v1`, consumer idempoten (`processed_event`), dan DLT 3x gagal telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) →
