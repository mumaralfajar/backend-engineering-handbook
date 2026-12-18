# Modul 32 · Messaging & event-driven

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 25 · Data access: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [Modul 31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md), service NATS JetStream dari [infra](../../../infra/README.md) (opsional untuk integration test)

Di modul 25, Anda memastikan transaksi reservasi **AntreRapi (PT Antre Rapi Nusantara)** aman dari double-booking di PostgreSQL. Namun begitu sebuah booking berhasil dikonfirmasi, banyak pekerjaan lanjutan yang ikut mengantre: mencatat kartu aktivitas pemilik salon ke MongoDB, mengirim pengingat WhatsApp ke pelanggan, menyinkronkan status uang muka, hingga menyiapkan data analitik harian. Jika seluruh efek samping ini dijalankan secara sinkron di dalam request handler `POST /v1/bookings`, waktu respons melonjak dan kegagalan satu layanan eksternal langsung menggagalkan reservasi pelanggan.

Modul ini membahas arsitektur messaging dan [event](../../../05-lampiran/glosarium.md#event)-driven di NestJS 12 agar inti transaksi tetap cepat dan atomik sementara efek samping berjalan secara asinkron serta tahan gangguan. Anda akan membandingkan `@nestjs/event-emitter` dengan `@nestjs/microservices`, menerapkan [Outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) untuk menutup celah dual-write, merancang [Idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) di atas jaminan pengiriman [At-least-once](../../../05-lampiran/glosarium.md#at-least-once), mengarahkan poison pill ke [DLQ](../../../05-lampiran/glosarium.md#dlq), serta menghubungkan aplikasi ke NATS JetStream nyata lewat `@nats-io/jetstream`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memisahkan efek samping non-kritis dari jalur transaksi utama menggunakan [Domain event](../../../05-lampiran/glosarium.md#domain-event) dan menjelaskan kapan cukup memakai `@nestjs/event-emitter` versus [Message broker](../../../05-lampiran/glosarium.md#message-broker) eksternal.
2. Membedakan pola komunikasi request-response (`@MessagePattern`) dan [Pub-sub](../../../05-lampiran/glosarium.md#pub-sub) (`@EventPattern`) pada transport NestJS microservices beserta konsekuensinya terhadap coupling antar-layanan.
3. Mengimplementasikan [Outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) agar perubahan state booking dan pencatatan event terjadi dalam satu transaksi database atomik tanpa celah dual-write.
4. Merancang kontrak envelope event standar yang aman untuk sistem multi-tenant dan mendukung evolusi skema lintas versi tanpa mematahkan consumer lama.
5. Membangun [Idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) berbasis `eventId` dan deduplikasi broker (`msgID`) untuk menghadapi pengiriman ulang [At-least-once](../../../05-lampiran/glosarium.md#at-least-once), serta memindahkan pesan cacat ke [DLQ](../../../05-lampiran/glosarium.md#dlq).
6. Menguji alur outbox, consumer idempotent, dan integrasi NATS JetStream secara otomatis, sekaligus mengelola konsekuensi [Eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency) pada API dan antarmuka pengguna.

## Konsep

### Masalah yang diselesaikan

Bayangkan alur konfirmasi booking di tenant `salon-melati`. Ketika pelanggan menekan tombol konfirmasi, backend harus menyimpan baris baru di tabel `bookings` PostgreSQL, mencatat log aktivitas ke MongoDB agar pemilik salon langsung melihatnya di dashboard, lalu memicu pengiriman notifikasi WhatsApp.

Pendekatan paling naif adalah menjalankan ketiganya berurutan di dalam controller atau service HTTP:

1. Simpan booking ke PostgreSQL.
2. Tulis `ActivityLog` ke MongoDB.
3. Panggil API gateway WhatsApp atau publish langsung ke broker.

Pendekatan sinkron dan tergabung seperti ini menimbulkan tiga masalah serius di production. Pertama, **latensi dan ketersediaan berantai**: jika koneksi ke MongoDB atau gateway WhatsApp sedang lambat 3 detik, pelanggan ikut menunggu 3 detik hanya untuk mendapat kepastian slotnya aman. Lebih buruk lagi, bila MongoDB sedang restart selama 10 detik, request `POST /v1/bookings` ikut gagal mengembalikan error `500`, padahal PostgreSQL dan jadwal salon sebenarnya sehat.

Kedua, **celah dual-write (dual-write problem)**: ketika Anda mencoba memisahkan penulisan MongoDB ke worker dengan cara memanggil `broker.publish()` tepat setelah transaksi PostgreSQL `COMMIT`, ada jeda waktu mikrodetik di antara dua sistem jaringan terpisah tersebut. Jika proses Node.js crash, terkena OOM killer, atau broker terputus tepat setelah `COMMIT` berhasil tetapi sebelum `publish()` selesai, data booking tersimpan di database namun event-nya hilang selamanya. Akibatnya dashboard pemilik salon kosong dan pelanggan tidak pernah menerima pengingat. Sebaliknya, bila Anda memanggil `publish()` sebelum `COMMIT` lalu transaksi PostgreSQL di-rollback karena bentrok slot, consumer tetap menerima event untuk booking yang sebenarnya tidak pernah ada.

Ketiga, **kegagalan pengiriman berulang dan pesan beracun**: di jaringan nyata, broker bisa mengirim pesan yang sama lebih dari sekali ketika [Ack](../../../05-lampiran/glosarium.md#ack) dari consumer terlambat sampai. Tanpa mekanisme deduplikasi, satu event `booking.confirmed` dapat memicu pengiriman WhatsApp dua kali atau mencatat baris `ActivityLog` ganda. Selain itu, satu pesan dengan payload rusak (poison pill) yang selalu melempar error dapat menyumbat antrean utama bila terus dikembalikan untuk di-retry tanpa batas.

Proyek `kode/antrerapi-messaging/` di modul ini memisahkan peran secara jelas: `OutboxService` dan `ConsumerService` bertindak sebagai **offline in-memory mock** untuk unit dan E2E test cepat tanpa infrastruktur eksternal, sedangkan `NatsJetStreamRelay` di `src/nats-jetstream.adapter.ts` adalah **adapter broker nyata** yang berbicara langsung dengan NATS JetStream. Pemisahan ini memudahkan Anda mempelajari mekanik inti terlebih dahulu sebelum menjalankannya di atas broker sesungguhnya.

### Event, domain event, dan perbandingan `@nestjs/event-emitter` vs message broker

Secara konseptual, **event** adalah catatan fakta bahwa sesuatu yang bermakna bagi bisnis telah terjadi di masa lalu—oleh karena itu penamaannya selalu memakai bentuk lampau seperti `booking.confirmed`, `booking.rescheduled`, atau `booking.cancelled`. Berbeda dengan perintah (command) yang bersifat imperatif seperti `confirmBooking` dan mengharapkan satu penerima tertentu melakukan aksi, **domain event** disiarkan oleh modul pemilik state tanpa perlu mengetahui siapa saja yang mendengarkan.

Di ekosistem NestJS, ada dua mekanisme utama untuk bekerja dengan event:

1. **In-process event bus (`@nestjs/event-emitter`):** dibangun di atas `eventemitter2` dan berjalan di dalam memori satu proses Node.js yang sama. Ketika `BookingsService` memanggil `eventEmitter.emit('booking.confirmed', payload)`, listener yang dihiasi `@OnEvent('booking.confirmed')` di modul lain dalam monolith yang sama akan dipanggil. Keunggulannya adalah latensi nyaris nol, tidak butuh server tambahan, dan sangat praktis untuk memisahkan modul di dalam monolith modular. Kelemahannya bersifat fundamental: semua event hidup di RAM proses tersebut. Jika container mati saat listener asinkron belum selesai, atau jika Anda ingin memindahkan worker ke service terpisah, event di memori langsung lenyap.
2. **External message broker (`@nestjs/microservices` atau klien broker seperti `@nats-io/jetstream`):** pesan dikirim keluar dari proses aplikasi ke broker persisten seperti NATS JetStream atau RabbitMQ. Broker menyimpan pesan di disk/stream hingga consumer mengakuinya dengan `ack`. Pendekatan ini bertahan melampaui restart proses, mendukung banyak worker yang bersaing (competing consumers) untuk membagi beban, dan memungkinkan ekstraksi microservice secara bertahap.

Di dalam `@nestjs/microservices`, Anda juga akan menemui dua decorator dengan semantik berbeda:

- **`@MessagePattern('billing.check')` (Request-Response):** pengirim memanggil `client.send(...)` dan menunggu jawaban balik dari satu handler. Pola ini berguna saat satu service membutuhkan hasil sinkron/semi-sinkron dari service lain, namun tetap menciptakan ketergantungan ketersediaan (temporal coupling) karena pemanggil terhambat bila penerima mati.
- **`@EventPattern('booking.confirmed')` (Pub-Sub / Fire-and-Forget):** pengirim memanggil `client.emit(...)` dan tidak menunggu hasil pemrosesan. Banyak consumer independen (audit log, notifikasi WhatsApp, analitik) dapat berlangganan topik yang sama tanpa saling mengenal.

Tabel berikut merangkum trade-off antara keduanya agar Anda memilih mekanisme yang tepat sesuai kebutuhan:

| Aspek | `@nestjs/event-emitter` | `@nestjs/microservices` (`@EventPattern`) | Outbox + Broker Persisten (NATS JetStream) |
|---|---|---|---|
| Ruang lingkup | Satu proses Node.js | Lintas proses / container | Lintas proses / container dengan jaminan DB |
| Daya tahan saat crash | Hilang jika proses mati | Bergantung transport (NATS core hilang; JetStream persisten) | Aman karena tersimpan di tabel outbox DB sebelum publish |
| Risiko dual-write | Ada jika dipanggil di luar transaksi / tanpa rollback | Tinggi bila dipanggil langsung setelah `COMMIT` | Tertutup karena state + outbox ditulis dalam 1 transaksi |
| Cocok untuk | Pemisahan ringan di monolith untuk efek samping non-kritis | Komunikasi antar-service yang sudah terpisah | Domain event bisnis penting (booking, billing, audit, notifikasi) |

Pada fase awal (Milestone M2 di `AntreRapi`), seluruh modul masih berjalan di satu monolith NestJS, tetapi memakai pola Outbox + adapter broker memberi jalur migrasi yang mulus menuju Milestone M3 saat `notification-service` dan `billing-service` diekstrak menjadi proses terpisah.

### Dual-write problem dan transactional outbox pattern

Untuk memahami mengapa [Outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) menjadi standar industri, mari kita telusuri dua skenario kegagalan dual-write yang sering luput saat pengujian lokal.

Pada skenario pertama (**publish setelah commit**), kode menyimpan `Booking` ke PostgreSQL, melakukan `COMMIT`, lalu memanggil `nats.publish(...)`. Di mesin developer dengan NATS berjalan di `localhost`, langkah kedua hampir selalu sukses dalam hitungan milidetik. Namun di production, jaringan antar-pod bisa mengalami packet drop, NATS bisa sedang melakukan leader election, atau proses Node.js bisa dimatikan oleh orchestrator tepat di antara dua baris kode tersebut. Hasilnya adalah **silent data loss**: booking tercatat di PostgreSQL, tetapi tidak ada event yang pernah keluar.

Pada skenario kedua (**publish sebelum commit**), kode memanggil `nats.publish(...)` di dalam blok transaksi database sebelum `COMMIT`. Jika `COMMIT` ternyata gagal—misalnya karena exclusion constraint PostgreSQL menolak slot yang bentrok pada milidetik yang sama—transaksi di-rollback, tetapi pesan yang sudah dikirim ke NATS tidak bisa ditarik kembali. Consumer akan mencatat `ActivityLog` atau mengirim pesan WhatsApp konfirmasi untuk booking yang tidak pernah ada.

**Transactional Outbox** memecahkan dilema ini dengan menghilangkan penulisan ke dua sistem sekaligus dari jalur request HTTP. Sebagai gantinya, handler hanya berbicara ke **satu sistem transaksional**: PostgreSQL. Dalam transaksi database yang sama dengan `INSERT INTO bookings`, aplikasi juga melakukan `INSERT INTO outbox_events` berstatus `PENDING`. Karena keduanya berada di satu transaksi ACID, mustahil booking tersimpan tanpa outbox event, dan mustahil outbox event muncul bila booking di-rollback.

```mermaid
flowchart LR
    API["POST /v1/bookings"] -->|"1 Transaksi Atomik"| DB[("PostgreSQL: bookings + outbox_events")]
    DB -->|"Polling / Relay Worker"| RELAY["Outbox Relay"]
    RELAY -->|"Publish + msgID = eventId"| NATS["NATS JetStream: ANTRERAPI_EVENTS"]
    NATS -->|"At-least-once + Explicit Ack"| CON["ConsumerService (Idempotent)"]
    CON -->|"eventId baru"| LOG[("ActivityLog (MongoDB)")]
    CON -->|"eventId duplikat"| SKIP["Abaikan (DUPLICATE_SKIPPED)"]
    CON -->|"Poison pill / Gagal validasi"| DLQ["ANTRERAPI_DLQ + msg.term()"]
```

Setelah transaksi `COMMIT`, proses terpisah yang disebut **Outbox Relay** (bisa berupa worker terjadwal tiap beberapa ratus milidetik atau mekanisme Change Data Capture seperti Debezium) membaca baris `outbox_events` yang masih berstatus `PENDING`, mengirimkannya ke broker, lalu mengubah status baris tersebut menjadi `PUBLISHED` (atau mengisi kolom `published_at`).

Pada kode contoh `kode/antrerapi-messaging/src/outbox.service.ts`, alur atomik dan relay ini dimodelkan secara ringkas di memori agar unit test bisa berjalan tanpa PostgreSQL maupun NATS:

```typescript
// File: src/outbox.service.ts
@Injectable()
export class OutboxService {
  private readonly bookings = new Map<string, { id: string; tenantId: string; customerName: string }>();
  private readonly outbox: OutboxRecord[] = [];

  createBookingWithOutbox(tenantId: string, customerName: string) {
    const bookingId = `bkg_${randomUUID().slice(0, 8)}`;
    const eventId = `evt_${randomUUID().slice(0, 12)}`;

    const booking = { id: bookingId, tenantId, customerName };
    this.bookings.set(bookingId, booking);

    const record: OutboxRecord = {
      id: eventId,
      status: 'PENDING',
      envelope: {
        eventId,
        type: 'booking.confirmed',
        version: 1,
        tenantId,
        occurredAt: new Date().toISOString(),
        payload: { bookingId, customerName },
      },
    };
    this.outbox.push(record);

    return { booking, eventId };
  }
```

Perhatikan bagaimana `bookings.set(...)` dan `outbox.push(...)` berada dalam satu metode sinkron yang merepresentasikan satu transaksi atomik. Saat dipindahkan ke Prisma 7 dan PostgreSQL di production, kedua operasi tersebut dibungkus dalam `prisma.$transaction(async (tx) => { ... })`.

Lalu bagaimana jika di production Anda menjalankan dua atau tiga instance relay worker sekaligus? Jika dua worker sama-sama menjalankan `SELECT * FROM outbox_events WHERE status = 'PENDING'`, keduanya akan membaca baris yang sama dan mengirim event ganda ke broker. Untuk mencegah balapan antar-worker tanpa saling memblokir, PostgreSQL menyediakan klausa **`FOR UPDATE SKIP LOCKED`**:

```sql
-- Query produksi di PostgreSQL untuk multi-instance outbox relay
SELECT id, envelope
FROM outbox_events
WHERE status = 'PENDING'
ORDER BY created_at ASC
LIMIT 50
FOR UPDATE SKIP LOCKED;
```

Klausa `SKIP LOCKED` membuat worker kedua langsung melewati baris yang sedang dikunci oleh worker pertama dan mengambil batch berikutnya. Begitu broker mengonfirmasi `PubAck`, worker memperbarui baris menjadi `PUBLISHED` lalu melakukan `COMMIT`. Bagaimana jika worker crash tepat setelah `publish` sukses ke broker tetapi sebelum `UPDATE status = 'PUBLISHED'` di database? Baris tetap `PENDING`, worker lain akan mengirim ulang event yang sama pada siklus berikutnya—dan itulah alasan mengapa **idempotency di sisi broker dan consumer** tetap wajib ada.

### Kontrak envelope event dan evolusi skema

Ketika banyak tim dan service berlangganan event dari `BookingModule`, setiap pesan harus memiliki struktur pembungkus (**envelope**) yang seragam. Tanpa envelope standar, consumer harus menebak di mana letak ID event, kapan event terjadi, dan berasal dari tenant mana pesan tersebut.

Pada proyek `antrerapi-messaging`, kontrak envelope didefinisikan melalui interface `DomainEventEnvelope`:

```typescript
// File: src/outbox.service.ts
export interface DomainEventEnvelope {
  eventId: string;
  type: 'booking.confirmed' | 'booking.rescheduled' | 'booking.cancelled';
  version: number;
  tenantId: string;
  occurredAt: string;
  payload: Record<string, unknown>;
}
```

Setiap field pada envelope memiliki peran spesifik di production:

- **`eventId`:** pengenal unik global untuk satu peristiwa (misalnya `evt_<uuid>` atau ULID/UUIDv7). Field ini menjadi kunci utama deduplikasi di broker maupun tabel `processed_events` di consumer.
- **`type`:** nama event dalam format `<konteks>.<kejadian_lampau>` seperti `booking.confirmed`. Di NATS JetStream, nilai ini langsung dipetakan menjadi subject `antrerapi.events.booking.confirmed`, sehingga consumer bisa berlangganan secara spesifik atau memakai wildcard `antrerapi.events.>`.
- **`version`:** angka versi skema `payload` (mulai dari `1`). Selama perubahan bersifat aditif (menambah field opsional baru tanpa mengubah atau menghapus field lama), `version` boleh tetap atau dinaikkan secara kompatibel. Jika terjadi perubahan struktur yang mematahkan consumer lama, naikkan `version` menjadi `2` agar consumer bisa bercabang atau memvalidasi skema sesuai versi.
- **`tenantId`:** wajib ada di sistem SaaS multi-tenant seperti AntreRapi. Consumer yang menulis `ActivityLog` ke MongoDB atau mengirim pesan WhatsApp harus selalu menempelkan `tenantId` ini agar data tenant `salon-melati` tidak pernah bocor ke dashboard tenant lain.
- **`occurredAt`:** stempel waktu UTC format ISO-8601 saat peristiwa bisnis terjadi di sumbernya (bukan saat relay mengirim pesan). Field ini membantu menangani pesan yang datang di luar urutan (out-of-order).
- **`payload`:** data spesifik kejadian tersebut, misalnya `bookingId` dan `customerName`.

Berhati-hatilah dengan asumsi urutan pesan. Di sistem terdistribusi dengan retry dan banyak worker, event `booking.confirmed` yang sempat gagal lalu di-retry bisa sampai ke consumer *setelah* event `booking.rescheduled` atau `booking.cancelled` yang dibuat beberapa detik kemudian. Jika consumer langsung menimpa status proyeksi tanpa memeriksa `occurredAt` atau nomor versi agregat, status booking di read-model bisa mundur ke masa lalu. Menyertakan `occurredAt` (dan idealnya `aggregateVersion` untuk entity yang sering berubah status) memberi consumer informasi yang dibutuhkan untuk menolak pembaruan yang lebih tua.

### At-least-once delivery, idempotent consumer, dan deduplikasi berlapis

Message broker modern umumnya menawarkan tiga model jaminan pengiriman: *at-most-once* (kirim dan lupakan, bisa hilang), *at-least-once* (kirim ulang sampai ada `ack`, bisa duplikat), dan *exactly-once* (hanya di ekosistem tertutup tertentu dengan biaya kompleksitas tinggi). Untuk workload backend aplikasi seperti AntreRapi, standar praktisnya adalah **at-least-once delivery dipasangkan dengan idempotent consumer**—karena mencegah duplikasi efek samping di aplikasi jauh lebih sederhana dan tangguh daripada menuntut exactly-once lintas database, broker, dan API pihak ketiga.

Pada proyek `kode/antrerapi-messaging/`, perlindungan terhadap duplikasi dibangun dalam **dua lapis**:

**Lapis pertama: Deduplikasi di sisi broker (NATS JetStream `msgID`).** Saat `NatsJetStreamRelay` membuat stream `ANTRERAPI_EVENTS`, ia mengonfigurasi `duplicate_window: 60_000_000_000` (60 detik dalam satuan nanodetik). Ketika mem-publish event, adapter menyertakan `msgID: envelope.eventId`:

```typescript
// File: src/nats-jetstream.adapter.ts
  async publishEvent(envelope: DomainEventEnvelope): Promise<PubAck> {
    const subject = `antrerapi.events.${envelope.type}`;
    const bytes = this.encoder.encode(JSON.stringify(envelope));
    return this.js.publish(subject, bytes, { msgID: envelope.eventId });
  }
```

Jika outbox relay mengirim ulang event dengan `eventId` yang sama dalam rentang 60 detik (misalnya karena relay crash sebelum sempat menandai `PUBLISHED`), server NATS JetStream mendeteksi `msgID` tersebut sudah ada di jendela deduplikasi, tidak menyimpannya untuk kedua kali ke stream, dan mengembalikan `PubAck` dengan properti `duplicate: true`. Hal ini teruji langsung di `test/nats-jetstream.integration.spec.ts`.

**Lapis kedua: Deduplikasi di sisi consumer (`ConsumerService`).** Mengapa lapis pertama saja tidak cukup? Pertama, jendela deduplikasi broker bersifat terbatas waktu (60 detik atau beberapa menit, bukan selamanya) karena keterbatasan memori indeks stream. Jika relay mengirim ulang event setelah 5 menit, broker akan menerimanya sebagai pesan baru. Kedua, consumer sendiri bisa crash tepat setelah menulis `ActivityLog` ke MongoDB namun sebelum sempat mengirim `msg.ack()` ke NATS, sehingga NATS mengirim ulang pesan yang sama ke consumer.

Karena itu, consumer wajib mencatat setiap `eventId` yang berhasil diproses:

```typescript
// File: src/consumer.service.ts
@Injectable()
export class ConsumerService {
  private readonly processedIds = new Set<string>();
  private readonly activityLogs: ActivityLogEntry[] = [];
  private readonly dlq: DlqEntry[] = [];

  handleEvent(event: DomainEventEnvelope): { status: 'PROCESSED' | 'DUPLICATE_SKIPPED' | 'DLQ' } {
    if (this.processedIds.has(event.eventId)) {
      return { status: 'DUPLICATE_SKIPPED' };
    }

    if (event.payload.poison === true) {
      this.dlq.push({
        eventId: event.eventId,
        type: event.type,
        reason: 'Payload ditandai poison pill',
      });
      return { status: 'DLQ' };
    }

    this.processedIds.add(event.eventId);
    this.activityLogs.push({
      eventId: event.eventId,
      tenantId: event.tenantId,
      summary: `${event.type} untuk booking ${String(event.payload.bookingId ?? '-')}`,
    });

    return { status: 'PROCESSED' };
  }
```

Pada implementasi offline mock di atas, `processedIds` disimpan dalam `Set<string>` di memori. Di production dengan banyak instance worker dan penyimpanan persisten, `processedIds` harus dipindahkan ke database—misalnya tabel `processed_events(event_id TEXT PRIMARY KEY, processed_at TIMESTAMPTZ)` di PostgreSQL atau unique index pada field `eventId` di koleksi MongoDB `activity_logs`—sehingga pengecekan dan penyimpanan terjadi secara atomik dan dibagi oleh seluruh pod consumer.

### Poison pill, explicit `ack`/`term`, dan Dead-Letter Queue (DLQ)

Tidak semua kegagalan di consumer bersifat sementara. Penting untuk membedakan dua kategori error saat memproses pesan:

1. **Transient error (sementara):** database MongoDB sedang sibuk, koneksi timeout, atau rate limit API WhatsApp tercapai. Pada kasus ini, mengulang pengiriman beberapa detik kemudian biasanya berhasil. Di NATS JetStream, consumer bisa memanggil `msg.nak()` (negative acknowledgement, opsional dengan delay) atau membiarkan `ackWait` habis agar broker mengirim ulang hingga batas `max_deliver`.
2. **Permanent error / Poison pill (permanen):** payload JSON korup, tipe data field wajib tidak sesuai skema Zod, atau pesan secara eksplisit rusak (`event.payload.poison === true`). Mengulang pengiriman pesan seperti ini 100 kali tidak akan pernah membuatnya valid; yang terjadi justru **head-of-line blocking** atau pemborosan CPU karena worker terus-menerus memproses pesan yang pasti gagal.

Untuk mengisolasi poison pill tanpa menghilangkan jejak datanya, gunakan **Dead-Letter Queue (DLQ)**—sebuah stream atau antrean khusus tempat pesan bermasalah dipindahkan untuk diaudit dan di-replay secara manual setelah bug diperbaiki.

Lihat bagaimana `NatsJetStreamRelay.consumeBatch` di `src/nats-jetstream.adapter.ts` menangani tiga jalur hasil pemrosesan dengan `AckPolicy.Explicit` dan `max_deliver: 3`:

```typescript
// File: src/nats-jetstream.adapter.ts
    for await (const msg of iter) {
      const envelope = JSON.parse(this.decoder.decode(msg.data)) as DomainEventEnvelope;
      const result = handler.handleEvent(envelope);
      if (result.status === 'DLQ') {
        const dlqSubject = `antrerapi.dlq.${envelope.type}`;
        const dlqPayload = this.encoder.encode(
          JSON.stringify({ envelope, reason: 'poison_pill', dlqAt: new Date().toISOString() }),
        );
        await this.js.publish(dlqSubject, dlqPayload, { msgID: `dlq:${envelope.eventId}` });
        msg.term('poison pill');
        termed += 1;
      } else {
        msg.ack();
        acked += 1;
      }
    }
```

Perhatikan perbedaan kritis antara `msg.ack()` dan `msg.term('poison pill')` pada NATS JetStream:

- **`msg.ack()`** memberi tahu JetStream bahwa pesan selesai diproses (baik `PROCESSED` maupun `DUPLICATE_SKIPPED`), sehingga tidak perlu dikirim lagi ke consumer group tersebut.
- **`msg.term('poison pill')`** menghentikan siklus redelivery JetStream secara permanen (*terminate*) sebelum mencapai `max_deliver`, tepat **setelah** salinan pesan beserta alasan kegagalannya (`reason: 'poison_pill'`) dipastikan berhasil dipublish ke stream `ANTRERAPI_DLQ` dengan `msgID: dlq:${envelope.eventId}`.

Urutan tersebut krusial: jangan pernah memanggil `msg.term()` sebelum pesan benar-benar tersimpan di DLQ, karena jika publish ke DLQ gagal di tengah jalan, pesan asli masih terselamatkan untuk dicoba ulang.

### Eventual consistency dan konsekuensinya di API & UI

Memindahkan penulisan `ActivityLog` ke jalur event asinkron berarti sistem kini menganut [Eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency): pada saat `POST /v1/bookings` mengembalikan status `201 Created`, baris booking sudah pasti ada di PostgreSQL, tetapi entri log di `GET /v1/activity-logs` mungkin baru muncul 50–300 milidetik kemudian setelah relay dan consumer selesai bekerja.

Sebagai engineer backend, Anda harus merancang batasan yang tegas mengenai data apa yang boleh eventually consistent dan data apa yang wajib **strongly consistent**:

- **Wajib strongly consistent (di dalam transaksi database utama):** pengecekan bentrok jadwal staf (exclusion constraint PostgreSQL), pengurangan kuota/entitlement plan, dan pencatatan status awal pembayaran/DP. Jangan pernah menyerahkan pencegahan double-booking ke consumer event asinkron karena dua pelanggan bisa sama-sama lolos sebelum event diproses.
- **Boleh eventually consistent (lewat event & consumer):** pencatatan `ActivityLog` di MongoDB, agregasi dashboard analitik mingguan, pengiriman notifikasi WhatsApp/email, dan sinkronisasi webhook eksternal.

Di sisi pengalaman pengguna (AntreRapi Console), jeda beberapa ratus milidetik ini ditangani dengan pola seperti optimistic UI (menampilkan kartu booking baru langsung di antarmuka dari respons `201 Created`), pembaruan real-time melalui Server-Sent Events (SSE) atau Socket.IO ketika consumer selesai memproses, atau polling singkat pada halaman audit log.

## Praktik

Pada bagian ini kita akan menelusuri implementasi lengkap di folder `kode/antrerapi-messaging/`, mulai dari konfigurasi package, layanan outbox, consumer idempotent, controller HTTP, adapter NATS JetStream, hingga pengujian otomatisnya.

### Langkah 1 · Menyiapkan project dan memahami struktur modul

Proyek contoh memakai NestJS 12, TypeScript dengan mode ESM (`"type": "module"`), Zod 4 untuk validasi payload, Vitest 5 untuk test runner, dan paket resmi NATS v3 (`@nats-io/jetstream` serta `@nats-io/transport-node`).

Lihat konfigurasi `package.json` di `kode/antrerapi-messaging/package.json`:

```json
{
  "name": "antrerapi-messaging",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:nats": "vitest run test/nats-jetstream.integration.spec.ts"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "@nats-io/jetstream": "3.5.0",
    "@nats-io/transport-node": "3.5.0",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2",
    "zod": "4.6.7"
  }
}
```

Seluruh komponen inti dirangkai di `AppModule` agar bisa di-inject oleh NestJS DI container baik saat aplikasi berjalan maupun saat E2E test dengan `@nestjs/testing`:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { ConsumerService } from './consumer.service.js';
import { MessagingController } from './messaging.controller.js';
import { OutboxService } from './outbox.service.js';

@Module({
  controllers: [MessagingController],
  providers: [OutboxService, ConsumerService],
})
export class AppModule {}
```

### Langkah 2 · Memodelkan `OutboxService` dan `DomainEventEnvelope`

Buka `src/outbox.service.ts`. Selain metode `createBookingWithOutbox` yang sudah kita bahas di bagian Konsep, perhatikan cara kerja `relayPending` dan `reset`:

```typescript
// File: src/outbox.service.ts
  relayPending(deliver: (env: DomainEventEnvelope) => void): number {
    let relayed = 0;
    for (const row of this.outbox) {
      if (row.status === 'PENDING') {
        deliver(row.envelope);
        row.status = 'PUBLISHED';
        relayed += 1;
      }
    }
    return relayed;
  }

  reset(): void {
    this.bookings.clear();
    this.outbox.length = 0;
  }
```

Metode `relayPending` menerima callback `deliver` sehingga logika pengambilan baris `PENDING` terpisah dari cara pengirimannya (baik dikirim langsung ke `ConsumerService` pada simulasi HTTP maupun diteruskan ke `NatsJetStreamRelay.publishEvent`). Setiap baris yang sukses dikirim langsung diubah statusnya menjadi `PUBLISHED`, sehingga pemanggilan relay kedua kali mengembalikan `0` dan tidak mengirim ulang event yang sama.

### Langkah 3 · Membangun `ConsumerService` idempotent dan penanganan DLQ

Buka `src/consumer.service.ts`. Service ini sengaja dibuat tidak bergantung pada transport NATS secara langsung agar dapat dipakai ulang oleh dua mekanisme sekaligus: endpoint simulasi `POST /v1/events/deliver` di controller HTTP dan `NatsJetStreamRelay.consumeBatch` saat membaca pesan dari stream JetStream.

Alur `handleEvent(event)` mengikuti urutan prioritas yang ketat:

1. Cek apakah `event.eventId` sudah ada di `this.processedIds`. Jika ya, langsung kembalikan `{ status: 'DUPLICATE_SKIPPED' }` tanpa efek samping apa pun.
2. Periksa validitas bisnis/payload (`event.payload.poison === true`). Jika terdeteksi poison pill, masukkan ringkasan ke `this.dlq` dan kembalikan `{ status: 'DLQ' }` tanpa menambahkannya ke `processedIds`.
3. Jika valid dan baru, tandai `event.eventId` di `this.processedIds`, simpan `ActivityLogEntry` (dengan `tenantId` dari envelope), lalu kembalikan `{ status: 'PROCESSED' }`.

Service ini juga menyediakan `listActivityLogs()` dan `listDlq()` yang mengembalikan salinan array (`[...this.activityLogs]`) agar pemanggil luar tidak bisa memutasi state internal secara tidak sengaja.

### Langkah 4 · Mengekspos endpoint HTTP di `MessagingController`

`MessagingController` menyediakan lima endpoint di bawah prefix `/v1` untuk mensimulasikan keseluruhan siklus outbox, relay, pengiriman event langsung (untuk menguji duplikasi dan poison pill), serta inspeksi hasil:

```typescript
// File: src/messaging.controller.ts
@Controller('v1')
export class MessagingController {
  constructor(
    @Inject(OutboxService) private readonly outbox: OutboxService,
    @Inject(ConsumerService) private readonly consumer: ConsumerService,
  ) {}

  @Post('bookings')
  createBooking(@Body() body: unknown, @Req() req: ReqHeaders) {
    const parsed = BookingSchema.parse(body);
    const rawTenant = req.headers['x-tenant-slug'] ?? 'salon-melati';
    const tenantId = Array.isArray(rawTenant) ? rawTenant[0] : rawTenant;
    return this.outbox.createBookingWithOutbox(tenantId, parsed.customerName);
  }

  @Post('outbox/relay')
  relay() {
    const relayed = this.outbox.relayPending((env) => {
      this.consumer.handleEvent(env);
    });
    return { relayed };
  }

  @Post('events/deliver')
  deliver(@Body() envelope: DomainEventEnvelope) {
    return this.consumer.handleEvent(envelope);
  }

  @Get('activity-logs')
  getLogs() {
    return this.consumer.listActivityLogs();
  }

  @Get('dlq')
  getDlq() {
    return this.consumer.listDlq();
  }
}
```

Perhatikan penggunaan `@Inject(...)` secara eksplisit pada constructor controller. Karena proyek ini dikompilasi dengan TypeScript + SWC (`@swc/core` dan `unplugin-swc` pada Vitest) dalam mode ESM, `@Inject(...)` memastikan metadata dependency injection selalu terbaca konsisten di seluruh toolchain build dan test.

### Langkah 5 · Menghubungkan adapter NATS JetStream nyata

Di `src/nats-jetstream.adapter.ts`, kelas `NatsJetStreamRelay` membungkus koneksi nyata ke NATS JetStream:

- `NatsJetStreamRelay.connect(natsUrl)` membuka koneksi `NatsConnection`, `JetStreamClient`, dan `JetStreamManager`.
- `ensureStreams()` memastikan stream `ANTRERAPI_EVENTS` (`antrerapi.events.>`) dan `ANTRERAPI_DLQ` (`antrerapi.dlq.>`) tersedia dengan `RetentionPolicy.Limits` dan jendela deduplikasi 60 detik (`duplicate_window: 60_000_000_000`).
- `publishEvent(envelope)` men-serialize JSON dengan `TextEncoder` dan mengirim ke subject `antrerapi.events.${envelope.type}` memakai `{ msgID: envelope.eventId }`.
- `consumeBatch(consumerName, handler, maxMessages)` membuat atau mengambil durable pull consumer dengan `AckPolicy.Explicit` dan `max_deliver: 3`, memanggil `handler.handleEvent(envelope)`, lalu mengeksekusi `msg.ack()` atau meneruskan poison pill ke `ANTRERAPI_DLQ` diikuti `msg.term('poison pill')`.
- `close()` memanggil `await this.nc.drain()` agar koneksi ditutup secara bersih setelah semua pesan in-flight selesai diproses.

### Langkah 6 · Menguji alur outbox, idempotency, dan integration test

Ada dua suite pengujian di folder `test/`:

1. `test/messaging.spec.ts` menguji aplikasi NestJS lengkap via HTTP (`supertest`) menggunakan in-memory mock (`OutboxService` + `ConsumerService`). Test pertama memverifikasi bahwa setelah `POST /v1/bookings`, `GET /v1/activity-logs` masih kosong sebelum relay dijalankan, lalu pemanggilan `POST /v1/outbox/relay` dua kali hanya merelay 1 event dan menghasilkan tepat 1 log. Test kedua mengirim envelope yang sama 3 kali ke `POST /v1/events/deliver` untuk membuktikan hanya 1 log yang tercatat, lalu mengirim payload `{ poison: true }` dan memastikan entri muncul di `GET /v1/dlq`.
2. `test/nats-jetstream.integration.spec.ts` menggunakan `describe.runIf(Boolean(natsUrl))` sehingga otomatis di-skip saat `NATS_URL` tidak disetel, dan berjalan penuh terhadap server NATS JetStream nyata saat `NATS_URL` tersedia:

```typescript
// File: test/nats-jetstream.integration.spec.ts
    const ack1 = await relay.publishEvent(valid);
    const ack2 = await relay.publishEvent(valid);
    expect(ack1.duplicate).toBe(false);
    expect(ack2.duplicate).toBe(true);
```

### Menjalankan dan menguji

Buka terminal PowerShell, masuk ke folder proyek contoh, lalu jalankan build, typecheck, dan seluruh test offline:

```powershell
cd 03-nestjs\bagian-3-production-ready\32-messaging-dan-event-driven\kode\antrerapi-messaging
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
cd 03-nestjs\bagian-3-production-ready\32-messaging-dan-event-driven\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan (ketika `NATS_URL` tidak disetel, integration test otomatis di-skip dan 2 test E2E lulus):

```text
> antrerapi-messaging@0.1.0 test
> vitest run

 RUN  v5.1.2

 ↓ test/nats-jetstream.integration.spec.ts (1 test | 1 skipped)
 ✓ test/messaging.spec.ts (2 tests)

 Test Files  1 passed | 1 skipped (2)
      Tests  2 passed | 1 skipped (3)

LULUS  Modul 32 NestJS (antrerapi-messaging)
```

Jika Anda sudah menyalakan service NATS JetStream dari `infra/` (misalnya di `nats://localhost:4222`), jalankan integration test nyata dengan perintah berikut:

```powershell
$env:NATS_URL = 'nats://localhost:4222'
pnpm run test:nats
```

## Konvensi & best practice production

> [!IMPORTANT]
> **Di production:** Gunakan `SELECT ... FOR UPDATE SKIP LOCKED` pada worker outbox relay agar beberapa instance relay bisa berjalan paralel tanpa mengirim batch event yang sama secara bersamaan, dan simpan `processed_events(event_id PRIMARY KEY)` di database (atau unique index di MongoDB) untuk menegakkan deduplikasi secara atomik di sisi consumer lintas pod.

Berikut konvensi yang diterapkan tim backend profesional saat membangun sistem event-driven dengan NestJS:

1. **Bedakan mock lokal dan adapter broker sejak awal:** di repositori ini, `OutboxService` dan `ConsumerService` menyediakan simulasi offline agar test CI berjalan cepat dalam hitungan milidetik, sementara `NatsJetStreamRelay` menangani koneksi NATS JetStream nyata. Di aplikasi production, bungkus interaksi broker di balik port/interface agar unit test tetap cepat sementara integration test memverifikasi kontrak broker sesungguhnya.
2. **Sertakan metadata observabilitas dan isolasi tenant:** selain `eventId`, `type`, `version`, `tenantId`, dan `occurredAt`, tambahkan `correlationId` atau `traceparent` (OpenTelemetry) pada envelope atau header NATS agar log HTTP `POST /v1/bookings` bisa ditelusuri menyambung hingga log worker consumer.
3. **Terapkan explicit ack dan batas `max_deliver` pada durable pull consumer:** hindari auto-ack karena jika worker crash di tengah pemrosesan setelah pesan diterima dari jaringan, pesan langsung hilang. Gunakan pull consumer dengan `AckPolicy.Explicit`, atur `max_deliver` (misalnya 3–5 kali), dan pindahkan pesan yang melebihi batas atau gagal validasi ke stream DLQ sebelum memanggil `msg.term()`.
4. **Rancang kebijakan retensi dan pembersihan tabel outbox serta `processed_events`:** tabel outbox tidak boleh dibiarkan membesar tanpa batas. Hapus atau arsipkan baris berstatus `PUBLISHED` yang usianya lebih dari 7–30 hari secara berkala, dan terapkan TTL atau partisi tanggal pada `processed_events`.
5. **Perhatikan batas lisensi dependency:** jalur utama modul ini memakai NestJS (lisensi MIT), `@nats-io/jetstream` dan `@nats-io/transport-node` (lisensi Apache-2.0), serta Zod (lisensi MIT)—semuanya bebas dipakai di proyek komersial tanpa biaya lisensi. Jika Anda mengevaluasi platform atau library messaging lain di ekosistem lintas bahasa (seperti MassTransit v9 di .NET atau paket enterprise berbayar), selalu verifikasi status lisensi komersialnya sebelum mengadopsi ke proyek perusahaan.

## Kesalahan umum (anti-pattern)

### 1. Dual-write: publish ke broker di dalam handler tanpa outbox

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
async createBooking(dto: CreateBookingDto) {
  const booking = await this.prisma.booking.create({ data: dto });
  // Bahaya: jika proses crash atau NATS timeout di baris ini,
  // booking sudah ter-commit di PostgreSQL tapi event hilang selamanya.
  await this.nats.publish('antrerapi.events.booking.confirmed', booking);
  return booking;
}
```

Akibatnya: booking tersimpan permanen di database, tetapi `ActivityLog` tidak pernah terbuat dan pelanggan tidak pernah menerima pesan WhatsApp pengingat. Sebaliknya, jika `nats.publish` ditaruh sebelum `prisma.booking.create` dan query database gagal karena slot bentrok, consumer tetap memproses event fiktif.

```typescript
// Pseudo-code, pola benar dengan transactional outbox
async createBooking(dto: CreateBookingDto) {
  return this.prisma.$transaction(async (tx) => {
    const booking = await tx.booking.create({ data: dto });
    await tx.outboxEvent.create({
      data: {
        eventId: `evt_${randomUUID()}`,
        type: 'booking.confirmed',
        version: 1,
        tenantId: dto.tenantId,
        status: 'PENDING',
        payload: { bookingId: booking.id },
      },
    });
    return booking;
  });
}
```

### 2. Consumer tanpa pengecekan idempotency

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
async handleBookingConfirmed(event: DomainEventEnvelope) {
  // Langsung menyisipkan log dan mengirim WhatsApp tanpa mengecek eventId
  await this.activityLogRepo.insert({
    eventId: event.eventId,
    tenantId: event.tenantId,
    summary: `booking.confirmed untuk ${event.payload.bookingId}`,
  });
  await this.whatsappClient.sendReminder(event.payload);
}
```

Akibatnya: setiap kali relay mengirim ulang karena timeout atau consumer restart sebelum `msg.ack()`, pelanggan menerima pesan WhatsApp berkali-kali dan dashboard salon dipenuhi kartu aktivitas kembar.

```typescript
// File: src/consumer.service.ts (benar)
  handleEvent(event: DomainEventEnvelope): { status: 'PROCESSED' | 'DUPLICATE_SKIPPED' | 'DLQ' } {
    if (this.processedIds.has(event.eventId)) {
      return { status: 'DUPLICATE_SKIPPED' };
    }
    // ... validasi & simpan efek samping hanya sekali
    this.processedIds.add(event.eventId);
    return { status: 'PROCESSED' };
  }
```

### 3. Mengembalikan NACK terus-menerus pada poison pill tanpa DLQ

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
for await (const msg of iter) {
  try {
    const envelope = JSON.parse(decoder.decode(msg.data));
    await handleEvent(envelope);
    msg.ack();
  } catch {
    // Bahaya: jika payload JSON korup atau field wajib hilang,
    // pesan akan terus di-redeliver berulang kali dan memakan kapasitas worker.
    msg.nak();
  }
}
```

Akibatnya: satu pesan rusak berputar dalam loop error tanpa henti, menaikkan penggunaan CPU/log secara drastis, dan memperlambat pemrosesan pesan booking lain yang valid.

```typescript
// File: src/nats-jetstream.adapter.ts (benar)
      if (result.status === 'DLQ') {
        const dlqSubject = `antrerapi.dlq.${envelope.type}`;
        const dlqPayload = this.encoder.encode(
          JSON.stringify({ envelope, reason: 'poison_pill', dlqAt: new Date().toISOString() }),
        );
        await this.js.publish(dlqSubject, dlqPayload, { msgID: `dlq:${envelope.eventId}` });
        msg.term('poison pill');
        termed += 1;
      }
```

### 4. Mengandalkan urutan ketat lintas event tanpa `occurredAt` atau versi

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
async applyStatusToReadModel(event: DomainEventEnvelope) {
  // Menganggap event yang datang belakangan selalu merupakan state terbaru
  await this.bookingSummaryModel.updateOne(
    { bookingId: event.payload.bookingId },
    { $set: { status: event.type } },
  );
}
```

Akibatnya: jika `booking.confirmed` sempat tertunda di antrean retry sementara `booking.cancelled` sudah lebih dulu diproses, kedatangan ulang `booking.confirmed` akan menimpa status menjadi terkonfirmasi kembali. Selalu bandingkan `occurredAt` (atau `aggregateVersion`) sebelum memperbarui read-model.

> [!WARNING]
> **Jebakan:** Menulis `ActivityLog` ke MongoDB langsung di dalam HTTP request handler `POST /v1/bookings`—atau mengandalkan `@nestjs/event-emitter` di memori untuk notifikasi/audit kritis—membuat ketersediaan booking bergantung pada MongoDB dan berisiko menghilangkan event bila container restart saat deploy. Pindahkan penulisan non-kritis ke consumer di belakang transactional outbox.

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, seorang pelanggan salon di Bandung membuka halaman publik `salon-melati.antrerapi.test` dan mengonfirmasi reservasi potong rambut. Begitu `POST /v1/bookings` berhasil mengamankan slot di PostgreSQL dan menulis satu baris `PENDING` ke tabel `outbox_events`, API langsung mengembalikan `201 Created` dalam hitungan puluhan milidetik tanpa menunggu MongoDB maupun gateway WhatsApp merespons.

Di latar belakang, outbox relay mem-publish event `booking.confirmed` dengan `tenantId: "salon-melati"` ke stream `ANTRERAPI_EVENTS` di NATS JetStream. Consumer audit mengambil pesan tersebut, memeriksa `eventId` untuk memastikan belum pernah diproses, lalu menuliskan ringkasan aktivitas ke koleksi `ActivityLog` MongoDB. Pada saat yang hampir bersamaan, pemilik salon melihat kartu aktivitas baru muncul di dashboardnya. Ketika di Milestone M3 nanti tim mengekstrak `notification-service` dan `billing-service` menjadi container terpisah, `BookingModule` tidak perlu diubah sama sekali: kedua service baru cukup berlangganan subject `antrerapi.events.>` dengan consumer group masing-masing.

## Latihan

Kerjakan keempat latihan berjenjang berikut dan bandingkan dengan implementasi serta test di folder `solusi/`.

1. **[Dasar]** Implementasikan fungsi `createEventEnvelope(eventId, type, tenantId, payload)` yang menghasilkan objek envelope event standar AntreRapi (`eventId`, `type`, `version: 1`, `tenantId`, `occurredAt` ISO UTC, `payload`). Lihat solusi referensi di [`solusi/latihan-1/`](solusi/latihan-1/README.md).
   - *Kriteria selesai:* perintah `node --test .\event-envelope.test.ts` di folder `solusi/latihan-1/` lulus seluruh assertion untuk `version`, `tenantId`, dan `type`.
2. **[Menengah]** Implementasikan fungsi `relayPendingEvents(rows)` yang hanya memproses baris berstatus `PENDING`, mengubah statusnya menjadi `PUBLISHED`, dan mengembalikan daftar ID yang berhasil dikirim agar pemanggilan berikutnya tidak mengirim ulang event yang sama. Lihat solusi referensi di [`solusi/latihan-2/`](solusi/latihan-2/README.md).
   - *Kriteria selesai:* perintah `node --test .\outbox-relay.test.ts` di folder `solusi/latihan-2/` lulus dan pemanggilan kedua kali pada array yang sama mengembalikan `[]`.
3. **[Menengah]** Buat kelas `IdempotentActivityConsumer` dengan metode `consume(eventId, message)` yang mencatat `eventId` ke struktur deduplikasi sehingga pengiriman event yang sama sebanyak 3 kali hanya menghasilkan 1 entri log. Lihat solusi referensi di [`solusi/latihan-3/`](solusi/latihan-3/README.md).
   - *Kriteria selesai:* perintah `node --test .\idempotent-consumer.test.ts` di folder `solusi/latihan-3/` lulus dengan `logs.length === 1`.
4. **[Tantangan]** Implementasikan fungsi `routeEventWithDlq(event, dlq)` yang mengembalikan `'OK'` untuk event valid dan memindahkan event dengan `valid: false` ke daftar `dlq` beserta alasan kegagalan lalu mengembalikan `'DLQ'`. Lihat solusi referensi di [`solusi/latihan-4/`](solusi/latihan-4/README.md).
   - *Kriteria selesai:* perintah `node --test .\dlq-router.test.ts` di folder `solusi/latihan-4/` lulus dan array `dlq` berisi tepat 1 entri untuk event cacat.

## Ringkasan

- Memisahkan efek samping (audit log MongoDB, notifikasi WhatsApp) dari transaksi inti booking menjaga latensi HTTP tetap rendah dan mencegah kegagalan layanan sekunder menjatuhkan endpoint reservasi.
- `@nestjs/event-emitter` praktis untuk decoupling ringan di dalam satu proses monolith, sedangkan broker persisten seperti NATS JetStream dibutuhkan saat event harus bertahan melampaui crash proses atau dikirim lintas service.
- **Transactional Outbox** menutup celah dual-write dengan menulis state bisnis dan baris `outbox_events` (`PENDING`) dalam satu transaksi database atomik, lalu merelaynya secara asinkron (memakai `FOR UPDATE SKIP LOCKED` di PostgreSQL).
- Di atas jaminan pengiriman **at-least-once**, duplikasi dicegah secara berlapis: `msgID` (`duplicate_window`) di level broker NATS JetStream dan pencatatan `eventId` di sisi **idempotent consumer**.
- Pesan beracun (**poison pill**) harus dipindahkan ke **Dead-Letter Queue (DLQ)** sebelum consumer memanggil `msg.term()` agar antrean utama tidak tersumbat.
- Sistem event-driven membawa konsekuensi **eventual consistency**: pertahankan strong consistency untuk aturan bisnis kritis seperti anti double-booking, dan gunakan jalur asinkron untuk proyeksi baca serta notifikasi.

## Referensi resmi

- [NestJS Docs: Microservices](https://docs.nestjs.com/microservices/basics)
- [NestJS Docs: NATS Transporter](https://docs.nestjs.com/microservices/nats)
- [NestJS Docs: Events (`@nestjs/event-emitter`)](https://docs.nestjs.com/techniques/events)
- [NATS Docs: JetStream Concepts](https://docs.nats.io/nats-concepts/jetstream)
- [NATS Docs: JetStream Message Deduplication](https://docs.nats.io/using-nats/developer/develop_jetstream/model_deep_dive#message-deduplication)
- [Microservices.io: Transactional Outbox Pattern](https://microservices.io/patterns/data/transactional-outbox.html)

## Checkpoint capstone

Terapkan dan verifikasi komponen modul ini pada [Capstone SaaS Booking Multi-tenant (Milestone M2)](../../capstone-saas-booking/README.md):

- [ ] Transaksi `booking.confirmed`, `booking.rescheduled`, dan `booking.cancelled` menulis event ke tabel outbox secara atomik bersama perubahan state booking.
- [ ] Outbox relay asinkron mengirim event `PENDING` dengan envelope standar (`eventId`, `type`, `version`, `tenantId`, `occurredAt`, `payload`) ke transport/broker.
- [ ] Consumer idempotent berdasarkan `eventId` menulis `ActivityLog` ke MongoDB tanpa duplikasi saat terjadi pengiriman ulang.
- [ ] Pesan yang gagal diproses atau tidak valid skemanya diarahkan ke DLQ tanpa menghentikan pemrosesan antrean utama.

---

← [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) →
