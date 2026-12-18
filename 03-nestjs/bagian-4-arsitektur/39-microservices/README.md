# Modul 39 · Microservices

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±10 jam
>
> **Prasyarat:** [Modul 37 · Modular monolith](../37-modular-monolith/README.md) dan [Modul 38 · CQRS & event sourcing](../38-cqrs-dan-event-sourcing/README.md)

Pada Modul 37 dan 38, Anda menata **AntreRapi** (`PT Antre Rapi Nusantara`) menjadi modular monolith dengan batas modul yang tegas serta jalur command-query yang terpisah. Pendekatan tersebut sudah cukup untuk menjaga kejelasan kode di satu proses Node.js, tetapi pertumbuhan trafik SaaS multi-tenant memunculkan tekanan operasional yang tidak lagi bisa diselesaikan hanya dengan merapikan folder: lonjakan pengiriman pengingat WhatsApp dan email saat promo akhir pekan membebani event loop yang sama dengan endpoint reservasi, sementara integrasi payment gateway dan proses dunning menuntut isolasi kegagalan serta siklus deploy yang terpisah dari alur booking inti.

Modul ini membahas kapan sebuah modul layak diekstrak menjadi [microservices](../../../05-lampiran/glosarium.md#microservices) dan kapan ekstraksi justru menjerumuskan tim ke [distributed monolith](../../../05-lampiran/glosarium.md#distributed-monolith). Anda akan merancang pemisahan selektif untuk `notification-service` dan `billing-service` di balik [API Gateway](../../../05-lampiran/glosarium.md#api-gateway) menggunakan transport `@nestjs/microservices` (NATS dan [gRPC](../../../05-lampiran/glosarium.md#grpc)), menjaga API inti tetap merespons `201` saat service notifikasi mati lewat [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern), serta mengorkestrasi transaksi lintas database dengan pola [Saga](../../../05-lampiran/glosarium.md#saga) beserta aksi kompensasinya.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengevaluasi kandidat ekstraksi modul ke [microservices](../../../05-lampiran/glosarium.md#microservices) berdasarkan profil beban I/O, batas kegagalan, dan otonomi data agar terhindar dari [distributed monolith](../../../05-lampiran/glosarium.md#distributed-monolith).
2. Merancang komunikasi antar-service di NestJS menggunakan `@nestjs/microservices` dengan transport NATS (request-reply dan pub-sub) serta [gRPC](../../../05-lampiran/glosarium.md#grpc) di balik [API Gateway](../../../05-lampiran/glosarium.md#api-gateway) dan [service discovery](../../../05-lampiran/glosarium.md#service-discovery).
3. Mengimplementasikan mekanisme [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) dan deduplikasi berbasis [idempotency](../../../05-lampiran/glosarium.md#idempotency) sehingga Core API tetap menerima request ketika `notification-service` sedang tidak aktif, lalu mengirim ulang pesan tertunda saat service pulih.
4. Mengorkestrasi transaksi bisnis lintas database memakai pola [Saga](../../../05-lampiran/glosarium.md#saga) (alur upgrade paket `billing-service` ke pembaruan entitlement di Core API) lengkap dengan aksi kompensasi dan notifikasi owner ketika langkah lanjutan gagal.
5. Mengaudit batas isolasi database antar-service dan menguji skenario kegagalan parsial menggunakan test otomatis di NestJS dan Vitest.

## Konsep

### Masalah yang diselesaikan

Di fase awal AntreRapi, seluruh kapabilitas—katalog layanan, jadwal staf, reservasi slot, pengiriman pengingat WhatsApp/email, hingga penagihan langganan tenant—berjalan dalam satu aplikasi NestJS dan satu database PostgreSQL. Arsitektur ini cepat dibangun, mudah di-debug, dan transaksi antar-tabel cukup mengandalkan `BEGIN ... COMMIT` lokal.

Masalah muncul ketika dua beban kerja dengan karakteristik bertolak belakang saling berebut sumber daya di runtime Node.js yang sama. Saat puluhan salon mengirim pengingat promo atau pengingat H-1 secara bersamaan, antrean retry HTTP ke penyedia WhatsApp dan SMTP eksternal menghabiskan koneksi keluar dan memori. Jika proses tersebut memicu crash atau membutuhkan restart cepat untuk memperbarui template pesan, seluruh endpoint `POST /v1/bookings` ikut terputus.

Di sisi lain, modul billing memiliki tuntutan keamanan, kepatuhan webhook payment gateway, serta ritme rilis yang berbeda dari modul jadwal. Namun, memecah seluruh domain—misalnya memisahkan `booking-service`, `staff-service`, dan `catalog-service`—justru menciptakan masalah baru yang lebih parah: setiap pembuatan reservasi harus melakukan tiga panggilan jaringan berantai, latensi naik berlipat, dan hilangnya transaksi ACID membuat data slot rentan tidak konsisten saat satu service timeout. Karena itu, AntreRapi memilih pendekatan **ekstraksi selektif**: mempertahankan inti domain yang saling terikat erat di dalam Core API, dan hanya memisahkan service yang punya alasan operasional kuat untuk berdiri sendiri.

### Ekstraksi selektif vs distributed monolith

Banyak tim mengira microservices berarti setiap entitas bisnis wajib punya repositori, proses, dan database sendiri. Anggapan ini hampir selalu melahirkan **distributed monolith**: sekumpulan service yang terpisah secara jaringan, tetapi tetap harus di-deploy bersamaan, saling memanggil secara sinkron untuk setiap operasi sederhana, dan sering kali masih membaca tabel database yang sama. Anda menanggung seluruh kompleksitas sistem terdistribusi (latensi jaringan, serialisasi, partial failure, observability lintas proses) tanpa memperoleh manfaat otonomi maupun skalabilitas independen.

Keputusan ekstraksi di AntreRapi didasarkan pada empat kriteria teknis:

1. **Keterikatan transaksi dan konsistensi langsung:** `booking`, `staff`, dan `service` membutuhkan pengecekan jadwal anti-bentrok (`BR-10` via exclusion constraint PostgreSQL) dalam satu transaksi atomik. Memecahnya ke service terpisah memaksa pengecekan bentrok lewat jaringan dan membuka celah race condition. Ketiganya tetap tinggal di Core API (modular monolith).
2. **Profil beban I/O dan laju perubahan:** `notification-service` didominasi panggilan I/O ke gateway WhatsApp dan email eksternal yang latensinya tidak dapat diprediksi. Memisahkannya memungkinkan worker notifikasi di-scale terpisah saat jam sibuk tanpa mengganggu kapasitas CPU/memori Core API.
3. **Isolasi blast radius dan keamanan:** `billing-service` menangani webhook payment gateway, invoice prorata, dan proses dunning langganan. Kegagalan atau pemeliharaan di jalur penagihan tidak boleh menghentikan pelanggan akhir yang sedang memesan slot di halaman booking publik.
4. **Otonomi data (database per service):** Setiap service yang diekstrak memiliki schema atau instance database sendiri (`booking_db`, `billing_db`, `notif_db`). Tidak ada query `JOIN` lintas batas service dan tidak ada koneksi langsung ke database milik service lain.

```mermaid
flowchart LR
    CL["Client / AntreRapi Console"] --> GW["API Gateway"]
    GW -->|"/v1/bookings/*"| API["AntreRapi Core API (booking_db)"]
    GW -->|"/v1/billing/*"| BIL["billing-service (billing_db)"]
    GW -->|"/v1/notifications/*"| NTF["notification-service (notif_db)"]
    API -->|"Outbox + NATS Event"| NTF
    API <-->|"Saga Orchestration (NATS / gRPC)"| BIL
```

Perbandingan karakteristik arsitektur membantu Anda melihat mengapa ekstraksi selektif lebih sehat daripada pemecahan total:

| Aspek | Modular Monolith (Core API) | Ekstraksi Selektif (AntreRapi) | Distributed Monolith (Anti-pattern) |
|---|---|---|---|
| Batas modul | Module NestJS dalam satu proses | Core API + `notification-service` + `billing-service` | Semua domain dipecah menjadi 8–12 service |
| Komunikasi antar-domain | Pemanggilan method in-process | Event asinkron (NATS) dan Saga terarah | Rantai RPC sinkron di hampir setiap request |
| Konsistensi data | ACID lokal di satu PostgreSQL | ACID lokal per service + eventual consistency lintas service | Sulit dijaga, sering terjadi inkonsistensi parsial |
| Deploy independen | Satu unit deploy | Core API, billing, dan notifikasi bisa dirilis terpisah | Harus rilis serentak karena kontrak rapuh |
| Overhead operasional | Rendah | Sedang (perlu broker NATS, gateway, dan tracing) | Sangat tinggi tanpa manfaat otonomi |

### Transport `@nestjs/microservices`: NATS dan gRPC

Saat sebuah service dipisahkan ke proses lain, komunikasi tidak lagi berupa pemanggilan method TypeScript di memori. NestJS menyediakan paket `@nestjs/microservices` sebagai lapisan abstraksi di atas berbagai transport jaringan, sehingga controller NestJS tetap bisa memakai decorator yang familier tanpa menulis kode protokol tingkat rendah secara manual.

Dalam ekosistem `@nestjs/microservices`, ada dua pola komunikasi utama:

- **Request-Response (`@MessagePattern`):** Pengirim mengirim pesan dan menunggu balasan dari penerima melalui `client.send(pattern, payload)`. Pola ini mengembalikan `Observable` RxJS dan cocok ketika pengirim benar-benar membutuhkan keputusan saat itu juga—misalnya Core API meminta `billing-service` memverifikasi atau mengeksekusi penagihan prorata dalam langkah pertama Saga.
- **Event-Based (`@EventPattern`):** Pengirim memancarkan event melalui `client.emit(event, payload)` tanpa menunggu hasil pemrosesan dari consumer. Pola ini menjadi tulang punggung komunikasi asinkron dari Core API ke `notification-service`, karena alur booking tidak perlu tahu apakah pesan WhatsApp sudah terkirim ke operator seluler pelanggan.

Untuk protokol transportnya, AntreRapi memadukan **NATS** dan **gRPC** sesuai kebutuhan masing-masing jalur:

1. **NATS (`Transport.NATS`):** Broker pesan yang sangat ringan, cepat, dan mendukung pola pub-sub, queue group (load balancing antar-replikat consumer secara otomatis), serta request-reply dalam satu infrastruktur. Dengan tambahan **NATS JetStream**, pesan dapat disimpan secara persisten di broker agar tidak hilang saat consumer sedang restart. Di NestJS, sebuah service cukup memanggil `NestFactory.createMicroservice<MicroserviceOptions>(AppModule, { transport: Transport.NATS, options: { servers: ['nats://localhost:4222'] } })`.
2. **gRPC (`Transport.GRPC`):** Framework RPC berbasis HTTP/2 yang memakai kontrak **Protocol Buffers** (`.proto`). Berbeda dengan JSON over HTTP biasa, gRPC memvalidasi struktur payload secara ketat di level skema biner, mendukung multiplexing di satu koneksi TCP, dan menghasilkan latensi serialisasi yang jauh lebih kecil. gRPC ideal untuk komunikasi internal berfrekuensi tinggi yang membutuhkan kontrak tipe statis—misalnya pengecekan status entitlement atau validasi kuota internal—meskipun kurang cocok untuk pola fan-out satu-ke-banyak seperti event notifikasi.

| Kriteria | NATS (`Transport.NATS`) | gRPC (`Transport.GRPC`) | HTTP REST Internal |
|---|---|---|---|
| Model komunikasi | Pub-sub, queue group, request-reply | Unary RPC dan streaming (point-to-point) | Request-response point-to-point |
| Format payload | Bebas (umumnya JSON) | Biner Protocol Buffers (`.proto`) | Teks JSON |
| Ketahanan saat target down | Tinggi (terutama dengan JetStream + outbox) | Rendah (gagal langsung jika target mati) | Rendah (gagal langsung jika target mati) |
| Kebutuhan kontrak | Perlu disiplin skema DTO / Zod | Ketat dan otomatis dari file `.proto` | OpenAPI / Zod manual |
| Penggunaan di AntreRapi | Event notifikasi, trigger Saga asinkron | Query internal latensi rendah bertipe ketat | Endpoint publik di balik API Gateway |

### API Gateway dan service discovery

Ketika klien web atau aplikasi mobile AntreRapi Console berinteraksi dengan sistem, klien tidak boleh dipaksa menghafal alamat IP maupun port masing-masing microservice. Di sinilah **API Gateway** berperan sebagai pintu masuk tunggal (*single entry point*) bagi seluruh trafik eksternal.

API Gateway menjalankan empat tanggung jawab lintas-service (*cross-cutting concerns*):

- **Routing berbasis prefix path:** Request ke `/v1/billing/*` diteruskan ke `billing-service`, request ke `/v1/notifications/*` diarahkan ke `notification-service`, sedangkan sisanya seperti `/v1/bookings/*` dan `/v1/catalog/*` tetap masuk ke Core API.
- **Terminasi autentikasi dan header tenant:** Gateway memverifikasi JWT atau API key publik satu kali di gerbang terdepan, lalu meneruskan identitas pengguna, `X-Tenant-Slug`, dan `correlationId` ke service di belakangnya.
- **Rate limiting dan proteksi beban:** Pembatasan request per tenant atau per IP diterapkan sebelum beban menyentuh service internal.
- **Agregasi atau terjemahan protokol:** Gateway dapat menerima request HTTP/REST dari browser, lalu menerjemahkannya menjadi panggilan NATS atau gRPC ke microservice internal.

Agar API Gateway tahu ke mana harus meneruskan paket, sistem membutuhkan **service discovery**. Di lingkungan lokal atau container sederhana dengan Docker Compose, DNS internal cukup memetakan nama service seperti `billing-service:4002`. Di cluster produksi seperti Kubernetes, objek `Service` menyediakan DNS stabil dan load balancing otomatis ke sekumpulan pod yang alamat IP-nya terus berubah saat autoscaling atau rolling deployment. Pendekatan lain menggunakan registry khusus (seperti Consul) atau service mesh, tetapi untuk skala tim startup seperti AntreRapi, DNS Kubernetes ditambah healthcheck endpoint (`/health/ready`) sudah memadai tanpa menambah komponen registry baru yang harus dirawat.

### Outbox pattern dan ketahanan saat service mati

Salah satu jebakan paling berbahaya di sistem terdistribusi adalah **dual-write problem**. Bayangkan endpoint `POST /v1/bookings` berhasil menyimpan data reservasi baru ke tabel `bookings` di PostgreSQL, lalu baris kode berikutnya memanggil broker NATS untuk mengirim event `booking.confirmed` ke `notification-service`. Jika jaringan ke broker NATS sedang putus sesaat atau proses Node.js mengalami crash tepat setelah `COMMIT` database dan sebelum pesan masuk ke broker, reservasi sudah tercatat sah di database tetapi notifikasi ke pelanggan hilang selamanya. Sebaliknya, jika event dikirim sebelum `COMMIT` dan transaksi database ternyata rollback karena bentrok jadwal, pelanggan menerima konfirmasi WhatsApp untuk booking yang tidak pernah ada.

**Transactional outbox pattern** menyelesaikan masalah dual-write ini dengan menyatukan penulisan data bisnis dan penulisan event ke dalam **satu transaksi database lokal yang sama**:

1. Saat `booking` disimpan ke tabel `bookings`, aplikasi juga menyisipkan baris event (`id`, `eventType`, `payload`, `status = 'PENDING'`, `correlationId`) ke tabel `outbox_messages` di database yang sama. Karena berada dalam satu `BEGIN ... COMMIT` PostgreSQL, kedua penulisan dijamin berhasil bersama atau batal bersama.
2. Sebuah komponen terpisah bernama **outbox relay** (bisa berupa worker polling berkala atau pembaca log transaksi seperti Debezium CDC) membaca baris `PENDING` dari tabel `outbox_messages` dan mengirimkannya ke NATS.
3. Jika `notification-service` atau broker sedang tidak tersedia, relay cukup menahan status pesan atau menjadwalkan retry dengan exponential backoff. Endpoint `POST /v1/bookings` tetap membalas `201 Created` kepada pelanggan dalam hitungan milidetik tanpa menunggu `notification-service` hidup.
4. Begitu `notification-service` kembali online, relay mem-flush antrean pesan tertunda secara berurutan dan menandai baris outbox sebagai `SENT`.

Karena relay bisa saja mengirim pesan yang sama dua kali (misalnya pesan sudah diterima `notification-service`, tetapi koneksi putus sebelum relay sempat memperbarui status outbox menjadi `SENT`), pengiriman dari outbox bersifat **at-least-once delivery**. Konsekuensinya, `notification-service` wajib menerapkan **idempotent consumer**: setiap pesan membawa `id` atau `idempotencyKey` unik, dan penerima memeriksa apakah `id` tersebut sudah pernah diproses sebelum mengirim WhatsApp atau email ke penyedia eksternal.

> [!NOTE]
> **Pemetaan lab simulasi `./kode/` terhadap infrastruktur production:** Proyek `kode/antrerapi-micro` sengaja dirancang sebagai **lab simulasi in-memory** agar dapat dijalankan dan diuji secara deterministik di mesin lokal tanpa harus menyalakan broker NATS atau server PostgreSQL terpisah. Di dalam `src/micro.service.ts`, tabel outbox direpresentasikan oleh array `outboxBuffer`, status koneksi NATS/service oleh flag `notificationOnline`, dan tabel deduplikasi idempoten oleh `Set` bernama `deliveredIds`. Di lingkungan production, komponen-komponen tersebut digantikan oleh tabel `outbox_messages` di PostgreSQL, transport `@nestjs/microservices` (`Transport.NATS` atau JetStream), serta tabel/cache deduplikasi persisten di `notif_db`.

### Saga orchestration untuk transaksi terdistribusi

Pada alur upgrade paket langganan AntreRapi (misalnya tenant pemilik salon menaikkan paket dari `PRO` ke `BUSINESS`), terdapat dua pemilik data yang berbeda: `billing-service` bertanggung jawab menghitung serta menagih biaya prorata (`BR-27`), sedangkan Core API bertanggung jawab memperbarui kuota fitur dan limit staf pada tabel entitlement tenant. Karena masing-masing memiliki database terpisah, tidak ada transaksi ACID tunggal yang bisa mengunci kedua database sekaligus.

Pola **Saga** memecah satu transaksi bisnis terdistribusi menjadi rangkaian transaksi lokal berurutan. Setiap langkah yang sudah selesai harus memiliki **aksi kompensasi** (*compensating action*) untuk membatalkan dampak bisnisnya jika langkah berikutnya gagal. Secara umum terdapat dua gaya implementasi Saga:

- **Choreography:** Setiap service bereaksi terhadap event service lain tanpa koordinator pusat. Cocok untuk alur pendek (2 langkah), tetapi cepat menjadi sulit dilacak (*spaghetti events*) saat cabang kegagalan dan kompensasi bertambah.
- **Orchestration:** Sebuah komponen pusat (orchestrator) mengarahkan urutan langkah, menunggu konfirmasi, menyimpan state Saga saat ini, dan memicu kompensasi secara eksplisit jika ada langkah yang gagal. AntreRapi memilih **Saga Orchestration** untuk alur upgrade paket karena seluruh aturan bisnis kegagalan dan notifikasi ke owner lebih mudah diaudit dari satu tempat.

```mermaid
sequenceDiagram
    participant Owner as Owner Salon
    participant Saga as UpgradePlanSaga
    participant Bill as billing-service
    participant Core as Core API (Entitlement)
    participant Notif as notification-service

    Owner->>Saga: POST /v1/micro/saga/upgrade (PRO -> BUSINESS)
    Saga->>Bill: Langkah 1: Konfirmasi bayar prorata (BR-27)
    Bill-->>Saga: CHARGED (Pembayaran sukses)
    Saga->>Core: Langkah 2: Update entitlement ke BUSINESS
    alt Pembaruan Entitlement Berhasil
        Core-->>Saga: OK (Plan = BUSINESS)
        Saga->>Notif: Outbox: Kirim notifikasi upgrade berhasil
        Saga-->>Owner: Status COMPLETED
    else Pembaruan Entitlement Gagal
        Core-->>Saga: ERROR (Konflik versi / timeout)
        Saga->>Bill: Kompensasi: Refund / Credit Note
        Bill-->>Saga: REFUNDED_COMPENSATED
        Saga->>Notif: Outbox: Kirim notifikasi kegagalan ke owner
        Saga-->>Owner: Status COMPENSATED
    end
```

Perhatikan perbedaan penting antara rollback database biasa dengan kompensasi Saga: kompensasi bukanlah `ROLLBACK` yang menghapus jejak sejarah, melainkan **transaksi baru di masa depan** yang menetralkan efek transaksi sebelumnya. Di `billing-service`, uang yang sudah terpotong tidak dihapus baris tagihannya; sebaliknya, kompensasi menerbitkan refund atau credit note (`REFUNDED_COMPENSATED`) sehingga jejak audit akuntansi tetap utuh. Selain itu, karena kegagalan jaringan bisa memaksa orchestrator mengulang permintaan kompensasi, seluruh aksi kompensasi wajib bersifat **idempoten** agar owner tidak menerima refund ganda.

## Praktik

Pada bagian praktik ini, Anda akan menelusuri implementasi `kode/antrerapi-micro`, proyek NestJS 12 / TypeScript 7 yang mensimulasikan ketahanan outbox recovery saat `notification-service` mati dan alur `UpgradePlanSaga` beserta kompensasinya. Seperti dijelaskan pada bagian konsep, lab ini berjalan sepenuhnya di memori (*offline in-memory simulation*) sehingga seluruh skenario dapat diverifikasi cepat melalui HTTP test Supertest dan Vitest.

### Langkah 1 · Memeriksa dependensi dan konfigurasi project

Buka `kode/antrerapi-micro/package.json` untuk melihat versi dependensi yang di-pin secara eksplisit. Proyek ini memakai `@nestjs/common`, `@nestjs/core`, dan `@nestjs/platform-express` versi `12.6.3`, `typescript` versi `7.0.2`, serta `vitest` `5.1.2` dan `supertest` `7.3.2` untuk pengujian HTTP end-to-end.

File `kode/antrerapi-micro/package.json`:

```json
{
  "name": "antrerapi-micro",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@nestjs/testing": "12.6.3",
    "@swc/core": "1.16.30",
    "@types/node": "26.6.11",
    "@types/supertest": "7.2.1",
    "supertest": "7.3.2",
    "typescript": "7.0.2",
    "unplugin-swc": "2.0.0",
    "vitest": "5.1.2"
  }
}
```

Perhatikan `"type": "module"` pada `package.json`. Karena proyek memakai ESM penuh, seluruh impor relatif antar-file TypeScript di `src/` dan `test/` menggunakan ekstensi `.js` (misalnya `./micro.service.js`), mengikuti aturan resolusi modul ESM di TypeScript.

### Langkah 2 · Merangkai modul aplikasi NestJS

Di `src/app.module.ts`, kita mendaftarkan `MicroController` dan `MicroService` ke dalam root module `AppModule`. Pada arsitektur produksi dengan `@nestjs/microservices`, Anda akan menambahkan `ClientsModule.register([...])` di sini untuk menyuntikkan `ClientProxy` NATS atau `ClientGrpc`.

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { MicroController } from './micro.controller.js';
import { MicroService } from './micro.service.js';

@Module({
  controllers: [MicroController],
  providers: [MicroService],
})
export class AppModule {}
```

### Langkah 3 · Mengimplementasikan outbox recovery, deduplikasi, dan Saga

Sekarang kita telusuri `src/micro.service.ts` yang menjadi inti simulasi modul ini. File ini menggabungkan dua mekanisme utama:

1. **Outbox buffering & flush (`setNotificationServiceState`, `enqueueNotification`, `flushOutbox`):** Ketika `enqueueNotification(id, message)` dipanggil, pesan **selalu** masuk ke `outboxBuffer` terlebih dahulu. Jika `notificationOnline` bernilai `false`, metode tidak melempar exception; ia mengembalikan `{ buffered: true, deliveredCount: 0 }`. Begitu `setNotificationServiceState(true)` dipanggil untuk mensimulasikan service kembali hidup, `flushOutbox()` menguras isi `outboxBuffer` dan memeriksa `deliveredIds` (`Set<string>`) agar pesan dengan `id` yang sama tidak pernah terkirim dua kali.
2. **Orchestrator upgrade paket (`runUpgradePlanSaga`):** Jika `simulateEntitlementFail` bernilai `false`, Saga mengembalikan status `COMPLETED` dengan `billingAction: 'CHARGED'` dan `entitlementPlan: targetPlan`. Sebaliknya, jika pembaruan entitlement gagal (`simulateEntitlementFail: true`), Saga mengembalikan `COMPENSATED`, `billingAction: 'REFUNDED_COMPENSATED'`, mempertahankan `entitlementPlan: 'PRO'`, dan langsung memasukkan pesan kompensasi ke outbox notifikasi owner (`saga-comp-${tenantId}`).

```typescript
// File: src/micro.service.ts
import { Injectable } from '@nestjs/common';

export interface SagaResult {
  status: 'COMPLETED' | 'COMPENSATED';
  billingAction: 'CHARGED' | 'REFUNDED_COMPENSATED';
  entitlementPlan: 'FREE' | 'PRO' | 'BUSINESS';
  ownerNotified: boolean;
}

@Injectable()
export class MicroService {
  private notificationOnline = true;
  private readonly outboxBuffer: { id: string; message: string }[] = [];
  private readonly deliveredNotifications: { id: string; message: string }[] = [];
  private readonly deliveredIds = new Set<string>();

  setNotificationServiceState(online: boolean): { online: boolean; flushed: number } {
    this.notificationOnline = online;
    const flushed = online ? this.flushOutbox() : 0;
    return { online, flushed };
  }

  enqueueNotification(id: string, message: string): { buffered: boolean; deliveredCount: number } {
    this.outboxBuffer.push({ id, message });
    if (this.notificationOnline) {
      this.flushOutbox();
    }
    return { buffered: !this.notificationOnline, deliveredCount: this.deliveredNotifications.length };
  }

  private flushOutbox(): number {
    if (!this.notificationOnline) return 0;
    let count = 0;
    while (this.outboxBuffer.length > 0) {
      const item = this.outboxBuffer.shift()!;
      if (!this.deliveredIds.has(item.id)) {
        this.deliveredIds.add(item.id);
        this.deliveredNotifications.push(item);
        count++;
      }
    }
    return count;
  }

  getDelivered(): { id: string; message: string }[] {
    return [...this.deliveredNotifications];
  }

  runUpgradePlanSaga(tenantId: string, targetPlan: 'PRO' | 'BUSINESS', simulateEntitlementFail: boolean): SagaResult {
    if (simulateEntitlementFail) {
      this.enqueueNotification(`saga-comp-${tenantId}`, `Kompensasi upgrade ${targetPlan} untuk ${tenantId}`);
      return {
        status: 'COMPENSATED',
        billingAction: 'REFUNDED_COMPENSATED',
        entitlementPlan: 'PRO',
        ownerNotified: true,
      };
    }
    return {
      status: 'COMPLETED',
      billingAction: 'CHARGED',
      entitlementPlan: targetPlan,
      ownerNotified: true,
    };
  }
}
```

### Langkah 4 · Mengekspos endpoint HTTP di `MicroController`

`src/micro.controller.ts` menyediakan empat endpoint di bawah prefix `v1/micro` untuk menguji transisi status service notifikasi, pengiriman notifikasi via outbox, inspeksi daftar pesan terkirim, serta eksekusi `UpgradePlanSaga`.

```typescript
// File: src/micro.controller.ts
import { Body, Controller, Get, Post } from '@nestjs/common';
import { MicroService } from './micro.service.js';

@Controller('v1/micro')
export class MicroController {
  private readonly micro: MicroService;

  constructor(micro: MicroService) {
    this.micro = micro;
  }

  @Post('notify/service-state')
  setState(@Body() body: { online: boolean }) {
    return this.micro.setNotificationServiceState(body.online);
  }

  @Post('notify')
  notify(@Body() body: { id: string; message: string }) {
    return this.micro.enqueueNotification(body.id, body.message);
  }

  @Get('notify/delivered')
  delivered() {
    return this.micro.getDelivered();
  }

  @Post('saga/upgrade')
  upgrade(@Body() body: { tenantId: string; targetPlan: 'PRO' | 'BUSINESS'; simulateFail?: boolean }) {
    return this.micro.runUpgradePlanSaga(body.tenantId, body.targetPlan, body.simulateFail ?? false);
  }
}
```

### Langkah 5 · Memverifikasi skenario outbox dan Saga melalui integration test

File `test/micro.spec.ts` mem-boot aplikasi NestJS penuh menggunakan `Test.createTestingModule` dan menembakkan request HTTP via `supertest`. Test pertama memastikan saat `online: false`, `POST /v1/micro/notify` tetap mengembalikan status `201` dengan `buffered: true` dan `deliveredCount: 0`, lalu saat `online: true`, satu pesan tertunda langsung ter-flush (`flushed: 1`). Test kedua memverifikasi kedua cabang `UpgradePlanSaga`: `COMPLETED` untuk jalur normal dan `COMPENSATED` dengan `REFUNDED_COMPENSATED` saat entitlement gagal.

```typescript
// File: test/micro.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Modul 39 · Microservices Outbox Recovery & Saga', () => {
  it('tetap menerima request saat notification-service mati dan mengirim ulang saat pulih', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    await request(app.getHttpServer()).post('/v1/micro/notify/service-state').send({ online: false }).expect(201);

    const buffered = await request(app.getHttpServer())
      .post('/v1/micro/notify')
      .send({ id: 'ntf-1', message: 'Booking CONFIRMED' })
      .expect(201);
    expect(buffered.body.buffered).toBe(true);
    expect(buffered.body.deliveredCount).toBe(0);

    const recovered = await request(app.getHttpServer())
      .post('/v1/micro/notify/service-state')
      .send({ online: true })
      .expect(201);
    expect(recovered.body.flushed).toBe(1);

    const delivered = await request(app.getHttpServer()).get('/v1/micro/notify/delivered').expect(200);
    expect(delivered.body).toHaveLength(1);

    await app.close();
  }, 15_000);

  it('menjalankan Saga upgrade plan dengan kompensasi saat entitlement gagal', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const ok = await request(app.getHttpServer())
      .post('/v1/micro/saga/upgrade')
      .send({ tenantId: 'ten-a', targetPlan: 'BUSINESS', simulateFail: false })
      .expect(201);
    expect(ok.body.status).toBe('COMPLETED');
    expect(ok.body.entitlementPlan).toBe('BUSINESS');

    const comp = await request(app.getHttpServer())
      .post('/v1/micro/saga/upgrade')
      .send({ tenantId: 'ten-b', targetPlan: 'BUSINESS', simulateFail: true })
      .expect(201);
    expect(comp.body.status).toBe('COMPENSATED');
    expect(comp.body.billingAction).toBe('REFUNDED_COMPENSATED');
    expect(comp.body.ownerNotified).toBe(true);

    await app.close();
  }, 15_000);
});
```

### Menjalankan dan menguji

Dari folder `03-nestjs/bagian-4-arsitektur/39-microservices/`, Anda dapat menjalankan skrip verifikasi otomatis `kode\uji.ps1` atau menjalankan perintah `pnpm` secara langsung di dalam `kode\antrerapi-micro`:

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

Atau secara manual per langkah:

```powershell
cd kode\antrerapi-micro
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Hasil yang diharapkan:

