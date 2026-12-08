<!-- status:draft -->
# Modul 17 · Mengenal framework & anatomi project

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±3 jam
>
> **Prasyarat:** [Modul 16 · Clean code, SOLID & design patterns](../../bagian-1-bahasa-typescript/16-clean-code-solid-dan-design-patterns/README.md) dan seluruh Bagian I Bahasa TypeScript

Setelah menyelesaikan enam belas modul bahasa TypeScript 7 dari nol, Anda kini memasuki dunia backend produksi bersama **NestJS 12** di atas **Node.js 26 LTS**. Pada modul pertama Bagian II ini, kita membedah alasan di balik arsitektur opinionated NestJS yang terinspirasi Angular, cara kerja **Nest CLI**, urutan **bootstrap** di `main.ts`, sistem enkapsulasi **Module–Controller–Provider**, pemilihan adapter **Express 5** vs **Fastify 5**, serta arsitektur **pure ESM** dengan `emitDecoratorMetadata` pada NestJS 12 dan TypeScript 7.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan filosofi arsitektur opinionated NestJS dibandingkan penyusunan aplikasi Express atau Fastify polos tanpa konvensi struktur.
2. Membuat serta membaca struktur file project hasil [Nest CLI](../../../05-lampiran/glosarium.md#nest-cli) (`nest new`, `nest generate`, dan `nest-cli.json`).
3. Menguraikan proses [bootstrap](../../../05-lampiran/glosarium.md#bootstrap) di `src/main.ts`, termasuk peran `reflect-metadata`, `NestFactory`, `enableShutdownHooks()`, dan pengikatan alamat jaringan `0.0.0.0`.
4. Membedakan tanggung jawab [Module](../../../05-lampiran/glosarium.md#module), [Controller](../../../05-lampiran/glosarium.md#controller), serta [Provider](../../../05-lampiran/glosarium.md#provider) beserta mekanisme enkapsulasi `imports` dan `exports`.
5. Memilih platform adapter [Express](../../../05-lampiran/glosarium.md#express) vs [Fastify](../../../05-lampiran/glosarium.md#fastify) secara sadar untuk beban kerja microservice maupun monolith **AntreRapi**.
6. Mengonfigurasi proyek **pure ESM** pada NestJS 12 + TypeScript 7 (termasuk ekstensi `.js` di import relatif, compiler flag `experimentalDecorators` + `emitDecoratorMetadata`, dan runner Vitest bersama `unplugin-swc`).

## Konsep

### Masalah yang diselesaikan

Sepanjang Bagian I, Anda merangkai kode domain dan CLI TypeScript dari nol. Bayangkan tim startup **PT Antre Rapi Nusantara** sedang membangun platform SaaS reservasi **AntreRapi** (`antrerapi.test`) untuk tenant seperti `salon-melati` dan `studio-senja`. Bila tim hanya mengandalkan library HTTP minimal seperti Express atau Fastify polos tanpa kerangka baku, setiap engineer bebas menentukan tata letak folder, gaya penarikan dependensi, format handler error, cara memvalidasi input, hingga lokasi inisialisasi koneksi database.

Enam bulan kemudian, project Express polos berisiko berubah menjadi tumpukan router acak di mana rute booking memanggil langsung fungsi internal billing lewat path relatif berantakan, menyulitkan pengujian unit karena dependensi dibuat secara statis di dalam file module. Di sinilah **NestJS** hadir: ia menyediakan lapisan arsitektur terstruktur—membungkus Express 5 atau Fastify 5 di balik container DI, sistem modul berbatas tegas, serta lifecycle request yang konsisten dari hari pertama.

### Filosofi NestJS (Opinionated & Terinspirasi Angular)

Berbeda dengan Express yang sengaja bersikap minimal (unopinionated), NestJS bersikap tegas soal penataan komponen—terinspirasi oleh arsitektur modular **Angular** pada sisi frontend namun dirancang murni untuk arsitektur server Node.js. Setiap fitur bisnis dikemas ke dalam tiga blok inti:

- **Controller (`@Controller()`)**: lapisan terluar di batas HTTP. Tugasnya menerima permintaan masuk (`@Get()`, `@Post()`, `@Param()`, `@Query()`, `@Body()`), mendelegasikan proses bisnis ke service, lalu mengembalikan DTO respons dengan kode status yang tepat. Controller **tidak boleh** menyimpan logika bisnis rumit maupun mengimpor driver database langsung.
- **Provider / Service (`@Injectable()`)**: kelas pengemban aturan bisnis, perhitungan rupiah utuh `bigint`, dan integrasi sumber data. Ia disuntikkan via constructor injection ke controller maupun provider lain oleh [IoC container](../../../05-lampiran/glosarium.md#ioc-container) milik NestJS.
- **Module (`@Module()`)**: unit organisasi per fitur atau bounded context (misalnya `HealthModule`, `CatalogModule`, `BookingModule`). Dekorator `@Module` secara eksplisit menyatakan modul apa yang ia butuhkan (`imports`), controller apa yang ia buka (`controllers`), provider internal miliknya (`providers`), serta provider mana saja yang diizinkan dipakai oleh modul lain (`exports`).

Pendekatan ini langsung selaras dengan prinsip arsitektur bersih di Modul 16: setiap developer baru yang membuka codebase NestJS **AntreRapi** tahu persis di mana letak rute HTTP, aturan domain, dan batas modul fitur tanpa menebak-nebak gaya pribadi penulis sebelumnya. Pola penataan direktori per modul (`health/`, `catalog/`, `booking/`) juga menerapkan strategi [package-by-feature](../../../05-lampiran/glosarium.md#package-by-feature), sehingga seluruh berkas controller, service, DTO, dan test milik satu fitur selalu berdampingan rapi alih-alih tersebar ke folder teknis terpisah.

### Nest CLI: `nest new` dan `nest generate`

Paket `@nestjs/cli` (`Nest CLI`) mempercepat pembuatan kerangka aplikasi serta penambahan komponen baru agar seragam di seluruh tim:

- **`npx nest new antrerapi-api`**: membangkitkan project lengkap beserta `package.json`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`, `src/app.module.ts`, `src/main.ts`, dan konfigurasi test dasar.
- **`npx nest generate module catalog` (`nest g mo catalog`)**: membuat `src/catalog/catalog.module.ts` lalu otomatis mendaftarkannya ke array `imports` pada `AppModule` induknya!
- **`npx nest generate controller catalog --no-spec` (`nest g co catalog`)** dan **`npx nest generate service catalog` (`nest g s catalog`)**: membuat pasangan berkas kebab-case (`catalog.controller.ts`, `catalog.service.ts`) serta memperbarui daftar `controllers` dan `providers` di `CatalogModule`.

File `nest-cli.json` menyimpan metadata konfigurasi bagi CLI agar mengetahui root folder sumber (`sourceRoot: "src"`) dan aturan pembersihan direktori output build (`deleteOutDir: true`) saat Anda menjalankan `nest build`. Selain menghasilkan modul satu per satu, Anda bahkan dapat mengeksekusi perintah `nest generate resource bookings` untuk membuat module, controller, service, dan kerangka DTO REST sekaligus dalam satu langkah konsisten. Meskipun perintah `pnpm run build` kita mengeksekusi `tsc -p tsconfig.build.json` secara langsung agar transparan di lingkungan belajar, memahami peran skema `nest-cli.json` tetap penting ketika bekerja di codebase tim NestJS standar.

### `main.ts` dan Proses Bootstrap

Setiap aplikasi NestJS dimulai dari berkas `src/main.ts` melalui fungsi asinkron `bootstrap()`. Urutan eksekusi di dalam `src/main.ts` memegang peranan vital:

1. **`import 'reflect-metadata';` di baris paling atas**: memuat polyfill metadata runtime agar dekorator `@Injectable()` dan `@Controller()` dapat membaca metadata tipe parameter constructor (`design:paramtypes`) saat aplikasi mulai memindai modul.
2. **`await NestFactory.create(AppModule);`**: membangunkan root module (`AppModule`), memindai seluruh modul turunan secara rekursif, menyelesaikan graf ketergantungan IoC container, lalu merakit HTTP server adapter (secara default Express 5).
3. **`app.enableShutdownHooks();`**: memerintahkan NestJS mendengarkan sinyal terminasi sistem operasi (`SIGTERM`, `SIGINT`) agar method `beforeApplicationShutdown` dan `onApplicationShutdown` dijalankan guna menutup pool koneksi PostgreSQL dan Redis dengan rapi saat container dimatikan.
4. **`await app.listen(port, '0.0.0.0');`**: membuka port jaringan pada seluruh interface jaringan container agar proxy Cloud Run, Nginx, atau Docker dapat menjangkau aplikasi.

```mermaid
flowchart LR
    M["main.ts<br/>import reflect-metadata"] --> NF["NestFactory.create(AppModule)"]
    NF --> AD["HTTP Adapter<br/>(Express 5 atau Fastify 5)"]
    AD --> IOC["IoC Container<br/>(Scan AppModule & Exports)"]
    IOC --> HM["HealthModule<br/>(HealthController)"]
    IOC --> CM["CatalogModule<br/>(CatalogController -> CatalogService)"]
```

### Enkapsulasi Module, Controller, dan Provider

Kesalahan mental terbesar pemula NestJS adalah mengira mendaftarkan `CatalogService` di array `providers` milik `CatalogModule` otomatis membuatnya tersedia di seluruh aplikasi. Tidak demikian! Secara default, **semua provider bersifat privat di dalam modul tempat ia didaftarkan**.

Apabila modul lain—misalnya `DepositModule` atau `BookingModule`—ingin meng-inject `CatalogService` di constructor-nya, dua syarat mutlak harus terpenuhi:

1. `CatalogModule` wajib mencantumkan `CatalogService` pada array **`exports: [CatalogService]`**.
2. Modul konsumen (`DepositModule`) wajib mencantumkan `CatalogModule` pada array **`imports: [CatalogModule]`**.

Berkat aturan enkapsulasi ketat ini, helper internal seperti tabel cache in-memory atau formatter private cukup disimpan di `providers` tanpa pernah ditaruh di `exports`. Ketika kelak aplikasi **AntreRapi** berkembang menjadi modular monolith di Bagian IV, batas kontrak publik antar-fitur sudah kokoh sejak hari pertama.

Selain mencegah kebocoran detail implementasi, sistem enkapsulasi modul NestJS membentuk batas arsitektur yang eksplisit di dalam memori aplikasi. Setiap modul hanya melihat provider miliknya sendiri dan provider yang resmi diekspos lewat daftar `exports` milik modul yang ia impor. Pendekatan modular tersebut membuat pengujian terisolasi (`Test.createTestingModule`) jauh lebih ringkas: untuk menguji `DepositModule`, Anda tidak perlu menyalakan modul billing, scheduler WhatsApp, maupun koneksi MongoDB yang tidak relevan sama sekali.

### Platform Express 5 vs Fastify 5

Di balik dekorator NestJS yang sama persis (`@Controller`, `@Get`, `@Param`), NestJS bekerja via lapisan abstraksi **`HttpAdapterHost`**. Dua platform adapter resmi tingkat pertama adalah **Express** (default) dan **Fastify**:

| Aspek | Express 5 (`@nestjs/platform-express`) | Fastify 5 (`@nestjs/platform-fastify`) |
|---|---|---|
| Status di NestJS | Platform default bawaan `NestFactory.create` | Opsional dengan memasukkan `new FastifyAdapter()` |
| Ekosistem middleware | Sangat luas dan familiar di ekosistem Node.js | Kaya via plugin `@fastify/*`, beberapa middleware Express butuh adaptor |
| Performa throughput mentah | Tinggi dan memadai bagi mayoritas API bisnis | Lebih tinggi berkat router radix tree dan schema serializer |
| Pengujian integrasi | `supertest(app.getHttpServer())` | `await app.getHttpAdapter().getInstance().ready()` lalu `app.inject(...)` |

Karena seluruh kode bisnis **AntreRapi** berada di level service serta DTO tanpa menyentuh API internal `req`/`res` milik Express maupun `request`/`reply` milik Fastify, Anda bisa memindahkan sebuah service dari Express ke Fastify cukup dengan mengganti tiga baris kode di `src/main.ts`!

Dalam praktik sehari-hari di tim NestJS, pemilihan antara Express 5 dan Fastify 5 jarang ditentukan semata oleh benchmark sintetis "Hello World" di laboratorium. Express 5 cocok menjadi titik awal aman ketika tim mengintegrasikan banyak middleware komunitas yang sudah matang (misalnya session middleware, proxy SSO klasik, atau SDK pihak ketiga yang hanya mendokumentasikan `express.RequestHandler`), sekaligus menjaga kurva belajar tetap landai bagi tim frontend yang baru beralih ke backend. Sebaliknya, Fastify 5 unggul ketika layanan berhadapan dengan trafik JSON berfrekuensi tinggi—seperti endpoint kalkulasi slot publik widget booking **AntreRapi** yang dipanggil oleh ratusan halaman web tenant bersamaan—atau saat alokasi memori kontainer Cloud Run dibatasi sangat ketat.

### ESM vs CommonJS di NestJS 12

Perubahan paling signifikan di era modern Node.js 26 + NestJS 12 adalah pergeseran penuh ke **ECMAScript Modules (ESM)** asli:

- **NestJS 12 bersifat ESM-first**: seluruh paket `@nestjs/core@12.6.3`, `@nestjs/common`, dan `@nestjs/platform-fastify` mendistribusikan modul memakai `"type": "module"` serta peta `"exports"` standar Node.js ESM.
- **Konsekuensi di `tsconfig.json`**: kita menetapkan `"module": "nodenext"` dan `"moduleResolution": "nodenext"`. Akibat aturan resolusi node native, seluruh import file lokal di kode TypeScript **wajib menuliskan ekstensi `.js`** (contoh: `import { CatalogService } from './catalog.service.js';`), karena compiler `tsc` tidak menulis ulang specifier string saat menghasilkan keluaran `.js` di folder `dist/`.
- **Migrasi paket CommonJS lama**: walaupun ekosistem baru beralih ke ESM, Node.js 26 masih mengizinkan modul ESM melakukan `import` terhadap paket CommonJS lawas secara langsung pada sebagian besar library populer (`supertest`, `reflect-metadata`, driver utilitas lama). Namun arah sebaliknya—memanggil modul ESM murni menggunakan `require()` sinkron dari skrip CommonJS lama—memicu tantangan kompatibilitas jika modul tersebut memakai top-level `await`. Karena itu memulai proyek **AntreRapi** sebagai pure ESM sejak Modul 17 menghilangkan utang migrasi di tengah jalan.
- **Dilema `emitDecoratorMetadata` vs `erasableSyntaxOnly`**: pada Bagian I Modul 14–16, untuk skrip non-framework Node 26, kita dapat mengaktifkan type stripping langsung (`node file.ts`) dengan mode `erasableSyntaxOnly`. Namun **NestJS bergantung penuh pada decorator metadata (`design:paramtypes`)** yang hanya dihasilkan jika `"experimentalDecorators": true` dan `"emitDecoratorMetadata": true` aktif! Karena alasan itulah aplikasi NestJS selalu melewati langkah transpile terlebih dahulu (`tsc -p tsconfig.build.json` atau `@swc/core` lewat `unplugin-swc` pada test runner Vitest), lalu mengeksekusi berkas `.js` murni di `dist/` pada Node.js 26.

> [!NOTE]
> **Yang baru di versi berikutnya:** Komunitas JavaScript sedang menyongsong standar resmi **TC39 Decorators** (Stage 3/4) yang tidak lagi menyediakan informasi tipe constructor otomatis seperti `emitDecoratorMetadata` warisan TypeScript. Oleh karena itu di ekosistem **NestJS 12** bersama compiler cepat **TypeScript 7 (`tsgo`)**, dukungan `experimentalDecorators` dan `emitDecoratorMetadata` masih dipertahankan penuh sebagai mekanisme utama auto-wiring dependency injection di backend Node.js.

---

## Praktik

Pada bagian praktik ini, kita membangun project **pure ESM** `antrerapi-anatomi` menggunakan **NestJS 12.6.3**, **TypeScript 7.0.2**, dan **Node.js 26 LTS** untuk domain **PT Antre Rapi Nusantara** (**AntreRapi**). Aplikasi memuat dua feature module (`HealthModule` dan `CatalogModule`), berjalan di atas **Express 5** maupun **Fastify 5**, menangani nominal rupiah utuh memakai `bigint`, serta diverifikasi melalui `tsc --noEmit`, `tsc -p tsconfig.build.json`, runtime compiled smoke test `node dist/smoke.js`, dan test suite **Vitest 5.1.2** bersama `unplugin-swc`.

> [!NOTE]
> Seluruh berkas project lengkap tersedia di `./kode/antrerapi-anatomi` dan solusi keempat latihan di `./solusi/`. Jalankan skrip penguji PowerShell pada akhir langkah untuk memverifikasi keseluruhan pemeriksaan.

### Langkah 1 · Menyiapkan manifest `package.json`, `tsconfig.json`, `nest-cli.json`, dan `vitest.config.ts`

Siapkan folder proyek `antrerapi-anatomi` dari terminal PowerShell 7:

```powershell
mkdir antrerapi-anatomi\src\health -Force
mkdir antrerapi-anatomi\src\catalog -Force
mkdir antrerapi-anatomi\test -Force
Set-Location antrerapi-anatomi
```

Buat file manifes `antrerapi-anatomi/package.json` dengan seluruh versi dependensi di-pin eksplisit dan `"type": "module"` aktif:

```json
{
  "name": "belajar-anatomi-nestjs",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/main.js",
    "start:fastify": "node dist/main.fastify.js",
    "smoke": "node dist/smoke.js",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "@nestjs/platform-fastify": "12.6.3",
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

Buat file konfigurasi TypeScript `antrerapi-anatomi/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "outDir": "./dist",
    "rootDir": ".",
    "strict": true,
    "noImplicitOverride": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "skipLibCheck": true,
    "esModuleInterop": true
  },
  "include": ["src/**/*.ts", "test/**/*.ts", "vitest.config.ts"]
}
```

Pisahkan konfigurasi produksi di `antrerapi-anatomi/tsconfig.build.json` agar folder `test/` tidak pernah ikut ter-compile ke `dist/`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "rootDir": "./src",
    "outDir": "./dist"
  },
  "include": ["src/**/*.ts"],
  "exclude": ["test", "dist", "node_modules"]
}
```

Tambahkan konfigurasi Nest CLI di `antrerapi-anatomi/nest-cli.json` dan test runner Vitest + `unplugin-swc` di `antrerapi-anatomi/vitest.config.ts`:

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true
  }
}
```

```typescript
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.spec.ts'],
  },
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
});
```

Pasang seluruh paket menggunakan pnpm:

```powershell
pnpm install
```

### Langkah 2 · Menyusun `HealthModule` dan `CatalogModule`

Mulai dari fitur pemeriksaan kesehatan layanan pada `src/health/health.controller.ts` dan pembungkus modulnya `src/health/health.module.ts`:

```typescript
// File: antrerapi-anatomi/src/health/health.controller.ts
import { Controller, Get } from '@nestjs/common';

