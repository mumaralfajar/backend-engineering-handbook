# Modul 32 · Messaging & event-driven

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±8 jam · **Prasyarat:** Modul 25 & 31 (Transaksi, background jobs)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memisahkan efek samping (log aktivitas, notifikasi) dari request handler utama menggunakan [Event](../../../05-lampiran/glosarium.md#event) dan [Domain event](../../../05-lampiran/glosarium.md#domain-event) (`@nestjs/event-emitter`).
2. Membedakan pola *request-response* (`@MessagePattern`) dan [Pub-sub](../../../05-lampiran/glosarium.md#pub-sub) (`@EventPattern`) pada transport [Message broker](../../../05-lampiran/glosarium.md#message-broker) NestJS microservices (NATS, RabbitMQ).
3. Menerapkan [Outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) agar penulisan state booking dan catatan event terjadi dalam satu transaksi database atomik.
4. Merancang [Idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) untuk menghadapi jaminan pengiriman [At-least-once](../../../05-lampiran/glosarium.md#at-least-once) dan memindahkan pesan gagal ke [DLQ](../../../05-lampiran/glosarium.md#dlq), memahami konsekuensi [Eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency).

---

## Konsep

### 1. Outbox Pattern & Idempotent Consumer

Mengirim pesan ke NATS/RabbitMQ langsung setelah `COMMIT` PostgreSQL punya celah klasik (*dual-write problem*): jika broker mati atau proses crash tepat setelah commit, event hilang selamanya. Sebaliknya, jika mengirim sebelum commit lalu transaksi rollback, consumer memproses booking yang sebenarnya tidak ada.

Solusinya adalah **Transactional Outbox**: simpan baris `OutboxEvent` di tabel PostgreSQL dalam transaksi yang sama dengan `Booking`. Proses relay terpisah membaca baris `PENDING` lalu mengirimkannya ke broker.

```mermaid
flowchart LR
    API["POST /v1/bookings"] -->|"1 Transaksi Atomik"| DB[("PostgreSQL: booking + outbox")]
    DB -->|"Relay Worker"| BRK{{"NATS / RabbitMQ"}}
    BRK -->|"At-least-once + eventId"| CON["Consumer Idempotent"]
    CON -->|"eventId baru"| LOG[("ActivityLog (MongoDB)")]
    CON -->|"eventId duplikat"| SKIP["Abaikan (No-Op)"]
    CON -->|"Payload rusak / gagal terus"| DLQ["Dead-Letter Queue"]
```

### 2. Envelope Event Standar & Event Emitter vs Microservices

- **`@nestjs/event-emitter`:** cocok untuk komunikasi asinkron di dalam satu proses monolith modular, tetapi event hilang bila proses crash sebelum listener selesai.
- **`@nestjs/microservices` (NATS / RabbitMQ):** mendukung `@EventPattern('booking.confirmed')` (fire-and-forget ke banyak subscriber) dan `@MessagePattern('billing.check')` (request-reply).
- **Idempotency berbasis `eventId`:** setiap event membawa `eventId` unik (misalnya ULID/UUIDv7). Consumer mencatat `eventId` yang sudah diproses sehingga pengiriman ulang 3 kali hanya menghasilkan tepat 1 catatan `ActivityLog`.

> [!IMPORTANT]
> **Di production:** Gunakan `SELECT ... FOR UPDATE SKIP LOCKED` pada worker outbox relay agar beberapa instance relay tidak mengirim event yang sama berulang kali secara bersamaan, dan simpan `processed_events(event_id PRIMARY KEY)` untuk menegakkan deduplikasi secara atomik di sisi consumer.

> [!WARNING]
> **Jebakan:** Menulis `ActivityLog` ke MongoDB langsung di dalam HTTP request handler `POST /v1/bookings` membuat latensi booking melambat dan berisiko gagal saat MongoDB sedang lambat, padahal activity log bersifat eventual consistency. Pindahkan penulisan activity log ke consumer event.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-messaging`) yang memodelkan alur *transactional outbox* dan *idempotent consumer* secara mandiri:

- `OutboxService`: menyimpan booking dan event (`booking.confirmed`, `booking.rescheduled`, `booking.cancelled`) secara atomik dengan envelope standar (`eventId`, `type`, `version`, `tenantId`, `occurredAt`, `payload`), lalu merelay event `PENDING`.
- `ConsumerService`: consumer idempotent berdasarkan `eventId` yang menulis `ActivityLog` dan melempar pesan beracun (*poison pill*) ke DLQ.
- `MessagingController`: endpoint `POST /v1/bookings`, `POST /v1/outbox/relay`, `POST /v1/events/deliver`, `GET /v1/activity-logs`, dan `GET /v1/dlq`.

```powershell
cd kode\antrerapi-messaging
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **Envelope event seragam:** selalu sertakan `eventId`, `type`, `version`, `tenantId`, `occurredAt`, dan `payload`.
- **Naikkan `version` saat skema payload berubah:** jangan mematahkan consumer lama secara mendadak.
- **Jangan pernah membuang pesan gagal secara diam-diam:** arahkan pesan yang gagal setelah batas retry ke DLQ untuk inspeksi dan *replay* manual.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Melakukan `broker.publish()` di dalam blok tanpa outbox (*dual write*) | State DB dan event tidak sinkron saat crash | Tulis ke tabel `outbox` dalam transaksi DB yang sama |
| Consumer tidak mengecek `eventId` | Notifikasi WhatsApp atau activity log tercatat ganda saat retry | Simpan `eventId` terproses dan abaikan duplikat |
| Mengandalkan urutan ketat lintas event tanpa `version`/timestamp | Event `rescheduled` bisa tertimpa `confirmed` yang datang terlambat | Sertakan `occurredAt` atau nomor versi agregat |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, begitu `POST /v1/bookings` mengembalikan `201 Created`, pemilik salon langsung melihat kartu aktivitas terbaru di dashboardnya yang dibaca dari MongoDB. Activity log tersebut ditulis secara asinkron oleh consumer setelah relay mengambil event `booking.confirmed` dari tabel outbox—memastikan transaksi reservasi inti tetap cepat dan konsisten.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Bangun pembuat `createEventEnvelope` sesuai kontrak event AntreRapi M2/M3 (`eventId`, `type`, `version`, `tenantId`, `occurredAt`, `payload`).
2. **Latihan 2 (`solusi/latihan-2/`):** Implementasikan `OutboxRelay` yang mengubah status event dari `PENDING` menjadi `PUBLISHED` dan melewati event yang sudah terkirim.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `IdempotentActivityConsumer` yang memastikan pengiriman event yang sama 3 kali hanya menghasilkan 1 baris log.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `routeEventWithDlq` yang mengirim pesan beracun atau error pemrosesan ke daftar DLQ.

---

## Ringkasan dan Referensi resmi

- **Transactional outbox** menghilangkan celah *dual-write* antara database dan message broker.
- **Idempotent consumer (`eventId`)** aman menghadapi jaminan pengiriman *at-least-once*.
- **DLQ** menjaga antrean utama tidak tersumbat oleh pesan cacat.
- Referensi resmi:
  - [NestJS Docs: Microservices](https://docs.nestjs.com/microservices/basics)
  - [NestJS Docs: Events](https://docs.nestjs.com/techniques/events)
  - [Microservices.io: Transactional Outbox Pattern](https://microservices.io/patterns/data/transactional-outbox.html)

---

## Checkpoint capstone

- [x] Outbox `booking.confirmed` / `booking.rescheduled` / `booking.cancelled`, relay asinkron, consumer idempotent per `eventId`, penulisan `ActivityLog` di consumer, dan DLQ telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) →