```text
> antrerapi-micro@0.1.0 build ...\39-microservices\kode\antrerapi-micro
> tsc -p tsconfig.build.json

> antrerapi-micro@0.1.0 typecheck ...\39-microservices\kode\antrerapi-micro
> tsc --noEmit

> antrerapi-micro@0.1.0 test ...\39-microservices\kode\antrerapi-micro
> vitest run

 ✓ test/micro.spec.ts (2 tests) 1142ms
   ✓ Modul 39 · Microservices Outbox Recovery & Saga (2)
     ✓ tetap menerima request saat notification-service mati dan mengirim ulang saat pulih 1115ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
LULUS antrerapi-micro
```

## Konvensi & best practice production

Ketika memindahkan pola dari lab simulasi ke lingkungan production AntreRapi, tim backend menerapkan standar operasional berikut agar sistem terdistribusi tetap bisa di-debug dan aman terhadap kegagalan parsial:

- **Idempotency pada setiap handler dan kompensasi Saga:** Baik consumer `@EventPattern` di `notification-service` maupun endpoint kompensasi di `billing-service` wajib menerima `idempotencyKey` (atau `eventId` UUID v7). Timeout jaringan dapat memicu pengiriman ulang request kompensasi; tanpa pengecekan idempotency di level database (`INSERT ... ON CONFLICT DO NOTHING`), tenant berisiko menerima refund atau notifikasi ganda.
- **Propagasi `correlationId` di setiap hop:** Setiap request yang masuk melalui API Gateway diberi `X-Correlation-Id`. Nilai ini disisipkan ke metadata pesan NATS atau metadata gRPC serta dicatat di log terstruktur (Pino/OpenTelemetry) di Core API, `billing-service`, dan `notification-service` agar penelusuran satu transaksi bisa digabungkan dari awal hingga akhir.
- **Database per service tanpa pengecualian:** `billing-service` hanya boleh terhubung ke `billing_db`, dan `notification-service` hanya boleh terhubung ke `notif_db`. Kredensial database masing-masing service dipisahkan sehingga secara teknis mustahil melakukan query lintas schema.
- **Timeout, retry terbatas, dan Dead-Letter Queue (DLQ):** Panggilan RPC sinkron (NATS request-reply atau gRPC) wajib memasang timeout eksplisit (misalnya 3–5 detik) dan dibungkus [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker) agar service yang melambat tidak membuat thread/event loop pemanggil ikut macet. Untuk pesan asinkron di outbox atau NATS JetStream, batasi jumlah retry (misalnya 5 kali dengan exponential backoff) lalu pindahkan pesan yang terus gagal ke DLQ untuk diinspeksi operator.
- **Simpan state Saga secara persisten:** Jangan menyimpan state `UpgradePlanSaga` hanya di variabel memori proses Node.js. Catat setiap transisi state (`STARTED` → `BILLING_CHARGED` → `ENTITLEMENT_UPDATED` → `COMPLETED` atau `COMPENSATING` → `COMPENSATED`) ke tabel database agar Saga dapat dilanjutkan atau dikompensasi meskipun container orchestrator mengalami restart di tengah eksekusi.

