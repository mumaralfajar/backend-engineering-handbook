# Modul 30 · Caching

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 24 · Data access 2: relasi & performa query](../../bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md), [Modul 29 · Testing lanjutan](../29-testing-lanjutan/README.md), serta service `redis` dari [infra](../../../infra/README.md) (opsional untuk test integrasi Redis)

Pada aplikasi SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)**, halaman widget jadwal (`GET /v1/availability`) adalah endpoint yang paling sering dipukul oleh calon pelanggan, jauh melampaui frekuensi pembuatan booking baru. Tanpa strategi [cache](../../../05-lampiran/glosarium.md#cache) yang tepat, lonjakan traffic saat sebuah salon atau klinik membagikan tautan promo di media sosial akan langsung menghantam database PostgreSQL dengan query perhitungan slot yang berulang dan identik.

Namun, memasang cache secara sembarangan di sistem multi-tenant justru melahirkan masalah baru yang lebih berbahaya daripada sekadar lambat: kebocoran jadwal antar-tenant akibat kunci cache yang bertabrakan, pelanggan melihat slot yang sudah terisi karena cache lupa dibersihkan setelah booking, hingga [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) saat puluhan request datang bersamaan tepat ketika [TTL](../../../05-lampiran/glosarium.md#ttl) kedaluwarsa. Modul ini membedah cara membangun lapisan caching yang aman untuk multi-tenant di NestJS 12—mulai dari desain kunci `t:{tenantId}:`, abstraksi `CacheStorePort` dengan offline mock (`InMemoryTtlCacheStore`) dan adapter [Redis](../../../05-lampiran/glosarium.md#redis) terdistribusi (`RedisTtlCacheStore` berbasis `ioredis`), proteksi [single-flight](../../../05-lampiran/glosarium.md#single-flight), hingga penghematan bandwidth lewat HTTP [`ETag`](../../../05-lampiran/glosarium.md#etag).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menerapkan pola [cache-aside](../../../05-lampiran/glosarium.md#cache-aside) dengan abstraksi `CacheStorePort` (baik in-memory mock untuk unit test maupun adapter `RedisTtlCacheStore` berbasis `ioredis`) serta memantau rasio [cache hit dan miss](../../../05-lampiran/glosarium.md#cache-hit-miss).
2. Merancang format kunci cache berawalan tenant (`t:{tenantId}:{resource}:{suffix}`) dan menegakkan validasi wajib `tenantId` agar data jadwal antar-usaha tidak pernah tertukar.
3. Mengimplementasikan [invalidasi cache](../../../05-lampiran/glosarium.md#cache-invalidation) secara aktif saat booking dibuat atau diubah, dikombinasikan dengan TTL pendek dan pemindaian non-blocking (`SCAN` + `UNLINK`) di Redis.
4. Mencegah [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) pada kunci yang baru kedaluwarsa atau kosong menggunakan teknik [single-flight](../../../05-lampiran/glosarium.md#single-flight) coalescing berbasis `Map<string, Promise<unknown>>`.
5. Mengimplementasikan conditional request dengan header HTTP `ETag` dan `If-None-Match` (`304 Not Modified`) serta memverifikasi seluruh alur lewat suite Vitest + Supertest dan test integrasi Redis.

## Konsep

### Masalah yang diselesaikan

Bayangkan **Salon Melati Ayu** (`salon-melati`), salah satu tenant di platform **AntreRapi (PT Antre Rapi Nusantara)**, baru saja mengunggah promo akhir pekan di Instagram. Dalam hitungan detik, 80 calon pelanggan membuka tautan widget booking secara bersamaan untuk melihat slot kosong tanggal `2026-12-10` pada layanan `svc-potong`. Padahal, jadwal ketersediaan untuk kombinasi `(tenantId, date, serviceId)` yang sama sebenarnya bernilai identik bagi semua pengunjung tersebut selama belum ada booking baru yang masuk.

Jika setiap request `GET /v1/availability` langsung menembak PostgreSQL untuk menggabungkan jadwal kerja staf, jam istirahat, hari libur, dan daftar booking yang sudah terkonfirmasi, ada empat masalah konkret yang muncul:

1. **Beban CPU dan connection pool database melonjak:** 80 query identik menghabiskan koneksi database yang terbatas dan memperlambat endpoint transaksi lain seperti `POST /v1/bookings`.
2. **Risiko kebocoran data lintas tenant bila cache dipasang asal:** apabila developer hanya memakai URL atau `availability:2026-12-10:svc-potong` sebagai kunci cache, hasil jadwal milik `salon-melati` bisa terkirim ke pengunjung halaman `barber-jaya`.
3. **Data basi (stale data) yang memicu kekecewaan pelanggan:** jika cache hanya mengandalkan kedaluwarsa waktu (TTL) selama 5 menit tanpa invalidasi saat booking dibuat, pelanggan tetap melihat slot `10:00` tersedia padahal sudah dipesan orang lain satu menit lalu.
4. **Pemborosan bandwidth berulang:** widget di browser atau aplikasi seluler yang melakukan polling berkala akan mengunduh payload JSON yang sama persis berulang kali jika server tidak mendukung validasi bersyarat (`ETag` dan `304 Not Modified`).

Caching di backend production bukan sekadar "menyimpan hasil fungsi di memori". Anda perlu menyelaraskan empat komponen sekaligus: isolasi kunci per tenant, masa berlaku TTL yang terukur, invalidasi aktif saat mutasi data terjadi, serta perlindungan terhadap lonjakan request konkuren saat cache kosong.

### Pola cache-aside dan anatomi kunci multi-tenant

Dalam arsitektur backend, terdapat beberapa pola caching seperti write-through, write-behind, dan **cache-aside** (sering disebut *lazy loading cache*). Pada pola write-through, setiap operasi tulis ke database juga langsung memperbarui entri cache secara sinkron; akibatnya latensi penulisan bertambah dan cache berisiko terisi oleh data yang jarang dibaca. Pada pola write-behind, penulisan masuk ke cache dulu lalu disinkronkan ke database secara asinkron, yang terlalu berisiko untuk sistem reservasi karena kehilangan data berarti jadwal ganda.

**Cache-aside** adalah pilihan standar untuk data baca seperti `availability` karena aplikasi memegang kendali penuh atas siklus hidupnya:

1. Saat request baca datang, service memeriksa apakah data sudah ada di cache dan belum kedaluwarsa.
2. Jika ada (**cache hit**), data langsung dikembalikan tanpa menyentuh database.
3. Jika tidak ada atau sudah kedaluwarsa (**cache miss**), service memanggil loader ke database, menyimpan hasilnya ke cache dengan batas waktu (**TTL**), lalu mengembalikan data ke client.
4. Saat data sumber berubah (misalnya ada `POST /v1/bookings`), service menghapus entri cache yang terdampak (**cache invalidation**) sehingga pembacaan berikutnya memicu cache miss dan memuat kondisi terbaru dari database.

```mermaid
flowchart LR
    REQ["Request GET /v1/availability"] --> KEY["Bangun kunci t:tenantId:availability:date:serviceId"]
    KEY --> CHECK{"Cache Hit dan belum expired?"}
    CHECK -->|"Ya"| ETAG{"If-None-Match cocok?"}
    ETAG -->|"Ya"| R304["304 Not Modified"]
    ETAG -->|"Tidak"| R200H["200 OK (X-Cache: HIT + ETag)"]
    CHECK -->|"Tidak (Miss)"| SF{"Ada request in-flight untuk kunci sama?"}
    SF -->|"Ada"| WAIT["Tunggu Promise yang sama"]
    SF -->|"Belum ada"| LOAD["Jalankan loader DB dan simpan TTL"]
    LOAD --> R200M["200 OK (X-Cache: MISS + ETag)"]
    WAIT --> R200M
```

Di sistem multi-tenant, aturan pertama yang tidak boleh ditawar adalah struktur kunci cache. Setiap kunci **wajib** diawali namespace tenant dengan format `t:{tenantId}:{resource}:{suffix}`, misalnya `t:salon-melati:availability:2026-12-10:svc-potong`. Mengapa harus dipaksa di dalam satu fungsi helper terpusat dan bukan dirangkai dengan template string di tiap service?

Pertama, merangkai string kunci secara manual di banyak file sangat rentan terhadap perbedaan huruf besar/kecil (`Salon-Melati` vs `salon-melati`) dan spasi tersembunyi, yang membuat rasio cache hit turun drastis atau invalidasi meleset. Kedua, dalam sistem SaaS, kunci tanpa `tenantId` bisa terlihat aman pada awalnya—misalnya karena memakai UUID layanan—tetapi langsung bocor begitu ada fitur duplikasi template layanan antar-tenant atau endpoint agregat per tanggal. Fungsi `buildTenantCacheKey` di `src/cache-key.ts` memaksa normalisasi huruf kecil dan langsung melempar `Error` jika `tenantId` kosong agar bug konfigurasi langsung gagal seketika saat development maupun test:

```typescript
// File: src/cache-key.ts
export function buildTenantCacheKey(tenantId: string, resource: string, suffix: string): string {
  const cleanTenant = tenantId.trim().toLowerCase();
  if (!cleanTenant) {
    throw new Error('tenantId wajib diisi untuk membuat kunci cache multi-tenant.');
  }
  return `t:${cleanTenant}:${resource.trim()}:${suffix.trim()}`;
}
```

### Abstraksi `CacheStorePort`: offline in-memory mock vs Redis terdistribusi

Kesalahan yang sering terjadi saat membangun fitur caching adalah mengikat kode bisnis langsung ke klien Redis (`ioredis`) atau langsung ke `Map` memori lokal tanpa antarmuka pemisah. Jika terikat langsung ke Redis, setiap unit test atau E2E test di mesin developer yang belum menyalakan Docker akan gagal. Sebaliknya, jika hanya memakai `Map` lokal tanpa menyiapkan adapter terdistribusi, aplikasi akan bermasalah ketika di-deploy ke beberapa container atau pod sekaligus.

Di proyek `antrerapi-caching`, kita memisahkan kontrak cache melalui interface `CacheStorePort` di `src/cache.store.ts` dan menyediakan dua implementasi dengan peran yang sangat berbeda:

1. **`InMemoryTtlCacheStore` (offline in-memory mock):** Implementasi ini menyimpan entri di dalam `Map` proses Node.js dan menyuntikkan token `CACHE_CLOCK` (`() => Date`). Tujuannya adalah memungkinkan unit test dan E2E test HTTP (`test/caching.spec.ts`) berjalan super cepat dan deterministik tanpa bergantung pada server Redis eksternal. Karena `CACHE_CLOCK` bisa diganti saat test, Anda dapat menguji skenario TTL kedaluwarsa tanpa perlu `sleep` sungguhan. Namun, `InMemoryTtlCacheStore` **bukan** untuk deployment multi-instance di production karena setiap pod memiliki memori sendiri: saat pod A menginvalidasi cache setelah booking baru, pod B masih menyimpan data lama.
2. **`RedisTtlCacheStore` (adapter Redis terdistribusi):** Implementasi di `src/redis-cache.store.ts` ini berbicara langsung ke server Redis sungguhan lewat library `ioredis`. Semua pod aplikasi berbagi satu sumber cache yang sama sehingga aplikasi tetap [stateless](../../../05-lampiran/glosarium.md#stateless) dan aman di-scale secara horizontal. Perilaku TTL aslinya (`PTTL`), `SCAN` + `UNLINK`, dan single-flight diuji secara terpisah pada `test/redis-cache.integration.spec.ts` menggunakan `describe.runIf(Boolean(redisUrl))` agar tidak mematahkan test offline ketika Redis belum dijalankan.

| Aspek | `InMemoryTtlCacheStore` (Offline Mock) | `RedisTtlCacheStore` (`ioredis` Adapter) |
|---|---|---|
| Lokasi penyimpanan | Memori heap proses Node.js (`Map`) | Server Redis terpusat lewat jaringan TCP |
| Berbagi state antar-pod | Tidak (terisolasi per instance aplikasi) | Ya (semua instance membaca & menginvalidasi cache yang sama) |
| Serialisasi data | Referensi objek langsung di memori | `JSON.stringify` / `JSON.parse` |
| Manajemen waktu TTL | `CACHE_CLOCK` yang disuntikkan (deterministik di test) | Perintah `SET ... PX <ttlMs>` yang dikelola server Redis |
| Pembersihan saat kapasitas penuh | Tidak dibatasi kecuali dibersihkan manual | Dikelola kebijakan [eviction](../../../05-lampiran/glosarium.md#eviction) Redis (`maxmemory-policy`) |
| Penggunaan utama | Unit test, E2E test lokal tanpa Docker | Staging, production, integration test dengan `REDIS_URL` |

Bagaimana dengan `@nestjs/cache-manager` dan `@keyv/redis` yang sering disebut di dokumentasi resmi NestJS? Di proyek nyata, Anda bisa memakai `@nestjs/cache-manager` jika hanya membutuhkan operasi `get`/`set`/`del` sederhana dan ingin memanfaatkan `CacheModule.registerAsync()`. Namun, begitu kebutuhan Anda mencakup **single-flight coalescing**, **penghapusan massal per prefix tenant**, dan **observability header `X-Cache`**, membungkus logika tersebut di belakang port domain seperti `CacheStorePort` memberi kontrol yang jauh lebih bersih daripada memaksa `CacheInterceptor` bawaan melakukan sesuatu di luar rancangan awalnya.

### Strategi TTL, invalidasi aktif, dan bahaya `KEYS *`

Banyak tim pemula mengira mereka harus memilih salah satu antara TTL atau invalidasi aktif. Di sistem production, keduanya bekerja saling melengkapi:

- **Invalidasi aktif (event-driven invalidation):** dilakukan tepat setelah operasi tulis (`POST /v1/bookings`, pembatalan, atau reschedule) berhasil. Tujuannya agar perubahan status slot langsung terlihat dalam hitungan milidetik. Perhatikan bagaimana `AvailabilityService.createBooking` membentuk prefix `t:{tenantId}:availability:{date}:` (tanpa menyertakan `serviceId` di belakangnya). Mengapa seluruh layanan di tanggal tersebut diinvalidasi, bukan hanya satu `serviceId`? Karena di salon atau klinik, satu slot waktu staf yang baru dibooking untuk layanan "Potong Rambut" juga mengurangi ketersediaan staf yang sama untuk layanan "Creambath" atau "Smoothing" pada tanggal itu.
- **TTL pendek (30–60 detik) sebagai jaring pengaman:** proses invalidasi jaringan bisa saja gagal sesaat akibat timeout ke Redis, atau ada perubahan konfigurasi jam buka dari modul lain yang belum memancarkan event invalidasi. Dengan TTL 60 detik (`60_000` ms), jendela ketidakkonsistenan data maksimal hanya satu menit. Sebaliknya, data master yang jarang berubah seperti profil publik tenant dapat diberi TTL lebih panjang (misalnya 5–15 menit), tetap disertai invalidasi saat profil diperbarui.

Ketika melakukan invalidasi per prefix di Redis, jebakan paling fatal yang sering muncul adalah memanggil perintah `KEYS t:salon-melati:availability:2026-12-10:*` lalu meneruskannya ke `DEL`. Mengapa `KEYS *` dilarang keras di production? Redis memproses perintah eksekusi secara **single-threaded** pada event loop utamanya. Perintah `KEYS` memindai **seluruh keyspace** Redis dari awal sampai akhir dalam satu langkah atomik yang memblokir. Jika Redis Anda menyimpan 2 juta kunci dari ribuan tenant, satu panggilan `KEYS` dapat membekukan seluruh server Redis selama ratusan milidetik hingga beberapa detik—yang otomatis memutus koneksi health check dan membuat semua endpoint lain timeout.

Solusi yang diterapkan pada `RedisTtlCacheStore.invalidateByPrefix` di `src/redis-cache.store.ts` menggunakan dua mekanisme non-blocking:

1. **`SCAN` bertahap dengan cursor:** `this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100)` hanya memeriksa sebagian kecil keyspace per iterasi dan mengembalikan cursor baru sampai bernilai `'0'`. Di antara panggilan `SCAN`, Redis tetap leluasa melayani request `GET`/`SET` dari tenant lain.
2. **`UNLINK` sebagai pengganti `DEL`:** perintah `DEL` menghapus objek dan langsung membebaskan memorinya secara sinkron di main thread, yang terasa lambat bila nilai JSON-nya besar. Perintah `UNLINK` langsung memutus referensi kunci dari keyspace secara instan (`O(1)` per kunci) dan menyerahkan proses pelepasan memori ke background thread Redis.

Alternatif lain untuk invalidasi massal tanpa `SCAN` sama sekali adalah **cache key versioning (epoch counter)**: Anda menyimpan satu angka versi per tenant dan tanggal, misalnya `t:salon-melati:avail_ver:2026-12-10` bernilai `7`, lalu kunci availability-nya memakai `t:salon-melati:availability:v7:2026-12-10:svc-potong`. Saat booking baru masuk, Anda cukup memanggil `INCR` pada kunci versi menjadi `8`. Kunci versi lama otomatis tidak pernah dibaca lagi dan akan lenyap sendiri saat TTL-nya habis. Teknik `INCR` ini bekerja dalam `O(1)` dan sangat ideal bila satu tenant memiliki ratusan kombinasi layanan atau filter pencarian.

### Proteksi cache stampede dengan single-flight coalescing

Kembali ke skenario promo `salon-melati`: misalkan TTL 60 detik pada kunci `t:salon-melati:availability:2026-12-10:svc-potong` baru saja habis, dan pada milidetik yang sama ada 20 request paralel masuk ke server NestJS. Tanpa proteksi stampede, alurnya menjadi bencana mini:

1. Request 1 sampai 20 semuanya mengecek cache dan mendapat hasil kosong (**cache miss**).
2. Kedua puluh request tersebut serentak memanggil fungsi `loader()` yang menembak query berat ke PostgreSQL.
3. Database mengerjakan query yang sama 20 kali berturut-turut, lalu kedua puluh request menimpa kunci yang sama di cache dengan data yang sama.

Fenomena inilah yang disebut [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) (atau *thundering herd*). Di modul ini, kita mengatasinya dengan pola **single-flight coalescing** di dalam `getOrLoad`:

- Store menyimpan sebuah `Map<string, Promise<unknown>>` bernama `inFlight`.
- Ketika request pertama mengalami cache miss, ia belum memiliki entri di `inFlight`. Ia memanggil `loader()`, membungkusnya dalam sebuah `Promise`, dan menyimpannya ke `this.inFlight.set(key, work)`.
- Ketika 19 request lainnya tiba beberapa milidetik kemudian saat `work` masih berjalan, mereka melihat `this.inFlight.get(key)` sudah ada. Alih-alih memanggil `loader()` lagi, mereka cukup melakukan `await pending` pada `Promise` yang sama.
- Begitu `work` selesai (baik sukses maupun error), blok `finally` segera menghapus kunci dari `inFlight` (`this.inFlight.delete(key)`). Penghapusan di `finally` ini krusial: jika loader gagal karena gangguan sementara di database, request berikutnya harus bisa mencoba ulang memanggil loader, bukan selamanya mewarisi `Promise` yang sudah rejected.

Satu catatan arsitektural yang perlu Anda pahami secara jujur: `inFlight` berbasis `Map` di memori Node.js bekerja di level **per proses (in-process)**. Jika aplikasi NestJS berjalan di 4 container terpisah di belakang load balancer, single-flight lokal mengurangi 80 request konkuren menjadi maksimal 4 panggilan ke database (1 per container), bukan 1 panggilan global. Untuk kebanyakan kasus SaaS skala menengah, reduksi 20x–50x ini sudah sangat efektif tanpa menambah kompleksitas distributed lock di Redis (yang punya risiko deadlock atau biaya round-trip tambahan).

### Conditional request dengan HTTP `ETag` dan `304 Not Modified`

Cache di sisi server (Redis atau memori) melindungi **database**, tetapi respons HTTP `200 OK` tetap memaksa server mengirim payload JSON penuh lewat jaringan setiap kali widget pelanggan atau dashboard admin melakukan refresh. Di jaringan seluler Indonesia yang kualitas koneksinya bervariasi, mengirim ulang payload jadwal berukuran beberapa kilobyte berulang kali membuang kuota dan memperlambat rendering UI.

Standar HTTP menyediakan mekanisme validasi cache di sisi client melalui header [`ETag`](../../../05-lampiran/glosarium.md#etag) dan `If-None-Match`:

1. Saat server menyiapkan respons `GET /v1/availability`, controller menghitung sidik jari deterministik atas body JSON menggunakan hash SHA-256 yang dipotong 16 karakter hex (dibungkus tanda kutip ganda sesuai spesifikasi HTTP, misalnya `"a1b2c3d4e5f60708"`), lalu mengirimkannya di header `ETag`.
2. Client (browser atau SDK widget) menyimpan `ETag` tersebut bersama data JSON terakhir di memori/storage lokal.
3. Pada request berikutnya ke URL yang sama, client menyisipkan header `If-None-Match: "a1b2c3d4e5f60708"`.
4. Server tetap mengecek sumber cache-nya (yang sangat cepat karena hit di memori/Redis), menghitung `ETag` payload terbaru, lalu membandingkannya dengan `If-None-Match`. Jika sama persis, server membalas status **`304 Not Modified`** dengan **body kosong**. Client langsung memakai ulang salinan JSON yang sudah dimilikinya.

Perlu diingat bahwa implementasi `ETag` di controller ini bersifat **strong ETag** sederhana karena dihitung langsung dari isi JSON yang sudah diambil dari cache. Jika suatu saat Anda ingin menghindari proses serialisasi `JSON.stringify` untuk payload yang sangat besar pada setiap request hit, Anda dapat menyimpan nilai `etag` yang sudah dihitung satu kali ke dalam entri cache bersama `slots`-nya.

## Praktik

Seluruh kode praktik modul ini berada di folder [`kode/antrerapi-caching/`](kode/antrerapi-caching/). Proyek ini menggunakan NestJS 12, TypeScript dengan `strict: true` dan ESM (`"module": "nodenext"`), `ioredis`, `zod`, serta Vitest + Supertest untuk pengujian.

### Langkah 1 · Memahami struktur proyek dan dependency

Buka file konfigurasi package di `kode/antrerapi-caching/package.json` untuk melihat versi dependency yang di-pin secara eksplisit serta script build dan test yang tersedia:

```json
{
  "name": "antrerapi-caching",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:redis": "vitest run test/redis-cache.integration.spec.ts"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "ioredis": "6.2.0",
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

Perhatikan bagaimana `src/app.module.ts` merangkai modul aplikasi dengan dependency injection token `CACHE_CLOCK` dan `SLOT_LOADER`. Pemisahan token ini membuat logika waktu dan sumber data slot dapat diganti dengan mudah saat pengujian:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { AvailabilityController } from './availability.controller.js';
import { AvailabilityService, SLOT_LOADER } from './availability.service.js';
import { CACHE_CLOCK, InMemoryTtlCacheStore } from './cache.store.js';

@Module({
  controllers: [AvailabilityController],
  providers: [
    InMemoryTtlCacheStore,
    AvailabilityService,
    {
      provide: CACHE_CLOCK,
      useValue: () => new Date(),
    },
    {
      provide: SLOT_LOADER,
      useValue: async (tenantId: string) =>
        tenantId === 'barber-jaya' ? ['09:00', '10:00'] : ['10:00', '11:00', '13:00'],
    },
  ],
})
export class AppModule {}
```

Karena proyek memakai ESM (`"type": "module"` dan `"moduleResolution": "nodenext"`), setiap impor file lokal di TypeScript memakai ekstensi `.js` (misalnya `'./cache.store.js'`), dan Vitest dikonfigurasi di `vitest.config.ts` dengan `unplugin-swc` agar metadata decorator NestJS tetap terbaca saat test berjalan.

### Langkah 2 · Membentuk kunci cache multi-tenant

File `src/cache-key.ts` adalah satu-satunya tempat yang membentuk format kunci cache di seluruh aplikasi. Fungsi `buildTenantCacheKey` menerima `tenantId`, `resource`, dan `suffix`, lalu membersihkan spasi (`trim()`) dan memaksa `tenantId` menjadi huruf kecil.

Jika `tenantId` kosong atau hanya berisi spasi, fungsi ini langsung melempar `Error`. Di sisi controller maupun service, kegagalan ini mencegah data masuk ke kunci yang salah seperti `t::availability:2026-12-10:svc-potong`.

### Langkah 3 · Mengimplementasikan `CacheStorePort` dan `InMemoryTtlCacheStore`

Buka `src/cache.store.ts` untuk melihat kontrak `CacheStorePort` serta implementasi offline mock `InMemoryTtlCacheStore`:

```typescript
// File: src/cache.store.ts
import { Inject, Injectable } from '@nestjs/common';

export const CACHE_CLOCK = Symbol('CACHE_CLOCK');

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

export interface CacheStats {
  hits: number;
  misses: number;
}

export interface CacheStorePort {
  getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; cacheStatus: 'HIT' | 'MISS' }>;
  invalidateByPrefix(prefix: string): Promise<number> | number;
  getStats(): CacheStats;
}

/**
 * Offline in-memory mock untuk unit/E2E test tanpa server Redis eksternal.
 * Untuk adapter terdistribusi di production, gunakan RedisTtlCacheStore (ioredis).
 */
@Injectable()
export class InMemoryTtlCacheStore implements CacheStorePort {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private hits = 0;
  private misses = 0;

  constructor(@Inject(CACHE_CLOCK) private readonly clock: () => Date) {}

  async getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; cacheStatus: 'HIT' | 'MISS' }> {
    const now = this.clock().getTime();
    const existing = this.store.get(key);
    if (existing && now < existing.expiresAtMs) {
      this.hits += 1;
      return { value: existing.value as T, cacheStatus: 'HIT' };
    }

    this.misses += 1;

    const pending = this.inFlight.get(key);
    if (pending) {
      const value = (await pending) as T;
      return { value, cacheStatus: 'MISS' };
    }

    const work = (async () => {
      try {
        const value = await loader();
        this.store.set(key, {
          value,
          expiresAtMs: this.clock().getTime() + ttlMs,
        });
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, work);
    const value = await work;
    return { value, cacheStatus: 'MISS' };
  }

  invalidateByPrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  getStats(): CacheStats {
    return { hits: this.hits, misses: this.misses };
  }

  resetStatsAndData(): void {
    this.store.clear();
    this.inFlight.clear();
    this.hits = 0;
    this.misses = 0;
  }
}
```

Beberapa detail penting pada implementasi di atas:

- Perbandingan `now < existing.expiresAtMs` memastikan entri dianggap kedaluwarsa tepat pada milidetik `expiresAtMs`.
- `this.inFlight.set(key, work)` dipanggil tepat setelah membuat `Promise` `work` (sebelum `await work`), sehingga request paralel yang masuk pada tick event loop yang sama langsung menemukan `pending` di `inFlight`.
- `invalidateByPrefix` pada `CacheStorePort` mengembalikan `Promise<number> | number` agar bisa diimplementasikan secara sinkron oleh in-memory mock dan secara asinkron oleh adapter Redis.

### Langkah 4 · Menyediakan adapter Redis terdistribusi dengan `ioredis`

Untuk lingkungan production yang menjalankan Redis sungguhan, `src/redis-cache.store.ts` mengimplementasikan `CacheStorePort` yang sama di atas `ioredis`:

```typescript
// File: src/redis-cache.store.ts
import { Redis } from 'ioredis';
import type { CacheStats, CacheStorePort } from './cache.store.js';

/**
 * Adapter Redis terdistribusi berbasis ioredis untuk cache multi-tenant AntreRapi.
 * Menggunakan single-flight coalescing lokal dan SCAN + UNLINK agar tidak memblokir event loop Redis.
 */
export class RedisTtlCacheStore implements CacheStorePort {
  private readonly redis: Redis;
  private readonly ownsClient: boolean;
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private hits = 0;
  private misses = 0;

  constructor(redisOrUrl: Redis | string) {
    if (typeof redisOrUrl === 'string') {
      this.redis = new Redis(redisOrUrl, {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
      });
      this.ownsClient = true;
    } else {
      this.redis = redisOrUrl;
      this.ownsClient = false;
    }
  }

  async getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; cacheStatus: 'HIT' | 'MISS' }> {
    const raw = await this.redis.get(key);
    if (raw !== null) {
      this.hits += 1;
      return { value: JSON.parse(raw) as T, cacheStatus: 'HIT' };
    }

    this.misses += 1;

    const pending = this.inFlight.get(key);
    if (pending) {
      const value = (await pending) as T;
      return { value, cacheStatus: 'MISS' };
    }

    const work = (async () => {
      try {
        const value = await loader();
        await this.redis.set(key, JSON.stringify(value), 'PX', ttlMs);
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, work);
    const value = await work;
    return { value, cacheStatus: 'MISS' };
  }

  async invalidateByPrefix(prefix: string): Promise<number> {
    let cursor = '0';
    let removed = 0;
    const pattern = `${prefix}*`;

    do {
      const [nextCursor, keys] = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        removed += await this.redis.unlink(...keys);
      }
    } while (cursor !== '0');

    return removed;
  }

  getStats(): CacheStats {
    return { hits: this.hits, misses: this.misses };
  }

  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
  }

  async close(): Promise<void> {
    if (this.ownsClient) {
      await this.redis.quit();
    }
  }
}
```

Perhatikan bagaimana constructor `RedisTtlCacheStore` menerima `Redis | string` dan melacak kepemilikan koneksi lewat `ownsClient`. Jika pemanggil menyuntikkan instance `Redis` yang sudah ada (misalnya untuk berbagi koneksi atau di dalam test integrasi), `close()` tidak akan memutus koneksi milik pemanggil tersebut. Sebaliknya, jika store membuat instance `Redis` sendiri dari URL, `close()` wajib menutup koneksi dengan `quit()` agar proses Node.js bisa keluar secara bersih saat shutdown.

### Langkah 5 · Menghubungkan service, controller, dan HTTP `ETag`

Di lapisan bisnis, `src/availability.service.ts` memanfaatkan `buildTenantCacheKey` baik saat membaca maupun saat menginvalidasi cache:

```typescript
// File: src/availability.service.ts
import { Inject, Injectable } from '@nestjs/common';
import { buildTenantCacheKey } from './cache-key.js';
import { InMemoryTtlCacheStore } from './cache.store.js';

export const SLOT_LOADER = Symbol('SLOT_LOADER');
export type SlotLoaderFn = (tenantId: string, date: string, serviceId: string) => Promise<string[]>;

@Injectable()
export class AvailabilityService {
  private readonly bookedByTenantDate = new Map<string, Set<string>>();

  constructor(
    @Inject(InMemoryTtlCacheStore) private readonly cache: InMemoryTtlCacheStore,
    @Inject(SLOT_LOADER) private readonly loader: SlotLoaderFn,
  ) {}

  async getAvailability(tenantId: string, date: string, serviceId: string) {
    const key = buildTenantCacheKey(tenantId, 'availability', `${date}:${serviceId}`);
    return this.cache.getOrLoad(key, 60_000, async () => {
      const baseSlots = await this.loader(tenantId, date, serviceId);
      const booked = this.bookedByTenantDate.get(`${tenantId}:${date}`);
      if (!booked) return baseSlots;
      return baseSlots.filter((s) => !booked.has(s));
    });
  }

  createBooking(tenantId: string, date: string, slot: string) {
    const mapKey = `${tenantId}:${date}`;
    const set = this.bookedByTenantDate.get(mapKey) ?? new Set<string>();
    set.add(slot);
    this.bookedByTenantDate.set(mapKey, set);

    const invalidationPrefix = buildTenantCacheKey(tenantId, 'availability', `${date}:`);
    const invalidatedCount = this.cache.invalidateByPrefix(invalidationPrefix);
    return { tenantId, date, slot, invalidatedCount };
  }

  clearBookings(): void {
    this.bookedByTenantDate.clear();
  }
}
```

Selanjutnya, `src/availability.controller.ts` menangani resolusi header tenant (`x-tenant-slug` atau `x-tenant`), menyetel header `X-Cache` dan `ETag`, serta membalas `304 Not Modified` bila `If-None-Match` cocok:

```typescript
// File: src/availability.controller.ts
import { BadRequestException, Body, Controller, Get, HttpStatus, Inject, Post, Query, Req, Res } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { AvailabilityService } from './availability.service.js';
import { InMemoryTtlCacheStore } from './cache.store.js';

const CreateBookingSchema = z.object({
  date: z.string().min(10),
  slot: z.string().min(5),
});

interface ReqLike {
  headers: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status(code: number): ResLike;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
  send(): void;
}

@Controller('v1')
export class AvailabilityController {
  constructor(
    @Inject(AvailabilityService) private readonly availability: AvailabilityService,
    @Inject(InMemoryTtlCacheStore) private readonly cache: InMemoryTtlCacheStore,
  ) {}

  @Get('availability')
  async getAvailability(
    @Query('date') date: string,
    @Query('serviceId') serviceId: string,
    @Req() req: ReqLike,
    @Res() res: ResLike,
  ): Promise<void> {
    const tenantId = this.resolveTenant(req);
    const { value: slots, cacheStatus } = await this.availability.getAvailability(
      tenantId,
      date ?? '2026-12-10',
      serviceId ?? 'svc-potong',
    );

    const payload = { tenantId, date: date ?? '2026-12-10', serviceId: serviceId ?? 'svc-potong', slots };
    const etag = `"${createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16)}"`;

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('ETag', etag);

    const rawIfNoneMatch = req.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch) ? rawIfNoneMatch[0] : rawIfNoneMatch;
    if (ifNoneMatch === etag) {
      res.status(HttpStatus.NOT_MODIFIED).send();
      return;
    }

    res.status(HttpStatus.OK).json(payload);
  }

  @Post('bookings')
  createBooking(@Body() body: unknown, @Req() req: ReqLike) {
    const tenantId = this.resolveTenant(req);
    const parsed = CreateBookingSchema.parse(body);
    return this.availability.createBooking(tenantId, parsed.date, parsed.slot);
  }

  @Get('cache/stats')
  getStats() {
    return this.cache.getStats();
  }

  private resolveTenant(req: ReqLike): string {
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

### Langkah 6 · Memverifikasi dengan Vitest, Supertest, dan Redis integration test

Ada dua suite pengujian di folder `test/`:

1. **`test/caching.spec.ts`:** menguji seluruh pipeline NestJS (`AppModule`) secara offline memakai `InMemoryTtlCacheStore` dan override provider `CACHE_CLOCK` + `SLOT_LOADER`. Suite ini membuktikan empat hal: transisi `X-Cache: MISS` menjadi `HIT`, isolasi antara `salon-melati` dan `barber-jaya`, respons `304 Not Modified` untuk `If-None-Match`, invalidasi aktif setelah `POST /v1/bookings`, serta penggabungan 20 request paralel lewat `Promise.all` menjadi tepat 1 pemanggilan `loaderSpy`.
2. **`test/redis-cache.integration.spec.ts`:** membuktikan bahwa `RedisTtlCacheStore` benar-benar menyetel TTL di Redis (`redis.pttl`), membersihkan kunci tenant memakai `SCAN` + `UNLINK` tanpa menyentuh `barber-jaya`, menggabungkan 20 panggilan paralel menjadi 1 pemanggilan loader, serta menghormati kedaluwarsa TTL asli di Redis setelah menunggu melewati batas waktu. Suite ini memakai `describe.runIf(Boolean(redisUrl))`, sehingga aman dilewati saat dijalankan secara offline tanpa `REDIS_URL`.

### Menjalankan dan menguji

Jalankan build, typecheck, dan seluruh test offline dari PowerShell di direktori `kode\antrerapi-caching`:

```powershell
cd 03-nestjs\bagian-3-production-ready\30-caching\kode\antrerapi-caching
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode\`:

```powershell
cd 03-nestjs\bagian-3-production-ready\30-caching\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan (saat `REDIS_URL` belum diset, suite integrasi Redis otomatis dilewati):

```text
> antrerapi-caching@0.1.0 build ...\30-caching\kode\antrerapi-caching
> tsc -p tsconfig.build.json

> antrerapi-caching@0.1.0 typecheck ...\30-caching\kode\antrerapi-caching
> tsc --noEmit

> antrerapi-caching@0.1.0 test ...\30-caching\kode\antrerapi-caching
> vitest run

 ↓ test/redis-cache.integration.spec.ts (4 tests | 4 skipped)
 ✓ test/caching.spec.ts (3 tests) 598ms

 Test Files  1 passed | 1 skipped (2)
      Tests  3 passed | 4 skipped (7)

LULUS  Modul 30 NestJS (antrerapi-caching)
```

Jika Anda sudah menyalakan container `redis` dari [infra](../../../infra/README.md) pada port `6379`, Anda dapat menjalankan keempat test integrasi Redis tersebut secara langsung:

```powershell
$env:REDIS_URL = "redis://localhost:6379"
pnpm run test:redis
```

## Konvensi & best practice production

Tim backend profesional menerapkan konvensi berikut saat membawa caching ke lingkungan production:

- **Konvensi penamaan kunci seragam:** gunakan pola `t:{tenantId}:{domain}:{identifier}` (misalnya `t:salon-melati:availability:2026-12-10:svc-potong`). Pola bertingkat dengan pemisah titik dua memudahkan pemantauan memori per tenant di Redis Insight maupun penghapusan selektif berdasarkan prefix.
- **Tambahkan TTL jitter untuk kunci massal:** jika Anda melakukan *cache warming* untuk 500 tenant sekaligus pada pukul 00:00 dengan TTL persis 60 detik, ke-500 kunci itu akan kedaluwarsa di detik yang sama dan memicu gelombang stampede serentak. Tambahkan angka acak kecil (misalnya `60_000 + Math.floor(Math.random() * 5_000)`) agar beban refresh tersebar merata.
- **Tetapkan batas memori dan kebijakan eviction Redis:** di production, Redis harus memiliki konfigurasi `maxmemory` dan `maxmemory-policy` yang jelas (umumnya `allkeys-lru` atau `volatile-lru`) agar Redis tidak pernah kehabisan RAM dan mati mendadak (`OOM`) saat traffic melonjak.
- **Pantau hit ratio dan graceful degradation:** ekspos metrik `hits` dan `misses` ke sistem monitoring (Prometheus/OpenTelemetry). Hit ratio di bawah 70% untuk endpoint baca yang sering diakses menandakan TTL terlalu singkat atau kunci terlalu granular. Selain itu, siapkan fallback: jika Redis sedang tidak dapat dijangkau sementara, endpoint availability sebaiknya tetap bisa membaca langsung ke database (dengan circuit breaker/rate limit) alih-alih melempar `500 Internal Server Error` untuk seluruh tenant.
- **Pisahkan koneksi dan timeout:** atur `maxRetriesPerRequest` dan `connectTimeout` pada klien `ioredis` agar gangguan jaringan Redis cepat terdeteksi tanpa menggantung event loop HTTP NestJS terlalu lama.

> [!IMPORTANT]
> **Di production:** Gunakan store Redis terdistribusi (`RedisTtlCacheStore` atau `@nestjs/cache-manager` dengan adapter Redis) agar seluruh instance aplikasi berbagi state cache yang sama. Pasang TTL pendek (30–60 detik) pada data dinamis seperti `GET /v1/availability`, lakukan invalidasi aktif saat booking dibuat, dijadwalkan ulang, atau dibatalkan, dan jangan pernah men-cache endpoint privat pengguna tanpa memasukkan `tenantId` dan `userId` ke dalam kunci.

## Kesalahan umum (anti-pattern)

### 1. Memakai `CacheInterceptor` bawaan tanpa memisahkan `tenantId`

NestJS menyediakan `@UseInterceptors(CacheInterceptor)` untuk men-cache respons controller secara otomatis. Secara default, interceptor ini membentuk kunci cache hanya dari path URL dan query string.

```typescript
// File: availability.controller.ts (salah)
@UseInterceptors(CacheInterceptor)
@Get('availability')
async getAvailability(@Query('date') date: string, @Query('serviceId') serviceId: string) {
  // Kunci default NestJS hanya: "/v1/availability?date=2026-12-10&serviceId=svc-potong"
  return this.availability.getByQuery(date, serviceId);
}
```

Akibatnya: saat `salon-melati` memanggil endpoint lebih dulu, respons jadwal `salon-melati` tersimpan pada kunci URL tersebut. Ketika pengunjung `barber-jaya` membuka halaman mereka beberapa detik kemudian, server langsung mengembalikan jadwal milik `salon-melati` (cross-tenant cache poisoning).

```typescript
// File: src/availability.service.ts (benar)
const key = buildTenantCacheKey(tenantId, 'availability', `${date}:${serviceId}`);
return this.cache.getOrLoad(key, 60_000, async () => {
  const baseSlots = await this.loader(tenantId, date, serviceId);
  // ...
});
```

> [!WARNING]
> **Jebakan:** Jika Anda tetap ingin memakai `CacheInterceptor` bawaan NestJS di endpoint bertenant, Anda **wajib** membuat subclass `TenantCacheInterceptor extends CacheInterceptor` dan meng-override metode `trackBy(context: ExecutionContext)` agar menyertakan `tenantId` dari request header/JWT. Jika tidak, header `X-Tenant-Slug` akan diabaikan sepenuhnya oleh interceptor!

### 2. Lupa menginvalidasi cache setelah mutasi booking

Pengembang sering fokus mempercepat endpoint `GET`, lalu lupa bahwa endpoint `POST`, `PATCH`, atau `DELETE` memengaruhi data yang sudah tersimpan di cache.

```typescript
// File: availability.service.ts (salah)
createBooking(tenantId: string, date: string, slot: string) {
  const mapKey = `${tenantId}:${date}`;
  const set = this.bookedByTenantDate.get(mapKey) ?? new Set<string>();
  set.add(slot);
  this.bookedByTenantDate.set(mapKey, set);
  return { tenantId, date, slot };
}
```

Akibatnya: slot `10:00` yang baru saja dibooking tetap muncul sebagai "tersedia" di widget hingga TTL berakhir. Pelanggan berikutnya yang mencoba memilih jam `10:00` akan terkena error konflik `409 Conflict` saat submit, yang merusak pengalaman pengguna.

```typescript
// File: src/availability.service.ts (benar)
createBooking(tenantId: string, date: string, slot: string) {
  const mapKey = `${tenantId}:${date}`;
  const set = this.bookedByTenantDate.get(mapKey) ?? new Set<string>();
  set.add(slot);
  this.bookedByTenantDate.set(mapKey, set);

  const invalidationPrefix = buildTenantCacheKey(tenantId, 'availability', `${date}:`);
  const invalidatedCount = this.cache.invalidateByPrefix(invalidationPrefix);
  return { tenantId, date, slot, invalidatedCount };
}
```

### 3. Memanggil `REDIS KEYS *` dan `DEL` massal di production

Saat ingin menghapus semua cache milik satu tenant atau satu tanggal, pendekatan tercepat yang sering dicoba adalah mengambil daftar kunci dengan `KEYS`.

```typescript
// File: redis-cache.store.ts (salah)
async invalidateByPrefix(prefix: string): Promise<number> {
  // Memblokir single-thread Redis saat keyspace besar!
  const keys = await this.redis.keys(`${prefix}*`);
  if (keys.length === 0) return 0;
  return this.redis.del(...keys);
}
```

Akibatnya: seluruh operasi Redis (termasuk session, rate limiter, dan job queue BullMQ yang berada di cluster Redis yang sama) ikut terhenti selama `KEYS` memindai jutaan entri, dan `DEL` menahan thread utama saat membebaskan memori payload berukuran besar.

```typescript
// File: src/redis-cache.store.ts (benar)
async invalidateByPrefix(prefix: string): Promise<number> {
  let cursor = '0';
  let removed = 0;
  const pattern = `${prefix}*`;

  do {
    const [nextCursor, keys] = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
    cursor = nextCursor;
    if (keys.length > 0) {
      removed += await this.redis.unlink(...keys);
    }
  } while (cursor !== '0');

  return removed;
}
```

### 4. Menyimpan `Promise` di `inFlight` tanpa blok `finally`

Saat menulis mekanisme single-flight sendiri, pengembang terkadang hanya menghapus kunci dari `inFlight` setelah `await loader()` berhasil.

```typescript
// File: cache.store.ts (salah)
const work = (async () => {
  const value = await loader();
  this.store.set(key, { value, expiresAtMs: this.clock().getTime() + ttlMs });
  this.inFlight.delete(key); // Tidak pernah jalan jika loader() melempar error!
  return value;
})();
```

Akibatnya: jika koneksi database sempat putus sesaat dan `loader()` melempar exception, kunci tersebut akan tertinggal selamanya di `inFlight` dengan `Promise` berstatus rejected. Semua request berikutnya untuk kunci yang sama akan langsung gagal permanen tanpa pernah memanggil `loader()` lagi sampai server di-restart.

```typescript
// File: src/cache.store.ts (benar)
const work = (async () => {
  try {
    const value = await loader();
    this.store.set(key, {
      value,
      expiresAtMs: this.clock().getTime() + ttlMs,
    });
    return value;
  } finally {
    this.inFlight.delete(key);
  }
})();
```

## Di dunia nyata

Di platform **AntreRapi (PT Antre Rapi Nusantara)**, pola traffic antar-tenant sangat tidak merata (*noisy neighbor*): pada jam biasa, `barber-jaya` mungkin hanya menerima 5 request per menit, sedangkan `salon-melati` atau `klinik-senja` bisa menerima ratusan request per detik ketika influencer lokal mempromosikan layanan mereka. Dengan memisahkan seluruh kunci menggunakan awalan `t:{tenantId}:`, tim operasional dapat mengaudit pemakaian memori Redis per tenant dan membebaskan cache milik satu tenant bermasalah tanpa mengganggu tenant lain.

Selain performa, caching di sistem SaaS juga bersinggungan langsung dengan kepatuhan privasi data (seperti UU Pelindungan Data Pribadi). Jika aplikasi men-cache data yang memuat informasi pribadi pelanggan (bukan sekadar daftar jam slot anonim), tim harus mencatat lokasi kunci cache tersebut ke dalam peta data pribadi agar proses anonimisasi atau penghapusan akun pelanggan ikut menginvalidasi kunci terkait, bukan membiarkan data lama bertahan di Redis.

## Latihan

Setiap latihan di bawah ini memiliki solusi referensi yang dapat dijalankan langsung dengan `node --test` pada folder [`solusi/`](solusi/):

1. **[Dasar]** Implementasikan fungsi `buildTenantCacheKey(tenantId, resource, suffix)` di [`solusi/latihan-1/`](solusi/latihan-1/README.md) yang menormalisasi `tenantId` ke huruf kecil, menyusun format `t:{tenantId}:{resource}:{suffix}`, dan melempar `Error` jika `tenantId` kosong atau hanya spasi.
   - *Kriteria selesai:* menjalankan `node --test .\tenant-cache-key.test.ts` di folder `solusi/latihan-1/` lulus tanpa error.
2. **[Menengah]** Bangun kelas `TtlCacheAside<T>` di [`solusi/latihan-2/`](solusi/latihan-2/README.md) dengan metode `getOrLoad(key, ttlMs, nowMs, loader)` yang menerima parameter waktu `nowMs` agar masa kedaluwarsa TTL dapat diuji secara deterministik tanpa menunggu waktu nyata.
   - *Kriteria selesai:* menjalankan `node --test .\ttl-cache-aside.test.ts` di folder `solusi/latihan-2/` lulus dan membuktikan `loader` dipanggil tepat 2 kali (sebelum dan sesudah TTL habis).
3. **[Menengah]** Implementasikan helper `createSingleFlight()` di [`solusi/latihan-3/`](solusi/latihan-3/README.md) menggunakan `Map<string, Promise<unknown>>` dan blok `finally` sehingga panggilan paralel untuk kunci yang sama hanya mengeksekusi `loader` satu kali.
   - *Kriteria selesai:* menjalankan `node --test .\single-flight.test.ts` di folder `solusi/latihan-3/` lulus untuk 10 pemanggilan `Promise.all` dengan jumlah eksekusi `loader` sama dengan `1`.
4. **[Tantangan]** Buat pasangan fungsi `computeEtag(payload)` (hash SHA-256 16 karakter hex berbalut tanda kutip ganda) dan `isNotModified(ifNoneMatch, etag)` di [`solusi/latihan-4/`](solusi/latihan-4/README.md) untuk mendukung respons HTTP `304 Not Modified`.
   - *Kriteria selesai:* menjalankan `node --test .\etag-helper.test.ts` di folder `solusi/latihan-4/` lulus untuk perbandingan ETag yang cocok maupun tidak cocok.

## Ringkasan

- **Kunci cache multi-tenant wajib diawali `t:{tenantId}:`** dan divalidasi lewat satu helper terpusat (`buildTenantCacheKey`) agar data antar-usaha tidak pernah tertukar.
- **Pisahkan kontrak dan implementasi melalui `CacheStorePort`:** gunakan `InMemoryTtlCacheStore` (dengan `CACHE_CLOCK`) sebagai mock offline untuk unit/E2E test cepat, dan `RedisTtlCacheStore` (`ioredis`) untuk cache terdistribusi di production.
- **Kombinasikan invalidasi aktif dan TTL pendek (30–60 detik):** invalidasi setelah mutasi booking menjaga slot tetap akurat seketika, sementara TTL menjadi jaring pengaman jika invalidasi gagal.
- **Gunakan `SCAN` + `UNLINK` (atau key versioning), bukan `KEYS *`:** agar thread tunggal Redis tidak terblokir saat membersihkan cache per prefix tenant.
- **Proteksi stampede dengan single-flight coalescing (`inFlight` `Map` + `finally`):** mencegah puluhan request konkuren menghantam database saat kunci baru kedaluwarsa.
- **Manfaatkan `ETag` dan `If-None-Match`:** mengembalikan `304 Not Modified` berbody kosong saat payload jadwal tidak berubah.

## Referensi resmi

- [NestJS Documentation: Caching](https://docs.nestjs.com/techniques/caching)
- [MDN Web Docs: ETag HTTP Header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/ETag)
- [MDN Web Docs: If-None-Match HTTP Header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/If-None-Match)
- [Redis Docs: Cache Invalidation](https://redis.io/glossary/cache-invalidation/)
- [Redis Commands: SCAN](https://redis.io/commands/scan/)
- [Redis Commands: UNLINK](https://redis.io/commands/unlink/)
- [ioredis GitHub Repository & Documentation](https://github.com/redis/ioredis)

## Checkpoint capstone

Terapkan konsep dan pola dari modul ini ke [capstone AntreRapi](../../capstone-saas-booking/README.md) pada milestone **M2**:

- [ ] `GET /v1/availability` di-cache di Redis dengan kunci berawalan `t:{tenantId}:`; tidak ada kunci cache tanpa prefix tenant.
- [ ] Membuat, menjadwal ulang, atau membatalkan booking menginvalidasi kunci cache tanggal terkait secara non-blocking (`SCAN` + `UNLINK` atau key versioning) setelah transaksi commit.
- [ ] Lonjakan request konkuren pada kunci availability yang kosong atau kedaluwarsa terlindungi oleh single-flight coalescing.
- [ ] Endpoint `GET /v1/availability` menyertakan header `ETag` dan mendukung `If-None-Match` (`304 Not Modified`) serta terverifikasi oleh automated test.

---

← [29 · Testing lanjutan](../29-testing-lanjutan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) →
