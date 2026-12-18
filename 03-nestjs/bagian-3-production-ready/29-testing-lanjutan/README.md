# Modul 29 · Testing lanjutan

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 15 · Unit testing & TDD dasar](../../bagian-1-bahasa-typescript/15-unit-testing-dan-tdd-dasar/README.md), [Modul 25 · Data access: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Di modul 15, Anda sudah menulis unit test dasar untuk fungsi murni dan service sederhana. Begitu **AntreRapi (PT Antre Rapi Nusantara)** masuk ke tahap production—dengan banyak tenant aktif (`salon-melati`, `barber-jaya`), aturan bisnis berbasis waktu (batas pembatalan 2 jam sebelum jadwal), serta integrasi webhook payment gateway—unit test yang hanya mem-mock return value repository tidak lagi cukup untuk menjaga reliabilitas sistem. Bug paling mahal di SaaS multi-tenant justru muncul di perbatasan antar-komponen: waktu server yang meleset di batas jam, header tenant yang bocor lintas request, query database yang mengabaikan kebijakan [Row-Level Security](../../../05-lampiran/glosarium.md#row-level-security) (RLS), atau perubahan kecil pada format payload webhook pihak ketiga.

Modul ini membawa strategi pengujian NestJS 12 Anda ke level production-ready. Anda akan membedah bagaimana `Test.createTestingModule(...).overrideProvider(...)` memutus ketergantungan pada jam sistem (`Date`) dan adaptor eksternal tanpa mengotori kode domain, menyusun Test Data Builder agar fixture E2E HTTP dengan Supertest tetap ringkas dan terisolasi saat test berjalan paralel, merancang matriks test isolasi multi-tenant yang membuktikan respons `404 Not Found` ([Problem Details](../../../05-lampiran/glosarium.md#problem-details)) untuk setiap ID lintas tenant, memverifikasi kontrak signature SHA-512 webhook ala Midtrans lewat [contract test](../../../05-lampiran/glosarium.md#contract-test), serta membedakan kapan cukup memakai in-memory store cepat dan kapan wajib memakai [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) (PostgreSQL & Redis) serta [mutation testing](../../../05-lampiran/glosarium.md#mutation-testing).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengonfigurasi `Test.createTestingModule(...).overrideProvider(...)` dengan token [dependency injection](../../../05-lampiran/glosarium.md#dependency-injection) (`CLOCK`) untuk menguji aturan bisnis berbasis waktu secara deterministik tanpa `setTimeout` atau manipulasi jam global.
2. Membangun Test Data Builder (`BookingBuilder`) dan suite E2E HTTP dengan Vitest serta Supertest yang terisolasi antar-skenario saat dieksekusi paralel.
3. Membedakan cakupan offline in-memory fake/stub (`BookingStore`) dengan suite integrasi berbasis [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) (PostgreSQL dan Redis) untuk memverifikasi fitur spesifik engine seperti RLS dan exclusion constraint.
4. Merancang dan menjalankan matriks test isolasi [multi-tenancy](../../../05-lampiran/glosarium.md#multi-tenancy) yang memastikan setiap endpoint bertenant mengembalikan `404 Not Found` saat mengakses resource milik tenant lain.
5. Mengimplementasikan [contract test](../../../05-lampiran/glosarium.md#contract-test) signature SHA-512 untuk webhook payment gateway sehingga perubahan format field seperti `gross_amount` langsung terdeteksi sebelum deploy.
6. Mengevaluasi kualitas assertion pada modul kritis (Booking dan Billing) menggunakan konsep [mutation testing](../../../05-lampiran/glosarium.md#mutation-testing).

## Konsep

### Masalah yang diselesaikan

Pada backend SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)**, ada empat kelas kegagalan yang sering lolos dari unit test konvensional dan baru meledak di production:

1. **Aturan waktu yang non-deterministik (flaky test):** Kebijakan pembatalan booking di AntreRapi menetapkan batas minimal 2 jam sebelum jadwal (`startsAtIso`). Jika service memanggil `new Date()` atau `Date.now()` secara langsung, hasil test bergantung pada jam saat test dijalankan. Akibatnya, test yang lulus pukul 10.00 WIB bisa gagal di pipeline CI yang berjalan pada zona waktu UTC atau saat melewati pergantian hari.
2. **Fixture yang rapuh dan saling mencemari:** Saat menguji endpoint HTTP dengan Supertest, tim sering menyalin objek JSON booking panjang di setiap blok `it(...)` atau berbagi satu record seed global. Ketika satu test mengubah status booking menjadi `CANCELLED`, test berikutnya yang membaca record yang sama gagal secara acak saat Vitest menjalankan suite secara paralel.
3. **Celah kebocoran lintas tenant ([IDOR](../../../05-lampiran/glosarium.md#idor)):** Menguji hanya skenario sukses (*happy path*) untuk `salon-melati` tidak membuktikan bahwa `barber-jaya` gagal mengakses `bkg-melati-99`. Tanpa pengujian sistematis lintas tenant di seluruh endpoint, satu query yang lupa menyaring `tenantSlug` atau satu transaksi yang lupa menyetel konteks RLS PostgreSQL langsung membuka kebocoran data pelanggan antar-usaha.
4. **Perbedaan kontrak integrasi dan perilaku engine database:** Simulator atau mock di memori tidak pernah memvalidasi apakah PostgreSQL benar-benar menolak bentrok slot lewat `EXCLUDE USING gist`, maupun apakah parser webhook Anda mengharapkan `gross_amount` bertipe string `"56000.00"` (sesuai kontrak Midtrans) alih-alih `"56000"` atau angka `56000`.

Untuk memisahkan kecepatan umpan balik di laptop developer dari keakuratan verifikasi infrastruktur nyata, kita membagi strategi pengujian menjadi dua lapisan yang saling melengkapi: **layer cepat berbasis in-memory/fake provider** (seperti proyek [`antrerapi-testing`](kode/README.md) di modul ini) untuk memvalidasi logika domain, HTTP routing, kontrak header, dan isolasi aplikasi dalam hitungan milidetik; serta **layer integrasi nyata berbasis Testcontainers** di CI untuk memvalidasi SQL, RLS PostgreSQL, dan skrip Lua atau TTL Redis.

### Piramida testing di NestJS dan provider override

**Piramida testing** adalah panduan proporsi jumlah test berdasarkan kecepatan, biaya pemeliharaan, dan kedekatannya dengan infrastruktur nyata. Di bagian dasar terdapat unit test yang cepat dan terisolasi; di tengah terdapat integration test dan contract test; di puncak terdapat end-to-end (E2E) test yang menguji alur HTTP penuh dari controller hingga penyimpanan data.

Mengapa NestJS sangat cocok dengan pendekatan ini? Karena seluruh arsitektur NestJS berdiri di atas container [dependency injection](../../../05-lampiran/glosarium.md#dependency-injection). Selama sebuah service menerima dependency-nya melalui constructor (bukan membuat instance sendiri lewat `new Date()` atau `new MidtransClient()`), modul pengujian NestJS (`@nestjs/testing`) memungkinkan kita mengganti implementasi dependency tersebut hanya untuk satu test suite melalui `.overrideProvider(...)` tanpa mengubah satu baris pun kode produksi.

```mermaid
flowchart LR
    T["Vitest + Supertest"] -->|"overrideProvider(CLOCK)"| APP["NestJS Test Module"]
    APP -->|"X-Tenant-Slug / X-Tenant"| CTRL["BookingController"]
    CTRL -->|"resolveTenant + delegasi"| SVC["BookingService"]
    SVC -->|"Cek tenant + cutoff"| ST["BookingStore (In-Memory Lab) / Testcontainers PG"]
    APP -->|"Verifikasi payload & SHA-512"| CT["PaymentContractVerifier"]
```

Perhatikan bagaimana kita memodelkan abstraksi waktu pada `antrerapi-testing`. Alih-alih memanggil `new Date()` di dalam `BookingService`, kita mendefinisikan **injection token** bertipe `Symbol` di `src/clock.token.ts`:

```typescript
// File: src/clock.token.ts
export const CLOCK = Symbol('CLOCK');
export type ClockFn = () => Date;
```

Mengapa memakai `Symbol('CLOCK')` daripada string `'CLOCK'`? Karena `Symbol` menjamin keunikan referensi di seluruh aplikasi TypeScript sehingga tidak pernah bertabrakan dengan token dari library pihak ketiga. Di `AppModule`, token `CLOCK` didaftarkan dengan implementasi produksi `() => new Date()`, sehingga saat aplikasi berjalan normal di server, `BookingService` selalu membaca waktu sistem aktual:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { BookingController } from './booking.controller.js';
import { BookingService } from './booking.service.js';
import { BookingStore } from './booking.store.js';
import { CLOCK } from './clock.token.js';

@Module({
  controllers: [BookingController],
  providers: [
    BookingStore,
    BookingService,
    {
      provide: CLOCK,
      useValue: () => new Date(),
    },
  ],
})
export class AppModule {}
```

Saat pengujian di `test/advanced-testing.spec.ts`, kita tidak perlu menyentuh `AppModule` ataupun menambahkan flag `if (process.env.NODE_ENV === 'test')` di dalam kode produksi (yang justru berbahaya karena menciptakan perbedaan jalur eksekusi antara environment test dan production). Kita cukup memanggil `.overrideProvider(CLOCK).useValue(() => new Date(fakeNowMs))` saat mengompilasi `TestingModule`. Dengan teknik ini, Anda dapat memajukan atau memundurkan waktu secara instan untuk menguji batas tepat 2 jam (`7.200.000` milidetik), 1 jam sebelum jadwal, atau tepat di menit pergantian hari UTC ke WIB tanpa menunda eksekusi test satu milidetik pun.

Tiga opsi utama yang tersedia pada `Test.createTestingModule(...)`:

| Metode override | Kapan digunakan | Trade-off |
|---|---|---|
| `.overrideProvider(TOKEN).useValue(val)` | Mengganti nilai konfigurasi, fake clock, atau objek stub statis yang tidak butuh DI lain | Paling ringkas dan cepat; tidak mendukung injeksi dependency ke dalam objek pengganti |
| `.overrideProvider(Class).useClass(FakeClass)` | Mengganti repository atau gateway adapter dengan implementasi fake yang butuh `@Inject()` | Mendukung DI penuh di `FakeClass`; perlu menjaga kontrak method tetap identik dengan class asli |
| `.overrideProvider(TOKEN).useFactory({...})` | Membangun fake dinamis berdasarkan `ConfigService` atau parameter lain di module test | Fleksibel untuk setup kompleks; sedikit lebih verbose |

Selain `.overrideProvider(...)`, NestJS juga menyediakan `.overrideGuard(...)` dan `.overrideInterceptor(...)`. Namun di pengujian keamanan dan isolasi tenant, **hindari menonaktifkan guard autentikasi atau tenant resolver secara menyeluruh** kecuali Anda sedang menguji layer domain murni. Jika guard dimatikan di E2E test, Anda kehilangan verifikasi bahwa header `X-Tenant-Slug` benar-benar diperiksa pada setiap route.

Banyak developer juga bertanya: mengapa tidak memakai `vi.useFakeTimers()` saja untuk memalsukan `Date.now()` tanpa membuat token `CLOCK`? Pada unit test fungsi sinkron murni, `vi.useFakeTimers()` cukup praktis. Namun pada test E2E HTTP dengan Supertest atau integration test dengan driver database, `vi.useFakeTimers()` membajak timer internal Node.js (`setTimeout`, `setImmediate`, heartbeat socket, dan timeout koneksi pool). Akibatnya, request HTTP atau koneksi PostgreSQL bisa macet menunggu tick timer palsu. Dengan memisahkan **waktu domain** melalui token `CLOCK` dan membiarkan **waktu I/O runtime** berjalan normal, test E2E Anda tetap cepat sekaligus aman dari kebuntuan event loop.

### Test Data Builder dan isolasi state antar-test

Saat menulis test E2E untuk modul booking, membuat satu record `BookingEntity` sering membutuhkan 5 sampai 15 properti: ID unik, `tenantSlug`, nama pelanggan, waktu mulai dalam format ISO 8601 UTC, status, layanan, staf, dan nominal DP. Jika setiap skenario test menulis literal objek lengkap secara manual, ada dua masalah yang muncul:

1. **Kebisingan (noise) di dalam test:** Pembaca test kesulitan melihat properti mana yang sebenarnya memengaruhi hasil assertion. Jika skenario sedang menguji batas pembatalan 2 jam, yang relevan hanyalah `startsAtIso`, `tenantSlug`, dan `id`—bukan `customerName`.
2. **Biaya refactor tinggi:** Ketika skema domain bertambah satu kolom wajib (misalnya `serviceDurationMinutes`), puluhan file test harus disunting satu per satu.

**Test Data Builder** adalah pola desain yang membungkus pembuatan objek data uji dengan nilai default yang valid dan masuk akal, lalu menyediakan method *fluent* (berantai) untuk menimpa hanya field yang relevan dengan skenario uji. Lihat implementasi `BookingBuilder` di `test/builders/booking.builder.ts`:

```typescript
// File: test/builders/booking.builder.ts
import type { BookingEntity } from '../../src/booking.store.js';

export class BookingBuilder {
  private entity: BookingEntity = {
    id: 'bkg-melati-1',
    tenantSlug: 'salon-melati',
    customerName: 'Rina Wijaya',
    startsAtIso: '2026-12-10T10:00:00.000Z',
    status: 'CONFIRMED',
  };

  withId(id: string): this {
    this.entity.id = id;
    return this;
  }

  forTenant(tenantSlug: string): this {
    this.entity.tenantSlug = tenantSlug;
    return this;
  }

  startsAt(startsAtIso: string): this {
    this.entity.startsAtIso = startsAtIso;
    return this;
  }

  build(): BookingEntity {
    return { ...this.entity };
  }
}
```

Perhatikan dua detail penting pada `BookingBuilder` di atas:
- Nilai default memakai data domain Indonesia yang realistis (`salon-melati`, `Rina Wijaya`) dan waktu UTC eksplisit (`2026-12-10T10:00:00.000Z`).
- Method `build()` mengembalikan salinan dangkal (`{ ...this.entity }`) agar mutasi pada objek hasil `build()` di satu tempat tidak merusak state internal builder jika builder dipanggil ulang. Jika entitas memiliki array atau nested object (misalnya `items: []`), gunakan `structuredClone(this.entity)` di dalam `build()`.

Untuk menjaga isolasi antar-test saat berjalan di satu suite, perhatikan juga siklus hidup `beforeAll` vs `beforeEach` di `test/advanced-testing.spec.ts`:
- `Test.createTestingModule(...).compile()` dan `app.init()` cukup dijalankan sekali di `beforeAll` per file spec agar test tetap cepat (menghindari overhead bootstrap NestJS di setiap `it(...)`).
- Pembersihan state (`store.clear()`) dan reset jam palsu (`fakeNowMs = Date.parse('2026-12-10T07:00:00.000Z')`) **wajib** dijalankan di `beforeEach`, sehingga setiap skenario dimulai dari kanvas yang bersih.
- Ketika Vitest menjalankan beberapa file `.spec.ts` secara paralel di worker terpisah, setiap worker memiliki proses Node.js dan `BookingStore` sendiri sehingga aman dari tabrakan. Namun saat Anda beralih ke database bersama (seperti satu instance PostgreSQL lokal), dua worker paralel yang menulis ID tetap `'bkg-1'` tanpa pemisahan schema atau transaksi rollback akan saling menimpa. Di situasi itu, gabungkan builder dengan suffix unik (misalnya `randomUUID()` atau prefix per suite) serta rollback transaksi per skenario.

### Offline in-memory lab vs Testcontainers (PostgreSQL & Redis)

Penting untuk membedakan peran **offline in-memory store** dan **Testcontainers** agar Anda tidak salah menaruh ekspektasi pada salah satu alat.

Dalam proyek latihan [`kode/antrerapi-testing`](kode/antrerapi-testing/), penyimpanan memakai `BookingStore` berbasis `Map<string, BookingEntity>` di memori:

```typescript
// File: src/booking.store.ts
import { Injectable } from '@nestjs/common';

export interface BookingEntity {
  id: string;
  tenantSlug: string;
  customerName: string;
  startsAtIso: string;
  status: 'CONFIRMED' | 'CANCELLED';
}

@Injectable()
export class BookingStore {
  private readonly items = new Map<string, BookingEntity>();

  save(item: BookingEntity): BookingEntity {
    this.items.set(item.id, item);
    return item;
  }

  findByTenantAndId(tenantSlug: string, id: string): BookingEntity | undefined {
    const item = this.items.get(id);
    if (!item || item.tenantSlug !== tenantSlug) {
      return undefined;
    }
    return item;
  }

  clear(): void {
    this.items.clear();
  }
}
```

`BookingStore` ini adalah **offline in-memory lab**. Keunggulannya adalah eksekusi instan (dalam pengujian lokal di Windows, seluruh suite Vitest + Supertest selesai sekitar 2 detik tanpa Docker daemon), sehingga ideal untuk memverifikasi alur controller, validasi header, logika cutoff waktu, dan semantik status HTTP `201`/`404`/`409`.

Namun, in-memory `Map` (maupun SQLite in-memory) **tidak bisa** menguji fitur spesifik engine PostgreSQL dan Redis yang menjadi tulang punggung production AntreRapi:

1. **Row-Level Security (RLS) PostgreSQL:** Di PostgreSQL, isolasi tingkat baris ditegakkan melalui kebijakan SQL (`CREATE POLICY tenant_isolation ON bookings USING (tenant_id = current_setting('app.tenant_id', true))`) yang bergantung pada variabel transaksi `SET LOCAL app.tenant_id = '...'`. In-memory fake tidak mengeksekusi parser maupun planner PostgreSQL.
2. **Exclusion constraint (`EXCLUDE USING gist`) dan `tstzrange`:** AntreRapi mencegah double-booking secara atomik di level database menggunakan tipe rentang `tstzrange` dan GiST index. Jika ada bug pada migrasi SQL atau tipe operator range, hanya PostgreSQL asli yang bisa menangkapnya.
3. **Perilaku transaksi dan deadlock:** Uji concurrency (dua request bersamaan merebut slot terakhir) membutuhkan mekanisme lock nyata (`SERIALIZABLE` atau `SELECT ... FOR UPDATE`) di PostgreSQL.
4. **Redis TTL, key eviction, dan Lua script atomik:** Fitur seperti distributed lock atau cache stampede protection (yang akan Anda bangun di Modul 30 menggunakan `ioredis`) membutuhkan Redis server nyata untuk memverifikasi atomisitas dan kedaluwarsa key.

Solusi standarnya adalah **[Testcontainers](../../../05-lampiran/glosarium.md#testcontainers)** (`@testcontainers/postgresql` dan `@testcontainers/redis` untuk Node.js). Testcontainers memutar container Docker ephemeral yang bersih di awal suite integrasi, menjalankan seluruh migration Prisma/SQL Anda ke database kosong, mengeksekusi test nyata, lalu menghancurkan container saat `afterAll` selesai.

Dalam praktiknya, ada dua trade-off penting saat memakai Testcontainers di NestJS:
- **Container per file suite vs per test case:** Memutar container PostgreSQL baru untuk setiap `it(...)` terlalu lambat (5–15 detik per container). Pola yang efisien adalah menyalakan satu container di `beforeAll` per file integrasi, lalu membersihkan tabel lewat `TRUNCATE ... RESTART IDENTITY CASCADE` atau membungkus setiap test di dalam transaksi yang di-rollback pada `afterEach`.
- **Sinkronisasi port dinamis:** Testcontainers memetakan port container (`5432` PostgreSQL, `6379` Redis) ke port host acak untuk mencegah bentrok antar-job CI. Karena itu, suite integrasi harus menyuntikkan URL koneksi hasil `container.getConnectionUri()` ke `ConfigModule` atau provider database via `.overrideProvider(...)` sebelum `app.init()` dipanggil.

| Aspek | Offline In-Memory Store (`BookingStore`) | Testcontainers (PostgreSQL & Redis) |
|---|---|---|
| Kecepatan eksekusi | Sangat cepat (±0.5–2 detik per suite) | Lebih lambat (±5–20 detik untuk start container + migration) |
| Prasyarat lokal | Hanya Node.js / pnpm (tanpa Docker) | Membutuhkan Docker daemon aktif (Docker Desktop / Linux runner) |
| Apa yang teruji | Logika domain, DI, HTTP status, header, kontrak DTO | SQL migration, RLS `SET LOCAL`, `EXCLUDE USING gist`, concurrency lock, Redis TTL |
| Kapan dijalankan di CI | Setiap commit / pre-push | Setiap pull request ke `main` pada job integrasi terpisah |

### Isolasi multi-tenant dan semantik 404 vs 403

Pada aplikasi single-tenant, kesalahan otorisasi biasanya mengembalikan `403 Forbidden`. Namun pada arsitektur [multi-tenancy](../../../05-lampiran/glosarium.md#multi-tenancy) dengan isolasi per tenant seperti AntreRapi, mengembalikan `403 Forbidden` ketika `barber-jaya` meminta `GET /v1/bookings/bkg-melati-99` justru menjadi **kebocoran informasi (information disclosure)**: penyerang langsung tahu bahwa ID `bkg-melati-99` memang ada di sistem, hanya saja bukan miliknya.

Oleh karena itu, konvensi keamanan yang ditegakkan pada AntreRapi (dan sejalan dengan RFC 9457 [Problem Details](../../../05-lampiran/glosarium.md#problem-details)) adalah: setiap akses ke ID resource milik tenant lain **wajib mengembalikan `404 Not Found`**, identik dengan respons ketika ID tersebut benar-benar tidak ada.

Lihat bagaimana `BookingController` dan `BookingService` bekerja sama menegakkan aturan ini:

```typescript
// File: src/booking.controller.ts
import { BadRequestException, Controller, Get, HttpStatus, Inject, Param, Post, Req } from '@nestjs/common';
import { BookingService } from './booking.service.js';

interface ReqHeaders {
  headers: Record<string, string | string[] | undefined>;
}

@Controller('v1/bookings')
export class BookingController {
  constructor(@Inject(BookingService) private readonly service: BookingService) {}

  @Get(':id')
  getOne(@Param('id') id: string, @Req() req: ReqHeaders) {
    const tenantSlug = this.resolveTenant(req);
    return this.service.getOrThrow(tenantSlug, id);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Req() req: ReqHeaders) {
    const tenantSlug = this.resolveTenant(req);
    return this.service.cancel(tenantSlug, id);
  }

  private resolveTenant(req: ReqHeaders): string {
    const primary = req.headers['x-tenant-slug'];
    const fallback = req.headers['x-tenant'];
    const val = (Array.isArray(primary) ? primary[0] : primary) ?? (Array.isArray(fallback) ? fallback[0] : fallback);
    if (!val || !val.trim()) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/missing-tenant',
        title: 'Bad Request',
        status: HttpStatus.BAD_REQUEST,
        detail: 'Header X-Tenant-Slug wajib disertakan.',
      });
    }
    return val.trim().toLowerCase();
  }
}
```

Controller mengekstrak `tenantSlug` dari header primer `X-Tenant-Slug` (dengan fallback `X-Tenant` sesuai ADR-001 AntreRapi), menormalisasinya menjadi huruf kecil, lalu melempar `400 Bad Request` jika kosong. Setelah itu, `BookingService` selalu menerima `tenantSlug` sebagai parameter pertama sebelum melakukan pencarian:

```typescript
// File: src/booking.service.ts
import { ConflictException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStore, type BookingEntity } from './booking.store.js';
import { CLOCK, type ClockFn } from './clock.token.js';

const CANCEL_CUTOFF_MS = 2 * 60 * 60 * 1000; // 2 jam sebelum jadwal

@Injectable()
export class BookingService {
  constructor(
    @Inject(BookingStore) private readonly store: BookingStore,
    @Inject(CLOCK) private readonly clock: ClockFn,
  ) {}

  getOrThrow(tenantSlug: string, id: string): BookingEntity {
    const found = this.store.findByTenantAndId(tenantSlug, id);
    if (!found) {
      throw new NotFoundException({
        type: 'https://antrerapi.test/errors/booking-not-found',
        title: 'Not Found',
        status: HttpStatus.NOT_FOUND,
        detail: `Booking ${id} tidak ditemukan pada tenant ${tenantSlug}.`,
      });
    }
    return found;
  }

  cancel(tenantSlug: string, id: string): BookingEntity {
    const booking = this.getOrThrow(tenantSlug, id);
    const startsAtMs = Date.parse(booking.startsAtIso);
    const nowMs = this.clock().getTime();

    if (startsAtMs - nowMs < CANCEL_CUTOFF_MS) {
      throw new ConflictException({
        type: 'https://antrerapi.test/errors/cancel-cutoff-passed',
        title: 'Conflict',
        status: HttpStatus.CONFLICT,
        detail: 'Pembatalan tidak diizinkan kurang dari 2 jam sebelum jadwal.',
      });
    }

    booking.status = 'CANCELLED';
    return this.store.save(booking);
  }
}
```

Untuk mencegah lupa menyertakan uji isolasi saat endpoint baru ditambahkan (misalnya `PATCH /v1/bookings/:id/reschedule` atau `DELETE /v1/services/:id`), tim backend membuat **matriks isolasi multi-tenant**: daftar terstruktur berisi seluruh endpoint bertenant yang di-loop secara otomatis untuk memastikan ID milik `salon-melati` selalu mengembalikan `404` ketika dipanggil dengan kredensial atau header `barber-jaya`.

### Contract test dan mutation testing

**Contract test** memastikan bahwa dua sistem yang berkomunikasi—misalnya **AntreRapi API** sebagai consumer/receiver webhook dan **Midtrans** (atau simulator gateway) sebagai provider—memiliki kesepakatan yang sama atas struktur payload, tipe data field, header, dan algoritma signature, tanpa harus menjalankan kedua server secara bersamaan dalam satu environment E2E yang berat.

Mengapa unit test biasa tidak cukup di sini? Karena integrasi pihak ketiga sangat sensitif terhadap detail representasi data. Pada notifikasi webhook Midtrans, `signature_key` dihitung dari penggabungan string `order_id + status_code + gross_amount + server_key` menggunakan hash SHA-512. Jika tim Anda mengonversi `gross_amount` menjadi number `56000` atau membuang dua digit desimal menjadi `"56000"`, padahal kontrak Midtrans mengirim `"56000.00"`, maka verifikasi signature akan gagal di production dan seluruh pembayaran pelanggan berstatus menggantung.

`PaymentContractVerifier` di `src/payment-gateway.port.ts` memperlihatkan bagaimana verifikasi kontrak signature ditulis secara aman menggunakan `timingSafeEqual`:

```typescript
// File: src/payment-gateway.port.ts
import { createHash, timingSafeEqual } from 'node:crypto';

export interface MidtransNotificationPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  transaction_status: string;
  signature_key: string;
}

export class PaymentContractVerifier {
  static sign(orderId: string, statusCode: string, grossAmount: string, serverKey: string): string {
    return createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex');
  }

  static verify(payload: MidtransNotificationPayload, serverKey: string): boolean {
    const expected = PaymentContractVerifier.sign(
      payload.order_id,
      payload.status_code,
      payload.gross_amount,
      serverKey,
    );
    const a = Buffer.from(payload.signature_key, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
```

Pemakaian `timingSafeEqual` (bukan operator `===` biasa) mencegah *timing attack* saat membandingkan hash di server production, dan pemeriksaan `a.length === b.length` wajib dilakukan sebelumnya karena `timingSafeEqual` melempar `RangeError` jika panjang kedua buffer berbeda.

Untuk komunikasi antara **AntreRapi API** dan **AntreRapi Console** (frontend React), contract test juga dapat ditingkatkan memakai **Pact** (consumer-driven contract testing): frontend menghasilkan file kontrak JSON (*pact file*) berisi ekspektasi endpoint, header `X-Tenant-Slug`, dan bentuk response RFC 9457, lalu backend memutar verifier Pact terhadap provider NestJS di CI. Alur ini memastikan tim frontend tidak pernah diam-diam mengandalkan field baru yang belum dirilis backend, dan tim backend tidak pernah mengubah nama properti DTO yang mematahkan UI Console.

Sementara itu, **mutation testing** menjawab pertanyaan: *"Apakah test kita benar-benar menguji logika, atau hanya sekadar mengeksekusi baris kode untuk mengejar angka code coverage?"* Alat seperti **Stryker** (`@stryker-mutator/core`) secara otomatis menyuntikkan perubahan kecil (*mutants*) ke dalam kode produksi—misalnya mengubah `<` menjadi `<=` pada `startsAtMs - nowMs < CANCEL_CUTOFF_MS`, atau mengubah `'404'` menjadi `'200'`. Jika seluruh test Anda tetap lulus setelah kode dirusak oleh mutant tersebut (*mutant survived*), artinya assertion Anda masih lemah dan belum mencakup kasus batas (*boundary condition*). Sebagai contoh, jika Anda hanya menguji pembatalan pada 3 jam sebelum jadwal dan 1 jam sebelum jadwal, mutant `<` menjadi `<=` akan selamat; menambahkan satu skenario tepat di batas 2 jam (`startsAtMs - nowMs === CANCEL_CUTOFF_MS`) langsung membunuh mutant tersebut. Karena proses mutasi memakan waktu komputasi lebih lama, jalankan mutation testing secara terarah hanya pada modul kritis seperti `BookingService` dan `PaymentContractVerifier`, bukan pada seluruh boilerplate CRUD.

## Praktik

### Langkah 1 · Memeriksa struktur proyek `antrerapi-testing`

Buka folder `kode/antrerapi-testing/` untuk melihat susunan proyek NestJS 12 ESM yang sudah dikonfigurasi dengan Vitest dan `unplugin-swc`:

```text
kode/
├── README.md
├── uji.ps1
└── antrerapi-testing/
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── app.module.ts
    │   ├── booking.controller.ts
    │   ├── booking.service.ts
    │   ├── booking.store.ts
    │   ├── clock.token.ts
    │   └── payment-gateway.port.ts
    └── test/
        ├── advanced-testing.spec.ts
        └── builders/
            └── booking.builder.ts
```

Perhatikan bahwa proyek memakai `"type": "module"` di `package.json` serta `"module": "nodenext"` di `tsconfig.json`. Oleh sebab itu, semua import relatif TypeScript memakai ekstensi `.js` (misalnya `'./booking.service.js'`). Untuk menjalankan Vitest dengan metadata decorator NestJS (`@Inject`, `@Controller`), `vitest.config.ts` mengaktifkan `unplugin-swc`:

```typescript
// File: vitest.config.ts
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
  test: {
    include: ['test/**/*.spec.ts'],
  },
});
```

Mengapa `unplugin-swc` dibutuhkan di sini? Karena transformasi default Vite (esbuild/Oxc) tidak memancarkan `emitDecoratorMetadata` untuk constructor injection NestJS. Tanpa SWC, parameter constructor seperti `BookingService` di `BookingController` bisa bernilai `undefined` saat runtime test kecuali setiap parameter diberi `@Inject(...)` eksplisit.

### Langkah 2 · Menyuntikkan `CLOCK` token dan menguji cutoff 2 jam

Pada `test/advanced-testing.spec.ts`, kita mengompilasi `AppModule` di dalam `beforeAll`, lalu mengganti provider `CLOCK` agar membaca variabel lokal `fakeNowMs`:

```typescript
// File: test/advanced-testing.spec.ts
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { BookingStore } from '../src/booking.store.js';
import { CLOCK } from '../src/clock.token.js';
import { PaymentContractVerifier } from '../src/payment-gateway.port.js';
import { BookingBuilder } from './builders/booking.builder.js';

describe('Modul 29 · Testing Lanjutan (AntreRapi)', () => {
  let app: INestApplication;
  let store: BookingStore;
  let fakeNowMs = Date.parse('2026-12-10T07:00:00.000Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .compile();

    app = moduleRef.createNestApplication();
    store = moduleRef.get(BookingStore);
    await app.init();
  });

  beforeEach(() => {
    store.clear();
    fakeNowMs = Date.parse('2026-12-10T07:00:00.000Z');
  });

  afterAll(async () => {
    await app.close();
  });
```

Selanjutnya, test pertama memanfaatkan `BookingBuilder` dan `fakeNowMs` untuk memverifikasi dua skenario cutoff pembatalan:
- Pada pukul `07:00:00Z` (3 jam sebelum jadwal `10:00:00Z`), `POST /v1/bookings/bkg-1/cancel` berhasil dengan status `201` dan status berubah menjadi `'CANCELLED'`.
- Setelah `fakeNowMs` dimajukan ke `09:00:00Z` (1 jam sebelum jadwal `10:00:00Z`), `POST /v1/bookings/bkg-2/cancel` ditolak dengan status `409` (`ConflictException`).

```typescript
// File: test/advanced-testing.spec.ts (lanjutan)
  it('overrideProvider(CLOCK) menguji batas pembatalan 2 jam secara deterministik', async () => {
    store.save(new BookingBuilder().withId('bkg-1').forTenant('salon-melati').startsAt('2026-12-10T10:00:00.000Z').build());

    // 3 jam sebelum jadwal -> sukses cancel
    const ok = await request(app.getHttpServer())
      .post('/v1/bookings/bkg-1/cancel')
      .set('x-tenant-slug', 'salon-melati');
    expect(ok.status).toBe(201);
    expect(ok.body.status).toBe('CANCELLED');

    // Simpan booking baru, majukan jam menjadi 1 jam sebelum jadwal -> 409 Conflict
    store.save(new BookingBuilder().withId('bkg-2').forTenant('salon-melati').startsAt('2026-12-10T10:00:00.000Z').build());
    fakeNowMs = Date.parse('2026-12-10T09:00:00.000Z');

    const tooLate = await request(app.getHttpServer())
      .post('/v1/bookings/bkg-2/cancel')
      .set('x-tenant-slug', 'salon-melati');
    expect(tooLate.status).toBe(409);
  });
```

### Langkah 3 · Menguji isolasi multi-tenant dan kontrak signature gateway

Masih di file yang sama, test kedua memastikan bahwa data `bkg-melati-99` milik `salon-melati` tidak dapat diakses maupun dimutasi oleh `barber-jaya`—baik melalui header fallback `x-tenant` maupun header primer `x-tenant-slug`—dan keduanya mengembalikan `404`:

```typescript
// File: test/advanced-testing.spec.ts (lanjutan)
  it('test isolasi multi-tenant memastikan ID tenant lain mengembalikan 404 di seluruh endpoint', async () => {
    store.save(new BookingBuilder().withId('bkg-melati-99').forTenant('salon-melati').build());

    const getFromOther = await request(app.getHttpServer())
      .get('/v1/bookings/bkg-melati-99')
      .set('x-tenant', 'barber-jaya');
    expect(getFromOther.status).toBe(404);

    const cancelFromOther = await request(app.getHttpServer())
      .post('/v1/bookings/bkg-melati-99/cancel')
      .set('x-tenant-slug', 'barber-jaya');
    expect(cancelFromOther.status).toBe(404);
  });

  it('contract test memverifikasi signature SHA-512 webhook payment gateway', () => {
    const serverKey = 'SB-Mid-server-test-key';
    const sig = PaymentContractVerifier.sign('ORD-2026-01', '200', '56000.00', serverKey);

    expect(
      PaymentContractVerifier.verify(
        {
          order_id: 'ORD-2026-01',
          status_code: '200',
          gross_amount: '56000.00',
          transaction_status: 'settlement',
          signature_key: sig,
        },
        serverKey,
      ),
    ).toBe(true);

    expect(
      PaymentContractVerifier.verify(
        {
          order_id: 'ORD-2026-01',
          status_code: '200',
          gross_amount: '56000',
          transaction_status: 'settlement',
          signature_key: sig,
        },
        serverKey,
      ),
    ).toBe(false);
  });
});
```

### Menjalankan dan menguji

Jalankan build, typecheck, dan test dari PowerShell di dalam folder `kode/antrerapi-testing`:

```powershell
cd 03-nestjs\bagian-3-production-ready\29-testing-lanjutan\kode\antrerapi-testing
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
cd 03-nestjs\bagian-3-production-ready\29-testing-lanjutan\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
> antrerapi-testing@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-testing@0.1.0 typecheck
> tsc --noEmit

> antrerapi-testing@0.1.0 test
> vitest run

 RUN  v5.1.2

 ✓ test/advanced-testing.spec.ts (3 tests) 494ms

 Test Files  1 passed (1)
      Tests  3 passed (3)

LULUS  Modul 29 NestJS (antrerapi-testing)
```

## Konvensi & best practice production

1. **Pisahkan port dan adapter eksternal lewat DI token:** Selalu injeksikan `CLOCK`, payment gateway client, atau notification sender melalui token/interface di constructor. Dengan begitu, `.overrideProvider(...)` cukup satu baris di suite test tanpa perlu library monkey-patching global.
2. **Satu Test Data Builder per agregat utama:** Buat builder seperti `BookingBuilder`, `TenantBuilder`, atau `InvoiceBuilder` di `test/builders/` dengan nilai default realistis yang valid. Test hanya menimpa properti yang relevan dengan skenario uji.
3. **Otomatiskan matriks isolasi `404` pada setiap modul baru:** Setiap kali menambahkan endpoint bertenant di controller, daftarkan path dan method-nya ke array matriks isolasi sehingga regresi IDOR langsung gagal di CI.
4. **Pisahkan job unit/E2E cepat dari job Testcontainers di CI:** Jalankan unit test dan E2E in-memory di setiap commit untuk umpan balik di bawah 30 detik, lalu jalankan suite Testcontainers PostgreSQL dan Redis pada job integrasi terpisah di GitHub Actions (runner Linux sudah menyediakan Docker daemon bawaan).
5. **Jalankan mutation testing secara terarah:** Gunakan `@stryker-mutator/core` pada modul dengan aturan bisnis dan keamanan berisiko tinggi (seperti kalkulasi cutoff, perhitungan uang DP, dan verifikasi webhook) untuk memastikan tidak ada mutant batas yang lolos.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengganti Testcontainers dengan SQLite atau mock in-memory untuk memvalidasi migrasi SQL, kebijakan Row-Level Security (`SET LOCAL app.tenant_id`), maupun `EXCLUDE USING gist` PostgreSQL. In-memory mock hanya valid untuk memverifikasi alur aplikasi dan kontrak HTTP, bukan perilaku engine database.

## Kesalahan umum (anti-pattern)

### 1. Memanggil `new Date()` atau `Date.now()` langsung di dalam service

```typescript
// File: src/booking.service.ts (salah)
cancel(tenantSlug: string, id: string): BookingEntity {
  const booking = this.getOrThrow(tenantSlug, id);
  const startsAtMs = Date.parse(booking.startsAtIso);
  // Bergantung langsung pada jam sistem -> test menjadi flaky
  if (startsAtMs - Date.now() < 2 * 60 * 60 * 1000) {
    throw new ConflictException('Terlambat membatalkan');
  }
  booking.status = 'CANCELLED';
  return this.store.save(booking);
}
```

Akibatnya: test hanya bisa menguji satu kondisi waktu atau terpaksa menggunakan `setTimeout` maupun stub global `vi.useFakeTimers()` yang berisiko mengganggu timer internal HTTP server Supertest dan database driver.

```typescript
// File: src/booking.service.ts (benar)
cancel(tenantSlug: string, id: string): BookingEntity {
  const booking = this.getOrThrow(tenantSlug, id);
  const startsAtMs = Date.parse(booking.startsAtIso);
  const nowMs = this.clock().getTime();

  if (startsAtMs - nowMs < CANCEL_CUTOFF_MS) {
    throw new ConflictException({
      type: 'https://antrerapi.test/errors/cancel-cutoff-passed',
      title: 'Conflict',
      status: HttpStatus.CONFLICT,
      detail: 'Pembatalan tidak diizinkan kurang dari 2 jam sebelum jadwal.',
    });
  }
  booking.status = 'CANCELLED';
  return this.store.save(booking);
}
```

### 2. Mengembalikan `403 Forbidden` saat tenant lain mengakses ID resource

```typescript
// File: src/booking.service.ts (salah)
getOrThrow(tenantSlug: string, id: string): BookingEntity {
  const found = this.store.findByIdOnly(id);
  if (!found) {
    throw new NotFoundException('Booking tidak ditemukan');
  }
  if (found.tenantSlug !== tenantSlug) {
    // Membocorkan fakta bahwa ID tersebut valid dan ada di tenant lain
    throw new ForbiddenException('Anda tidak punya akses ke booking ini');
  }
  return found;
}
```

Akibatnya: pelaku serangan dapat melakukan enumerasi ID untuk mengetahui apakah suatu ID booking, faktur, atau pelanggan eksis di platform AntreRapi meskipun aksesnya ditolak.

```typescript
// File: src/booking.service.ts (benar)
getOrThrow(tenantSlug: string, id: string): BookingEntity {
  const found = this.store.findByTenantAndId(tenantSlug, id);
  if (!found) {
    throw new NotFoundException({
      type: 'https://antrerapi.test/errors/booking-not-found',
      title: 'Not Found',
      status: HttpStatus.NOT_FOUND,
      detail: `Booking ${id} tidak ditemukan pada tenant ${tenantSlug}.`,
    });
  }
  return found;
}
```

### 3. Berbagi satu instance state mutable antar-test tanpa reset

```typescript
// File: test/advanced-testing.spec.ts (salah)
describe('Booking suite', () => {
  // Data ditanam sekali di beforeAll dan dimutasi oleh beberapa it(...)
  beforeAll(async () => {
    store.save(new BookingBuilder().withId('bkg-shared').build());
  });

  it('membatalkan booking', async () => { /* mengubah bkg-shared -> CANCELLED */ });
  it('membaca booking aktif', async () => { /* berharap status masih CONFIRMED */ });
});
```

Akibatnya: test lulus jika dijalankan berurutan dari atas ke bawah, tetapi gagal acak ketika satu test di-skip, dijalankan terpisah dengan `.only`, atau dieksekusi paralel oleh worker test runner.

```typescript
// File: test/advanced-testing.spec.ts (benar)
beforeEach(() => {
  store.clear();
  fakeNowMs = Date.parse('2026-12-10T07:00:00.000Z');
});

it('membaca booking aktif', async () => {
  store.save(new BookingBuilder().withId('bkg-1').forTenant('salon-melati').build());
  // ...
});
```

### 4. Membandingkan signature webhook dengan `===` dan memformat ulang `gross_amount`

```typescript
// File: src/payment-gateway.port.ts (salah)
const expected = PaymentContractVerifier.sign(
  payload.order_id,
  payload.status_code,
  String(Number(payload.gross_amount)), // "56000.00" berubah menjadi "56000"
  serverKey,
);
return expected === payload.signature_key;
```

Akibatnya: verifikasi webhook selalu gagal untuk nominal desimal `"56000.00"` karena string yang di-hash berbeda dengan yang dikirim Midtrans, dan pembandingan string biasa membuka celah timing side-channel.

```typescript
// File: src/payment-gateway.port.ts (benar)
const expected = PaymentContractVerifier.sign(
  payload.order_id,
  payload.status_code,
  payload.gross_amount, // pertahankan string mentah dari payload kontrak
  serverKey,
);
const a = Buffer.from(payload.signature_key, 'utf8');
const b = Buffer.from(expected, 'utf8');
return a.length === b.length && timingSafeEqual(a, b);
```

> [!WARNING]
> **Jebakan:** Membagikan satu instance database atau in-memory store antar-test tanpa pembersihan di `beforeEach`, atau hanya menguji *happy path* pada endpoint multi-tenant, sering terlihat aman di lokal tetapi memicu *flaky test* di CI dan kebocoran data lintas tenant di production.

## Di dunia nyata

Pada operasional **AntreRapi (PT Antre Rapi Nusantara)**, fitur yang paling sering berubah setiap minggu adalah aturan bisnis di sekitar jadwal dan pembayaran: batas jam pembatalan per kategori layanan, kebijakan pengembalian DP, serta penyesuaian payload webhook dengan simulator payment gateway maupun antarmuka **AntreRapi Console**.

Dengan kombinasi `.overrideProvider(CLOCK)`, `BookingBuilder`, matriks isolasi `404`, dan contract test SHA-512, tim backend dapat mendeteksi dua jenis regresi paling fatal sebelum kode masuk ke branch `main`:
- **Regresi keamanan multi-tenant:** Setiap endpoint baru yang lupa menyaring `tenantSlug` atau lupa menyetel transaksi RLS langsung tertangkap oleh matriks `404` dan suite Testcontainers PostgreSQL.
- **Regresi integrasi pembayaran:** Perubahan kecil pada serialisasi `gross_amount` atau header `X-Tenant-Slug` langsung gagal pada tahap contract test di CI tanpa harus menunggu pengujian manual ke sandbox eksternal.

## Latihan

Kerjakan empat latihan berikut secara berurutan. Setiap latihan memiliki project solusi mandiri di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` yang dapat dijalankan langsung dengan `node --test`.

1. **[Dasar]** Implementasikan fungsi `canCancelBooking(startsAtIso, clock, minHours = 2)` pada [`solusi/latihan-1/`](solusi/latihan-1/README.md) yang mengevaluasi apakah booking masih boleh dibatalkan berdasarkan `clock: () => Date` palsu tanpa `setTimeout`.
   - *Kriteria selesai:* `node --test .\fake-clock-policy.test.ts` di `solusi/latihan-1/` lulus untuk kasus di dalam batas (>= 2 jam -> `true`) dan melewati batas (< 2 jam -> `false`).
2. **[Dasar]** Bangun `BookingBuilder` dengan pola *fluent* (`forTenant`, `withPriceIdr`, `build`) pada [`solusi/latihan-2/`](solusi/latihan-2/README.md) yang memiliki nilai default realistis AntreRapi (`salon-melati`, `'Potong + Cuci'`, `75000`).
   - *Kriteria selesai:* `node --test .\booking-builder.test.ts` di `solusi/latihan-2/` lulus dan membuktikan properti yang tidak di-override tetap mempertahankan nilai default yang valid.
3. **[Menengah]** Buat helper `assertCrossTenantIsolated(fetchStatus, targetTenant, foreignIds)` pada [`solusi/latihan-3/`](solusi/latihan-3/README.md) untuk memverifikasi secara otomatis bahwa daftar ID milik tenant lain selalu mengembalikan status `404`.
   - *Kriteria selesai:* `node --test .\tenant-isolation-matrix.test.ts` di `solusi/latihan-3/` lulus ketika seluruh ID asing menghasilkan `404` dan gagal dengan pesan jelas jika ada satu ID yang bocor.
4. **[Tantangan]** Implementasikan `verifyMidtransWebhookContract(orderId, statusCode, grossAmount, serverKey, signatureKey)` pada [`solusi/latihan-4/`](solusi/latihan-4/README.md) untuk memvalidasi kontrak signature SHA-512 atas string mentah `gross_amount`.
   - *Kriteria selesai:* `node --test .\gateway-contract.test.ts` di `solusi/latihan-4/` lulus, menerima `"56000.00"` sebagai valid, dan menolak `"56000"` sebagai `false`.

## Ringkasan

- Gunakan `Test.createTestingModule(...).overrideProvider(TOKEN)` dengan `Symbol` token (seperti `CLOCK`) untuk menguji aturan bisnis berbasis waktu secara deterministik tanpa mengotori kode domain.
- Gunakan pola **Test Data Builder** (`BookingBuilder`) dan reset state di `beforeEach` agar suite E2E Supertest ringkas, mudah dirawat, dan aman saat dijalankan paralel.
- Bedakan **offline in-memory store** (`BookingStore`) untuk umpan balik cepat HTTP/domain dari **Testcontainers** (`@testcontainers/postgresql` dan `@testcontainers/redis`) untuk memverifikasi RLS, exclusion constraint, lock transaksi, dan TTL Redis nyata.
- Tegakkan konvensi keamanan multi-tenant dengan matriks isolasi otomatis yang mengasert `404 Not Found` (bukan `403`) untuk setiap akses ID lintas tenant.
- Lindungi integrasi eksternal dengan **contract test** (seperti verifikasi SHA-512 `gross_amount` Midtrans memakai `timingSafeEqual`) serta ukur ketahanan assertion logika kritis dengan **mutation testing**.

## Referensi resmi

- [NestJS Docs: Testing](https://docs.nestjs.com/fundamentals/testing)
- [Vitest Docs: Getting Started & Configuration](https://vitest.dev/guide/)
- [Testcontainers for Node.js](https://node.testcontainers.org/)
- [Pact Docs: Contract Testing](https://docs.pact.io/)
- [Stryker Mutator Docs](https://stryker-mutator.io/docs/)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md):

- [ ] Seluruh service yang bergantung pada waktu (aturan cutoff cancel, reschedule, dan expiry token) menerima token `CLOCK` melalui DI sehingga dapat di-override di test.
- [ ] Suite E2E Supertest menggunakan Test Data Builder dan membersihkan state per skenario di `beforeEach`.
- [ ] Matriks isolasi multi-tenant berjalan di seluruh endpoint bertenant dan memastikan ID lintas tenant selalu mengembalikan `404 Not Found` berformat Problem Details.
- [ ] Integrasi webhook payment gateway memiliki contract test verifikasi SHA-512, dan suite integrasi PostgreSQL/Redis disiapkan untuk berjalan di job Testcontainers pada CI.

---

← [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [30 · Caching](../30-caching/README.md) →