> [!IMPORTANT]
> **Di production:** Gunakan `@nestjs/microservices` dengan transport NATS (`Transport.NATS` disertai JetStream untuk persistensi pesan) atau gRPC, lengkapi setiap pesan dengan `correlationId` dan `idempotencyKey`, serta simpan state Saga dan baris outbox di tabel database PostgreSQL agar tahan restart.

## Kesalahan umum (anti-pattern)

### 1. Memanggil `notification-service` secara sinkron di jalur kritis booking

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
@Post('bookings')
async createBooking(@Body() dto: CreateBookingDto) {
  const booking = await this.bookingRepo.save(dto);
  // Menunggu balasan notification-service secara sinkron lewat NATS request-reply
  await lastValueFrom(
    this.notificationClient.send('notification.send_whatsapp', { bookingId: booking.id }),
  );
  return booking;
}
```

Akibatnya: Ketika `notification-service` sedang restart untuk deployment, mengalami lonjakan trafik, atau gateway WhatsApp eksternal lambat merespons, seluruh panggilan `send()` akan timeout dan melemparkan `500 Internal Server Error` ke pelanggan yang sedang membuat booking—padahal data reservasi sebenarnya sudah tersimpan di database.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
@Post('bookings')
async createBooking(@Body() dto: CreateBookingDto) {
  return this.dataSource.transaction(async (manager) => {
    const booking = await manager.save(BookingEntity, dto);
    // Simpan event ke tabel outbox dalam transaksi PostgreSQL yang sama
    await manager.save(OutboxEntity, {
      id: randomUUID(),
      eventType: 'booking.confirmed',
      payload: { bookingId: booking.id, tenantId: booking.tenantId },
      status: 'PENDING',
    });
    return booking;
  });
}
```

