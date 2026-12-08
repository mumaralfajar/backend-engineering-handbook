<!-- status:draft -->
# Modul 20 · REST API: routing, DTO, pagination & versioning

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam

Pada modul sebelumnya kamu sudah memisahkan konfigurasi aplikasi berdasarkan environment dengan validasi skema di startup. Sekarang fondasi tersebut bertemu kontrak HTTP publik yang dikonsumsi browser, aplikasi mobile, dan webhook mitra. Di NestJS, sebuah endpoint [REST](../../../05-lampiran/glosarium.md#rest) bukan sekadar fungsi yang mengembalikan objek JSON: setiap rute menentukan kontrak jangka panjang berupa bentuk payload, status kode HTTP, header respons, strategi penelusuran data besar, serta jalur evolusi kontrak ketika klien lama belum siap bermigrasi.

Studi kasus **PT AntreRapi Nusantara (AntreRapi)** — SaaS booking multi-tenant dengan tenant `salon-melati` di zona waktu WIB (`Asia/Jakarta`) dan `studio-senja` di zona waktu WITA (`Asia/Makassar`) — memperlihatkan kebutuhan nyata tersebut. Endpoint katalog layanan harus menyembunyikan margin internal perusahaan (`internalMarginBps`), menserialisasikan nilai rupiah utuh bertipe [`bigint`](../../../05-lampiran/glosarium.md#bigint) (`priceIdr`) tanpa kehilangan presisi, mencegah manipulasi field sensitif lewat payload, menyajikan daftar layanan dengan offset maupun cursor pagination yang stabil, serta melayani klien v1 dan v2 secara berdampingan.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, kamu mampu:

1. Merancang [controller](../../../05-lampiran/glosarium.md#controller) NestJS dengan dekorator `@Controller`, `@Get`, `@Post`, `@Param`, `@Query`, dan `@Body` serta menyusun urutan [route](../../../05-lampiran/glosarium.md#route) agar jalur statis dan dinamis tidak saling bertabrakan.
2. Menentukan status kode HTTP dan header respons secara idiomatis menggunakan `@HttpCode`, `@Header`, serta `@Res({ passthrough: true })` tanpa mematikan pipeline respons NestJS.
3. Membentuk respons menggunakan fungsi pemetaan [DTO](../../../05-lampiran/glosarium.md#dto) eksplisit untuk mencegah kebocoran data internal, menghindari kerentanan [mass assignment](../../../05-lampiran/glosarium.md#mass-assignment), dan melakukan [serialization](../../../05-lampiran/glosarium.md#serialization) aman untuk nominal rupiah `bigint`.
4. Membandingkan dan mengimplementasikan [offset pagination](../../../05-lampiran/glosarium.md#offset-pagination) dan [keyset pagination](../../../05-lampiran/glosarium.md#keyset-pagination) berbasis Base64Url bersama filtering tenant/kategori dan sorting berbasis allow-list.
5. Mengaktifkan [API versioning](../../../05-lampiran/glosarium.md#api-versioning) lintas strategi (`URI`, `HEADER`, `MEDIA_TYPE`, dan `VERSION_NEUTRAL`) menggunakan NestJS 12 ESM (`"type": "module"`).

## Konsep

### 1. Siklus request HTTP dan urutan routing pada NestJS 12

Di NestJS, adapter HTTP default (`@nestjs/platform-express`) mendaftarkan setiap handler metode controller ke tabel router Express 5 saat bootstrap modul berlangsung. Berbeda dari handler Express polos tempat kita menulis `app.get(...)` secara prosedural, NestJS membaca metadata dekorator kelas (`@Controller('services')`) dan dekorator metode (`@Get()`, `@Get('cursor')`, `@Get(':id')`) melalui `reflect-metadata`, lalu membangun jalur pipeline yang terprediksi. Saat aplikasi boot, `RoutesResolver` memetakan prefix controller bersama prefix versi (jika mode URI aktif) sebelum mengikat setiap fungsi handler ke adapter HTTP underlying.

Urutan deklarasi metode di dalam kelas controller berdampak langsung pada kecocokan rute. Ketika dua rute berada pada tingkat path yang sama — misalnya rute statis `GET /v1/services/cursor` dan rute dinamis `GET /v1/services/:id` — Express mencocokkan rute sesuai urutan pendaftaran. Jika `@Get(':id')` ditulis lebih dulu daripada `@Get('cursor')`, permintaan ke `/v1/services/cursor` akan dianggap mencari layanan dengan `id = "cursor"` dan berujung pada `404 Not Found`. Karena itu, rute statis wajib dideklarasikan sebelum rute berparameter pada segmen yang sama, sementara rute tanpa parameter versi (`VERSION_NEUTRAL`) seperti `/services/ping` didaftarkan agar probe infrastruktur selalu bisa mengakses kesehatan layanan tanpa terpengaruh perubahan versi API.

```mermaid
flowchart TD
  Client["Client HTTP Request"] --> Adapter["Express 5 Adapter (NestJS 12)"]
  Adapter --> VersionResolver["Version Extractor (URI / Header / Media Type / Neutral)"]
  VersionResolver --> RouteMatch["Route Matcher (@Controller + Urutan Handler)"]
  RouteMatch --> ParamBind["Parameter Binding (@Param, @Query, @Body, @Res passthrough)"]
  ParamBind --> DomainSvc["ServiceCatalogService (Filter, Allow-list Sort, Keyset / Offset)"]
  DomainSvc --> Mapper["Explicit DTO Mapper (toServiceV1 / toServiceV2, bigint -> string)"]
  Mapper --> HttpReply["HTTP Response (Status Code + Header Location + JSON)"]
```

### 2. Parameter binding, status code, dan header dengan passthrough

NestJS memisahkan ekstraksi input HTTP lewat parameter decorator agar kode controller fokus pada orkestrasi alih-alih parsing mentah:

- `@Param('id')` mengekstrak segmen path dinamis seperti `svc-001` dari URL. Di produksi, pastikan segmen yang diekstrak langsung diverifikasi atau diteruskan ke pencarian deterministik tanpa mengasumsikan nilai selalu bersih.
- `@Query('sort')` membaca string query tunggal dari URL; tipe dasarnya selalu `string | undefined`, bahkan ketika klien mengirim `?page=abc` atau `?size=-5`. Karena itu, parameter numerik seperti `page` dan `size` wajib divalidasi dengan regex digit penuh sebelum dikonversi memakai `Number.parseInt`, sebab `Number.parseInt('2abc', 10)` di JavaScript diam-diam menghasilkan `2` alih-alih menolak input rusak.
- `@Body()` membaca body JSON yang sudah diurai oleh middleware `express.json()` bawaan NestJS.

Pemilihan status kode HTTP yang akurat membantu klien dan gateway memahami hasil operasi tanpa menebak-nebak isi JSON. Operasi baca memakai `200 OK`, sedangkan pembuatan resource baru melalui `@Post()` selayaknya mengembalikan `201 Created` (melalui `@HttpCode(HttpStatus.CREATED)`) disertai header `Location` yang menunjuk URI kanonik resource baru tersebut, serta `204 No Content` bila sebuah mutasi sengaja tidak mengirimkan payload respons. Untuk header bernilai konstan seperti `X-Service-Catalog`, dekorator `@Header('X-Service-Catalog', 'AntreRapi')` cukup deklaratif dan ringkas. Namun untuk header dinamis seperti `Location: /v1/services/svc-009` yang ID-nya baru terbentuk setelah `create()` selesai, kita membutuhkan akses objek respons lewat `@Res({ passthrough: true })`.

Opsi `{ passthrough: true }` sangat menentukan. Tanpa opsi ini, NestJS menganggap handler mengambil alih kendali penuh atas stream HTTP: nilai return method controller akan diabaikan dan respons menggantung kecuali kamu memanggil `res.json(...)` secara manual. Dengan memanggil `res.json(...)` secara manual, interceptor global, class serializer, dan mekanisme standar lain ikut dilewati. Dengan `{ passthrough: true }`, kita menyuntikkan interface minimal seperti `HeaderWriter` yang hanya memiliki `setHeader(name, value)` sambil membiarkan NestJS tetap menserialisasikan nilai balik DTO menjadi JSON. Pendekatan interface minimal ini juga menghindarkan ketergantungan penuh pada tipe objek Express internal ketika unit test hanya memeriksa pemanggilan header.

### 3. DTO shaping, mencegah mass assignment, dan serialisasi bigint

Di TypeScript, `interface` atau `type` hanya ada pada waktu kompilasi dan menghilang seluruhnya saat dikompilasi menjadi JavaScript ESM. Karena itu, keamanan batas kontrak API tidak cukup mengandalkan anotasi tipe TypeScript pada parameter `@Body() body: CreateServiceBody`: klien tetap bisa mengirim JSON berlebih berisi `"internalMarginBps": 9999` atau `"id": "svc-001"` di runtime. Ketika beban JSON itu diurai oleh Express, seluruh properti ekstra tetap menempel pada objek `body`.

Apabila kode service melakukan `{ ...body }` atau langsung menyebarkan objek input ke entity penyimpanan maupun ORM, terjadilah [mass assignment](../../../05-lampiran/glosarium.md#mass-assignment). Penyerang dapat menimpa kolom internal seperti persentase komisi, status verifikasi tenant, atau milik tenant lain (`tenant` tujuan). Di AntreRapi, setiap pembuatan layanan baru mengekstrak secara eksplisit hanya field yang diizinkan (`tenant`, `code`, `name`, `category`, `durationMinutes`, `priceIdr`), memvalidasi nilainya satu per satu, sementara `id`, `timeZone`, `internalMarginBps`, dan `createdAtUtc` selalu dihitung di sisi server menggunakan tabel pemetaan tenant (`TENANT_TIMEZONES`) dan `Clock` yang disuntikkan via dependency injection.

Prinsip [mapping](../../../05-lampiran/glosarium.md#mapping) yang sama berlaku pada arah keluar (outbound response). Entitas domain `BookingServiceEntity` menyimpan `internalMarginBps` untuk kalkulasi komisi internal dan menyimpan `priceIdr` sebagai `bigint` agar perhitungan rupiah utuh bernilai besar atau hasil agregasi ledger tidak pernah terkena galat pembulatan floating-point IEEE 754 `number` di atas `Number.MAX_SAFE_INTEGER`. Jika controller langsung mengembalikan entitas domain, dua masalah serius terjadi sekaligus:

1. `JSON.stringify` bawaan V8/Express langsung melempar `TypeError: Do not know how to serialize a BigInt` sehingga seluruh endpoint gagal `500 Internal Server Error`.
2. Jika entitas disebar mentah dengan operator spread atau workaround global, kolom sensitif `internalMarginBps` ikut terkirim dan dapat terbaca lewat tab Network browser.

Solusi bersih dan cepat tanpa ketergantungan reflection runtime tambahan adalah fungsi pemetaan murni (`toServiceV1`, `toServiceV2`) yang memilih field publik secara eksplisit dan memanggil `entity.priceIdr.toString()`. Selain mudah diuji sebagai fungsi murni tanpa bootstrap NestJS, pemisahan ini mempermudah evolusi kontrak: v1 menyajikan `priceIdr` di level root, sedangkan v2 membungkus struktur `pricing: { amountIdr, currency: 'IDR' }` untuk mendukung pemekaran mata uang di masa depan tanpa mengubah satu baris pun di `ServiceCatalogService`.

> [!NOTE]
> **Yang baru di versi berikutnya:** NestJS 12 berjalan di atas ekosistem Node.js modern dengan dukungan penuh native ES Modules (`"type": "module"`) serta kompatibilitas Express 5 dan Fastify 5. Express 5 memperketat validasi sintaks path router (`path-to-regexp` v8) dan menolak pola wildcard ambigu yang dulu ditoleransi di Express 4, sehingga penamaan segmen path eksplisit seperti `services/ping`, `services/cursor`, dan `services/:id` menjadi jauh lebih penting. Sementara itu, proyek template modul ini juga memanfaatkan TypeScript `7.0.2` (`tsc`) dan `@swc/core` untuk kompilasi dan eksekusi test Vitest yang cepat tanpa kehilangan akurasi tipe.

### 4. Pagination, filtering, dan sorting yang aman

Ketika data katalog layanan atau riwayat transaksi AntreRapi tumbuh dari puluhan menjadi jutaan baris, endpoint koleksi wajib membatasi jumlah baris per respons. Terdapat dua pola [pagination](../../../05-lampiran/glosarium.md#pagination) utama dengan trade-off berbeda:

| Aspek | Offset pagination (`page` & `size`) | Keyset / Cursor pagination (`after` & `size`) |
| :--- | :--- | :--- |
| Mekanisme | Melewati `(page - 1) * size` baris awal | Menyaring `WHERE id > afterId` dengan indeks urut |
| Kompleksitas | Semakin lambat saat `page` sangat besar | Konstan $O(\log N)$ memakai indeks B-tree |
| Stabilitas data baru | Berisiko memunculkan baris duplikat atau terlewat saat insert terjadi di tengah scroll | Stabil terhadap insert baru di awal feed |
| Lompat halaman acak | Mendukung langsung navigasi ke halaman ke-N | Hanya maju/mundur berurutan (infinite scroll) |
| Metadata total | Umumnya menyertakan `totalItems` dan `totalPages` | Cukup flag `hasMore` lewat teknik `limit + 1` |

Pada **offset pagination**, pengguna admin dashboard AntreRapi bisa melompat dari halaman 1 ke halaman 5 sembari memfilter `?tenant=salon-melati&category=hair&sort=price:desc`. Di balik layar pada database relasional, query `OFFSET 100000 LIMIT 20` sebenarnya tetap membaca 100.020 baris pertama lalu membuang 100.000 baris awal sebelum mengirim 20 baris tersisa ke NestJS. Selain penurunan performa, penyisipan data baru di halaman 1 membuat seluruh baris bergeser satu posisi sehingga pengguna melihat baris yang sama muncul kembali saat berpindah ke halaman 2. Agar parameter `sort` tidak disalahgunakan untuk menebak kolom internal atau mengurutkan kolom tanpa indeks, `ServiceCatalogService` memvalidasi nilai `sort` terhadap `ALLOWED_SORTS` (`id:asc`, `id:desc`, `price:asc`, `price:desc`, `duration:asc`, `duration:desc`). Nilai di luar daftar langsung ditolak dengan `400 Bad Request` (`BadRequestException`).

Perhatikan juga detail halus TypeScript pada pembandingan `bigint`: fungsi komparator `Array.prototype.sort` harus mengembalikan `number` negatif, nol, atau positif. Mengembalikan hasil pengurangan `a.priceIdr - b.priceIdr` menghasilkan `bigint`, yang dilarang oleh TypeScript dan akan gagal saat konversi angka. Komparator yang benar membandingkan `a.priceIdr < b.priceIdr ? -1 : a.priceIdr > b.priceIdr ? 1 : ...` diikuti tie-breaker deterministik `a.id.localeCompare(b.id)`. Tanpa tie-breaker unik, dua layanan dengan harga identik dapat bertukar urutan antar pemanggilan sehingga hasil pagination menjadi tidak konsisten.

Pada [cursor pagination](../../../05-lampiran/glosarium.md#cursor-pagination), alih-alih mengekspos ID mentah dan membiarkan client merangkai offset sendiri, kita mengenkode kunci posisi sebagai token Base64Url opaque (`id:svc-003` -> `aWQ6c3ZjLTAwMw`). Format Base64Url memakai karakter ramah URL tanpa tanda `+`, `/`, atau padding `=` sehingga aman disisipkan ke query string tanpa rentan rusak oleh encoding ganda. Untuk mengetahui apakah masih ada halaman berikutnya tanpa mengeksekusi operasi `COUNT(*)` terpisah yang mahal, server mengambil `size + 1` baris. Bila jumlah baris yang kembali lebih dari `size`, `hasMore` bernilai `true` dan token `nextCursor` dibentuk dari baris ke-`size`; bila tidak, `hasMore` bernilai `false` dan `nextCursor` bernilai `null`. Ketika cursor dikirim kembali, `decodeCursor` melakukan pemeriksaan bolak-balik kanonik (`Buffer.from(raw, 'utf8').toString('base64url') === cursor`) agar token rusak langsung ditolak dengan `400 Bad Request`.

### 5. Strategi API versioning pada NestJS

Setiap API publik pasti berubah. Menghapus atau mengganti tipe field langsung pada endpoint yang sudah dipakai aplikasi seluler atau mitra eksternal akan memutus integrasi mereka secara mendadak. NestJS menyediakan dukungan native untuk empat mode [API versioning](../../../05-lampiran/glosarium.md#api-versioning) melalui `app.enableVersioning(...)` dan dekorator `@Version(...)`:

1. **URI Versioning (`VersioningType.URI`)**: menyisipkan versi sebagai prefix path (`/v1/services` dan `/v2/services`). Paling mudah dipahami, diuji lewat browser atau `curl`, serta ramah terhadap cache HTTP CDN standar karena tiap versi memiliki URL unik secara alami.
2. **Header Versioning (`VersioningType.HEADER`)**: mempertahankan URL `/services` yang bersih dan membaca versi dari header khusus seperti `X-Api-Version: 2`. Ketika memakai mode ini atau Media Type di belakang proxy/CDN, server wajib mengirimkan header respons `Vary: X-Api-Version` agar cache tidak mencampuradukkan respons v1 ke klien v2.
3. **Media Type Versioning (`VersioningType.MEDIA_TYPE`)**: menegosiasikan versi melalui header `Accept` standar HTTP (misalnya `Accept: application/json;v=2` atau `Accept: application/vnd.antrerapi+json;v=2`), sesuai gaya content negotiation REST murni.
4. **Custom Versioning (`VersioningType.CUSTOM`)**: menggunakan fungsi ekstraktor kustom jika versi disimpan di subdomain, token autentikasi, atau kombinasi parameter.

Di samping itu, simbol `VERSION_NEUTRAL` memungkinkan endpoint tertentu — seperti `/services/ping` atau health probe — diakses tanpa prefix `/v1` maupun header versi apa pun, meskipun URI atau Header versioning aktif secara global. Kamu juga dapat memakai array versi seperti `@Version(['1', '2'])` apabila kontrak suatu endpoint tetap identik pada dua versi berurutan. Keunggulan arsitektur NestJS adalah cukup satu kelas controller dengan `@Version('1')`, `@Version('2')`, dan `@Version(VERSION_NEUTRAL)` yang dapat dijalankan dalam mode URI, Header, maupun Media Type hanya dengan mengganti konfigurasi bootstrap aplikasi. Saat merencanakan pensiun kontrak lama, tim API lazim menyertakan header `Deprecation` serta `Sunset` agar integrator mendapat peringatan terprogram jauh sebelum endpoint v1 dimatikan.

## Praktik

Sekarang mari bangun API katalog layanan **AntreRapi** di direktori [antrerapi-rest](kode/antrerapi-rest/package.json). Seluruh proyek menggunakan Node.js ES Modules murni (`"type": "module"`), import relatif berakhiran `.js`, serta deklarasi field kelas eksplisit (tanpa constructor parameter properties) agar kompatibel dengan tooling TypeScript modern maupun mode `erasableSyntaxOnly` bila diaktifkan.

### Langkah 1: Konfigurasi package.json, TypeScript ESM, dan Vitest

Buat manifes proyek pada [package.json](kode/antrerapi-rest/package.json) yang mengunci versi NestJS 12 (`12.6.3`), TypeScript `7.0.2`, dan Vitest `5.1.2`:

```json
{
  "name": "belajar-rest-nestjs",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/main.js",
    "smoke": "node dist/smoke.js",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2"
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

Lengkapi [tsconfig.json](kode/antrerapi-rest/tsconfig.json) dengan `"module": "nodenext"`, `"moduleResolution": "nodenext"`, `"experimentalDecorators": true`, `"emitDecoratorMetadata": true`, serta `"types": ["node"]`, lalu pisahkan build produksi via [tsconfig.build.json](kode/antrerapi-rest/tsconfig.build.json) agar folder `test` tidak ikut terkompilasi ke `dist/`. Flag `"types": ["node"]` memastikan `tsc --noEmit` langsung mengenali modul bawaan Node seperti `Buffer` secara konsisten saat kompilasi ESM di TypeScript 7.0. Konfigurasi test Vitest di [vitest.config.ts](kode/antrerapi-rest/vitest.config.ts) memakai `unplugin-swc` agar metadata dekorator tetap dihasilkan selama eksekusi test:

```ts
// File: antrerapi-rest/vitest.config.ts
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

### Langkah 2: Kontrak DTO dan mapper eksplisit v1 vs v2

Definisikan model domain internal, tipe kontrak DTO v1 dan v2, serta mapper murni di [service.types.ts](kode/antrerapi-rest/src/services/service.types.ts). Perhatikan bagaimana `internalMarginBps` tidak pernah masuk ke `ServiceDtoV1` maupun `ServiceDtoV2`, dan `priceIdr` diubah menjadi string melalui `.toString()`:

```ts
// File: antrerapi-rest/src/services/service.types.ts
export type TenantSlug = 'salon-melati' | 'studio-senja';
export type TenantTimeZone = 'Asia/Jakarta' | 'Asia/Makassar';

export interface BookingServiceEntity {
  id: string;
  tenant: TenantSlug;
  timeZone: TenantTimeZone;
  code: string;
  name: string;
  category: string;
  durationMinutes: number;
  priceIdr: bigint;
  internalMarginBps: number;
  createdAtUtc: string;
}

export interface ServiceDtoV1 {
  id: string;
  tenant: TenantSlug;
  timeZone: TenantTimeZone;
  code: string;
  name: string;
  category: string;
  durationMinutes: number;
  priceIdr: string;
  createdAtUtc: string;
}

export interface ServiceDtoV2 {
  id: string;
  tenant: TenantSlug;
  timeZone: TenantTimeZone;
  code: string;
  name: string;
  category: string;
  durationMinutes: number;
  pricing: {
    amountIdr: string;
    currency: 'IDR';
  };
  createdAtUtc: string;
}

export interface CreateServiceBody {
  tenant?: unknown;
  code?: unknown;
  name?: unknown;
  category?: unknown;
  durationMinutes?: unknown;
  priceIdr?: unknown;
}

export interface OffsetPageDto<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  sort: string;
}

export interface CursorPageDto<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  size: number;
}

export function toServiceV1(entity: BookingServiceEntity): ServiceDtoV1 {
  return {
    id: entity.id,
    tenant: entity.tenant,
    timeZone: entity.timeZone,
    code: entity.code,
    name: entity.name,
    category: entity.category,
    durationMinutes: entity.durationMinutes,
    // bigint diserialisasikan secara eksplisit agar JSON.stringify tidak melempar TypeError.
    priceIdr: entity.priceIdr.toString(),
    createdAtUtc: entity.createdAtUtc,
  };
}

export function toServiceV2(entity: BookingServiceEntity): ServiceDtoV2 {
  return {
    id: entity.id,
    tenant: entity.tenant,
    timeZone: entity.timeZone,
    code: entity.code,
    name: entity.name,
    category: entity.category,
    durationMinutes: entity.durationMinutes,
    pricing: {
      amountIdr: entity.priceIdr.toString(),
      currency: 'IDR',
    },
    createdAtUtc: entity.createdAtUtc,
  };
}
```

### Langkah 3: Service katalog dengan pagination, filtering, sort allow-list, dan Clock DI

Di [service-catalog.service.ts](kode/antrerapi-rest/src/services/service-catalog.service.ts), logika domain mencakup delapan layanan awal untuk `salon-melati` dan `studio-senja`, `CLOCK_TOKEN` untuk waktu deterministik saat pengujian, pemfilteran tenant/kategori, allow-list sorting `ALLOWED_SORTS`, serta dua query pagination (`queryOffset` dan `queryCursor`):

```ts
// File: antrerapi-rest/src/services/service-catalog.service.ts
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  BookingServiceEntity,
  CreateServiceBody,
  CursorPageDto,
  OffsetPageDto,
  TenantSlug,
  TenantTimeZone,
} from './service.types.js';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');

export interface Clock {
  nowIso(): string;
}

export const SYSTEM_CLOCK: Clock = {
  nowIso: () => new Date().toISOString(),
};

const TENANT_TIMEZONES: Record<TenantSlug, TenantTimeZone> = {
  'salon-melati': 'Asia/Jakarta',
  'studio-senja': 'Asia/Makassar',
};

const ALLOWED_SORTS = new Set([
  'id:asc',
  'id:desc',
  'price:asc',
  'price:desc',
  'duration:asc',
  'duration:desc',
]);

const SEED_SERVICES: readonly BookingServiceEntity[] = [
  {
    id: 'svc-001',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'CUT-BASIC',
    name: 'Potong Rambut Reguler',
    category: 'hair',
    durationMinutes: 45,
    priceIdr: 85000n,
    internalMarginBps: 2400,
    createdAtUtc: '2026-01-05T02:00:00.000Z',
  },
  {
    id: 'svc-002',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'COLOR-FULL',
    name: 'Pewarnaan Rambut Penuh',
    category: 'hair',
    durationMinutes: 120,
    priceIdr: 350000n,
    internalMarginBps: 3100,
    createdAtUtc: '2026-01-05T02:15:00.000Z',
  },
  {
    id: 'svc-003',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'SPA-CREAM',
    name: 'Creambath Aromaterapi',
    category: 'spa',
    durationMinutes: 60,
    priceIdr: 145000n,
    internalMarginBps: 2600,
    createdAtUtc: '2026-01-06T03:00:00.000Z',
  },
  {
    id: 'svc-004',
    tenant: 'studio-senja',
    timeZone: 'Asia/Makassar',
    code: 'BROW-SHAPE',
    name: 'Rapikan Alis Presisi',
    category: 'beauty',
    durationMinutes: 30,
    priceIdr: 95000n,
    internalMarginBps: 2200,
    createdAtUtc: '2026-01-07T01:00:00.000Z',
  },
  {
    id: 'svc-005',
    tenant: 'studio-senja',
    timeZone: 'Asia/Makassar',
    code: 'LASH-LIFT',
    name: 'Lash Lift Keratin',
    category: 'beauty',
    durationMinutes: 75,
    priceIdr: 225000n,
    internalMarginBps: 2900,
    createdAtUtc: '2026-01-08T01:30:00.000Z',
  },
  {
    id: 'svc-006',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'NAIL-GEL',
    name: 'Manicure Gel Polish',
    category: 'nail',
    durationMinutes: 60,
    priceIdr: 165000n,
    internalMarginBps: 2500,
    createdAtUtc: '2026-01-09T04:00:00.000Z',
  },
  {
    id: 'svc-007',
    tenant: 'studio-senja',
    timeZone: 'Asia/Makassar',
    code: 'FACIAL-GLOW',
    name: 'Facial Hidrasi Mendalam',
    category: 'spa',
    durationMinutes: 90,
    priceIdr: 275000n,
    internalMarginBps: 2800,
    createdAtUtc: '2026-01-10T05:00:00.000Z',
  },
  {
    id: 'svc-008',
    tenant: 'salon-melati',
    timeZone: 'Asia/Jakarta',
    code: 'STYLING-EVENT',
    name: 'Styling Acara Resmi',
    category: 'hair',
    durationMinutes: 50,
    priceIdr: 190000n,
    internalMarginBps: 2700,
    createdAtUtc: '2026-01-11T06:00:00.000Z',
  },
];

export interface OffsetQueryOptions {
  page?: number;
  size?: number;
  tenant?: string;
  category?: string;
  sort?: string;
}

export interface CursorQueryOptions {
  after?: string;
  size?: number;
  tenant?: string;
  category?: string;
}

@Injectable()
export class ServiceCatalogService {
  private readonly clock: Clock;
  private readonly items: BookingServiceEntity[];
  private sequence: number;

  constructor(@Optional() @Inject(CLOCK_TOKEN) clock?: Clock) {
    this.clock = clock ?? SYSTEM_CLOCK;
    this.items = SEED_SERVICES.map((item) => ({ ...item }));
    this.sequence = SEED_SERVICES.length;
  }

  queryOffset(
    options: OffsetQueryOptions = {},
  ): OffsetPageDto<BookingServiceEntity> {
    const page = options.page ?? 1;
    const size = options.size ?? 4;
    const sort = options.sort ?? 'id:asc';

    if (!Number.isInteger(page) || page < 1) {
      throw new BadRequestException('Parameter page minimal 1.');
    }
    if (!Number.isInteger(size) || size < 1 || size > 50) {
      throw new BadRequestException('Parameter size harus di antara 1 dan 50.');
    }
    if (!ALLOWED_SORTS.has(sort)) {
      throw new BadRequestException(
        `Nilai sort '${sort}' tidak diizinkan.`,
      );
    }

    const filtered = this.filterItems(options.tenant, options.category);
    const sorted = [...filtered].sort((a, b) => compareBySort(a, b, sort));
    const totalItems = sorted.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / size));
    const start = (page - 1) * size;

    return {
      items: sorted.slice(start, start + size),
      page,
      size,
      totalItems,
      totalPages,
      sort,
    };
  }

  queryCursor(
    options: CursorQueryOptions = {},
  ): CursorPageDto<BookingServiceEntity> {
    const size = options.size ?? 3;
    if (!Number.isInteger(size) || size < 1 || size > 50) {
      throw new BadRequestException('Parameter size harus di antara 1 dan 50.');
    }

    const afterId = options.after ? decodeCursor(options.after) : null;
    const ordered = this.filterItems(options.tenant, options.category).sort(
      (a, b) => a.id.localeCompare(b.id),
    );

    const eligible =
      afterId === null
        ? ordered
        : ordered.filter((item) => item.id.localeCompare(afterId) > 0);

    // Teknik limit + 1 mendeteksi halaman berikutnya tanpa COUNT(*).
    const windowRows = eligible.slice(0, size + 1);
    const hasMore = windowRows.length > size;
    const pageItems = windowRows.slice(0, size);
    const nextCursor =
      hasMore && pageItems.length > 0
        ? encodeCursor(pageItems[pageItems.length - 1].id)
        : null;

    return {
      items: pageItems,
      nextCursor,
      hasMore,
      size,
    };
  }

  findById(id: string): BookingServiceEntity {
    const found = this.items.find((item) => item.id === id);
    if (!found) {
      throw new NotFoundException(`Layanan '${id}' tidak ditemukan.`);
    }
    return found;
  }

  create(body: CreateServiceBody): BookingServiceEntity {
    const tenant = parseTenantSlug(body.tenant);
    const code = requireText(body.code, 'code').toUpperCase();
    const name = requireText(body.name, 'name');
    const category = requireText(body.category, 'category').toLowerCase();
    const durationMinutes = parsePositiveInt(
      body.durationMinutes,
      'durationMinutes',
    );
    const priceIdr = parsePositiveBigInt(body.priceIdr, 'priceIdr');

    const duplicate = this.items.some(
      (item) => item.tenant === tenant && item.code === code,
    );
    if (duplicate) {
      throw new ConflictException(
        `Kode layanan '${code}' sudah ada di tenant '${tenant}'.`,
      );
    }

    this.sequence += 1;
    const created: BookingServiceEntity = {
      id: `svc-${String(this.sequence).padStart(3, '0')}`,
      tenant,
      timeZone: TENANT_TIMEZONES[tenant],
      code,
      name,
      category,
      durationMinutes,
      priceIdr,
      // Field internal ditentukan server; payload client tidak boleh menimpanya.
      internalMarginBps: 2500,
      createdAtUtc: this.clock.nowIso(),
    };

    this.items.push(created);
    return created;
  }

  private filterItems(
    tenant?: string,
    category?: string,
  ): BookingServiceEntity[] {
    return this.items.filter((item) => {
      if (tenant && item.tenant !== tenant) {
        return false;
      }
      if (category && item.category !== category) {
        return false;
      }
      return true;
    });
  }
}

function compareBySort(
  a: BookingServiceEntity,
  b: BookingServiceEntity,
  sort: string,
): number {
  switch (sort) {
    case 'id:asc':
      return a.id.localeCompare(b.id);
    case 'id:desc':
      return b.id.localeCompare(a.id);
    case 'price:asc':
      return a.priceIdr < b.priceIdr
        ? -1
        : a.priceIdr > b.priceIdr
          ? 1
          : a.id.localeCompare(b.id);
    case 'price:desc':
      return b.priceIdr < a.priceIdr
        ? -1
        : b.priceIdr > a.priceIdr
          ? 1
          : a.id.localeCompare(b.id);
    case 'duration:asc':
      return a.durationMinutes - b.durationMinutes || a.id.localeCompare(b.id);
    case 'duration:desc':
      return b.durationMinutes - a.durationMinutes || a.id.localeCompare(b.id);
    default:
      return a.id.localeCompare(b.id);
  }
}

function encodeCursor(id: string): string {
  return Buffer.from(`id:${id}`, 'utf8').toString('base64url');
}

function decodeCursor(cursor: string): string {
  const raw = Buffer.from(cursor, 'base64url').toString('utf8');
  if (
    !raw.startsWith('id:') ||
    raw.length <= 3 ||
    Buffer.from(raw, 'utf8').toString('base64url') !== cursor
  ) {
    throw new BadRequestException('Format cursor tidak valid.');
  }
  return raw.slice(3);
}

function parseTenantSlug(value: unknown): TenantSlug {
  if (value === 'salon-melati' || value === 'studio-senja') {
    return value;
  }
  throw new BadRequestException(
    "Field tenant wajib bernilai 'salon-melati' atau 'studio-senja'.",
  );
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(`Field ${field} wajib berupa teks.`);
  }
  return value.trim();
}

function parsePositiveInt(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new BadRequestException(
      `Field ${field} wajib bilangan bulat positif.`,
    );
  }
  return value;
}

function parsePositiveBigInt(value: unknown, field: string): bigint {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new BadRequestException(
      `Field ${field} wajib string angka rupiah bulat positif.`,
    );
  }
  return BigInt(value);
}
```

### Langkah 4: Controller dengan urutan rute, status code, passthrough header, dan versioning

Perhatikan urutan metode di [services.controller.ts](kode/antrerapi-rest/src/services/services.controller.ts): `ping()` (`VERSION_NEUTRAL`), `listV1()`, dan `listCursorV1()` (`@Get('cursor')`) ditempatkan sebelum `getOneV1()` (`@Get(':id')`). Pada method `createV1`, `@Res({ passthrough: true })` menyetel `Location` secara dinamis tanpa mengambil alih serialisasi JSON:

```ts
// File: antrerapi-rest/src/services/services.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Res,
  VERSION_NEUTRAL,
  Version,
} from '@nestjs/common';
import { ServiceCatalogService } from './service-catalog.service.js';
import {
  type CreateServiceBody,
  type CursorPageDto,
  type OffsetPageDto,
  type ServiceDtoV1,
  type ServiceDtoV2,
  toServiceV1,
  toServiceV2,
} from './service.types.js';

export interface HeaderWriter {
  setHeader(name: string, value: string): unknown;
}

@Controller('services')
export class ServicesController {
  private readonly catalog: ServiceCatalogService;

  constructor(@Inject(ServiceCatalogService) catalog: ServiceCatalogService) {
    this.catalog = catalog;
  }

  @Get('ping')
  @Version(VERSION_NEUTRAL)
  ping(): { status: string; service: string } {
    return { status: 'ok', service: 'antrerapi-catalog' };
  }

  @Get()
  @Version('1')
  listV1(
    @Query('page') pageRaw?: string,
    @Query('size') sizeRaw?: string,
    @Query('tenant') tenant?: string,
    @Query('category') category?: string,
    @Query('sort') sort?: string,
  ): OffsetPageDto<ServiceDtoV1> {
    const result = this.catalog.queryOffset({
      page: parseOptionalPositiveInt(pageRaw, 'page'),
      size: parseOptionalPositiveInt(sizeRaw, 'size'),
      tenant,
      category,
      sort,
    });

    return {
      ...result,
      items: result.items.map(toServiceV1),
    };
  }

  // Rute statis 'cursor' wajib dideklarasikan sebelum ':id'.
  @Get('cursor')
  @Version('1')
  listCursorV1(
    @Query('after') after?: string,
    @Query('size') sizeRaw?: string,
    @Query('tenant') tenant?: string,
    @Query('category') category?: string,
  ): CursorPageDto<ServiceDtoV1> {
    const result = this.catalog.queryCursor({
      after,
      size: parseOptionalPositiveInt(sizeRaw, 'size'),
      tenant,
      category,
    });

    return {
      ...result,
      items: result.items.map(toServiceV1),
    };
  }

  @Get(':id')
  @Version('1')
  getOneV1(@Param('id') id: string): ServiceDtoV1 {
    return toServiceV1(this.catalog.findById(id));
  }

  @Post()
  @Version('1')
  @HttpCode(HttpStatus.CREATED)
  @Header('X-Service-Catalog', 'AntreRapi')
  createV1(
    @Body() body: CreateServiceBody,
    @Res({ passthrough: true }) res: HeaderWriter,
  ): ServiceDtoV1 {
    const created = this.catalog.create(body);
    res.setHeader('Location', `/v1/services/${created.id}`);
    return toServiceV1(created);
  }

  @Get()
  @Version('2')
  listV2(
    @Query('page') pageRaw?: string,
    @Query('size') sizeRaw?: string,
    @Query('tenant') tenant?: string,
    @Query('category') category?: string,
    @Query('sort') sort?: string,
  ): OffsetPageDto<ServiceDtoV2> {
    const result = this.catalog.queryOffset({
      page: parseOptionalPositiveInt(pageRaw, 'page'),
      size: parseOptionalPositiveInt(sizeRaw, 'size'),
      tenant,
      category,
      sort,
    });

    return {
      ...result,
      items: result.items.map(toServiceV2),
    };
  }

  @Get(':id')
  @Version('2')
  getOneV2(@Param('id') id: string): ServiceDtoV2 {
    return toServiceV2(this.catalog.findById(id));
  }
}

function parseOptionalPositiveInt(
  raw: string | undefined,
  field: string,
): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!/^\d+$/.test(raw)) {
    throw new BadRequestException(
      `Query parameter ${field} harus berupa angka bulat.`,
    );
  }
  return Number.parseInt(raw, 10);
}
```

### Langkah 5: Merakit modul, bootstrap versioning, dan verifikasi E2E

Daftarkan `CLOCK_TOKEN` secara eksplisit pada `providers` di [app.module.ts](kode/antrerapi-rest/src/app.module.ts) agar container pengujian dapat menggantinya lewat `.overrideProvider(CLOCK_TOKEN)`:

```ts
// File: antrerapi-rest/src/app.module.ts
import { Module } from '@nestjs/common';
import {
  CLOCK_TOKEN,
  SYSTEM_CLOCK,
  ServiceCatalogService,
} from './services/service-catalog.service.js';
import { ServicesController } from './services/services.controller.js';

@Module({
  controllers: [ServicesController],
  providers: [
    { provide: CLOCK_TOKEN, useValue: SYSTEM_CLOCK },
    ServiceCatalogService,
  ],
  exports: [ServiceCatalogService],
})
export class AppModule {}
```

Pada entrypoint HTTP [main.ts](kode/antrerapi-rest/src/main.ts), aktifkan `VersioningType.URI` dengan `defaultVersion: '1'` serta shutdown hooks, sedangkan [smoke.ts](kode/antrerapi-rest/src/smoke.ts) menguji boot headless ESM setelah kompilasi `tsc`:

```ts
// File: antrerapi-rest/src/main.ts
import 'reflect-metadata';
import { VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  app.enableShutdownHooks();

  const port = Number(process.env['PORT'] ?? 3000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
```

Selanjutnya, tulis dua rangkaian pengujian E2E menggunakan Supertest dan Vitest: [rest-api.e2e.spec.ts](kode/antrerapi-rest/test/rest-api.e2e.spec.ts) untuk URI versioning, DTO shaping, sorting allow-list, cursor keyset 2 halaman, dan `201 Created`, serta [versioning-modes.e2e.spec.ts](kode/antrerapi-rest/test/versioning-modes.e2e.spec.ts) untuk Header versioning (`X-Api-Version`) dan Media Type versioning (`Accept: application/json;v=2`):

```ts
// File: antrerapi-rest/test/rest-api.e2e.spec.ts
import 'reflect-metadata';
import { type INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import {
  CLOCK_TOKEN,
  type Clock,
} from '../src/services/service-catalog.service.js';

describe('ServicesController REST API (URI Versioning)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const fixedClock: Clock = {
      nowIso: () => '2026-03-01T08:00:00.000Z',
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue(fixedClock)
      .compile();

    app = moduleRef.createNestApplication();
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('melayani rute VERSION_NEUTRAL tanpa prefix versi', async () => {
    const response = await request(app.getHttpServer()).get('/services/ping');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      service: 'antrerapi-catalog',
    });
  });

  it('memisahkan shape DTO v1 dan v2 tanpa membocorkan internalMarginBps', async () => {
    const v1Response = await request(app.getHttpServer()).get(
      '/v1/services/svc-001',
    );
    const v2Response = await request(app.getHttpServer()).get(
      '/v2/services/svc-001',
    );

    expect(v1Response.status).toBe(200);
    expect(v1Response.body.priceIdr).toBe('85000');
    expect(v1Response.body.internalMarginBps).toBeUndefined();

    expect(v2Response.status).toBe(200);
    expect(v2Response.body.pricing).toEqual({
      amountIdr: '85000',
      currency: 'IDR',
    });
    expect(v2Response.body.internalMarginBps).toBeUndefined();
  });

  it('memfilter, mengurutkan dengan allow-list, dan menolak sort ilegal', async () => {
    const validResponse = await request(app.getHttpServer()).get(
      '/v1/services?tenant=salon-melati&category=hair&sort=price:desc&page=1&size=2',
    );

    expect(validResponse.status).toBe(200);
    expect(validResponse.body.totalItems).toBe(3);
    expect(validResponse.body.items[0].priceIdr).toBe('350000');
    expect(validResponse.body.items[1].priceIdr).toBe('190000');

    const illegalSort = await request(app.getHttpServer()).get(
      '/v1/services?sort=internalMarginBps:desc',
    );

    expect(illegalSort.status).toBe(400);
  });

  it('menjalankan cursor pagination keyset lintas dua halaman', async () => {
    const page1 = await request(app.getHttpServer()).get(
      '/v1/services/cursor?tenant=salon-melati&size=3',
    );

    expect(page1.status).toBe(200);
    expect(page1.body.items.map((item: { id: string }) => item.id)).toEqual([
      'svc-001',
      'svc-002',
      'svc-003',
    ]);
    expect(page1.body.hasMore).toBe(true);
    expect(typeof page1.body.nextCursor).toBe('string');

    const page2 = await request(app.getHttpServer()).get(
      `/v1/services/cursor?tenant=salon-melati&size=3&after=${page1.body.nextCursor}`,
    );

    expect(page2.status).toBe(200);
    expect(page2.body.items.map((item: { id: string }) => item.id)).toEqual([
      'svc-006',
      'svc-008',
    ]);
    expect(page2.body.hasMore).toBe(false);
    expect(page2.body.nextCursor).toBeNull();
  });

  it('mengembalikan 201 Created, header Location, dan mengabaikan mass assignment field internal', async () => {
    const createResponse = await request(app.getHttpServer())
      .post('/v1/services')
      .send({
        tenant: 'studio-senja',
        code: 'mask-gold',
        name: 'Masker Emas 24K',
        category: 'spa',
        durationMinutes: 60,
        priceIdr: '310000',
        internalMarginBps: 9999,
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.headers['location']).toBe('/v1/services/svc-009');
    expect(createResponse.headers['x-service-catalog']).toBe('AntreRapi');
    expect(createResponse.body.timeZone).toBe('Asia/Makassar');
    expect(createResponse.body.createdAtUtc).toBe('2026-03-01T08:00:00.000Z');
    expect(createResponse.body.internalMarginBps).toBeUndefined();
  });
});
```

```ts
// File: antrerapi-rest/test/versioning-modes.e2e.spec.ts
import 'reflect-metadata';
import { VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Versioning Header & Media Type NestJS', () => {
  it('merutekan versi v1 dan v2 berdasarkan header X-Api-Version', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.enableVersioning({
      type: VersioningType.HEADER,
      header: 'X-Api-Version',
    });
    await app.init();

    try {
      const v1 = await request(app.getHttpServer())
        .get('/services/svc-004')
        .set('X-Api-Version', '1');
      const v2 = await request(app.getHttpServer())
        .get('/services/svc-004')
        .set('X-Api-Version', '2');

      expect(v1.status).toBe(200);
      expect(v1.body.priceIdr).toBe('95000');

      expect(v2.status).toBe(200);
      expect(v2.body.pricing).toEqual({
        amountIdr: '95000',
        currency: 'IDR',
      });
    } finally {
      await app.close();
    }
  });

  it('merutekan versi v1 dan v2 berdasarkan media type Accept', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.enableVersioning({
      type: VersioningType.MEDIA_TYPE,
      key: 'v=',
    });
    await app.init();

    try {
      const v1 = await request(app.getHttpServer())
        .get('/services/svc-005')
        .set('Accept', 'application/json;v=1');
      const v2 = await request(app.getHttpServer())
        .get('/services/svc-005')
        .set('Accept', 'application/json;v=2');

      expect(v1.status).toBe(200);
      expect(v1.body.priceIdr).toBe('225000');

      expect(v2.status).toBe(200);
      expect(v2.body.pricing).toEqual({
        amountIdr: '225000',
        currency: 'IDR',
      });
    } finally {
      await app.close();
    }
  });
});
```

Jalankan seluruh rangkaian pemeriksaan proyek dan latihan melalui PowerShell dari direktori modul:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Skrip [uji.ps1](kode/uji.ps1) memeriksa `typecheck`, build `tsc -p tsconfig.build.json`, validasi import ESM `.js` tanpa constructor parameter properties, eksekusi compiled `dist/smoke.js` (`ESM_REST_SMOKE_OK`), tujuh test E2E Supertest pada `antrerapi-rest`, serta kompilasi dan lima test pada `solusi/latihan-1..4`. Di akhir eksekusi, blok `finally` membersihkan direktori `dist` sehingga workspace repositori tetap bersih dari artefak kompilasi.

Selain menjalankan lewat skrip otomatis, kamu juga bisa meluncurkan server HTTP secara langsung memakai `pnpm build` lalu `pnpm start` dari direktori `kode/antrerapi-rest/` dan mengamati perbedaan respons secara nyata: permintaan ke `/services/ping` membalas `200 OK`, permintaan ke `/v1/services/svc-001` menampilkan field `priceIdr` datar, sedangkan permintaan ke `/v2/services/svc-001` mengembalikan struktur terkelompok `pricing` dengan `currency: 'IDR'`.

## Konvensi & best practice production

1. **Pisahkan model persistence dari DTO publik**: jangan pernah mengembalikan entity database langsung dari controller. Gunakan fungsi mapping atau serializer eksplisit agar skema kolom internal bisa berevolusi tanpa mematahkan kontrak klien.
2. **Daftarkan token DI di `providers` modul**: ketika menggunakan simbol seperti `CLOCK_TOKEN` dengan `@Optional()`, tetap daftarkan nilai defaultnya (`{ provide: CLOCK_TOKEN, useValue: SYSTEM_CLOCK }`) pada `@Module({ providers: [...] })`. Jika tidak didaftarkan di modul, `.overrideProvider(CLOCK_TOKEN)` di pengujian integrasi tidak memiliki target untuk ditimpa.
3. **Batasi parameter `size` dan kunci `sort` secara ketat**: tetapkan batas maksimum `size` (misalnya `50` atau `100`) untuk mencegah klien meminta 100.000 baris sekaligus dan memicu kehabisan memori. Gunakan `Set` allow-list eksplisit untuk `sort` alih-alih meneruskan nama kolom mentah ke query.
4. **Enkode cursor sebagai string opaque**: jangan mendokumentasikan struktur internal cursor ke klien agar kamu bebas mengubah strategi keyset (misalnya menambah tie-breaker `created_at_utc, id`) tanpa perlu menaikkan versi API.
5. **Tetapkan kontrak tanggal UTC dan nominal uang konsisten**: simpan timestamp dalam ISO 8601 UTC (`createdAtUtc`) bersama informasi `timeZone` tenant (`Asia/Jakarta` / `Asia/Makassar`), dan nyatakan nominal `bigint` rupiah utuh sebagai string decimal di JSON.

> [!IMPORTANT]
> **Di production:** Jangan mengandalkan offset pagination (`OFFSET 50000 LIMIT 20`) untuk feed pemesanan atau riwayat webhook yang terus bertambah. Database tetap memindai dan membuang 50.000 baris pertama sebelum mengirim 20 baris akhir, sehingga latensi membesar secara linear sementara halaman yang bergeser memicu item ganda di layar kasir. Gunakan keyset cursor pagination untuk seluruh endpoint stream/daftar panjang, dan sisakan offset hanya untuk halaman admin berukuran kecil dengan indeks filter ketat.

## Kesalahan umum (anti-pattern)

1. **Memakai `@Res()` tanpa `{ passthrough: true }`**: menyuntikkan `@Res()` polos hanya untuk menambahkan satu header menyebabkan controller membeku tanpa membalas body apa pun bila kita lupa memanggil `res.send()`, dan memutus eksekusi interceptor serta versioning header bawaan NestJS bila memanggil `res.json()` secara manual.
2. **Mengurutkan `@Get(':id')` sebelum rute statis**: meletakkan `@Get(':id')` di atas `@Get('cursor')` atau `@Get('ping')` membuat segmen statis tertelan sebagai nilai parameter `:id`, menghasilkan error `404` yang membingungkan.
3. **Mengembalikan `bigint` atau menyebar objek `@Body()` langsung ke entity**: `JSON.stringify` gagal memproses `bigint`, sementara `{ ...body }` membuka celah mass assignment untuk menimpa `internalMarginBps`, `tenant`, atau `id` milik tenant lain.
4. **Menggunakan `OFFSET` tanpa urutan deterministik**: melakukan `.sort()` hanya berdasarkan harga atau tanggal yang nilainya bisa kembar menyebabkan baris dengan nilai sama melompat-lompat antar halaman. Selalu tambahkan primary key (`id`) sebagai tie-breaker akhir.
5. **Mengubah format field dalam versi yang sama**: mengganti tipe `priceIdr: string` menjadi objek `pricing: { amountIdr, currency }` tanpa naik ke `@Version('2')` akan memecahkan parsing semua klien produksi yang sudah rilis.

> [!WARNING]
> **Jebakan:** Hindari pengurangan langsung `a.priceIdr - b.priceIdr` di dalam `Array.prototype.sort` atau mengonversi `bigint` ke `Number(priceIdr)`. Di TypeScript dengan `strict: true`, selisih dua `bigint` tetap bertipe `bigint` yang ditolak oleh komparator `Array.sort`, sedangkan `Number(priceIdr)` diam-diam membulatkan angka ketika nilainya melampaui `Number.MAX_SAFE_INTEGER`.

## Di dunia nyata

Pendekatan yang dibangun pada modul ini mencerminkan praktik standar di API berskala industri:

- **Stripe API**: memisahkan kontrak evolusi menggunakan tanggal versi melalui header khusus (`Stripe-Version`, sejajar dengan Header versioning di NestJS) serta mempopulerkan cursor pagination berbasis ID objek (`starting_after`) agar pembacaan daftar transaksi bernilai finansial tetap akurat meskipun ratusan transaksi baru masuk setiap detik.
- **GitHub REST API**: menggunakan media type header (`Accept: application/vnd.github+json`) sekaligus header versi eksplisit (`X-GitHub-Api-Version`), dan memanfaatkan header respons `Link` serta `Vary` untuk memisahkan navigasi halaman dan variasi cache tanpa membebani payload JSON utama.
- **Platform SaaS multi-tenant seperti AntreRapi**: memisahkan tenant `salon-melati` (WIB) dan `studio-senja` (WITA) tidak hanya dari parameter filter, tetapi juga mewajibkan aturan sort terindeks (`ALLOWED_SORTS`), pemisahan DTO eksternal vs atribut margin internal (`internalMarginBps`), dan format uang rupiah utuh yang bebas dari pembulatan floating-point ketika direkonsiliasi dengan laporan akuntansi harian. Setiap perubahan struktur harga yang memecah kompatibilitas langsung dinaikkan ke kontrak v2 sambil mempertahankan v1 sampai seluruh aplikasi kasir mitra selesai diperbarui.

## Latihan

Uji pemahamanmu pada empat latihan bertingkat berikut sebelum membandingkannya dengan referensi solusi di `solusi/`:

1. **[Dasar] Controller cabang multi-tenant dan passthrough header** — Implementasikan controller cabang pada rute bertingkat `tenants/:tenant/branches` dengan filter query `city`, `@HttpCode(HttpStatus.CREATED)`, `@Header('X-Tenant-Boundary', 'strict')`, serta header `Location` via `@Res({ passthrough: true })`. Bandingkan implementasimu dengan [pembahasan solusi latihan 1](solusi/latihan-1/README.md).
2. **[Menengah] Pemetaan DTO murni dan proteksi `bigint`** — Buat dua mapper eksplisit (`toPublicServiceDto` dan `toPublicServiceV2Dto`) dari entitas `ServiceBillingRecord` yang menyimpan `internalCostIdr` dan `staffPinHash` serta nominal di atas batas aman `Number`. Pastikan hasil serialisasi JSON tetap utuh tanpa field sensitif. Lihat alasan desain di [pembahasan solusi latihan 2](solusi/latihan-2/README.md).
3. **[Menengah] Query pagination keyset dan validasi sort allow-list** — Bangun `AppointmentQueryService` yang mendukung penelusuran cursor Base64Url lintas halaman menggunakan teknik `size + 1` sekaligus menolak kunci `sort` ilegal dengan `BadRequestException`. Tinjau keputusannya di [pembahasan solusi latihan 3](solusi/latihan-3/README.md).
4. **[Tantangan] Multi-strategy versioning pada controller tunggal** — Rancang `VersionedPricingController` yang menyatukan endpoint `@Version(VERSION_NEUTRAL)` bersama `@Version('1')` dan `@Version('2')`, lalu buktikan lewat pengujian bahwa controller yang sama dapat dijalankan baik dengan `VersioningType.HEADER` maupun `VersioningType.MEDIA_TYPE`. Pelajari penjelasannya di [pembahasan solusi latihan 4](solusi/latihan-4/README.md).

## Ringkasan

- Urutan metode di controller menentukan pencocokan rute: rute statis seperti `cursor` dan `ping` wajib dideklarasikan sebelum segmen dinamis `:id`.
- Gunakan `@Res({ passthrough: true })` dengan interface minimal `HeaderWriter` ketika perlu mengisi header dinamis seperti `Location` tanpa mematikan serialisasi NestJS.
- Pemetaan DTO eksplisit melindungi batas internal dari mass assignment, menyembunyikan field rahasia, dan memastikan tipe `bigint` berubah aman menjadi string sebelum melewati `JSON.stringify`.
- Offset pagination cocok untuk halaman admin berukuran kecil dengan filter dan sort berbasis allow-list, sedangkan keyset cursor pagination dengan teknik `limit + 1` wajib dipakai pada daftar panjang yang sering menerima data baru.
- NestJS mendukung URI, Header, Media Type, dan `VERSION_NEUTRAL` secara native sehingga tim backend bisa merilis perubahan kontrak v2 tanpa memutus integrasi klien v1.

## Referensi resmi

- [NestJS Documentation — Controllers](https://docs.nestjs.com/controllers)
- [NestJS Documentation — Versioning](https://docs.nestjs.com/techniques/versioning)
- [NestJS Documentation — Serialization](https://docs.nestjs.com/techniques/serialization)
- [MDN Web Docs — HTTP Response Status Codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status)
- [Express 5 Documentation — Routing Guide](https://expressjs.com/en/guide/routing.html)

## Checkpoint capstone

Kemampuan routing controller, DTO shaping untuk nominal rupiah `bigint`, header `Location`, pagination, dan API versioning v1/v2 pada modul ini menjadi fondasi kontrak HTTP untuk milestone pertama pada [Capstone SaaS Booking Multi-tenant (M1)](../../capstone-saas-booking/README.md#9-fitur-per-milestone). Sebelum berlanjut ke Modul 21 yang menambahkan validasi skema input deklaratif, format error konsisten berbasis RFC 9457 (`ProblemDetails`), serta dokumentasi [OpenAPI](../../../05-lampiran/glosarium.md#openapi), pastikan endpoint katalog dan jadwal booking multi-tenant milikmu memenuhi seluruh kriteria berikut.

*Kriteria selesai:* seluruh endpoint pada controller terpisah antara DTO publik dan model domain internal, nominal rupiah `bigint` diserialisasikan sebagai string tanpa error JSON atau kehilangan presisi, parameter `sort` terikat allow-list, cursor pagination mengembalikan `nextCursor` yang valid tanpa duplikasi antar halaman, serta skrip `kode/uji.ps1` lulus 7 dari 7 pemeriksaan tanpa error.

---

← [19 · Configuration & environment](../19-configuration-dan-environment/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md) →