@Controller('api/v1/health')
export class HealthController {
  @Get()
  getStatus() {
    return {
      status: 'ok',
      product: 'AntreRapi',
      company: 'PT Antre Rapi Nusantara',
    };
  }
}
```

```typescript
// File: antrerapi-anatomi/src/health/health.module.ts
import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
```

Perhatikan import `./health.controller.js` meski file fisik di disk bernama `.ts`. Pada `"moduleResolution": "nodenext"`, penulisan ekstensi `.js` tersebut memastikan hasil kompilasi ESM di `dist/` berjalan langsung pada Node.js 26 tanpa memerlukan bundler tambahan!

Selanjutnya bangun fitur katalog layanan pada `src/catalog/`. Di `CatalogService`, simpan harga layanan secara internal memakai tipe `bigint` rupiah utuh (`85_000n`) lalu lakukan serialization eksplisit ke `string` pada DTO HTTP karena `JSON.stringify` menolak nilai `bigint` mentah:

```typescript
// File: antrerapi-anatomi/src/catalog/catalog.service.ts
import { Injectable } from '@nestjs/common';

export interface SalonServiceItem {
  readonly id: string;
  readonly tenantSlug: string;
  readonly name: string;
  readonly durationMinutes: number;
  readonly bufferMinutes: number;
  readonly priceIdr: bigint;
}