> [!WARNING]
> **Jebakan:** Memanggil `notification-service` secara sinkron (`send().toPromise()` atau `lastValueFrom(...)`) di dalam endpoint `POST /v1/bookings` membuat booking ikut gagal `500` ketika service notifikasi sedang restart. Selalu gunakan pola transactional outbox dan publish asinkron (`emit`).

### 2. Mengakses database microservice lain secara langsung

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
// Di dalam billing-service: langsung membaca tabel milik Core API
const tenant = await this.coreBookingPool.query(
  'SELECT plan_code, max_staff FROM booking_db.tenants WHERE id = $1',
  [tenantId],
);
```

Akibatnya: Anda menciptakan **distributed monolith** yang rapuh. Tim Core API tidak lagi bebas mengubah struktur kolom atau melakukan migrasi schema `booking_db` karena `billing-service` bisa langsung crash di runtime. Selain itu, aturan bisnis atau cache yang dikelola Core API terlewati begitu saja.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
// Di dalam billing-service: berkomunikasi lewat kontrak event/RPC resmi
const tenantQuota = await lastValueFrom(
  this.coreClient.send('tenant.get_billing_profile', { tenantId, correlationId }),
);
```

### 3. Mengabaikan idempotency pada consumer event atau aksi kompensasi

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
@EventPattern('booking.confirmed')
async handleBookingConfirmed(@Payload() data: { id: string; phone: string; message: string }) {
  // Langsung kirim WhatsApp tanpa mengecek apakah event.id sudah pernah diproses
  await this.whatsappProvider.send(data.phone, data.message);
}
```

Akibatnya: Dalam pengiriman *at-least-once* dari outbox relay atau NATS JetStream, gangguan jaringan sesaat menyebabkan pesan yang sama dikirim ulang. Pelanggan salon akhirnya menerima pesan WhatsApp pengingat booking yang identik berkali-kali, atau pada kasus kompensasi billing, tenant mendapat refund ganda.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
@EventPattern('booking.confirmed')
async handleBookingConfirmed(@Payload() data: { id: string; phone: string; message: string }) {
  const inserted = await this.processedEventsRepo.insertIfNotExists(data.id);
  if (!inserted) {
    return; // Sudah pernah diproses, abaikan dengan aman
  }
  await this.whatsappProvider.send(data.phone, data.message);
}
```

