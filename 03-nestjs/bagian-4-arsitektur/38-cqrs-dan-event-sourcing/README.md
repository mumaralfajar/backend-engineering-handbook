# Modul 38 · CQRS & event sourcing

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 32 · Messaging & event-driven](../../bagian-3-production-ready/32-messaging-dan-event-driven/README.md), [Modul 36 · Domain-driven design (DDD)](../36-domain-driven-design/README.md)

Di sistem SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)**, beban pembacaan dan beban penulisan memiliki karakter yang bertolak belakang. Saat pelanggan memesan jadwal salon atau barbershop pada jam sibuk, operasi tulis harus menjaga konsistensi ketat agar tidak terjadi double-booking pada slot waktu dan staf yang sama (`BR-10`). Di sisi lain, saat pemilik usaha membuka halaman dashboard analitik, aplikasi perlu menampilkan total booking hari ini, jumlah layanan selesai, serta total pendapatan rupiah per tenant dalam hitungan milidetik tanpa mengganggu latensi transaksi reservasi yang sedang berlangsung.

Modul ini membahas bagaimana pola [CQRS](../../../05-lampiran/glosarium.md#cqrs) (*Command Query Responsibility Segregation*) memisahkan jalur perubahan data (*write side*) dari jalur pembacaan analitik ([Read Model](../../../05-lampiran/glosarium.md#read-model)) secara aman dengan sifat [eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency) dan [idempotency](../../../05-lampiran/glosarium.md#idempotency). Anda juga akan mempelajari [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing) dan [Snapshot](../../../05-lampiran/glosarium.md#snapshot) untuk merekonstruksi state historis dari log kejadian *append-only*, serta memahami alasan arsitektural mengapa AntreRapi memilih CQRS ringan dengan PostgreSQL + exclusion constraint sebagai [Source of Truth](../../../05-lampiran/glosarium.md#source-of-truth) alih-alih memaksakan Event Sourcing penuh pada entitas `Booking`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memisahkan jalur penulisan (*command*) dan jalur pembacaan (*query*) pada layanan NestJS menggunakan pola [CQRS](../../../05-lampiran/glosarium.md#cqrs) tanpa membebani tabel transaksional utama oleh query agregasi analitik.
2. Merancang [Read Model](../../../05-lampiran/glosarium.md#read-model) analitik per `tenantId` yang diperbarui melalui proyeksi asinkron dari [domain event](../../../05-lampiran/glosarium.md#domain-event) dengan menjamin isolasi data antar-tenant.
3. Mengimplementasikan mekanisme [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) berbasis `eventId` di projection handler agar pengiriman ulang (*redelivery*) event tidak menggandakan metrik dashboard.
4. Merekonstruksi state agregat atau saldo ledger dari urutan event *append-only* menggunakan teknik replay dan [Snapshot](../../../05-lampiran/glosarium.md#snapshot) untuk menjaga waktu rehidrasi tetap konstan.
5. Mengevaluasi trade-off antara CQRS ringan dan [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing) penuh, serta mendokumentasikan alasan penolakan Event Sourcing penuh untuk `Booking` AntreRapi melalui [ADR](../../../05-lampiran/glosarium.md#adr).

## Konsep

### Masalah yang diselesaikan

Pada awal pengembangan sebuah aplikasi reservasi, satu model data dan satu database relasional terasa cukup untuk melayani seluruh kebutuhan. Endpoint `POST /v1/bookings` menulis baris baru ke tabel `bookings`, sementara endpoint `GET /v1/dashboard` menjalankan `SELECT COUNT(*)`, `SUM(amount_idr)`, dan `GROUP BY` di atas tabel yang sama. Pendekatan model tunggal (*single-model CRUD*) ini bekerja baik ketika jumlah baris masih ribuan dan lalu lintas dashboard masih jarang.

Masalah muncul ketika AntreRapi mulai melayani ratusan tenant aktif dengan puluhan ribu transaksi per bulan. Ada empat gesekan nyata yang terjadi pada arsitektur model tunggal:

1. **Kontensi antara transaksi tulis dan query analitik.** Query dashboard yang melakukan pemindaian rentang tanggal, penggabungan tabel (`JOIN` ke `services`, `staff`, `payments`), dan agregasi `SUM` mengonsumsi CPU, memori buffer pool, serta I/O disk PostgreSQL. Pada jam sibuk akhir pekan, lonjakan pemilik salon yang membuka dashboard dapat memperlambat transaksi checkout booking yang membutuhkan lock singkat pada indeks GiST.
2. **Kebutuhan struktur data yang berlawanan.** Model tulis membutuhkan normalisasi ketat, foreign key, dan constraint integritas (`EXCLUDE USING gist` untuk mencegah bentrok jadwal). Sebaliknya, model baca dashboard membutuhkan data yang sudah didenormalisasi dan teragregasi per `tenantId` agar cukup diambil lewat satu lookup kunci tunggal tanpa komputasi berulang.
3. **Skalabilitas dan isolasi beban.** Kebutuhan baca di aplikasi SaaS umumnya jauh lebih tinggi dan bersifat *bursty* dibandingkan kebutuhan tulis. Dengan model tunggal, Anda tidak bisa mengoptimalkan penyimpanan baca (misalnya memakai dokumen MongoDB yang terindeks per `tenantId`) secara terpisah dari mesin transaksi relasional PostgreSQL.
4. **Kebutuhan jejak audit dan rekonstruksi state pada ledger keuangan.** Untuk entitas tertentu seperti mutasi saldo atau dompet kredit, menimpa kolom `balance` secara langsung membuat tim kehilangan kronologi penyebab perubahan angka. Tanpa catatan peristiwa yang tidak dapat diubah (*immutable*), investigasi selisih saldo menjadi sangat sulit.

CQRS menyelesaikan tiga gesekan pertama dengan memisahkan kontrak, handler, dan penyimpanan antara *command* dan *query*. Event Sourcing dan Snapshot menyelesaikan gesekan keempat untuk domain yang memang menuntut riwayat kronologis penuh sebagai sumber kebenaran.

### CQRS ringan: memisahkan Write Model dan Read Model

**CQRS** (*Command Query Responsibility Segregation*) adalah pola arsitektur yang memisahkan operasi pengubah state (**Command**) dari operasi pembacaan data (**Query**) ke dalam model dan jalur eksekusi yang berbeda. Ide dasarnya berangkat dari prinsip *Command-Query Separation* (CQS) yang dipopulerkan Bertrand Meyer pada level method, lalu diperluas oleh Greg Young ke level arsitektur sistem dan penyimpanan data.

Dalam konteks **CQRS ringan**, aplikasi tidak langsung mengganti seluruh database menjadi event store. Sebaliknya, kita memisahkan dua tanggung jawab utama:

- **Write Side (Command):** Menerima niat bisnis yang spesifik (misalnya `CreateBooking` atau `CompleteBooking`), memvalidasi aturan domain dan invariant (seperti anti-double-booking `BR-10`), menyimpan perubahan ke **Write Model** relasional (PostgreSQL), dan menerbitkan domain event setelah perubahan berhasil. Respons command idealnya ringkas: cukup mengembalikan ID sumber daya atau status konfirmasi, bukan payload analitik lengkap.
- **Read Side (Query):** Melayani permintaan pembacaan (`GetDashboardSummary`) dengan mengambil data dari **Read Model** yang bentuknya sudah disesuaikan persis dengan kebutuhan tampilan UI atau API consumer. Query tidak pernah mengubah state domain dan tidak perlu menjalankan validasi bisnis yang berat.

```mermaid
flowchart LR
    C["Client / Console"] -->|"POST /v1/commands/bookings"| CMD["Command Handler"]
    CMD -->|"Validasi BR-10 & Write"| PG["Write Model: PostgreSQL"]
    PG -->|"Domain Event via Outbox"| BUS["Event Bus / Broker"]
    BUS -->|"Proyeksi Idempoten"| PROJ["Projection Handler"]
    PROJ -->|"Eventual Consistency"| RM["Read Model: MongoDB per Tenant"]
    C -->|"GET /v1/queries/dashboard/:tenantId"| QRY["Query Handler"]
    QRY -->|"Lookup Tunggal"| RM
```

Di ekosistem NestJS, pemisahan ini sering diimplementasikan memakai paket resmi `@nestjs/cqrs` yang menyediakan `CommandBus`, `QueryBus`, dan `EventBus` berbasis decorator `@CommandHandler` dan `@QueryHandler`. Namun, perlu dipahami bahwa `@nestjs/cqrs` hanyalah alat bantu dispatch di dalam memori proses (*in-process mediator*). Anda tetap bisa menerapkan CQRS secara eksplisit tanpa library tambahan—seperti yang ditunjukkan pada lab simulasi offline di `kode/antrerapi-cqrs/`—dengan memisahkan kontrak command, query, dan struktur penyimpanan di dalam service terstruktur.

Penting untuk membedakan **simulasi lab in-memory** dengan **infrastruktur production terdistribusi**. Pada proyek `kode/antrerapi-cqrs/` di modul ini, `CqrsService` menggunakan `Map` dan `Set` di memori Node.js agar Anda dapat menjalankan eksperimen CQRS dan menguji logika proyeksi serta snapshot replay secara instan tanpa menyalakan PostgreSQL, MongoDB, atau message broker. Di lingkungan production AntreRapi, `writeBookings` dipetakan ke tabel PostgreSQL dengan transaksi ACID, pemanggilan proyeksi dilakukan secara asinkron melalui Outbox pattern dan message broker (seperti NATS atau BullMQ), dan `readDashboard` disimpan di koleksi MongoDB yang persisten.

Berikut adalah cara `CqrsController` memisahkan rute endpoint command dan query secara eksplisit agar kontrak HTTP mencerminkan niat bisnisnya, bukan sekadar CRUD generik:

```typescript
// File: src/cqrs.controller.ts
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CqrsService } from './cqrs.service.js';

@Controller('v1')
export class CqrsController {
  private readonly cqrs: CqrsService;

  constructor(cqrs: CqrsService) {
    this.cqrs = cqrs;
  }

  @Post('commands/bookings')
  create(@Body() body: { eventId: string; bookingId: string; tenantId: string; amountIdr: number }) {
    return this.cqrs.createBooking(body.eventId, body.bookingId, body.tenantId, body.amountIdr);
  }

  @Post('commands/bookings/:id/complete')
  complete(@Param('id') id: string, @Body() body: { eventId: string }) {
    return this.cqrs.completeBooking(body.eventId, id);
  }

  @Get('queries/dashboard/:tenantId')
  dashboard(@Param('tenantId') tenantId: string) {
    return this.cqrs.getDashboard(tenantId);
  }
}
```

### Read Model analitik, proyeksi asinkron, dan eventual consistency

**Read Model** adalah representasi data yang dirancang khusus untuk kebutuhan pembacaan tertentu, sering kali dalam bentuk dokumen terdenormalisasi atau tabel ringkasan yang sudah dihitung di muka (*pre-computed*). Proses yang mengubah aliran domain event menjadi pembaruan pada Read Model disebut **Projection** (proyeksi).

Mengapa kita membuat proyeksi alih-alih membaca langsung dari tabel tulis? Karena di Read Model, biaya komputasi digeser dari *read time* (saat user menunggu halaman terbuka) ke *write/projection time* (di latar belakang setelah transaksi selesai). Untuk dashboard pemilik salon AntreRapi, `DashboardSummaryView` hanya menyimpan empat field inti per `tenantId`: `bookingsToday`, `completedCount`, dan `revenueIdr`. Saat pemilik usaha membuka halaman analitik, aplikasi hanya melakukan satu operasi pembacaan `O(1)` berdasarkan `tenantId`, tanpa `JOIN` atau `SUM()` atas puluhan ribu baris historis.

Pemisahan ini membawa konsekuensi mendasar yang disebut **eventual consistency**. Karena pembaruan Read Model berjalan asinkron setelah transaksi di Write Model selesai (*commit*), ada jeda waktu singkat—biasanya beberapa milidetik hingga beberapa ratus milidetik—di mana booking baru sudah tersimpan di PostgreSQL tetapi angka `bookingsToday` di MongoDB belum bertambah.

Apakah jeda ini dapat diterima? Untuk **dashboard analitik dan laporan ringkasan**, *eventual consistency* sangat wajar dan dapat diterima. Pemilik salon tidak membutuhkan konsistensi tingkat milidetik pada grafik pendapatan harian, selama angka tersebut akurat dan konvergen dalam waktu singkat. Sebaliknya, untuk **pengecekan ketersediaan slot saat checkout booking**, *eventual consistency* **tidak** dapat diterima karena dua pelanggan bisa memesan jam yang sama secara bersamaan. Oleh karena itu, pengecekan slot harus selalu membaca dari Write Model (PostgreSQL) yang memiliki konsistensi kuat (*strong consistency*).

Selain itu, dalam sistem SaaS multi-tenant, setiap Read Model wajib diisolasi berdasarkan `tenantId`. Ketika sebuah tenant belum memiliki aktivitas hari itu, query tidak boleh bocor ke data tenant lain dan harus mengembalikan nilai default yang aman (nol untuk seluruh metrik).

```typescript
// File: src/cqrs.service.ts
export interface DashboardSummaryView {
  tenantId: string;
  bookingsToday: number;
  completedCount: number;
  revenueIdr: number;
}
// ...
  getDashboard(tenantId: string): DashboardSummaryView {
    return (
      this.readDashboard.get(tenantId) ?? {
        tenantId,
        bookingsToday: 0,
        completedCount: 0,
        revenueIdr: 0,
      }
    );
  }
```

### Idempotency di projection handler

Dalam arsitektur berbasis event di production, pengiriman pesan melalui message broker (seperti NATS JetStream, RabbitMQ, atau BullMQ) hampir selalu menganut jaminan **at-least-once delivery**. Artinya, jika worker mengalami gangguan jaringan tepat setelah memperbarui Read Model tetapi sebelum sempat mengirim sinyal *acknowledgment* (`ack`) ke broker, broker akan mengirimkan ulang event yang sama sekali lagi.

Jika projection handler langsung mengeksekusi operasi inkremental seperti `completedCount + 1` dan `revenueIdr + amountIdr` tanpa pengecekan, pengiriman ulang event akan menggandakan pendapatan di dashboard. Bayangkan seorang pemilik klinik kecantikan melihat omzet hariannya melonjak dua kali lipat hanya karena gangguan jaringan sesaat pada worker proyeksi.

Solusinya adalah merancang **idempotent consumer** di setiap projection handler. Setiap domain event yang diterbitkan harus membawa pengenal unik yang deterministik, misalnya `eventId` (UUID v4 atau v7 yang dibuat saat event pertama kali dicatat di tabel Outbox). Projection handler memeriksa apakah `eventId` tersebut sudah pernah diproses sebelum mengubah Read Model:

```typescript
// File: src/cqrs.service.ts
  private projectCreated(eventId: string, tenantId: string): void {
    if (this.appliedEventIds.has(eventId)) return;
    this.appliedEventIds.add(eventId);
    const cur = this.getDashboard(tenantId);
    this.readDashboard.set(tenantId, { ...cur, bookingsToday: cur.bookingsToday + 1 });
  }

  private projectCompleted(eventId: string, tenantId: string, amountIdr: number): void {
    if (this.appliedEventIds.has(eventId)) return;
    this.appliedEventIds.add(eventId);
    const cur = this.getDashboard(tenantId);
    this.readDashboard.set(tenantId, {
      ...cur,
      completedCount: cur.completedCount + 1,
      revenueIdr: cur.revenueIdr + amountIdr,
    });
  }
```

Pada implementasi lab in-memory di atas, `appliedEventIds` berupa `Set<string>` menyimpan daftar `eventId` yang telah diterapkan. Di production, `Set` di memori akan hilang saat aplikasi di-restart, sehingga Anda harus memindahkannya ke penyimpanan persisten:

1. **Di PostgreSQL (jika Read Model ada di PostgreSQL):** Simpan `event_id` ke tabel `processed_events` (dengan *primary key* `event_id`) di dalam transaksi database yang sama saat memperbarui tabel Read Model. Jika `INSERT` gagal karena *unique constraint violation*, transaksi di-rollback atau diabaikan secara aman.
2. **Di MongoDB (jika Read Model ada di MongoDB):** Simpan array terbatas `lastEventIds` atau dokumen terpisah di koleksi `processed_events` dengan transaksi multi-dokumen, atau gunakan operasi atomik `updateOne` dengan filter `{ tenantId, appliedEventIds: { $ne: eventId } }` yang menggabungkan `$inc` dan `$push` dalam satu operasi atomik tingkat dokumen.

Satu keunggulan besar lain dari Read Model yang dibangun dari proyeksi event adalah kemampuan **rebuild** (membangun ulang). Jika di masa depan tim produk AntreRapi meminta metrik baru di dashboard—misalnya `averageTicketSizeIdr` atau `cancellationRate`—Anda dapat mengosongkan koleksi Read Model dan memutar ulang (*replay*) seluruh event historis melalui projection handler versi baru tanpa menyentuh Write Model utama.

### Event Sourcing dan Snapshot: konsep, rehidrasi, dan schema evolution

Berbeda dengan CQRS yang hanya memisahkan jalur tulis dan baca, **Event Sourcing** mengubah cara kita menyimpan sumber kebenaran itu sendiri. Alih-alih menyimpan *state terkini* (misalnya baris `balance = 200000`), Event Sourcing menyimpan **setiap perubahan state sebagai urutan event yang bersifat append-only** di dalam sebuah **Event Store**.

Dalam Event Sourcing, tidak ada operasi `UPDATE` atau `DELETE` terhadap fakta masa lalu. Jika sebuah booking dibatalkan atau sebuah transaksi dikoreksi, sistem menambahkan event baru (`BookingCancelled` atau `LedgerAdjusted`) dengan nomor urut (*sequence number* / `seq`) yang terus meningkat. State terkini dari sebuah [aggregate](../../../05-lampiran/glosarium.md#aggregate) diperoleh dengan melakukan **rehidrasi** (*rehydration*): membaca seluruh event milik aggregate tersebut dari `seq = 1` hingga event terakhir, lalu memutarnya satu per satu secara berurutan.

Namun, rehidrasi dari awal memiliki kelemahan performa yang jelas. Jika sebuah akun atau ledger memiliki 50.000 event selama dua tahun, memuat dan memutar ulang 50.000 event setiap kali ada satu transaksi baru akan membuat latensi melonjak dan menghabiskan memori.

Di sinilah peran **Snapshot**. Snapshot adalah salinan state agregat yang disimpan pada titik `seq` tertentu (misalnya setiap kelipatan 100 atau 500 event). Saat aplikasi perlu memulihkan state agregat, Event Store cukup mengambil snapshot terakhir (`atSeq`), lalu hanya mengambil dan memutar ulang **event ekor** (*tail events*) yang memiliki `seq > snapshot.atSeq`.

```mermaid
flowchart LR
    S["Snapshot (atSeq: 2, balance: 150000)"] --> F["Filter Event (seq > 2)"]
    E1["seq 1: CREDIT 100000"] -.->|"Dilewati"| F
    E2["seq 2: CREDIT 50000"] -.->|"Dilewati"| F
    E3["seq 3: DEBIT 30000"] -->|"Diputar Ulang"| R["State Akhir: 200000"]
    E4["seq 4: CREDIT 80000"] -->|"Diputar Ulang"| R
```

Implementasi `CqrsService.replayWithSnapshot` di `kode/antrerapi-cqrs/` memperlihatkan mekanisme rehidrasi ledger tersebut secara ringkas:

```typescript
// File: src/cqrs.service.ts
export interface LedgerEvent {
  seq: number;
  type: 'DEBIT' | 'CREDIT';
  amount: number;
}
// ...
  static replayWithSnapshot(
    snapshot: { atSeq: number; balance: number },
    events: LedgerEvent[],
  ): number {
    let balance = snapshot.balance;
    for (const ev of events) {
      if (ev.seq <= snapshot.atSeq) continue;
      balance += ev.type === 'CREDIT' ? ev.amount : -ev.amount;
    }
    return balance;
  }
```

Selain persoalan performa replay yang diatasi snapshot, tim yang mengadopsi Event Sourcing wajib memperhitungkan dua tantangan operasional berat:

1. **Schema evolution dan Upcasting.** Seiring berkembangnya bisnis, struktur payload event pasti berubah—misalnya `BookingCreatedV1` tidak memiliki field `discountIdr`, sedangkan `BookingCreatedV2` memilikinya. Karena event lama di Event Store tidak boleh diubah (*immutable*), kode rehidrasi Anda harus menyertakan **upcaster** yang mengonversi payload event versi lama ke bentuk versi terbaru saat dibaca dari store.
2. **Kepatuhan penghapusan data pribadi (UU PDP / GDPR).** Regulasi perlindungan data mewajibkan sistem mampu menghapus atau menganonimkan data pribadi pelanggan saat diminta. Jika nama, nomor WhatsApp, dan email pelanggan tertanam langsung di log event yang *immutable*, Anda tidak bisa sekadar menjalankan `DELETE`. Tim harus menerapkan teknik seperti *crypto-shredding* (mengenkripsi field PII dengan kunci per pengguna lalu menghapus kuncinya saat permintaan hapus datang) atau menyimpan PII di tabel terpisah dan hanya menaruh referensi ID di event.

### Keputusan arsitektur AntreRapi: CQRS ringan vs Event Sourcing penuh

Memahami perbedaan antara **CQRS** dan **Event Sourcing** sangat krusial agar Anda tidak mencampuradukkan keduanya sebagai satu paket wajib. Anda dapat menerapkan CQRS tanpa Event Sourcing, dan keputusan itulah yang diambil oleh **AntreRapi (PT Antre Rapi Nusantara)**.

Mengapa AntreRapi memilih **CQRS ringan** (Write Model PostgreSQL + Read Model analitik MongoDB) dan secara sadar **menolak Event Sourcing penuh** untuk entitas `Booking`?

1. **Aturan bisnis anti-double-booking (`BR-10`) membutuhkan validasi sinkron lintas entitas.** Pada AntreRapi, ketika pelanggan memesan slot pukul 10:00–11:00 untuk staf tertentu, sistem harus memastikan secara atomik bahwa tidak ada booking aktif lain pada rentang waktu yang beririsan. PostgreSQL menyelesaikan masalah ini secara deklaratif dan aman terhadap *race condition* menggunakan `tstzrange` dan `EXCLUDE USING gist` langsung di level database. Pada Event Sourcing murni, state tidak tersimpan dalam tabel relasional yang bisa dikunci per rentang waktu; untuk mengecek bentrok antar-booking, Anda harus membangun mekanisme sinkronisasi state atau *reservation pattern* yang jauh lebih rumit dan rawan inkonsistensi saat konkurensi tinggi.
2. **Struktur `Booking` berorientasi status terkini, bukan akumulasi matematis.** Pemilik salon dan pelanggan peduli pada status booking saat ini (`CONFIRMED`, `CHECKED_IN`, `COMPLETED`, `CANCELLED`) beserta jadwalnya. Jejak perubahan status tetap bisa dicatat melalui tabel `booking_audit_logs` tanpa mengubah seluruh mekanisme penyimpanan utama menjadi event-sourced.
3. **Biaya perubahan skema dan kompleksitas tim.** Pada produk SaaS tahap bertumbuh, kebutuhan fitur reservasi berubah cepat. Menjaga *upcaster* untuk puluhan versi event `Booking` akan memperlambat iterasi fitur tanpa memberikan nilai bisnis yang sepadan.

Sebaliknya, kapan Event Sourcing layak dipertimbangkan di AntreRapi atau sistem sejenis? Ketika domainnya berupa **ledger saldo keuangan**, **dompet kredit/kuota pesan WhatsApp**, atau **sistem akuntansi** di mana setiap perubahan nilai wajib diaudit hingga ke asal muasalnya dan tidak pernah boleh ditimpa. Keputusan arsitektural ini—termasuk alternatif yang ditolak beserta konsekuensinya—didokumentasikan dalam sebuah [ADR](../../../05-lampiran/glosarium.md#adr) di repositori capstone agar anggota tim baru tidak kembali mengulang perdebatan yang sama.

| Aspek | CRUD Tradisional | CQRS Ringan (Pilihan AntreRapi) | CQRS + Event Sourcing Penuh |
|---|---|---|---|
| Sumber Kebenaran | Tabel relasional tunggal | Tabel relasional PostgreSQL (`Booking`) | Event Store *append-only* |
| Model Baca Analitik | Query `JOIN` / `GROUP BY` langsung ke tabel tulis | Read Model terpisah (MongoDB) via proyeksi | Read Model terpisah via proyeksi event |
| Validasi Anti-Bentrok (`BR-10`) | Mudah dengan `EXCLUDE USING gist` | Mudah dengan `EXCLUDE USING gist` | Rumit; butuh sinkronisasi atau *saga* tambahan |
| Jejak Audit Kronologis | Terbatas kecuali ditambah tabel audit | Pakai tabel audit terpisah / Outbox log | Bawaan penuh sejak hari pertama |
| Kompleksitas Operasional | Rendah | Menengah (perlu idempotency & handle lag) | Tinggi (perlu snapshot, upcaster, crypto-shredding) |

## Praktik

Pada bagian praktik ini, kita akan membedah implementasi referensi di folder `kode/antrerapi-cqrs/`. Proyek ini merupakan simulasi mandiri berbasis NestJS 12 dan TypeScript 7 yang menjalankan alur CQRS ringan (pemisahan command tulis dan read model dashboard per `tenantId`), deduplikasi event untuk idempotency, serta fungsi statis `replayWithSnapshot` untuk rekonstruksi state ledger.

### Langkah 1 · Menyiapkan dan memeriksa struktur project

Pastikan Anda berada di direktori `03-nestjs/bagian-4-arsitektur/38-cqrs-dan-event-sourcing/kode/antrerapi-cqrs`. Mari kita periksa daftar dependency dan skrip di `kode/antrerapi-cqrs/package.json`. Perhatikan bahwa seluruh versi dependency di-pin secara eksplisit sesuai standar production agar build bersifat deterministik.

File `kode/antrerapi-cqrs/package.json`:

```json
{
  "name": "antrerapi-cqrs",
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

Selanjutnya, `AppModule` mendaftarkan `CqrsController` dan `CqrsService` sebagai satu unit modul NestJS yang ringkas.

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { CqrsController } from './cqrs.controller.js';
import { CqrsService } from './cqrs.service.js';

@Module({
  controllers: [CqrsController],
  providers: [CqrsService],
})
export class AppModule {}
```

### Langkah 2 · Memisahkan write store, read model, dan projection idempoten

Di dalam `src/cqrs.service.ts`, kita mendefinisikan antarmuka `DashboardSummaryView` untuk Read Model dan `LedgerEvent` untuk simulasi Event Sourcing. Di dalam kelas `CqrsService`, penyimpanan dipisahkan secara tegas menjadi tiga struktur:

- `writeBookings`: merepresentasikan Write Model (di production ini adalah tabel `bookings` di PostgreSQL).
- `readDashboard`: merepresentasikan Read Model analitik per `tenantId` (di production ini adalah koleksi `dashboard_summary` di MongoDB).
- `appliedEventIds`: merepresentasikan log deduplikasi untuk menjamin projection handler bersifat idempoten.

```typescript
// File: src/cqrs.service.ts
import { Injectable } from '@nestjs/common';

export interface DashboardSummaryView {
  tenantId: string;
  bookingsToday: number;
  completedCount: number;
  revenueIdr: number;
}

export interface LedgerEvent {
  seq: number;
  type: 'DEBIT' | 'CREDIT';
  amount: number;
}

@Injectable()
export class CqrsService {
  private readonly writeBookings = new Map<string, { tenantId: string; amountIdr: number; completed: boolean }>();
  private readonly readDashboard = new Map<string, DashboardSummaryView>();
  private readonly appliedEventIds = new Set<string>();

  createBooking(eventId: string, bookingId: string, tenantId: string, amountIdr: number): { bookingId: string } {
    this.writeBookings.set(bookingId, { tenantId, amountIdr, completed: false });
    this.projectCreated(eventId, tenantId);
    return { bookingId };
  }

  completeBooking(eventId: string, bookingId: string): { bookingId: string; completed: boolean } {
    const bk = this.writeBookings.get(bookingId);
    if (!bk) throw new Error(`Booking tidak ditemukan: ${bookingId}`);
    bk.completed = true;
    this.projectCompleted(eventId, bk.tenantId, bk.amountIdr);
    return { bookingId, completed: true };
  }

  getDashboard(tenantId: string): DashboardSummaryView {
    return (
      this.readDashboard.get(tenantId) ?? {
        tenantId,
        bookingsToday: 0,
        completedCount: 0,
        revenueIdr: 0,
      }
    );
  }

  private projectCreated(eventId: string, tenantId: string): void {
    if (this.appliedEventIds.has(eventId)) return;
    this.appliedEventIds.add(eventId);
    const cur = this.getDashboard(tenantId);
    this.readDashboard.set(tenantId, { ...cur, bookingsToday: cur.bookingsToday + 1 });
  }

  private projectCompleted(eventId: string, tenantId: string, amountIdr: number): void {
    if (this.appliedEventIds.has(eventId)) return;
    this.appliedEventIds.add(eventId);
    const cur = this.getDashboard(tenantId);
    this.readDashboard.set(tenantId, {
      ...cur,
      completedCount: cur.completedCount + 1,
      revenueIdr: cur.revenueIdr + amountIdr,
    });
  }

  static replayWithSnapshot(
    snapshot: { atSeq: number; balance: number },
    events: LedgerEvent[],
  ): number {
    let balance = snapshot.balance;
    for (const ev of events) {
      if (ev.seq <= snapshot.atSeq) continue;
      balance += ev.type === 'CREDIT' ? ev.amount : -ev.amount;
    }
    return balance;
  }
}
```

Perhatikan bagaimana `createBooking` tidak mengembalikan `DashboardSummaryView` — ia hanya mengembalikan `{ bookingId }`. Sementara itu, `getDashboard(tenantId)` tidak pernah menyentuh `writeBookings` sama sekali. Pemisahan ketergantungan ini memungkinkan tim memindahkan `readDashboard` ke database terpisah di kemudian hari tanpa mengubah kontrak controller.

### Langkah 3 · Mengekspos endpoint command dan query

Controller `CqrsController` memetakan dua endpoint command (`POST /v1/commands/bookings` dan `POST /v1/commands/bookings/:id/complete`) serta satu endpoint query (`GET /v1/queries/dashboard/:tenantId`).

```typescript
// File: src/cqrs.controller.ts
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CqrsService } from './cqrs.service.js';

@Controller('v1')
export class CqrsController {
  private readonly cqrs: CqrsService;

  constructor(cqrs: CqrsService) {
    this.cqrs = cqrs;
  }

  @Post('commands/bookings')
  create(@Body() body: { eventId: string; bookingId: string; tenantId: string; amountIdr: number }) {
    return this.cqrs.createBooking(body.eventId, body.bookingId, body.tenantId, body.amountIdr);
  }

  @Post('commands/bookings/:id/complete')
  complete(@Param('id') id: string, @Body() body: { eventId: string }) {
    return this.cqrs.completeBooking(body.eventId, id);
  }

  @Get('queries/dashboard/:tenantId')
  dashboard(@Param('tenantId') tenantId: string) {
    return this.cqrs.getDashboard(tenantId);
  }
}
```

### Langkah 4 · Menguji integrasi HTTP, idempotency, dan snapshot replay

File `test/cqrs.spec.ts` memverifikasi dua skenario inti menggunakan `supertest` dan `vitest`:

1. **Alur command ke proyeksi Read Model yang idempoten dan terisolasi per tenant:** Endpoint `POST /v1/commands/bookings/bk-1/complete` dipanggil **dua kali** dengan `eventId: 'ev-2'` yang sama. Pengujian membuktikan bahwa `completedCount` tetap `1` dan `revenueIdr` tetap `75000` untuk `ten-a`, sementara `ten-b` tetap bernilai `0`.
2. **Rekonstruksi state dari snapshot ditambah event ekor:** Memastikan event dengan `seq <= 2` dilewati karena sudah terangkum dalam `snapshot.balance` (`150000`), dan hanya event dengan `seq > 2` (`-30000` dan `+80000`) yang diterapkan sehingga menghasilkan saldo akhir `200000`.

```typescript
// File: test/cqrs.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CqrsService } from '../src/cqrs.service.js';

describe('Modul 38 · CQRS & Snapshot Replay', () => {
  it('memisahkan command side dan read model analitik per tenant secara idempoten', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    await request(app.getHttpServer())
      .post('/v1/commands/bookings')
      .send({ eventId: 'ev-1', bookingId: 'bk-1', tenantId: 'ten-a', amountIdr: 75000 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/commands/bookings/bk-1/complete')
      .send({ eventId: 'ev-2' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/commands/bookings/bk-1/complete')
      .send({ eventId: 'ev-2' })
      .expect(201);

    const dashA = await request(app.getHttpServer()).get('/v1/queries/dashboard/ten-a').expect(200);
    expect(dashA.body.bookingsToday).toBe(1);
    expect(dashA.body.completedCount).toBe(1);
    expect(dashA.body.revenueIdr).toBe(75000);

    const dashB = await request(app.getHttpServer()).get('/v1/queries/dashboard/ten-b').expect(200);
    expect(dashB.body.bookingsToday).toBe(0);

    await app.close();
  }, 15_000);

  it('memulihkan state dari snapshot ditambah event ekor', () => {
    const balance = CqrsService.replayWithSnapshot(
      { atSeq: 2, balance: 150000 },
      [
        { seq: 1, type: 'CREDIT', amount: 100000 },
        { seq: 2, type: 'CREDIT', amount: 50000 },
        { seq: 3, type: 'DEBIT', amount: 30000 },
        { seq: 4, type: 'CREDIT', amount: 80000 },
      ],
    );
    expect(balance).toBe(200000);
  });
});
```

### Menjalankan dan menguji

Jalankan seluruh rangkaian instalasi, build TypeScript, pengecekan tipe, dan pengujian unit/integrasi dari direktori modul `38-cqrs-dan-event-sourcing` menggunakan PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan langkah demi langkah di dalam folder `kode\antrerapi-cqrs`:

```powershell
cd kode\antrerapi-cqrs
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Hasil yang diharapkan:

```text
> antrerapi-cqrs@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-cqrs@0.1.0 typecheck
> tsc --noEmit

> antrerapi-cqrs@0.1.0 test
> vitest run

 ✓ test/cqrs.spec.ts (2 tests)
   ✓ Modul 38 · CQRS & Snapshot Replay (2)
     ✓ memisahkan command side dan read model analitik per tenant secara idempoten
     ✓ memulihkan state dari snapshot ditambah event ekor

 Test Files  1 passed (1)
      Tests  2 passed (2)
LULUS antrerapi-cqrs
```

## Konvensi & best practice production

Ketika memindahkan pola CQRS dari lab in-memory ke sistem production AntreRapi, ada sejumlah standar operasional yang perlu ditegakkan sejak awal:

1. **Gunakan Outbox pattern untuk menjamin penerbitan event yang andal.** Jangan pernah menyimpan perubahan ke PostgreSQL lalu langsung memanggil `eventBus.publish()` atau mengirim pesan ke NATS tanpa jaminan atomik. Jika proses Node.js crash di antara commit database dan pengiriman broker, Read Model akan tertinggal selamanya. Simpan domain event ke tabel `outbox_events` dalam transaksi database yang sama dengan `bookings`, lalu biarkan worker terpisah menerbitkannya ke message broker.
2. **Isolasi Read Model secara eksplisit per `tenantId`.** Pastikan setiap dokumen Read Model di MongoDB memiliki indeks komposit yang diawali `tenantId` (misalnya `{ tenantId: 1, date: 1 }`). Jangan pernah membuat endpoint query yang mengembalikan ringkasan tanpa memfilter berdasarkan `tenantId` yang terverifikasi dari konteks autentikasi.
3. **Pastikan projection handler bersifat idempoten dan toleran terhadap urutan.** Di sistem terdistribusi, pesan dapat datang dua kali (*duplicate*) atau sesekali tidak berurutan (*out-of-order*). Simpan `eventId` yang sudah diproses secara persisten, dan gunakan `version` atau `occurredAt` jika sebuah proyeksi menimpa field status agar event lama tidak menimpa status yang lebih baru.
4. **Pisahkan kontrak command dan query dengan jelas.** Command handler sebaiknya hanya mengembalikan pengenal entitas (`{ bookingId }`) atau status penerimaan (`202 Accepted` jika diproses asinkron), bukan memaksakan pembacaan dari Read Model yang mungkin belum selesai diproyeksikan (*stale read*). Jika UI membutuhkan pembaruan langsung setelah tombol ditekan, UI dapat melakukan *optimistic update* atau berlangganan pembaruan real-time melalui WebSocket/SSE setelah proyeksi selesai.
5. **Dokumentasikan keputusan arsitektur melalui ADR.** Setiap keputusan untuk memakai CQRS ringan tanpa Event Sourcing (atau sebaliknya, memakai Event Sourcing untuk modul ledger tertentu) wajib dicatat di folder `docs/adr/` agar alasan penolakan alternatif dan konsekuensinya terdokumentasi bagi seluruh tim.

> [!IMPORTANT]
> **Di production:** Gunakan `@nestjs/cqrs` atau dispatcher eksplisit untuk memisahkan `CommandHandler` dan `QueryHandler`, terbitkan event melalui tabel Outbox di transaksi PostgreSQL yang sama, isolasikan seluruh koleksi Read Model per `tenantId`, dan pastikan setiap projection handler bersifat idempoten terhadap `eventId`.

## Kesalahan umum (anti-pattern)

### 1. Menjalankan agregasi berat langsung di tabel Write Model saat dashboard dibuka

```typescript
// Pseudo-code salah (ilustrasi): query analitik langsung memindai tabel transaksi utama
async getDashboard(tenantId: string) {
  return this.prisma.booking.aggregate({
    where: { tenantId, createdAt: { gte: startOfTodayUtc } },
    _count: { id: true },
    _sum: { amountIdr: true },
  });
}
```

Akibatnya: setiap kali puluhan pemilik salon membuka halaman dashboard secara bersamaan pada akhir pekan, database PostgreSQL dibanjiri query `COUNT(*)` dan `SUM()` yang memakan CPU dan I/O disk. Latensi endpoint transaksi `POST /v1/bookings` ikut melambat karena berebut sumber daya dengan query analitik.

```typescript
// Pseudo-code benar (ilustrasi): membaca Read Model yang sudah diproyeksikan per tenant
async getDashboard(tenantId: string): Promise<DashboardSummaryView> {
  const summary = await this.mongoDashboardCollection.findOne({ tenantId });
  return summary ?? { tenantId, bookingsToday: 0, completedCount: 0, revenueIdr: 0 };
}
```

### 2. Projection handler tidak idempoten terhadap event duplikat

```typescript
// Pseudo-code salah (ilustrasi): langsung menambah metrik tanpa cek eventId
private projectCompleted(tenantId: string, amountIdr: number): void {
  const cur = this.getDashboard(tenantId);
  this.readDashboard.set(tenantId, {
    ...cur,
    completedCount: cur.completedCount + 1,
    revenueIdr: cur.revenueIdr + amountIdr,
  });
}
```

Akibatnya: saat message broker melakukan pengiriman ulang (*redelivery*) karena timeout jaringan atau restart worker, event `BookingCompleted` yang sama diproses dua kali. Angka `completedCount` dan `revenueIdr` di dashboard pemilik usaha membengkak tidak sesuai dengan uang yang benar-benar masuk.

```typescript
// File: src/cqrs.service.ts (pola benar dengan deduplikasi eventId)
  private projectCompleted(eventId: string, tenantId: string, amountIdr: number): void {
    if (this.appliedEventIds.has(eventId)) return;
    this.appliedEventIds.add(eventId);
    const cur = this.getDashboard(tenantId);
    this.readDashboard.set(tenantId, {
      ...cur,
      completedCount: cur.completedCount + 1,
      revenueIdr: cur.revenueIdr + amountIdr,
    });
  }
```

### 3. Memaksakan Event Sourcing penuh untuk entitas jadwal yang butuh validasi bentrok

```typescript
// Pseudo-code salah (ilustrasi): mengecek double-booking dengan memutar ulang event di memori
async createBooking(staffId: string, startAt: Date, endAt: Date) {
  const events = await this.eventStore.loadStream(`staff-schedule-${staffId}`);
  const activeSlots = replayActiveBookings(events);
  if (hasOverlap(activeSlots, startAt, endAt)) {
    throw new ConflictException('Slot bentrok');
  }
  await this.eventStore.append(`staff-schedule-${staffId}`, new BookingCreated(...));
}
```

Akibatnya: selain proses rehidrasi melambat seiring bertambahnya jumlah event historis, dua request bersamaan yang membaca versi stream yang sama bisa saling memicu *optimistic concurrency conflict* berulang-ulang, atau bahkan meloloskan double-booking jika batas stream tidak dirancang tepat per rentang waktu.

```sql
-- Perbaikan (ilustrasi skema PostgreSQL Write Model di AntreRapi):
-- Menjamin anti-double-booking (BR-10) secara atomik di level database
ALTER TABLE bookings
  ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (
    tenant_id WITH =,
    staff_id WITH =,
    tstzrange(start_at, end_at) WITH &&
  )
  WHERE (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'));
```

### 4. Memutar ulang seluruh event tanpa memfilter `seq <= snapshot.atSeq`

```typescript
// Pseudo-code salah (ilustrasi): lupa melewati event yang sudah tercakup di snapshot
static replayWithSnapshot(snapshot: { atSeq: number; balance: number }, events: LedgerEvent[]) {
  let balance = snapshot.balance;
  for (const ev of events) {
    balance += ev.type === 'CREDIT' ? ev.amount : -ev.amount;
  }
  return balance;
}
```

Akibatnya: event yang nilainya sudah dijumlahkan ke dalam `snapshot.balance` ikut dihitung ulang untuk kedua kalinya. Jika snapshot dibuat pada `atSeq = 2` dengan saldo `150000`, lalu event `seq = 1` dan `seq = 2` ikut diputar ulang, saldo akhir menjadi salah total.

```typescript
// File: src/cqrs.service.ts (pola benar: lewati event dengan seq <= snapshot.atSeq)
  static replayWithSnapshot(
    snapshot: { atSeq: number; balance: number },
    events: LedgerEvent[],
  ): number {
    let balance = snapshot.balance;
    for (const ev of events) {
      if (ev.seq <= snapshot.atSeq) continue;
      balance += ev.type === 'CREDIT' ? ev.amount : -ev.amount;
    }
    return balance;
  }
```

> [!WARNING]
> **Jebakan:** Menggunakan Event Sourcing untuk seluruh entitas CRUD hanya karena tren arsitektur akan memperlambat tim secara drastis saat mengubah skema event, mempersulit query ad-hoc lintas entitas, dan menambah beban kepatuhan penghapusan data pribadi (UU PDP).

## Di dunia nyata

Di lingkungan SaaS seperti **AntreRapi (PT Antre Rapi Nusantara)**, pola CQRS ringan bekerja paling efektif di belakang layar tanpa disadari oleh pengguna akhir. Bayangkan situasi menjelang akhir pekan atau musim Lebaran: ratusan salon dan barbershop menerima lonjakan reservasi dari tautan Instagram dan WhatsApp. Pada saat yang sama, para pemilik usaha membuka aplikasi console mereka untuk memantau grafik pendapatan harian dan tingkat keterisian jadwal staf.

Karena jalur tulis dan baca sudah dipisahkan, lonjakan pembacaan dashboard tidak pernah mengganggu kecepatan checkout reservasi di PostgreSQL. Setiap kali sebuah booking dikonfirmasi atau diselesaikan, domain event mengalir keluar ke `AnalyticsModule` dan memperbarui dokumen ringkasan di MongoDB per `tenantId`. Jika suatu saat tim produk AntreRapi ingin menambahkan metrik baru—misalnya perbandingan pendapatan layanan potong rambut dan perawatan wajah—engineer cukup membuat Read Model baru dan memutar ulang event historis, tanpa perlu melakukan migrasi tabel atau mengunci tabel `bookings` yang sedang sibuk melayani transaksi.

Sementara itu, konsep Event Sourcing dan Snapshot tetap memiliki tempatnya sendiri di ekosistem SaaS, khususnya pada modul **kuota pesan WhatsApp** atau **ledger komisi/deposit**. Pada domain keuangan seperti ini, setiap penambahan dan pemotongan saldo wajib memiliki jejak yang tidak dapat diubah agar jika terjadi sengketa tagihan dengan tenant, tim finance dan engineering dapat merekonstruksi kondisi saldo pada detik mana pun di masa lalu secara akurat.

## Latihan

Kerjakan empat latihan berjenjang berikut untuk memantapkan pemahaman Anda, lalu bandingkan hasilnya dengan implementasi referensi di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`:

1. **[Dasar]** Pemisahan Command dan Query (`solusi/latihan-1/command-query-split.test.ts`): Buat sepasang fungsi `handleCreateCommand` dan `handleCountQuery` yang menulis jumlah nilai ke `writeStore` sekaligus memperbarui hitungan transaksi per `tenantId` di `readView` yang terpisah, lalu buktikan melalui `node --test` bahwa query membaca dari `readView` tanpa menyentuh `writeStore`.
   - *Kriteria selesai:* Test `command dan query terpisah menggunakan model masing-masing` di `solusi/latihan-1/command-query-split.test.ts` lulus dengan `node --test`.
2. **[Menengah]** Proyeksi Dashboard Idempoten (`solusi/latihan-2/dashboard-projection.test.ts`): Implementasikan fungsi `projectRevenue(eventId, tenantId, amount)` yang melacak `eventId` di dalam `Set` sehingga pemanggilan berulang dengan `eventId` yang sama tidak menggandakan pendapatan di `revenueByTenant`.
   - *Kriteria selesai:* Test `projection dashboard bersifat idempoten terhadap eventId duplikat` di `solusi/latihan-2/dashboard-projection.test.ts` lulus dengan hasil akhir `50000` meskipun event dikirim dua kali.
3. **[Menengah]** Event Store Replay (`solusi/latihan-3/event-store-replay.test.ts`): Buat fungsi `replay(events)` yang menerima array peristiwa bertipe `{ kind: 'IN' | 'OUT'; amount: number }` dan merekonstruksi saldo akhir dari nol secara deterministik.
   - *Kriteria selesai:* Test `event store replay merekonstruksi saldo dari awal` di `solusi/latihan-3/event-store-replay.test.ts` lulus dan mengembalikan saldo `125000`.
4. **[Tantangan]** Snapshot Rehydrator (`solusi/latihan-4/snapshot-rehydrator.test.ts`): Implementasikan fungsi `rehydrate(snapshot, tail)` yang memulai akumulasi dari `snapshot.val` dan hanya memutar ulang event ekor dengan kondisi `e.seq > snapshot.seq`.
   - *Kriteria selesai:* Test `snapshot rehydrator hanya memutar ulang event setelah seq snapshot` di `solusi/latihan-4/snapshot-rehydrator.test.ts` lulus dengan hasil akhir `175`.

## Ringkasan

- **CQRS** memisahkan model tulis (*command*) yang menjaga konsistensi aturan domain dari model baca (*query*) yang dioptimalkan untuk kecepatan pembacaan.
- **CQRS ringan** sudah cukup untuk sebagian besar sistem SaaS seperti AntreRapi: Write Model tetap di database relasional (PostgreSQL) dengan constraint integritas yang kuat, sedangkan Read Model analitik diproyeksikan ke MongoDB secara asinkron.
- **Eventual consistency** pada Read Model analitik adalah trade-off yang dapat diterima untuk dashboard, tetapi tidak untuk validasi slot anti-double-booking (`BR-10`).
- **Idempotency** berbasis `eventId` di projection handler wajib diterapkan agar pengiriman ulang pesan oleh broker tidak menggandakan metrik bisnis.
- **Event Sourcing** menyimpan fakta perubahan sebagai urutan event *append-only*, dan **Snapshot** mencegah penurunan performa rehidrasi dengan hanya memutar ulang event ekor setelah `snapshot.atSeq`.
- **AntreRapi menolak Event Sourcing penuh untuk `Booking`** karena validasi bentrok jadwal lintas rentang waktu jauh lebih aman dan sederhana ditangani oleh PostgreSQL `EXCLUDE USING gist`.

## Referensi resmi

- [NestJS Documentation: CQRS Recipe](https://docs.nestjs.com/recipes/cqrs)
- [PostgreSQL Documentation: Exclusion Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-EXCLUSION)
- [MongoDB Documentation: Atomic Updates and `$inc`](https://www.mongodb.com/docs/manual/reference/operator/update/inc/)
- [Martin Fowler: CQRS](https://martinfowler.com/bliki/CQRS.html)
- [Martin Fowler: Event Sourcing](https://martinfowler.com/eaaDev/EventSourcing.html)

## Checkpoint capstone

Terapkan modul ini pada [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md):

- [ ] Jalur penulisan command booking dipisahkan secara jelas dari jalur query analitik dashboard per `tenantId`.
- [ ] Read Model dashboard di `AnalyticsModule` diperbarui secara asinkron dari domain event dengan pengecekan `eventId` yang idempoten.
- [ ] Keputusan arsitektur (*ADR*) yang menjelaskan pemilihan CQRS ringan dan penolakan Event Sourcing penuh untuk `Booking` terdokumentasi di repositori capstone.

---

← [37 · Modular monolith](../37-modular-monolith/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [39 · Microservices](../39-microservices/README.md) →