export interface SalonServiceDto {
  readonly id: string;
  readonly tenantSlug: string;
  readonly name: string;
  readonly durationMinutes: number;
  readonly bufferMinutes: number;
  readonly priceIdr: string;
}

@Injectable()
export class CatalogService {
  private readonly items: readonly SalonServiceItem[] = [
    {
      id: 'srv-potong-cuci',
      tenantSlug: 'salon-melati',
      name: 'Potong & Cuci Rambut',
      durationMinutes: 45,
      bufferMinutes: 15,
      priceIdr: 85_000n,
    },
    {
      id: 'srv-studio-potret',
      tenantSlug: 'studio-senja',
      name: 'Sesi Foto Studio 60 Menit',
      durationMinutes: 60,
      bufferMinutes: 15,
      priceIdr: 250_000n,
    },
  ];

  listAll(): readonly SalonServiceDto[] {
    return this.items.map((item) => this.toDto(item));
  }

  findById(id: string): SalonServiceDto | undefined {
    const found = this.items.find((item) => item.id === id);
    return found ? this.toDto(found) : undefined;
  }

  private toDto(item: SalonServiceItem): SalonServiceDto {
    // JSON.stringify menolak bigint secara bawaan, sehingga nominal rupiah utuh diserialisasi eksplisit.
    return {
      id: item.id,
      tenantSlug: item.tenantSlug,
      name: item.name,
      durationMinutes: item.durationMinutes,
      bufferMinutes: item.bufferMinutes,
      priceIdr: item.priceIdr.toString(),
    };
  }
}
```

Lengkapi controller dan modul fitur katalog agar `CatalogService` resmi di-export kepada modul lain yang kelak membutuhkannya:

```typescript
// File: antrerapi-anatomi/src/catalog/catalog.controller.ts
import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { CatalogService, type SalonServiceDto } from './catalog.service.js';