### 4. Dual-write ke database dan NATS tanpa outbox

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
await this.entitlementRepo.upgradePlan(tenantId, 'BUSINESS');
// Jika proses crash atau NATS down di baris ini, event hilang permanen
this.natsClient.emit('plan.upgraded', { tenantId, targetPlan: 'BUSINESS' });
```

Akibatnya: Jika broker NATS sedang tidak terjangkau tepat setelah transaksi database di-commit, event `plan.upgraded` hilang tanpa jejak. `notification-service` tidak pernah mengirim konfirmasi ke owner, dan tidak ada catatan di database untuk mencoba mengirim ulang pesan tersebut.

```typescript
// File: src/micro.service.ts
  enqueueNotification(id: string, message: string): { buffered: boolean; deliveredCount: number } {
    this.outboxBuffer.push({ id, message });
    if (this.notificationOnline) {
      this.flushOutbox();
    }
    return { buffered: !this.notificationOnline, deliveredCount: this.deliveredNotifications.length };
  }
```

Pada versi production, `this.outboxBuffer.push(...)` tersebut ditulis ke tabel `outbox_messages` di dalam transaksi database yang sama dengan `upgradePlan(...)`, lalu relay background memanggil `this.natsClient.emit(...)` secara andal.

## Di dunia nyata

Pada operasional **AntreRapi** (`PT Antre Rapi Nusantara`), pola arsitektur di modul ini langsung terasa manfaatnya pada dua momen krusial bisnis SaaS UMKM di Indonesia:

1. **Lonjakan trafik musiman pada `notification-service`:** Menjelang akhir pekan atau periode promo Ramadan dan Lebaran, ratusan tenant salon dan barbershop mengirim pengingat reservasi H-1 secara serentak via WhatsApp. Karena `notification-service` sudah dipisahkan sebagai microservice yang membaca event dari outbox/NATS, tim dapat menaikkan jumlah replika worker notifikasi sementara tanpa menyentuh Core API. Bahkan ketika provider WhatsApp eksternal mengalami gangguan selama 15 menit, pelanggan akhir tetap bisa melakukan booking di `salon-melati.antrerapi.test` dengan waktu respons di bawah 100 ms, dan seluruh pesan yang tertahan di outbox otomatis terkirim begitu koneksi pulih.
2. **Keamanan transaksi upgrade paket di `billing-service`:** Saat seorang owner salon meng-upgrade langganan dari paket `PRO` ke `BUSINESS`, `billing-service` menghitung tagihan prorata sesuai aturan bisnis `BR-27` dan memproses pembayaran melalui payment gateway. Jika langkah lanjutan—pembaruan kuota staf dan fitur di Core API—gagal karena konflik versi data atau timeout sementara, `UpgradePlanSaga` segera menjalankan aksi kompensasi di `billing-service` untuk menerbitkan refund/credit note dan memicu notifikasi transparan ke owner. Owner tidak pernah terjebak dalam kondisi saldo sudah terpotong tetapi kuota aplikasi masih tertahan di paket lama.

## Latihan

Empat latihan berikut tersedia beserta implementasi referensinya di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`. Jalankan masing-masing file uji dengan `node --test` dari folder solusi terkait.

