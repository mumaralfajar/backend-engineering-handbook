# Modul 36 · Domain-Driven Design (DDD)

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 35 · Arsitektur aplikasi](../35-arsitektur-aplikasi/README.md)

Di Modul 35, Anda memisahkan lapisan aplikasi **AntreRapi (PT Antre Rapi Nusantara)** dengan Ports & Adapters agar use case tidak bergantung langsung pada Prisma, Express, atau format payload Midtrans. Namun memisahkan folder saja tidak otomatis melindungi aturan bisnis inti: jika objek `Booking` dan `Subscription` masih berupa kantong data dengan properti publik yang bebas diubah, aturan seperti batas reschedule (`BR-13`), jendela pembatalan (`BR-14`), dan transisi dunning (`BR-26`) akan cepat tercecer di berbagai service dan controller.

Modul ini membahas [Domain-Driven Design (DDD)](../../../05-lampiran/glosarium.md#ddd) secara strategis dan taktis di NestJS 12 / TypeScript 7. Anda akan memetakan [bounded context](../../../05-lampiran/glosarium.md#bounded-context) AntreRapi, membangun [Value Object](../../../05-lampiran/glosarium.md#value-object) immutable (`Money`, `TimeRange`, `TenantId`), merancang [Aggregate](../../../05-lampiran/glosarium.md#aggregate) (`BookingAggregate`, `SubscriptionAggregate`) yang menjaga [invariant](../../../05-lampiran/glosarium.md#invariant) tanpa setter publik, serta merekam [domain event](../../../05-lampiran/glosarium.md#domain-event) dari dalam aggregate. Perlu dicatat bahwa lab di folder `kode/` merupakan simulasi in-memory offline (memakai `Map` di `DddController`) untuk mengisolasi perilaku domain murni, berbeda dari infrastruktur production yang memakai transaksi database PostgreSQL, optimistic locking, dan transactional outbox.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memetakan [bounded context](../../../05-lampiran/glosarium.md#bounded-context) dan [context map](../../../05-lampiran/glosarium.md#context-map) dengan [ubiquitous language](../../../05-lampiran/glosarium.md#ubiquitous-language) untuk domain AntreRapi (`Booking`, `Scheduling`, `Billing`, `Notification`).
2. Memodelkan [Value Object](../../../05-lampiran/glosarium.md#value-object) immutable (`Money` berbasis `bigint` untuk `BR-30`, `TimeRange` untuk validasi rentang waktu, dan `TenantId` untuk isolasi identitas tenant) yang menolak state tidak valid sejak konstruksi.
3. Merancang [Entity](../../../05-lampiran/glosarium.md#entity) dan [Aggregate](../../../05-lampiran/glosarium.md#aggregate) (`BookingAggregate` dengan `reschedule()`, `cancel()`; `SubscriptionAggregate` dengan `markPastDue()`, `suspend()`) yang menegakkan invariant `BR-13` dan `BR-26` tanpa setter status publik.
4. Merekam dan menarik [domain event](../../../05-lampiran/glosarium.md#domain-event) melalui `pullDomainEvents()` dari dalam aggregate untuk diteruskan ke outbox atau event bus setelah persistensi berhasil.
5. Mengidentifikasi dan memperbaiki anti-pattern [Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model), aggregate berukuran raksasa, serta ketergantungan implisit pada jam sistem di aplikasi NestJS.

## Konsep

### Masalah yang diselesaikan

Pada fase awal pengembangan AntreRapi, developer sering menaruh logika bisnis langsung di dalam method service seperti `BookingService.reschedule()`. Awalnya pola itu terasa cepat: service mengambil baris `booking` dari Prisma, mengecek `if (booking.rescheduleCount >= 2)` dan selisih jam, lalu memanggil `prisma.booking.update(...)`. Masalah mulai muncul ketika fitur bertambah dan pintu masuk aplikasi bercabang:

1. **Aturan bisnis menduplikasi diri dan menyimpang.** Ketika tim menambahkan reschedule lewat halaman publik pelanggan, admin dashboard GraphQL, dan worker penjadwalan ulang otomatis, setiap jalur berisiko menyalin cek `BR-13` dengan sedikit perbedaan—misalnya satu endpoint lupa mengecek batas 3 jam sebelum `startsAt`, atau endpoint lain mengubah `status = 'CANCELLED'` tanpa mencatat alasan dan event.
2. **Primitive obsession merusak tipe dan ketelitian.** Jika `tenantId` hanya bertipe `string`, developer mudah tertukar antara `bookingId`, `staffId`, dan `tenantId` saat memanggil fungsi. Jika harga atau DP memakai `number` (IEEE 754 floating-point), kalkulasi prorata `BR-27` atau pembulatan kelipatan rupiah rawan meleset dan tidak seragam dengan `BR-30` yang mewajibkan rupiah utuh `bigint`.
3. **State ilegal bisa terjadi diam-diam.** Bila status langganan (`ACTIVE`, `PAST_DUE`, `SUSPENDED`) berupa properti publik yang bebas ditimpa, sebuah job penagihan yang terlambat berjalan bisa mengubah tenant `SUSPENDED` kembali menjadi `PAST_DUE` tanpa melalui pembayaran yang sah (`BR-26`).

DDD menyelesaikan ketiga masalah ini dengan memindahkan tanggung jawab validasi nilai ke **Value Object** dan tanggung jawab penegakan aturan perubahan state ke **Aggregate**. Siapa pun pemanggilnya—REST controller, GraphQL resolver, atau background worker—tidak bisa memotong jalan melewati invariant domain.

### Strategic DDD: Ubiquitous Language, Bounded Context, dan Context Map

Sebelum menulis satu baris class pun, DDD memaksa tim menyepakati **strategic design**. Intinya ada tiga konsep yang saling terkait:

- **[Ubiquitous language](../../../05-lampiran/glosarium.md#ubiquitous-language):** kosakata bersama antara product owner, tim operasional salon/klinik, dan engineer yang dipakai konsisten di percakapan, dokumen spesifikasi, nama class, hingga nama method. Di AntreRapi, kita tidak menyebut "janji temu" di UI, "order" di API, dan "ticket" di database—semuanya disebut `Booking`. Aktivitas memindahkan jam disebut `reschedule`, bukan `updateTime`, karena `reschedule` membawa aturan `BR-13` yang spesifik.
- **[Bounded context](../../../05-lampiran/glosarium.md#bounded-context):** batas eksplisit di mana sebuah model dan istilahnya memiliki arti yang konsisten dan tunggal. Kata "Customer" atau "Tenant" tidak perlu memikul 40 kolom dari seluruh sistem dalam satu model raksasa. Di context **Booking**, yang penting dari tenant adalah `TenantId` dan kebijakan reschedule/cancel; di context **Subscription & Billing**, yang penting adalah plan, `Subscription`, invoice, dan dunning (`PAST_DUE` / `SUSPENDED`).
- **[Context map](../../../05-lampiran/glosarium.md#context-map):** peta hubungan antar-bounded context agar tim tahu kontrak integrasinya. Context downstream tidak boleh membaca tabel internal context upstream secara sembarangan; ia berkomunikasi lewat Open Host API, Published Language (domain event), atau [Anti-Corruption Layer (ACL)](../../../05-lampiran/glosarium.md#anti-corruption-layer) bila berhadapan dengan sistem eksternal seperti payment gateway.

```mermaid
flowchart LR
    SCH["Scheduling Context"] -->|"Open Host: availability API"| BKG["Booking Context"]
    BIL["Subscription and Billing Context"] -->|"Open Host: entitlement API"| BKG
    BKG -->|"Published Language: BookingRescheduled"| NOT["Notification Context"]
    BKG -->|"Published Language: BookingCancelled"| BPY["Booking Payment Context"]
    BPY -->|"Anti-Corruption Layer"| GW["Payment Gateway Eksternal"]
    BIL -->|"Anti-Corruption Layer"| GW
```

Pemisahan bounded context ini menjadi fondasi langsung untuk [Modul 37 · Modular monolith](../37-modular-monolith/README.md) dan ekstraksi service `billing-service` serta `notification-service` di Milestone M3. Karena `Booking` hanya mengenal `TenantId` (bukan seluruh objek `Subscription` atau `NotificationTemplate`), memindahkan `Billing` ke proses terpisah kelak tidak menghancurkan model inti `Booking`.

Secara praktis, pola relasi pada Context Map di atas menentukan bagaimana tim bekerja dan bagaimana kontrak API dijaga:

- **Shared Kernel (`Tenancy` ke semua context):** tipe identitas seperti `TenantId` dipakai bersama oleh seluruh context. Perubahan pada definisi `TenantId` harus disepakati lintas modul karena memengaruhi semua tabel dan RLS PostgreSQL (`BR-35`).
- **Open Host Service (`Scheduling` dan `Billing` ke `Booking`):** `Scheduling` menyediakan kontrak publik untuk mengecek ketersediaan slot, sedangkan `Billing` menyediakan kontrak entitlement ("apakah kuota booking bulan ini masih cukup?"). `Booking` tidak pernah melakukan query SQL langsung ke tabel `working_hours` atau `usage_counters`.
- **Published Language (`Booking` ke `Notification` dan `Analytics`):** `Booking` menerbitkan event terstruktur seperti `BookingRescheduled` dan `BookingCancelled` dengan skema payload yang stabil. `Notification` cukup mendengarkan event tersebut untuk menjadwalkan atau membatalkan pengingat WhatsApp (`BR-33`) tanpa `Booking` perlu tahu vendor WhatsApp apa yang dipakai.
- **Anti-Corruption Layer (`BookingPayment` dan `Billing` ke Payment Gateway):** payload eksternal gateway yang memakai string desimal (`"56000.00"`) atau status transaksi khas vendor diterjemahkan di lapisan adapter sebelum menyentuh `Money` (`bigint`) atau `SubscriptionAggregate`.

### Value Object immutable: Money, TimeRange, dan TenantId

Dalam DDD, **[Value Object](../../../05-lampiran/glosarium.md#value-object)** adalah objek yang didefinisikan sepenuhnya oleh nilai atributnya, tidak memiliki identitas unik sepanjang waktu, dan bersifat **immutable** (tidak dapat diubah setelah dibuat). Dua instance `Money.idr(50000n)` dianggap setara secara bisnis karena nilainya sama—berbeda dengan dua `Booking` yang tetap berbeda meski jam dan harganya kebetulan identik.

Mengapa Value Object harus memvalidasi dirinya sendiri di constructor atau static factory method? Karena dengan prinsip *make illegal states unrepresentable*, sekali sebuah instance `TimeRange` atau `Money` berhasil tercipta di memori, method bisnis di aggregate tidak perlu lagi mengulang pemeriksaan defensif seperti `if (amount < 0n)` atau `if (startsAt >= endsAt)` di puluhan tempat.

Di `kode/antrerapi-ddd/src/value-objects.ts`, terdapat tiga Value Object inti:

1. **`TenantId`:** membungkus string ID tenant agar tidak tertukar dengan string bebas lain. Factory `TenantId.of(raw)` memangkas spasi (`trim()`) dan menolak string kosong. Method `equals(other)` membandingkan nilai internalnya secara eksplisit.
2. **`Money`:** membungkus nominal rupiah utuh dalam tipe `bigint` sesuai `BR-30`. Di TypeScript, `number` hanya aman presisi bilangan bulatnya sampai `Number.MAX_SAFE_INTEGER` dan rentan galat pembulatan biner pada operasi pecahan. Dengan `bigint`, operasi penjumlahan (`add`) selalu menghasilkan instance `Money` baru tanpa mengubah instance asal, dan factory `Money.idr(amount)` menolak nilai negatif (`amount < 0n`).
3. **`TimeRange`:** membungkus pasangan `startsAt` dan `endsAt` bertipe `Date` (UTC). Factory `TimeRange.create(startsAt, endsAt)` menjamin `startsAt.getTime() < endsAt.getTime()`. Method `overlaps(other)` mengecek tumpang tindih menggunakan perbandingan interval setengah terbuka `[startsAt, endsAt)`: `this.startsAt.getTime() < other.endsAt.getTime() && other.startsAt.getTime() < this.endsAt.getTime()`. Dengan rumus ini, booking pukul `09:00–10:00` dan `10:00–11:00` tidak dianggap bentrok (`10:00 < 10:00` bernilai `false`), selaras dengan aturan `BR-10` di PostgreSQL `tstzrange`.

```typescript
// File: src/value-objects.ts
export class Money {
  private readonly amountIdr: bigint;

  private constructor(amountIdr: bigint) {
    this.amountIdr = amountIdr;
  }

  static idr(amount: bigint): Money {
    if (amount < 0n) {
      throw new Error('Nominal Money tidak boleh negatif');
    }
    return new Money(amount);
  }

  get value(): bigint {
    return this.amountIdr;
  }

  add(other: Money): Money {
    return new Money(this.amountIdr + other.amountIdr);
  }

  equals(other: Money): boolean {
    return this.amountIdr === other.amountIdr;
  }
}
```

Trade-off penggunaan Value Object berbasis class di TypeScript adalah sedikit overhead alokasi objek dan kebutuhan serialisasi manual saat menyimpan ke Prisma/PostgreSQL (mengambil `.value` atau `.toString()`) atau mengirim JSON ke client. Ada dua detail teknis TypeScript/JavaScript yang wajib diperhatikan saat memakai Value Object di production:

1. **Kesetaraan struktural (`equals`) vs kesetaraan referensi (`===`):** Di JavaScript, `Money.idr(50000n) === Money.idr(50000n)` selalu bernilai `false` karena keduanya adalah dua instance objek berbeda di heap. Karena itu, Value Object wajib menyediakan method `.equals(other)` untuk membandingkan nilai internalnya, dan developer harus membiasakan diri memanggil `.equals()` daripada operator `===`.
2. **Serialisasi `bigint` dan mutabilitas `Date`:** `JSON.stringify()` di Node.js melempar `TypeError: Do not know how to serialize a BigInt` jika Anda langsung mengembalikan objek berisi `bigint` dari controller. Selalu konversi `Money.value` ke string atau integer aman di lapisan DTO/presenter sebelum dikirim ke HTTP response. Selain itu, objek `Date` bawaan JavaScript bersifat mutable (`date.setHours(...)` mengubah instance di tempat). Di sistem production dengan lalu lintas tinggi, pastikan tidak ada kode luar yang memodifikasi referensi `Date` setelah diserahkan ke `TimeRange.create()`, atau salin nilainya dengan `new Date(startsAt.getTime())` di dalam constructor.

Meskipun ada biaya konversi di batas I/O tersebut, jaminan tipe dan validitas sejak konstruksi membuat seluruh logika inti bebas dari bug `NaN`, angka negatif, atau pertukaran parameter `tenantId` dengan `bookingId`.

### Entity, Aggregate Root, dan penegakan invariant

Berbeda dengan Value Object, **[Entity](../../../05-lampiran/glosarium.md#entity)** memiliki identitas tetap (`id`) yang membedakannya meski atributnya berubah. Ketika pelanggan memindahkan jadwal booking dari pukul `09:00` ke `14:00`, entitas `Booking` tersebut tetap booking yang sama dengan `id` yang sama.

**[Aggregate](../../../05-lampiran/glosarium.md#aggregate)** adalah klaster entity dan value object yang diperlakukan sebagai satu kesatuan batas konsistensi transaksional, dengan satu entity sebagai pintu masuk tunggal bernama **Aggregate Root**. Semua perubahan state dari luar *wajib* melewati method perilaku pada Aggregate Root agar [invariant](../../../05-lampiran/glosarium.md#invariant) bisnis tidak pernah dilanggar.

```mermaid
flowchart LR
    CMD["Controller / Use Case"] -->|"Panggil reschedule(nextSlot, now)"| AGG["BookingAggregate"]
    AGG -->|"1. Cek status == CONFIRMED"| S1{"Status CONFIRMED?"}
    S1 -->|"Tidak"| E1["ConflictException 409"]
    S1 -->|"Ya"| S2{"rescheduleCount < 2?"}
    S2 -->|"Tidak (BR-13)"| E2["ConflictException 409"]
    S2 -->|"Ya"| S3{"Selisih waktu >= 3 jam?"}
    S3 -->|"Tidak (BR-13)"| E3["ConflictException 409"]
    S3 -->|"Ya"| OK["Update slot, tambah hitungan, catat BookingRescheduled"]
```

Perhatikan bagaimana `BookingAggregate` di `src/aggregates.ts` menjaga tiga hal sekaligus:

- **Enkapsulasi ketat:** `slot`, `status`, `rescheduleCount`, dan `events` semuanya dideklarasikan `private`. Dari luar hanya tersedia getter baca (`currentStatus`, `currentRescheduleCount`, `currentSlot`) tanpa setter publik sama sekali.
- **Invariant `BR-13` pada `reschedule(nextSlot, now)`:** sebelum mengubah `slot`, method memeriksa tiga syarat berurutan: status harus `CONFIRMED`, `rescheduleCount` harus kurang dari `2`, dan selisih waktu antara `this.slot.startsAt` dengan `now` minimal `3` jam. Jika salah satu gagal, `ConflictException` dilempar dan state internal tetap utuh.
- **Invariant `BR-26` pada `SubscriptionAggregate`:** transisi status dunning dikontrol lewat `markPastDue()` dan `suspend()`. Langganan yang sudah `SUSPENDED` tidak boleh mundur ke `PAST_DUE`, dan `suspend()` menolak langganan yang belum berstatus `PAST_DUE`.

> [!NOTE]
> Di project lab `kode/antrerapi-ddd/`, `aggregates.ts` mengimpor `ConflictException` dari `@nestjs/common` agar error domain langsung diterjemahkan menjadi HTTP `409 Conflict` oleh `DddController` tanpa boilerplate mapper tambahan. Di sistem production yang menerapkan Clean/Hexagonal Architecture ketat (Modul 35), alternatif yang lebih murni adalah melempar `DomainConflictError` biasa (tanpa import `@nestjs/common`) di lapisan domain, lalu menerjemahkannya ke HTTP `409` / RFC 9457 Problem Details di Exception Filter pada lapisan HTTP adapter.

Desain aggregate juga menuntut **ukuran yang kecil**. Jangan pernah membuat `TenantAggregate` yang membungkus array `bookings: BookingAggregate[]` dan `subscriptions: SubscriptionAggregate[]`. Jika sebuah salon punya 10.000 booking, memuat `TenantAggregate` akan menyedot memori dan memicu lock contention di database setiap kali dua pelanggan memesan slot berbeda di waktu bersamaan. Sebagai gantinya, `BookingAggregate` cukup menyimpan `readonly tenantId: TenantId` sebagai referensi ID antar-aggregate.

Penting juga membedakan **validasi input (input validation)** dengan **penegakan invariant domain**:

- **Validasi input** berjalan di pintu masuk API (misalnya Zod pipe atau DTO validation) untuk memastikan tipe data dasar benar: `startsAt` berformat ISO 8601 yang valid, `id` tidak kosong, dan body JSON lengkap. Validasi ini bersifat *stateless*—tidak perlu membaca database.
- **Invariant domain** berjalan di dalam method Aggregate karena bergantung pada *state saat ini* dari entitas tersebut: apakah `rescheduleCount` sudah mencapai `2`, apakah status masih `CONFIRMED`, dan apakah selisih `slot.startsAt - now` masih `>= 3` jam (`BR-13`).

Di aplikasi production, siklus hidup satu perintah terhadap aggregate mengikuti empat langkah tetap di dalam Application Service / Use Case:

1. **Rehydrate:** memuat data mentah dari repository (Prisma) lalu merekonstruksi `BookingAggregate` lengkap dengan Value Object-nya (`TenantId`, `TimeRange`, `Money`).
2. **Execute:** memanggil satu method perilaku (`agg.reschedule(nextSlot, now)`), membiarkan aggregate memeriksa seluruh invariant dan mencatat domain event di memori.
3. **Persist:** menyimpan state baru ke database menggunakan optimistic locking (`WHERE id = $1 AND version = $2`) dan menyimpan hasil `agg.pullDomainEvents()` ke tabel outbox dalam satu transaksi.
4. **Respond:** memetakan hasil ke DTO response (mengonversi `bigint` atau `Date` ke format JSON yang aman).

### Rich Domain Model vs Anemic Domain Model dan Domain Event

Pola di mana entity/aggregate memiliki method perilaku kaya yang menjaga invariant disebut **Rich Domain Model**. Kebalikannya adalah **[Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model)**, yaitu ketika class domain hanya berisi field atau getter/setter pasif sementara seluruh aturan bisnis ditaruh di lapisan service prosedural.

Anemic Domain Model tampak rapi untuk CRUD sederhana (misalnya master kategori atau FAQ statis), tetapi berbahaya untuk domain beraturan kompleks seperti `Booking` dan `Subscription`. Begitu logika tersebar di banyak service, siapa pun bisa menulis `booking.rescheduleCount = 0` atau `sub.status = 'ACTIVE'` tanpa menjalankan validasi yang semestinya.

Selain menjaga state internal, Rich Domain Model mencatat **[domain event](../../../05-lampiran/glosarium.md#domain-event)**—fakta penting yang telah terjadi di domain dalam bentuk kata kerja lampau, seperti `BookingRescheduled` dan `BookingCancelled`. Di `BookingAggregate`, setiap transisi yang berhasil mendorong objek `DomainEventRecord` ke array internal `events`, lalu caller memanggil `pullDomainEvents()` untuk mengambil sekaligus mengosongkan antrean event tersebut (`this.events.splice(0, this.events.length)`).

Penting memahami batas antara **simulasi in-memory** di modul ini dan **implementasi production**:

- Di `kode/antrerapi-ddd/`, `DddController` menyimpan aggregate di `Map` in-memory dan langsung mengembalikan nama event pada respons HTTP setelah `agg.pullDomainEvents()`.
- Di production, event hasil `pullDomainEvents()` **tidak** boleh langsung dikirim ke Redis/NATS sebelum transaksi database selesai di-commit. Jika event dikirim lebih dulu lalu `UPDATE` ke PostgreSQL gagal (misalnya terkena constraint `23P01` atau deadlock), pelanggan akan menerima WhatsApp "Jadwal berhasil dipindahkan" padahal database tetap menyimpan jadwal lama—kondisi ini dikenal sebagai *dual-write problem*. Solusinya, aggregate disimpan ke PostgreSQL bersama catatan event ke tabel outbox dalam satu transaksi ([Unit of Work](../../../05-lampiran/glosarium.md#unit-of-work) + [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern)), baru kemudian worker relay mengirimnya ke message broker secara asinkron.

Dengan pemisahan ini, `BookingAggregate` tetap fokus pada satu tanggung jawab: memutuskan apakah aksi bisnis sah dan fakta apa yang terjadi (`BookingCancelled`), sementara efek samping seperti menghitung refund di `BookingPayment` atau membatalkan job BullMQ di `Notification` bereaksi secara terpisah terhadap event tersebut.

## Praktik

Pada bagian ini kita menelusuri proyek `antrerapi-ddd` di folder `kode/` yang dibangun dengan NestJS 12 (`12.6.3`), TypeScript `7.0.2`, Zod `4.6.7`, dan Vitest `5.1.2` di atas Node.js 26 LTS.

### Langkah 1 · Memeriksa struktur dan konfigurasi proyek

Struktur folder `kode/` dan proyek `antrerapi-ddd` adalah sebagai berikut:

```text
kode/
├── README.md
├── uji.ps1
└── antrerapi-ddd/
    ├── package.json
    ├── pnpm-lock.yaml
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── value-objects.ts
    │   ├── aggregates.ts
    │   ├── ddd.controller.ts
    │   └── app.module.ts
    └── test/
        └── ddd.spec.ts
```

Konfigurasi TypeScript di `kode/antrerapi-ddd/tsconfig.json` mengaktifkan `"strict": true` dan `"noImplicitOverride": true`, sedangkan seluruh dependency di `kode/antrerapi-ddd/package.json` di-pin secara eksplisit tanpa wildcard:

```json
{
  "name": "antrerapi-ddd",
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

### Langkah 2 · Membangun Value Object di `src/value-objects.ts`

File `src/value-objects.ts` mendefinisikan tiga Value Object dasar: `TenantId`, `Money`, dan `TimeRange`. Masing-masing memakai `private constructor` agar pembuatannya wajib melewati static factory method (`of`, `idr`, `create`) yang menjamin invariant nilai sejak awal.

```typescript
// File: src/value-objects.ts
export class TenantId {
  private readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static of(raw: string): TenantId {
    if (!raw || raw.trim().length === 0) {
      throw new Error('TenantId tidak boleh kosong');
    }
    return new TenantId(raw.trim());
  }

  toString(): string {
    return this.value;
  }

  equals(other: TenantId): boolean {
    return this.value === other.value;
  }
}

export class Money {
  private readonly amountIdr: bigint;

  private constructor(amountIdr: bigint) {
    this.amountIdr = amountIdr;
  }

  static idr(amount: bigint): Money {
    if (amount < 0n) {
      throw new Error('Nominal Money tidak boleh negatif');
    }
    return new Money(amount);
  }

  get value(): bigint {
    return this.amountIdr;
  }

  add(other: Money): Money {
    return new Money(this.amountIdr + other.amountIdr);
  }

  equals(other: Money): boolean {
    return this.amountIdr === other.amountIdr;
  }
}

export class TimeRange {
  readonly startsAt: Date;
  readonly endsAt: Date;

  private constructor(startsAt: Date, endsAt: Date) {
    this.startsAt = startsAt;
    this.endsAt = endsAt;
  }

  static create(startsAt: Date, endsAt: Date): TimeRange {
    if (startsAt.getTime() >= endsAt.getTime()) {
      throw new Error('TimeRange mewajibkan startsAt < endsAt');
    }
    return new TimeRange(startsAt, endsAt);
  }

  overlaps(other: TimeRange): boolean {
    return this.startsAt.getTime() < other.endsAt.getTime() && other.startsAt.getTime() < this.endsAt.getTime();
  }
}
```

Perhatikan bahwa `TimeRange.overlaps()` tidak hanya dipakai di memori saat pengujian, tetapi mencerminkan semantik interval `[startsAt, endsAt)` yang sama dengan constraint database `BR-10`.

### Langkah 3 · Merancang Aggregate dan Domain Event di `src/aggregates.ts`

File `src/aggregates.ts` mengimplementasikan `BookingAggregate` dan `SubscriptionAggregate`. Setiap perubahan status atau slot dienkapsulasi dalam method perilaku dengan parameter `now: Date` yang disuntikkan dari luar sehingga aturan berbasis waktu mudah diuji secara deterministik.

```typescript
// File: src/aggregates.ts
import { ConflictException } from '@nestjs/common';
import { Money, TenantId, TimeRange } from './value-objects.js';

export interface DomainEventRecord {
  name: string;
  aggregateId: string;
  occurredAt: Date;
}

export class BookingAggregate {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly dpAmount: Money;
  private slot: TimeRange;
  private status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED';
  private rescheduleCount = 0;
  private readonly events: DomainEventRecord[] = [];

  constructor(id: string, tenantId: TenantId, slot: TimeRange, dpAmount: Money) {
    this.id = id;
    this.tenantId = tenantId;
    this.slot = slot;
    this.dpAmount = dpAmount;
  }

  get currentStatus(): 'CONFIRMED' | 'CANCELLED' {
    return this.status;
  }

  get currentRescheduleCount(): number {
    return this.rescheduleCount;
  }

  get currentSlot(): TimeRange {
    return this.slot;
  }

  reschedule(nextSlot: TimeRange, now: Date): void {
    if (this.status !== 'CONFIRMED') {
      throw new ConflictException('Booking yang sudah dibatalkan tidak dapat di-reschedule');
    }
    if (this.rescheduleCount >= 2) {
      throw new ConflictException('BR-13: Batas reschedule maksimal 2 kali telah tercapai');
    }
    const diffHours = (this.slot.startsAt.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (diffHours < 3) {
      throw new ConflictException('BR-13: Reschedule minimal 3 jam sebelum jadwal mulai');
    }
    this.slot = nextSlot;
    this.rescheduleCount += 1;
    this.events.push({ name: 'BookingRescheduled', aggregateId: this.id, occurredAt: now });
  }

  cancel(now: Date, minCancelHours: number): void {
    if (this.status === 'CANCELLED') {
      throw new ConflictException('Booking sudah berstatus CANCELLED');
    }
    const diffHours = (this.slot.startsAt.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (diffHours < minCancelHours) {
      throw new ConflictException('Melewati batas waktu pembatalan');
    }
    this.status = 'CANCELLED';
    this.events.push({ name: 'BookingCancelled', aggregateId: this.id, occurredAt: now });
  }

  pullDomainEvents(): DomainEventRecord[] {
    return this.events.splice(0, this.events.length);
  }
}

export class SubscriptionAggregate {
  readonly id: string;
  private status: 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' = 'ACTIVE';

  constructor(id: string) {
    this.id = id;
  }

  get currentStatus(): 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' {
    return this.status;
  }

  markPastDue(): void {
    if (this.status === 'SUSPENDED') {
      throw new ConflictException('Subscription suspended tidak bisa kembali ke PAST_DUE');
    }
    this.status = 'PAST_DUE';
  }

  suspend(): void {
    if (this.status !== 'PAST_DUE') {
      throw new ConflictException('BR-26: Hanya subscription PAST_DUE yang dapat di-suspend');
    }
    this.status = 'SUSPENDED';
  }
}
```

Perhatikan `pullDomainEvents()` memakai `splice(0, this.events.length)` agar event yang sudah ditarik tidak diproses dua kali bila caller memanggil method tersebut lagi pada instance yang sama.

### Langkah 4 · Menghubungkan ke controller dan module NestJS

Controller `DddController` dan `AppModule` berperan sebagai lapisan inbound adapter untuk mensimulasikan pemanggilan aggregate melalui HTTP endpoint. Dalam lab offline ini, state aggregate disimpan di `Map` in-memory dengan data seed `bk-1` dan `sub-1`.

```typescript
// File: src/ddd.controller.ts
import { Body, Controller, Param, Post } from '@nestjs/common';
import { BookingAggregate, SubscriptionAggregate } from './aggregates.js';
import { Money, TenantId, TimeRange } from './value-objects.js';

@Controller('v1/ddd')
export class DddController {
  private readonly bookings = new Map<string, BookingAggregate>();
  private readonly subs = new Map<string, SubscriptionAggregate>();

  constructor() {
    this.bookings.set(
      'bk-1',
      new BookingAggregate(
        'bk-1',
        TenantId.of('ten-a'),
        TimeRange.create(new Date('2026-12-20T09:00:00Z'), new Date('2026-12-20T10:00:00Z')),
        Money.idr(50000n),
      ),
    );
    this.subs.set('sub-1', new SubscriptionAggregate('sub-1'));
  }

  @Post('bookings/:id/reschedule')
  reschedule(@Param('id') id: string, @Body() body: { startsAt: string; endsAt: string; now: string }) {
    const agg = this.bookings.get(id)!;
    agg.reschedule(TimeRange.create(new Date(body.startsAt), new Date(body.endsAt)), new Date(body.now));
    return {
      id: agg.id,
      rescheduleCount: agg.currentRescheduleCount,
      events: agg.pullDomainEvents().map((e) => e.name),
    };
  }

  @Post('subscriptions/:id/past-due')
  markPastDue(@Param('id') id: string) {
    const sub = this.subs.get(id)!;
    sub.markPastDue();
    return { id: sub.id, status: sub.currentStatus };
  }
}
```

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { DddController } from './ddd.controller.js';

@Module({
  controllers: [DddController],
})
export class AppModule {}
```

Pada controller di atas, perhatikan bahwa `DddController` tidak mengecek `if (rescheduleCount >= 2)` sama sekali. Controller cukup membangun Value Object `TimeRange` dan meneruskannya ke `agg.reschedule(...)`. Di production, lookup `this.bookings.get(id)!` tentu diganti repository port (`BookingRepositoryPort`) yang melempar `NotFoundException` jika ID tidak ditemukan, serta membungkus load-mutate-save-outbox dalam transaksi database.

### Langkah 5 · Menulis test perilaku aggregate dan HTTP endpoint

Suite test di `test/ddd.spec.ts` menguji dua lapis sekaligus: test integrasi HTTP melalui `Test.createTestingModule` + `supertest` untuk memverifikasi `409 Conflict` saat reschedule ke-3 (`BR-13`), serta unit test langsung terhadap Value Object, `BookingAggregate.cancel()`, dan `SubscriptionAggregate`.

```typescript
// File: test/ddd.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { BookingAggregate, SubscriptionAggregate } from '../src/aggregates.js';
import { Money, TenantId, TimeRange } from '../src/value-objects.js';

describe('Modul 36 · DDD Value Objects & Aggregates', () => {
  it('menegakkan invariant reschedule maksimal 2x dan window 3 jam (BR-13)', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const now = '2026-12-19T12:00:00Z';
    await request(app.getHttpServer())
      .post('/v1/ddd/bookings/bk-1/reschedule')
      .send({ startsAt: '2026-12-21T09:00:00Z', endsAt: '2026-12-21T10:00:00Z', now })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/ddd/bookings/bk-1/reschedule')
      .send({ startsAt: '2026-12-22T09:00:00Z', endsAt: '2026-12-22T10:00:00Z', now })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/ddd/bookings/bk-1/reschedule')
      .send({ startsAt: '2026-12-23T09:00:00Z', endsAt: '2026-12-23T10:00:00Z', now })
      .expect(409);

    await request(app.getHttpServer())
      .post('/v1/ddd/subscriptions/sub-1/past-due')
      .expect(201)
      .expect((res) => expect(res.body.status).toBe('PAST_DUE'));

    await app.close();
  }, 15_000);

  it('memvalidasi Value Objects dan SubscriptionAggregate', () => {
    expect(() => Money.idr(-1n)).toThrow();
    expect(Money.idr(50000n).add(Money.idr(25000n)).value).toBe(75000n);

    const r1 = TimeRange.create(new Date('2026-12-20T09:00:00Z'), new Date('2026-12-20T10:00:00Z'));
    const r2 = TimeRange.create(new Date('2026-12-20T09:30:00Z'), new Date('2026-12-20T10:30:00Z'));
    expect(r1.overlaps(r2)).toBe(true);

    const bk = new BookingAggregate('bk-2', TenantId.of('ten-a'), r1, Money.idr(50000n));
    bk.cancel(new Date('2026-12-19T09:00:00Z'), 2);
    expect(bk.currentStatus).toBe('CANCELLED');
    expect(bk.pullDomainEvents()[0].name).toBe('BookingCancelled');

    const sub = new SubscriptionAggregate('sub-x');
    sub.markPastDue();
    sub.suspend();
    expect(sub.currentStatus).toBe('SUSPENDED');
  });
});
```

### Menjalankan dan menguji

Dari folder `03-nestjs/bagian-4-arsitektur/36-domain-driven-design/`, jalankan skrip verifikasi otomatis atau jalankan perintah `pnpm` satu per satu di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau secara manual di dalam folder proyek:

```powershell
cd .\kode\antrerapi-ddd
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Hasil yang diharapkan:

```text
> antrerapi-ddd@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-ddd@0.1.0 typecheck
> tsc --noEmit

> antrerapi-ddd@0.1.0 test
> vitest run

 ✓ test/ddd.spec.ts (2 tests) 1103ms
   ✓ Modul 36 · DDD Value Objects & Aggregates (2)
     ✓ menegakkan invariant reschedule maksimal 2x dan window 3 jam (BR-13) 1098ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
LULUS antrerapi-ddd
```

## Konvensi & best practice production

Tim backend profesional menerapkan beberapa konvensi berikut agar kode DDD tetap bersih, mudah diuji, dan aman saat berjalan di bawah beban concurrency production:

1. **Gunakan factory method ekspresif dan `private constructor`:** Tulis `Money.idr(56000n)`, `TimeRange.create(start, end)`, dan `TenantId.of(raw)` daripada `new Money(...)` bebas. Selain memperjelas satuan (`idr`), pola ini memastikan tidak ada jalur konstruksi yang melewati validasi.
2. **Referensikan aggregate lain lewat ID, bukan objek utuh:** `BookingAggregate` hanya menyimpan `tenantId: TenantId`, bukan objek `TenantAggregate`. Ini menjaga batas transaksi tetap sempit dan mencegah deadlock saat dua pelanggan mengubah booking berbeda di tenant yang sama.
3. **Suntikkan waktu (`now: Date` atau `Clock`) ke method aggregate:** Jangan pernah memanggil `new Date()` secara langsung di dalam `reschedule()` atau `cancel()`. Parameter `now: Date` membuat test batas 3 jam (`BR-13`) atau dunning H+7 (`BR-26`) deterministik tanpa memalsukan jam sistem global.
4. **Pisahkan komentar bisnis dan bahasa kode:** Sesuai konvensi repositori, identifier kode memakai bahasa Inggris (`BookingAggregate`, `rescheduleCount`), sedangkan komentar penjelas boleh berbahasa Indonesia (di banyak tim multinasional, komentar dan pesan error domain ditulis dalam bahasa Inggris agar seragam).
5. **Lindungi invariant lintas-aggregate di database bila diperlukan:** Aggregate menjaga aturan di dalam satu baris/klaster dokumen (mis. batas 2x reschedule pada satu booking), tetapi aturan keunikan global atau anti double-booking antar-booking untuk staf yang sama (`BR-10`) tetap harus ditegakkan oleh PostgreSQL exclusion constraint (`tstzrange`) karena dua request konkuren bisa memuat dua instance aggregate berbeda secara bersamaan.
6. **Pisahkan persistence mapper dari class Aggregate:** Di proyek nyata dengan Prisma, jangan menempelkan tipe `@prisma/client` atau decorator ORM ke dalam `BookingAggregate`. Buat mapper di lapisan infrastruktur (`BookingMapper.toDomain(row)` dan `BookingMapper.toPersistence(agg)`) agar domain tetap murni dan bisa dites dalam milidetik tanpa koneksi database.

> [!IMPORTANT]
> **Di production:** Simpan perubahan state aggregate bersama hasil `pullDomainEvents()` ke tabel database dan tabel outbox dalam **satu transaksi database** (Unit of Work), lengkapi dengan optimistic locking (`version` column) untuk mencegah lost update. Jangan pernah menganggap `Map` in-memory di lab atau pemanggilan broker sebelum commit aman untuk sistem nyata.

## Kesalahan umum (anti-pattern)

### 1. Mengekspos setter publik dan membiarkan Anemic Domain Model

```typescript
// Ilustrasi anti-pattern (jangan dipakai)
export class AnemicBooking {
  public status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED';
  public rescheduleCount = 0;
  public startsAt!: Date;
}

// Di suatu controller/worker:
booking.startsAt = nextStart;
booking.rescheduleCount += 1; // lupa cek batas 2x & window 3 jam (BR-13)!
```

Akibatnya: Aturan `BR-13` mudah terlewati oleh developer baru atau endpoint baru. Ketika data rusak masuk ke database, tidak ada jejak apakah perubahan terjadi lewat alur reschedule yang sah atau mutasi langsung, dan domain event `BookingRescheduled` tidak tercatat.

```typescript
// File: src/aggregates.ts (benar)
  reschedule(nextSlot: TimeRange, now: Date): void {
    if (this.status !== 'CONFIRMED') {
      throw new ConflictException('Booking yang sudah dibatalkan tidak dapat di-reschedule');
    }
    if (this.rescheduleCount >= 2) {
      throw new ConflictException('BR-13: Batas reschedule maksimal 2 kali telah tercapai');
    }
    const diffHours = (this.slot.startsAt.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (diffHours < 3) {
      throw new ConflictException('BR-13: Reschedule minimal 3 jam sebelum jadwal mulai');
    }
    this.slot = nextSlot;
    this.rescheduleCount += 1;
    this.events.push({ name: 'BookingRescheduled', aggregateId: this.id, occurredAt: now });
  }
```

> [!WARNING]
> **Jebakan:** Mengekspos mutator bebas seperti `setStatus('CONFIRMED')` atau `updateFields(partial)` pada aggregate membuat siapa pun di tim dapat melompati pengecekan kebijakan pembatalan (`BR-14`), batas reschedule (`BR-13`), atau urutan dunning (`BR-26`).

### 2. Memasukkan seluruh entitas anak ke satu Aggregate raksasa

```typescript
// Ilustrasi anti-pattern (jangan dipakai)
export class GodTenantAggregate {
  readonly id: string;
  private readonly bookings: BookingAggregate[] = [];
  private readonly invoices: unknown[] = [];

  rescheduleBooking(bookingId: string, nextSlot: TimeRange, now: Date): void {
    const target = this.bookings.find((b) => b.id === bookingId);
    target?.reschedule(nextSlot, now);
  }
}
```

Akibatnya: Setiap kali satu pelanggan memindahkan jadwal booking, aplikasi harus memuat ribuan booking dan invoice milik tenant tersebut ke memori, lalu mengunci seluruh klaster `Tenant` di transaksi database. Tingkat konflik optimistic locking melonjak tajam di jam sibuk.

```typescript
// File: src/aggregates.ts (benar)
export class BookingAggregate {
  readonly id: string;
  readonly tenantId: TenantId; // Referensi ID, bukan objek Tenant utuh
  readonly dpAmount: Money;
  // ...
}
```

### 3. Memakai tipe `number` float untuk uang dan kalkulasi prorata

```typescript
// Ilustrasi anti-pattern (jangan dipakai)
const upgradeDiff = 399000 * (12 / 30) - 149000 * (12 / 30);
const dp = 185000 * 0.3; // rawan galat presisi IEEE 754 saat operasi bertingkat
```

Akibatnya: Operasi pecahan dengan `number` rentan menghasilkan selisih 1 rupiah atau angka desimal panjang (mis. `55500.00000000001`), yang melanggar pembulatan deterministik `BR-27` (prorata half-up) dan `BR-30` (rupiah utuh).

```typescript
// File: src/value-objects.ts (benar)
export class Money {
  private readonly amountIdr: bigint;

  static idr(amount: bigint): Money {
    if (amount < 0n) {
      throw new Error('Nominal Money tidak boleh negatif');
    }
    return new Money(amount);
  }
  // ...
}
```

### 4. Mengambil waktu sistem langsung (`new Date()`) di dalam method Aggregate

```typescript
// Ilustrasi anti-pattern (jangan dipakai)
rescheduleNow(nextSlot: TimeRange): void {
  const now = new Date(); // Bergantung pada jam sistem yang tidak terkendali!
  const diffHours = (this.slot.startsAt.getTime() - now.getTime()) / (1000 * 60 * 60);
  if (diffHours < 3) {
    throw new ConflictException('Terlambat');
  }
}
```

Akibatnya: Unit test menjadi rapuh (flaky) karena bergantung pada kapan test dijalankan, atau memaksa test melakukan monkey-patch global terhadap `Date.now()` yang bisa mengganggu library lain di suite yang sama. Dengan menerima `now: Date` sebagai argumen eksplisit seperti di `BookingAggregate.reschedule(nextSlot, now)`, domain tetap murni dan mudah diuji di semua zona waktu (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`).

### 5. Mengirim domain event ke message broker sebelum transaksi database di-commit

```typescript
// Ilustrasi anti-pattern (jangan dipakai)
async function rescheduleHandler(agg: BookingAggregate, nextSlot: TimeRange, now: Date) {
  agg.reschedule(nextSlot, now);
  const events = agg.pullDomainEvents();
  await natsClient.publish('booking.rescheduled', events); // Dikirim duluan!
  await bookingRepo.save(agg); // Jika ini gagal atau rollback, event sudah terlanjur terkirim
}
```

Akibatnya: Jika `bookingRepo.save(agg)` gagal karena konflik versi (optimistic locking) atau pelanggaran constraint `BR-10`, perubahan jadwal batal di database tetapi `notification-service` sudah terlanjur mengirim pesan WhatsApp ke pelanggan.

```typescript
// Pseudo-code pola production (Unit of Work + Outbox)
async function rescheduleHandler(agg: BookingAggregate, nextSlot: TimeRange, now: Date) {
  agg.reschedule(nextSlot, now);
  const events = agg.pullDomainEvents();
  await db.$transaction(async (tx) => {
    await bookingRepo.save(tx, agg);
    await outboxRepo.insertMany(tx, events); // Atomik: sukses bersama atau gagal bersama
  });
}
```

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, DDD tidak diterapkan secara seragam ke seluruh modul secara membabi buta. Tim menerapkan **tactical DDD penuh** (Value Object + Aggregate Root + Domain Event) hanya pada sub-domain inti yang punya aturan perubahan state ketat:

- **Booking Context (`BookingAggregate`):** memiliki aturan siklus hidup (`PENDING_PAYMENT`, `CONFIRMED`, `CANCELLED`, `NO_SHOW`, `COMPLETED`), batas reschedule 2x dan minimal 3 jam (`BR-13`), serta perhitungan jendela refund DP (`BR-14`). Karena perubahan booking bisa datang dari widget pelanggan, dashboard admin GraphQL, webhook pembayaran DP terlambat (`BR-19`), maupun job auto-complete harian (`BR-16`), menaruh aturan di `BookingAggregate` menjamin konsistensi di semua kanal.
- **Subscription & Billing Context (`SubscriptionAggregate`):** memiliki mesin status dunning `ACTIVE -> PAST_DUE -> SUSPENDED` (`BR-26`), kalkulasi prorata `bigint` (`BR-27`), dan pembuatan order ID unik per percobaan bayar (`BR-29`).

Sebaliknya, untuk sub-domain pendukung yang sifatnya master data atau pembacaan sederhana—seperti daftar layanan (`Catalog`), hari libur nasional, atau read model analitik—pendekatan Vertical Slice sederhana tanpa ceremony Aggregate Root jauh lebih hemat waktu. Di startup SaaS, kekuatan DDD terletak pada kemampuannya memusatkan kompleksitas di tempat yang paling mahal risikonya, bukan membungkus setiap tabel CRUD dengan boiler-plate yang tidak perlu.

## Latihan

Empat latihan berikut memakai test runner bawaan Node.js (`node --test`) dan solusinya tersedia di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`:

1. **[Dasar]** Implementasikan [`solusi/latihan-1/money-vo.test.ts`](solusi/latihan-1/money-vo.test.ts) ([README](solusi/latihan-1/README.md)) untuk menguji Value Object `Money` immutable berbasis `bigint` (`BR-30`), operasi `add()`, dan penolakan nilai negatif.
   - *Kriteria selesai:* Menjalankan `node --test .\solusi\latihan-1\money-vo.test.ts` lulus (`pass 1`, `fail 0`).
2. **[Dasar]** Implementasikan [`solusi/latihan-2/time-range-vo.test.ts`](solusi/latihan-2/time-range-vo.test.ts) ([README](solusi/latihan-2/README.md)) untuk memvalidasi syarat `startsAt < endsAt` pada `TimeRange` dan mendeteksi tumpang tindih (`overlaps`) dua slot booking.
   - *Kriteria selesai:* Menjalankan `node --test .\solusi\latihan-2\time-range-vo.test.ts` lulus dan menolak rentang terbalik.
3. **[Menengah]** Implementasikan [`solusi/latihan-3/booking-aggregate.test.ts`](solusi/latihan-3/booking-aggregate.test.ts) ([README](solusi/latihan-3/README.md)) yang memverifikasi `BookingAggregate.reschedule()` berhasil pada percobaan ke-1 dan ke-2 lalu melempar error pada percobaan ke-3 (`BR-13`).
   - *Kriteria selesai:* Menjalankan `node --test .\solusi\latihan-3\booking-aggregate.test.ts` lulus dan memblokir reschedule ke-3.
4. **[Tantangan]** Implementasikan [`solusi/latihan-4/subscription-aggregate.test.ts`](solusi/latihan-4/subscription-aggregate.test.ts) ([README](solusi/latihan-4/README.md)) untuk menjaga transisi dunning `ACTIVE -> PAST_DUE -> SUSPENDED` pada `SubscriptionAggregate` (`BR-26`), termasuk penolakan `suspend()` langsung dari `ACTIVE`.
   - *Kriteria selesai:* Menjalankan `node --test .\solusi\latihan-4\subscription-aggregate.test.ts` lulus serta memverifikasi urutan transisi yang sah.

## Ringkasan

- **Strategic DDD** memisahkan domain besar menjadi [bounded context](../../../05-lampiran/glosarium.md#bounded-context) dengan [ubiquitous language](../../../05-lampiran/glosarium.md#ubiquitous-language) dan kontrak [context map](../../../05-lampiran/glosarium.md#context-map) yang jelas.
- **[Value Object](../../../05-lampiran/glosarium.md#value-object)** (`Money`, `TimeRange`, `TenantId`) bersifat immutable, tidak punya identitas, dan memvalidasi dirinya sendiri saat konstruksi.
- **[Aggregate](../../../05-lampiran/glosarium.md#aggregate)** (`BookingAggregate`, `SubscriptionAggregate`) melindungi [invariant](../../../05-lampiran/glosarium.md#invariant) bisnis melalui method perilaku eksplisit tanpa mengekspos setter status publik.
- **Ukuran aggregate harus kecil:** simpan referensi ke aggregate lain berupa ID (`TenantId`), bukan memuat seluruh grafik objek anak.
- **[Domain event](../../../05-lampiran/glosarium.md#domain-event)** dicatat di dalam aggregate dan ditarik via `pullDomainEvents()` untuk disimpan ke outbox dalam transaksi database yang sama di production.
- **Fokuskan DDD taktis** pada sub-domain beraturan kompleks (`Booking`, `Billing`), bukan pada modul CRUD sederhana.

## Referensi resmi

- [Martin Fowler: Domain-Driven Design & Evans Classification](https://martinfowler.com/bliki/DomainDrivenDesign.html)
- [Microsoft Learn: Designing a DDD-oriented microservice (Tactical DDD, Aggregates, Domain Events)](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/ddd-oriented-microservice)
- [NestJS Documentation: Modules & Architecture Overview](https://docs.nestjs.com/modules)
- [TypeScript Handbook: Classes, Visibility & Immutability](https://www.typescriptlang.org/docs/handbook/2/classes.html)
- [Vitest Documentation: Guide](https://vitest.dev/guide/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md):

- [ ] Value Object `Money` (`bigint`, `BR-30`), `TimeRange`, dan `TenantId` memvalidasi input saat konstruksi tanpa setter mutasi.
- [ ] `BookingAggregate` (`reschedule()`, `cancel()`) menjaga invariant `BR-13` (maksimal 2x reschedule dan minimal 3 jam sebelum mulai) serta merekam domain event via `pullDomainEvents()`.
- [ ] `SubscriptionAggregate` (`markPastDue()`, `suspend()`) menjaga urutan transisi dunning `BR-26` tanpa setter status publik dari service lain.

---

← [35 · Arsitektur aplikasi](../35-arsitektur-aplikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [37 · Modular monolith](../37-modular-monolith/README.md) →