@Controller('api/v1/services')
export class CatalogController {
  private readonly catalogService: CatalogService;

  constructor(catalogService: CatalogService) {
    this.catalogService = catalogService;
  }

  @Get()
  findAll(): readonly SalonServiceDto[] {
    return this.catalogService.listAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string): SalonServiceDto {
    const found = this.catalogService.findById(id);
    if (!found) {
      throw new NotFoundException(`Layanan '${id}' tidak ditemukan.`);
    }
    return found;
  }
}
```

```typescript
// File: antrerapi-anatomi/src/catalog/catalog.module.ts
import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
```

### Langkah 3 · Merangkai `AppModule`, bootstrap Express 5 (`main.ts`), dan Fastify 5 (`main.fastify.ts`)

Satukan kedua modul fitur di `src/app.module.ts`, lalu tulis titik masuk Express 5 di `src/main.ts` beserta varian adapter Fastify 5 di `src/main.fastify.ts`:

```typescript
// File: antrerapi-anatomi/src/app.module.ts
import { Module } from '@nestjs/common';
import { CatalogModule } from './catalog/catalog.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [HealthModule, CatalogModule],
})
export class AppModule {}
```

```typescript
// File: antrerapi-anatomi/src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

await bootstrap();
```

```typescript
// File: antrerapi-anatomi/src/main.fastify.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';