1. **[Dasar]** Implementasikan [`nats-outbox-relay.test.ts`](solusi/latihan-1/nats-outbox-relay.test.ts) di `solusi/latihan-1/` yang mensimulasikan antrean event outbox: menahan pesan ketika `notification-service` berstatus offline (`natsOnline = false`) dan mengirim seluruh pesan tertunda secara berurutan saat service kembali online.
   - *Kriteria selesai:* Menjalankan `node --test .\nats-outbox-relay.test.ts` di folder `solusi/latihan-1/` lulus 100% (`pass 1`, `fail 0`), memverifikasi `delivered.length === 0` saat offline dan seluruh pesan terkirim saat online.
2. **[Menengah]** Bangun [`upgrade-plan-saga.test.ts`](solusi/latihan-2/upgrade-plan-saga.test.ts) di `solusi/latihan-2/` yang mengorkestrasi alur upgrade paket berlangganan pada dua cabang: jalur sukses (`COMPLETED`, `compensated: false`) dan jalur kegagalan pembaruan entitlement yang memicu kompensasi (`COMPENSATED`, `compensated: true`, `ownerNotified: true`).
   - *Kriteria selesai:* Menjalankan `node --test .\upgrade-plan-saga.test.ts` di folder `solusi/latihan-2/` lulus seluruh assertion untuk jalur sukses maupun kompensasi.
3. **[Menengah]** Buat [`gateway-router.test.ts`](solusi/latihan-3/gateway-router.test.ts) di `solusi/latihan-3/` yang memetakan prefix path masuk pada API Gateway: `/v1/billing/*` ke `billing-service`, `/v1/notifications/*` ke `notification-service`, dan rute domain inti seperti `/v1/bookings/*` ke `core-booking-api`.
   - *Kriteria selesai:* Menjalankan `node --test .\gateway-router.test.ts` di folder `solusi/latihan-3/` memverifikasi routing prefix menuju ketiga service target dengan tepat.
4. **[Tantangan]** Implementasikan [`service-boundary-audit.test.ts`](solusi/latihan-4/service-boundary-audit.test.ts) di `solusi/latihan-4/` untuk mengaudit konfigurasi penyimpanan data `core-booking-api`, `billing-service`, dan `notification-service`, memastikan tidak ada dua microservice yang berbagi schema database yang sama.
   - *Kriteria selesai:* Menjalankan `node --test .\service-boundary-audit.test.ts` di folder `solusi/latihan-4/` memastikan jumlah schema unik sama persis dengan jumlah service yang terdaftar.

## Ringkasan

- **Ekstraksi selektif menghindari distributed monolith:** Pertahankan domain yang terikat transaksi ACID kuat (`booking`, `staff`, `service`) di Core API, dan ekstrak hanya service yang butuh isolasi beban I/O (`notification-service`) atau isolasi pembayaran (`billing-service`).
- **Pilih transport sesuai pola interaksi:** Gunakan NATS (`Transport.NATS` + JetStream) untuk event asinkron dan pub-sub yang tahan gangguan, serta gRPC (`Transport.GRPC`) untuk RPC internal bertipe ketat berlatensi rendah.
- **API Gateway dan service discovery menyederhanakan akses klien:** Gateway menangani routing prefix, autentikasi, dan rate limiting sebagai pintu masuk tunggal menuju service yang ditemukan lewat DNS/Kubernetes Service.
- **Transactional outbox menjaga ketersediaan API inti:** Core API menyimpan event di database lokal bersama data bisnis sehingga endpoint tetap membalas `201` saat `notification-service` mati; relay mengirim ulang saat pulih dan consumer memfilter duplikat lewat `idempotencyKey`.
- **Saga orchestration menjaga konsistensi lintas database:** Alur upgrade paket mengoordinasikan langkah berurutan dan menjalankan aksi kompensasi idempoten (`REFUNDED_COMPENSATED`) beserta notifikasi owner jika langkah lanjutan gagal.
- **Isolasi data per service mutlak dijaga:** Setiap microservice memiliki schema atau database terpisah dan hanya berkomunikasi melalui kontrak NATS/gRPC yang terdokumentasi.