async function bootstrapFastify(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
  );
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port, '0.0.0.0');
}

await bootstrapFastify();
```

Cermati bahwa di `CatalogController` maupun `HealthModule`, kita sengaja menghindari parameter property constructor seperti `constructor(private readonly catalogService: CatalogService)` dan memilih deklarasi field `private readonly` eksplisit agar kode tetap bersih dan selaras dengan standar ECMAScript modern.

### Langkah 4 · Menulis Unit Test, Dual-Adapter E2E Test, dan Smoke Test ESM

Tambahkan unit test menggunakan `Test.createTestingModule` di `test/catalog.service.spec.ts` dan e2e test yang memvalidasi `AppModule` di atas **Express 5** maupun **Fastify 5** secara berdampingan di `test/app.e2e.spec.ts`:

```typescript
// File: antrerapi-anatomi/test/catalog.service.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { CatalogService } from '../src/catalog/catalog.service.js';

describe('CatalogService', () => {
  it('menyajikan layanan tenant dengan nominal rupiah utuh bertipe string di DTO', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [CatalogService],
    }).compile();

    const service = moduleRef.get(CatalogService);
    const all = service.listAll();

    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({
      id: 'srv-potong-cuci',
      tenantSlug: 'salon-melati',
      priceIdr: '85000',
    });
    expect(service.findById('srv-studio-potret')?.tenantSlug).toBe('studio-senja');
    expect(service.findById('srv-tidak-ada')).toBeUndefined();

    await moduleRef.close();
  });
});
```

```typescript
// File: antrerapi-anatomi/test/app.e2e.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('AppModule across Express 5 & Fastify 5 adapters', () => {
  it('berjalan normal pada platform default Express 5', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    const health = await request(app.getHttpServer()).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({
      status: 'ok',
      product: 'AntreRapi',
      company: 'PT Antre Rapi Nusantara',
    });

    const services = await request(app.getHttpServer()).get('/api/v1/services');
    expect(services.status).toBe(200);
    expect(services.body).toHaveLength(2);
    expect(services.body[0].priceIdr).toBe('85000');

    const notFound = await request(app.getHttpServer()).get('/api/v1/services/invalid');
    expect(notFound.status).toBe(404);

    await app.close();
  });

  it('berjalan identik di atas FastifyAdapter (Fastify 5)', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const healthRes = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json()).toEqual({
      status: 'ok',
      product: 'AntreRapi',
      company: 'PT Antre Rapi Nusantara',
    });

    const detailRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services/srv-potong-cuci',
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().priceIdr).toBe('85000');

    await app.close();
  });
});
```

Lengkapi juga berkas `src/smoke.ts` guna membuktikan kode hasil kompilasi `tsc -p tsconfig.build.json` (`dist/*.js`) benar-benar dapat di-load langsung sebagai modul ES murni oleh Node.js 26:

```typescript
// File: antrerapi-anatomi/src/smoke.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { CatalogService } from './catalog/catalog.service.js';

async function verifyCompiledEsm(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  const catalog = app.get(CatalogService);
  const items = catalog.listAll();
  if (items.length !== 2 || items[0]?.priceIdr !== '85000') {
    throw new Error(`Smoke check gagal: ${JSON.stringify(items)}`);
  }
  await app.close();
  console.log(`ESM_SMOKE_OK | services=${items.length} | firstPrice=${items[0].priceIdr}`);
}

await verifyCompiledEsm();
```

### Langkah 5 · Menjalankan Server dan Verifikasi Otomatis

Untuk menjalankan seluruh rangkaian pemeriksaan (`tsc --noEmit`, `tsc -p tsconfig.build.json`, runtime `node dist/smoke.js`, `vitest run` di project utama, plus keempat solusi latihan), eksekusi dari folder modul:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 17 NestJS 12 (Pure ESM + TypeScript 7) ===
LULUS  kode/antrerapi-anatomi (typecheck tsc --noEmit)
LULUS  kode/antrerapi-anatomi (build dist/ + smoke ESM Node 26)
LULUS  kode/antrerapi-anatomi (vitest Express 5 & Fastify 5)
LULUS  solusi/latihan-1 (typecheck + vitest)
LULUS  solusi/latihan-2 (typecheck + vitest)
LULUS  solusi/latihan-3 (typecheck + vitest)
LULUS  solusi/latihan-4 (typecheck + vitest)
SEMUA LULUS (7/7 pemeriksaan Modul 17 NestJS).
```

Jika ingin menjalankan server secara interaktif pada terminal Anda dan mengujinya via REST call PowerShell:

```powershell
Set-Location .\kode\antrerapi-anatomi
pnpm run build
pnpm run start
```

Di terminal terpisah, panggil:

```powershell
Invoke-RestMethod http://localhost:3000/api/v1/health
Invoke-RestMethod http://localhost:3000/api/v1/services
```

---

## Konvensi & best practice production

1. **Ikat proses server ke `'0.0.0.0'` dan panggil `app.enableShutdownHooks()`**: di container Cloud Run maupun Kubernetes, mendengarkan `localhost` (loopback) akan menolak semua trafik dari ingress proxy luar. Selain itu, tanpa `enableShutdownHooks()`, sinyal `SIGTERM` langsung memutus event loop Node.js tanpa memberi kesempatan koneksi database atau worker untuk berhenti dengan bersih.
2. **Tegakkan enkapsulasi modul melalui `exports` eksplisit**: sebuah module **AntreRapi** hanya mengekspos fasad service publiknya (misalnya `CatalogService`), sedangkan detail internal tidak di-export. Ketika kelak tim memisahkan modul billing menjadi microservice di Bagian IV, ketergantungan antar-fitur sudah bersih dari impor internal yang tersembunyi.
3. **Jaga controller tetap tipis dan bebaskan dari tipe spesifik adapter HTTP**: jangan mengimpor tipe `@Req() req: express.Request` atau `@Res() res` di controller bisnis kecuali ada kebutuhan streaming khusus; ketergantungan pada objek mentah tersebut menghancurkan portabilitas saat tim berpindah antara Express 5 dan Fastify 5 serta menonaktifkan interceptor otomatis NestJS.
4. **Pastikan `bigint` uang di-serialize secara eksplisit pada lapisan DTO**: di Node.js dan V8, `JSON.stringify({ price: 85_000n })` selalu melempar `TypeError: Do not know how to serialize a BigInt`. Ubah nilai `bigint` menjadi string pada batas DTO respons (`priceIdr.toString()`) sambil tetap menjaga kalkulasi domain dalam aritmetika `bigint` murni.
5. **Pin seluruh dependensi dan simpan `pnpm-lock.yaml` di Git**: reproduksibilitas build Node.js bergantung penuh pada lockfile yang ter-commit, apalagi saat mengetes kompatibilitas antara `@nestjs/*`, `reflect-metadata`, TypeScript 7, dan adapter HTTP.

> [!IMPORTANT]
> **Di production:** Jangan meng-compile ulang TypeScript secara on-the-fly (`tsx` atau watch mode) maupun menjalankan tool development seperti `@nestjs/cli` watch di container produksi! Gunakan multi-stage Dockerfile: tahap builder menjalankan `pnpm install --frozen-lockfile && pnpm run build` untuk menghasilkan folder `dist/` berisi JavaScript ES standar yang bersih, lalu image runner produksi cukup menyalin `dist/` bersama production dependencies dan menjalankan `node dist/main.js`. Memulai proses langsung dari berkas JS hasil kompilasi memangkas pemakaian RAM kontainer secara signifikan dan mencegah beban parser TypeScript memperlambat cold start di Cloud Run.

Selain pengemasan build produksi yang ramping, terapkan pula kebiasaan menjaga berkas titik masuk `src/main.ts` tetap ringkas dan dapat diprediksi. Ketika tim mulai menambahkan konfigurasi CORS, validation pipe, global prefix, atau logging middleware pada modul-modul berikutnya, kelompokkan konfigurasi bootstrap ke fungsi pembantu terpisah (`configureApp(app)`) supaya pengujian integration dan e2e dapat mereplikasi pipeline produksi secara identik tanpa menduplikasi puluhan baris kode setup `main.ts` di setiap berkas `.spec.ts`.

---

## Kesalahan umum (anti-pattern)

### 1. Lupa menaruh provider ke `exports` pada modul asal

```typescript
// Salah: CatalogService didaftarkan di providers, tetapi lupa di-export!
@Module({
  providers: [CatalogService],
})
export class CatalogModule {}
```

Akibatnya: saat `DepositModule` mengimpor `CatalogModule` lalu menyuntikkan `CatalogService` di constructor `DepositService`, **IoC container** gagal melakukan bootstrap dan melempar `Nest can't resolve dependencies of the DepositService (?)` walaupun nama kelas `CatalogService` terimpor sempurna di TypeScript.

```typescript
// Benar: buka kontrak publik modul lewat array exports.
@Module({
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
```

### 2. Lupa mengimpor `'reflect-metadata'` sebelum `AppModule` atau menonaktifkan `emitDecoratorMetadata`

```typescript
// Salah: langsung mengimpor AppModule tanpa polyfill reflect-metadata di atas main.ts atau file test!
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
```

Akibatnya: seluruh parameter constructor di dalam controller atau service terbaca sebagai `[undefined]` oleh NestJS sehingga injection gagal dengan pesan `UnknownDependenciesException` pada indeks ke-0 (yang membingungkan bila baru dilihat pertama kali).

```typescript
// Benar: import 'reflect-metadata' di baris pertama entry point main.ts dan file test spec.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
```

### 3. Menggunakan Fastify 5 tanpa memanggil `ready()` sebelum `app.inject()` di file test

Pada Express, `await app.init()` langsung menyiapkan `app.getHttpServer()` untuk `supertest`. Sebaliknya pada Fastify 5 (`FastifyAdapter`), plugin internal Fastify melakukan registrasi asinkron; memanggil `app.inject(...)` tepat sesudah `await app.init()` tanpa menunggu `await app.getHttpAdapter().getInstance().ready()` berisiko menyebabkan test flaky atau route belum terdaftar!

> [!WARNING]
> **Jebakan:** Pada proyek ESM pure (`"type": "module"`, `"moduleResolution": "nodenext"`), menulis import relatif tanpa ekstensi `.js` (`import { CatalogService } from './catalog.service';`) bisa saja lolos atau diam-diam ditangani oleh bundler/transformer selama unit test Vitest, lalu **meledak keras** saat dijalankan oleh Node.js 26 di `node dist/main.js` dengan error `ERR_MODULE_NOT_FOUND`! Biasakan selalu menjalankan skrip build `tsc -p tsconfig.build.json` dan smoke test compiled `node dist/smoke.js` pada setiap pipeline CI.

---

## Di dunia nyata

Dalam ekosistem startup teknologi, SaaS, dan agensi digital di Indonesia yang memilih TypeScript serta NestJS—seperti arsitektur **AntreRapi milik PT Antre Rapi Nusantara**—keputusan struktur modul sejak Modul 17 menentukan kelincahan pengembangan jangka panjang:

1. **Kecepatan Onboarding Engineer Full-Stack TypeScript**: tim yang sudah familier dengan TypeScript di frontend (React atau Angular) langsung produktif di backend karena struktur modul (`tenancy/`, `catalog/`, `scheduling/`, `booking/`) terasa seragam, terprediksi, serta dilengkapi type checking menyeluruh dari `tsconfig.json` ketat. Kode DTO antara backend API dan aplikasi admin pun sering dibagi dalam monorepo pnpm workspace agar perubahan field langsung memicu error kompilasi di kedua sisi.
2. **Migrasi Halus Menuju Cloud Run & Load Tinggi**: karena NestJS mendukung Fastify 5 tanpa menulis ulang service dan mendukung `enableShutdownHooks()`, startup SaaS dapat memulai versi MVP memakai adapter default Express 5 bersama beragam library middleware cepat, lalu mengganti satu baris di `main.ts` ke `FastifyAdapter` untuk endpoint widget reservasi publik yang paling padat trafik tanpa mengubah satu baris pun aturan bisnis booking. Pada platform serverless kontainer seperti Cloud Run yang dapat menskalakan instance hingga nol saat sepi, kombinasi Fastify 5 dan pure ESM membantu aplikasi bangun lebih gesit ketika permintaan pertama tiba di pagi hari saat salon baru buka.
3. **Batas Modul sebagai Jaring Pengaman Multi-Tenant**: pemisahan `TenancyModule`, `CatalogModule`, dan `BookingModule` dengan ekspor publik yang eksplisit memastikan tidak ada fitur baru yang diam-diam membaca data mentah modul lain tanpa melewati validasi dan isolasi tenant. Ketika jumlah developer berkembang dari dua pendiri menjadi tim lintas fitur, batas `exports` tersebut otomatis mencegah ketergantungan sirkular serta menjaga kecepatan refactoring tetap tinggi.

```text
Alur Produksi AntreRapi (NestJS 12 ESM + Node.js 26 LTS)
  HTTPS Ingress (Cloud Run) -> app.listen(port, '0.0.0.0')
                                 └─► Express 5 / Fastify 5 Adapter
                                       └─► AppModule -> HealthModule / CatalogModule (exports)
```

---

## Latihan

Kerjakan keempat latihan berjenjang di bawah ini dan uji seluruhnya otomatis menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] `TenantsModule` pada Adapter Express 5 (`solusi/latihan-1`)**: Buat `TenantsModule` berisi `TenantsService` dan `TenantsController` yang menyajikan `GET /api/v1/tenants` (mengembalikan `salon-melati` di zona `Asia/Jakarta` dan `studio-senja` di `Asia/Makassar`) serta `GET /api/v1/tenants/:slug` (mengembalikan `NotFoundException` HTTP `404` bila slug asing), lalu uji dengan Vitest dan `supertest`.
   *Kriteria selesai:* `latihan-1/test/tenants.e2e.spec.ts` lulus untuk daftar tenant (`200`), detail `studio-senja` (`200`), dan slug asing (`404`). Pembanding: [tenants.controller.ts](./solusi/latihan-1/src/tenants.controller.ts) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Memindahkan Modul ke `FastifyAdapter` (`solusi/latihan-2`)**: Jalankan `FastifyTenantsModule` di atas `FastifyAdapter` (`NestFactory.create<NestFastifyApplication>`) tanpa bergantung pada API spesifik Express, lalu uji lewat `await app.getHttpAdapter().getInstance().ready()` dan `app.inject(...)`.
   *Kriteria selesai:* `latihan-2/test/fastify-tenants.e2e.spec.ts` mengembalikan status serta JSON identik (`200` untuk `salon-melati` dan `404` untuk slug tidak sah). Pembanding: [fastify-tenants.module.ts](./solusi/latihan-2/src/fastify-tenants.module.ts) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Enkapsulasi Modul & Rumus DP `BR-17` (`solusi/latihan-3`)**: Buat `CatalogModule` (mengekspor `CatalogService`) dan `DepositModule` (mengimpor `CatalogModule`) yang menghitung uang muka DP memakai aritmetika `bigint` kelipatan Rp1.000 ke atas: `(price * pct + 99_999n) / 100_000n * 1_000n`, lalu verifikasi pula kegagalan DI apabila `exports` dihapus.
   *Kriteria selesai:* Permintaan `GET /api/v1/deposits/preview?serviceId=srv-cuci-spa` (`185_000n`, DP 30%) menghasilkan `"56000"` dan test modul tanpa `exports` menolak saat bootstrap DI. Pembanding: [deposit-encapsulation.module.ts](./solusi/latihan-3/src/deposit-encapsulation.module.ts) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Lifecycle Hook & Graceful Shutdown (`solusi/latihan-4`)**: Implementasikan `OnModuleInit`, `BeforeApplicationShutdown`, dan `OnApplicationShutdown` pada `LifecycleTrackerService` bersama pemanggilan `app.enableShutdownHooks()`, lalu buktikan urutan panggilannya selama `await app.init()` hingga `await app.close()`.
   *Kriteria selesai:* Test pada `latihan-4/test/lifecycle.spec.ts` menegaskan urutan pasti `['onModuleInit', 'beforeApplicationShutdown:none', 'onApplicationShutdown:none']`. Pembanding: [lifecycle.module.ts](./solusi/latihan-4/src/lifecycle.module.ts) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- **NestJS 12** menawarkan struktur arsitektur backend terstandar berbasis **[Module](../../../05-lampiran/glosarium.md#module)**, **[Controller](../../../05-lampiran/glosarium.md#controller)**, dan **[Provider](../../../05-lampiran/glosarium.md#provider)** yang membungkus **[Express](../../../05-lampiran/glosarium.md#express)** 5 maupun **[Fastify](../../../05-lampiran/glosarium.md#fastify)** 5 tanpa mengunci logika domain ke API adapter HTTP tertentu.
- **[Nest CLI](../../../05-lampiran/glosarium.md#nest-cli)** mempercepat scaffolding modul dan layanan baru secara konsisten, sementara fungsi **[bootstrap](../../../05-lampiran/glosarium.md#bootstrap)** di `src/main.ts` memuat `reflect-metadata`, mengaktifkan `enableShutdownHooks()`, dan mengikat alamat `'0.0.0.0'`.
- Seluruh provider bersifat privat di dalam modul asalnya kecuali didaftarkan pada `exports` lalu di-import oleh modul konsumen—membentuk disiplin enkapsulasi lintas fitur yang kuat.
- Mode **pure ESM** di NestJS 12 + TypeScript 7 mewajibkan `"type": "module"`, `"moduleResolution": "nodenext"`, ekstensi `.js` di setiap import relatif, serta menjaga `"experimentalDecorators": true` dan `"emitDecoratorMetadata": true` agar auto-wiring constructor injection bekerja baik saat `tsc` maupun pada unit test Vitest + `unplugin-swc`.

---

## Referensi resmi

- [NestJS Documentation — First Steps, Controllers, Providers & Modules](https://docs.nestjs.com/first-steps)
- [NestJS Documentation — Fastify Integration (`@nestjs/platform-fastify`)](https://docs.nestjs.com/techniques/performance)
- [NestJS Documentation — Lifecycle Events & Graceful Shutdown](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [NestJS CLI Reference — Commands, Schematics & `nest-cli.json`](https://docs.nestjs.com/cli/overview)
- [TypeScript Handbook — ECMAScript Modules in Node.js (`nodenext`)](https://www.typescriptlang.org/docs/handbook/modules/reference.html#node16-nodenext)

---

## Checkpoint capstone

Terapkan fondasi anatomi project Modul 17 ke inisialisasi [Capstone SaaS Booking Multi-tenant (M1)](../../capstone-saas-booking/README.md#9-fitur-per-milestone) milik **PT Antre Rapi Nusantara** (**AntreRapi**):

- [ ] Siapkan kerangka project `saas-booking` berstatus **pure ESM** (`"type": "module"`, `"moduleResolution": "nodenext"`, `"experimentalDecorators": true`, `"emitDecoratorMetadata": true`, `strict: true`).
- [ ] Pisahkan `TenancyModule`, `CatalogModule`, dan `HealthModule` di `AppModule` dengan batas `exports` eksplisit serta hindari parameter property jika memakai pedoman gaya konsisten tim.
- [ ] Aktifkan `app.enableShutdownHooks()` serta pengikatan port pada `'0.0.0.0'` di `src/main.ts`, dan pastikan build `tsc -p tsconfig.build.json` (`dist/main.js`) langsung dapat dijalankan oleh Node.js 26.
- [ ] Tambahkan test e2e Vitest + `unplugin-swc` yang memastikan `/v1/health` mengembalikan status sehat sebelum masuk ke pendalaman Dependency Injection di Modul 18.

---

← [16 · Clean code, SOLID & design patterns](../../bagian-1-bahasa-typescript/16-clean-code-solid-dan-design-patterns/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md) →