## Referensi resmi

- [NestJS Documentation: Microservices Overview](https://docs.nestjs.com/microservices/basics)
- [NestJS Documentation: NATS Transporter](https://docs.nestjs.com/microservices/nats)
- [NestJS Documentation: gRPC Transporter](https://docs.nestjs.com/microservices/grpc)
- [NATS Documentation: JetStream](https://docs.nats.io/nats-concepts/jetstream)
- [Microservices.io: Pattern Transactional Outbox](https://microservices.io/patterns/data/transactional-outbox.html)
- [Microservices.io: Pattern Saga](https://microservices.io/patterns/data/saga.html)

## Checkpoint capstone

Terapkan konsep dan pola pada modul ini ke [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md):

- [x] Pemisahan `notification-service` dan `billing-service` menggunakan transport NATS serta mekanisme outbox agar Core API tetap beroperasi saat service notifikasi mati.
- [x] Implementasi Saga orchestration untuk alur upgrade paket langganan (`BR-27`) lengkap dengan kompensasi di `billing-service` dan notifikasi ke owner saat pembaruan entitlement gagal.
- [x] Isolasi schema database per service (`booking_db`, `billing_db`, `notif_db`) tanpa akses lintas database langsung.

---

← [38 · CQRS & event sourcing](../38-cqrs-dan-event-sourcing/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [40 · GraphQL & real-time](../40-graphql-dan-real-time/README.md) →
