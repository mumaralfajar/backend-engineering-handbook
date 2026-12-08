<!-- status:draft -->
# Modul 18 · Dependency Injection & IoC

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 17 · Mengenal framework & anatomi project](../17-mengenal-framework-dan-anatomi-project/README.md)

Di Modul 17 kita membongkar struktur file modul, metadata decorator, dan alur kompilasi TypeScript 7 ke Pure ESM di NestJS 12. Kini kita melangkah ke tulang punggung arsitektur NestJS yang menggerakkan setiap controller, service, guard, hingga koneksi database pada aplikasi SaaS multi-tenant **AntreRapi** milik **PT Antre Rapi Nusantara**: mekanisme **[dependency injection](../../../05-lampiran/glosarium.md#dependency-injection)** dan **[IoC container](../../../05-lampiran/glosarium.md#ioc-container)** milik NestJS. Berbeda dari Java atau C# yang mempertahankan informasi tipe interface sampai ke runtime melalui reflection JVM dan CLR, TypeScript menghapus seluruh `interface` saat dikompilasi menjadi JavaScript biasa. Memahami bagaimana NestJS menjembatani keterbatasan JavaScript melalui `reflect-metadata`, **injection token** berbasis `Symbol`, batas enkapsulasi `Module` (`imports`, `exports`, `providers`), **custom provider** (`useClass`, `useValue`, `useFactory`, `useExisting`), **provider scope** (`DEFAULT`, `REQUEST`, `TRANSIENT`), **dynamic module** (`forRoot` dan `forRootAsync`), hingga penyelesaian siklus ketergantungan (`forwardRef`) akan membuat kode backend Anda modular, deterministik, dan sangat ramah pengujian otomatis.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan cara kerja **[IoC container](../../../05-lampiran/glosarium.md#ioc-container)** NestJS membaca metadata constructor lewat `reflect-metadata` dan membangun graf instans **[provider](../../../05-lampiran/glosarium.md#provider)** beranotasi `@Injectable()`.
2. Merancang batas enkapsulasi **[module](../../../05-lampiran/glosarium.md#module)** (`imports`, `exports`, `providers`) secara bersih dan menimbang kapan `@Global()` layak atau berbahaya dipakai.
3. Menerapkan seluruh jenis **[custom provider](../../../05-lampiran/glosarium.md#custom-provider)** (`useClass`, `useValue`, `useFactory`, `useExisting`) bersama **[injection token](../../../05-lampiran/glosarium.md#injection-token)** (`Symbol(...)` + `@Inject`) untuk menyuntikkan interface dan nilai konfigurasi non-class seperti `Clock` dan aturan tarif `bigint`.
4. Memilih lifetime scope (`DEFAULT`, `REQUEST`, `TRANSIENT`) secara tepat serta menjelaskan efek **request-scope bubbling** yang ikut memicu re-instansiasi controller dan consumer di atasnya.
5. Membangun **[dynamic module](../../../05-lampiran/glosarium.md#dynamic-module)** melalui konvensi `forRoot` dan `forRootAsync` serta mengelola lifecycle startup dan graceful shutdown lewat `OnModuleInit`, `OnModuleDestroy`, dan `enableShutdownHooks()`.
6. Mengidentifikasi **[circular dependency](../../../05-lampiran/glosarium.md#circular-dependency)** pada waktu bootstrap, membedakan kapan **[forwardRef](../../../05-lampiran/glosarium.md#forwardref)** hanya berfungsi sebagai tambalan darurat, dan menyingkirkannya lewat refaktor desain acyclic.

## Konsep

### Masalah yang diselesaikan

Dalam backend SaaS booking **AntreRapi**, tenant **salon-melati** (zona waktu WIB / `Asia/Jakarta`) dan **studio-senja** (zona waktu WITA / `Asia/Makassar`) menggunakan layanan inti yang sama untuk menghitung biaya platform `bigint` (`*Idr`), mencatat stempel waktu transaksi, mengirim pengingat antrean SMS/WhatsApp, serta menjaga isolasi pelacakan tiap permintaan HTTP.

Jika controller langsung menulis `new PolicyService(new SystemClock(), ...)`, tiga persoalan besar segera muncul di project nyata:

1. **Test tidak deterministik**: menguji biaya promo atau jam buka tenant di masa lalu menjadi lambat dan rapuh karena memanggil jam sistem (`new Date()`) dan gateway notifikasi sungguhan di dalam constructor service.
2. **Duplikasi instance tanpa kendali**: bila lima module membuat `new Pool()` atau `new NotifierService()` masing-masing, koneksi membludak atau konfigurasi antar-bagian tidak lagi sinkron.
3. **Batas tipe hilang di runtime JavaScript**: di TypeScript, `interface Clock` dan `interface BookingPolicy` lenyap menjadi nol byte ketika file `.ts` berubah menjadi `.js`. Container runtime JavaScript tidak tahu class mana yang harus disuntikkan hanya dari tipe interface TypeScript tanpa mekanisme token eksplisit.

IoC container NestJS mengambil alih seluruh proses penciptaan dan penyambungan objek tersebut secara deklaratif dari metadata module.

### Provider, `@Injectable()`, dan `emitDecoratorMetadata`

Di NestJS, hampir segala komponen kolaborator—service bisnis, repository akses data, adapter gateway pembayaran, hingga formatter log—disebut **provider**. Agar sebuah class dapat dikelola oleh container NestJS sebagai provider yang juga sanggup menerima dependency dari luar, Anda menandainya dengan decorator **`@Injectable()`**.

Bagaimana NestJS mengetahui parameter constructor sebuah class? Saat `emitDecoratorMetadata: true` dan `experimentalDecorators: true` aktif di `tsconfig.json` (dan `import 'reflect-metadata';` dimuat pada baris paling awal entrypoint maupun file test), compiler TypeScript atau SWC menyelipkan metadata tersembunyi `design:paramtypes` pada class tersebut. Ketika parameter constructor bertipe **class konkret** seperti `PolicyService` atau `SingletonCounterService`, NestJS membaca token berupa referensi fungsi class itu sendiri dan mencarinya di dalam **module container**.

Sebaliknya, apabila parameter constructor bertipe **interface TypeScript** (`Clock`, `BookingPolicy`), primitif (`string`, `bigint`), atau fungsi (`DeliveryFormatter`), JavaScript hasil transpilation mencatat tipenya sekadar sebagai `Object`, `String`, atau `Function` yang ambigu. Di titik inilah **`@Inject(TOKEN)`** wajib dipasang agar IoC container tidak menebak dari tipe TypeScript, melainkan langsung mencocokkan **injection token** eksplisit (`Symbol('CLOCK_TOKEN')` atau string unik).

### Arsitektur Module: `imports`, `exports`, `providers`, dan `@Global()`

Berbeda dengan ASP.NET Core dan Spring Boot yang secara default meletakkan hampir seluruh registrasi komponen di satu kontainer global tingkat aplikasi, **NestJS bersifat module-scoped secara ketat (encapsulated by default)**.

```mermaid
flowchart LR
    NM["NotifierModule<br/>exports: CLOCK_TOKEN, NOTIFIER_TOKEN,<br/>PRIMARY_NOTIFIER_ALIAS"] -->|"imports"| PM["PolicyModule.forRootAsync<br/>useFactory + inject"]
    NM -->|"imports"| SM["ScopeModule<br/>DEFAULT / REQUEST / TRANSIENT"]
    PM -->|"exports PolicyService"| AM["AppModule<br/>controllers: DiController"]
    SM -->|"exports Services & Tracker"| AM
    NM -->|"imports"| AM
    AM -->|"NestFactory.create()"| RT["Runtime Graph + OnModuleInit / OnModuleDestroy"]
```

Setiap `@Module({...})` memiliki empat daftar utama dengan tanggung jawab tegas:

| Properti Metadata | Peran dalam Resolusi Container NestJS | Contoh di AntreRapi |
|---|---|---|
| **`providers`** | Mendaftarkan provider milik internal module ini (secara default bersifat privat hanya untuk module ini) | `SmsNotifierService`, `PolicyService`, `RequestTraceService` |
| **`controllers`** | Mendaftarkan controller penerima HTTP yang otomatis dapat meng-inject provider dari module ini dan import-nya | `DiController` pada `AppModule` |
| **`exports`** | Membuka subset provider atau re-export module agar boleh dikonsumsi module lain yang mengimpor module ini | `exports: [CLOCK_TOKEN, NOTIFIER_TOKEN, PolicyService]` |
| **`imports`** | Menarik semua simbol yang masuk daftar `exports` dari module lain ke dalam cakupan scope module ini | `imports: [NotifierModule, PolicyModule.forRootAsync(...)]` |

Jika `ScopeModule` mendaftarkan `RequestTraceService` pada `providers`, tetapi lupa memasukkannya ke array `exports`, lalu `DiController` di `AppModule` mencoba menyuntikkan `RequestTraceService`, aplikasi langsung gagal menyala dengan error terkenal: `Nest can't resolve dependencies of the DiController (...)`.

Decorator **`@Global()`** memang bisa mengubah satu module menjadi tersedia di seluruh module aplikasi tanpa di-import ulang di setiap fitur. Namun tim produksi senior membatasinya **hanya untuk utilitas infrastruktur lintas aplikasi sejati** (misalnya konfigurasi inti atau logger global), karena terlalu banyak module `@Global()` menyembunyikan ketergantungan antar-fitur dan menyulitkan isolasi pengujian unit/module.

### Custom Provider: `useClass`, `useValue`, `useFactory`, dan `useExisting`

Menulis nama class langsung di array `providers: [PolicyService]` hanyalah singkatan sintaksis (shorthand) dari bentuk lengkap `{ provide: PolicyService, useClass: PolicyService }`. Untuk kebutuhan aplikasi enterprise, NestJS menyediakan empat strategi **custom provider**:

1. **`useValue`**: langsung mengikat suatu token ke nilai statis, konstanta konfigurasi `BookingPolicy`, objek literal, atau mock sinkron untuk testing (`{ provide: CLOCK_TOKEN, useValue: { now: () => new Date() } }`). Karena tidak melalui proses instansiasi constructor oleh container, nilai ini langsung siap dipakai seketika, termasuk di dalam `.overrideProvider(...).useValue(...)` saat test berjalan.
2. **`useClass`**: memilih implementasi class mana yang akan diinstansiasi container untuk token tertentu—baik untuk menukar driver SMS menjadi WhatsApp maupun mengganti implementasi production dengan fake class di test (`overrideProvider(NOTIFIER_TOKEN).useClass(WhatsAppNotifierService)`). Container tetap menyuntikkan seluruh dependensi constructor milik class baru tersebut.
3. **`useFactory`**: mengeksekusi fungsi pabrik sinkron maupun **`async`** sebelum aplikasi siap menerima request (`Promise` akan ditunggu hingga resolve oleh bootstrapper NestJS!). Array **`inject: [...]`** memasok token lain yang sudah ter-register di module yang sama atau module yang di-import sebagai argumen berurutan ke parameter `useFactory`. Pola ini sangat krusial saat Anda perlu merakit client SDK pihak ketiga atau formatter berbasis nilai konfigurasi dinamis.
4. **`useExisting`**: membuat **alias** yang menunjuk ke provider lain yang **sudah terdaftar** di container. Penting: `useExisting: NOTIFIER_TOKEN` **tidak pernah membuat instans kedua**. Apabila provider tujuan memakai scope `DEFAULT`, baik konsumen yang meminta `NOTIFIER_TOKEN` maupun konsumen yang meminta `PRIMARY_NOTIFIER_ALIAS` menerima referensi objek tunggal yang identik (`notifier === primaryAlias` bernilai `true`).

### Injection Token: Class vs String vs `Symbol`

Ada tiga tipe token sah sebagai kunci `provide:` dan `@Inject(...)` di NestJS:

- **Referensi Class**: paling ergonomis saat provider merupakan class konkret (`SingletonCounterService`) tanpa butuh decorator `@Inject`.
- **String Token**: mudah dibaca di stack trace log (`'DELIVERY_FORMATTER'`), namun rentan tabrakan nama apabila dua library atau tim fitur berbeda sama-sama memilih string `'CONFIG'`.
- **`Symbol(...)`**: standar produksi paling aman untuk kontrak non-class dan interface TypeScript (`export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN')`). Setiap `Symbol` dijamin unik di level runtime JavaScript, memaksa pengembang mengekspor dan mengimpor referensi token secara eksplisit sehingga autocomplete dan refaktor TypeScript bekerja utuh tanpa typo string tersembunyi.

### Provider Scope (`DEFAULT`, `REQUEST`, `TRANSIENT`) dan Efek Bubbling

Secara default, NestJS menggunakan scope **`Scope.DEFAULT`** (singleton per module container di aplikasi). Satu instance dibuat sekali saat bootstrap, dibagikan untuk seluruh request HTTP paralel, lalu dipakai ulang hingga proses berhenti. Karena Node.js mengeksekusi operasi non-blocking dalam event loop tunggal dan memproses ratusan request konkeren yang saling berselang-seling melalui `await`, **provider `DEFAULT` wajib stateless** terhadap data milik pengguna per request.

Untuk skenario khusus, NestJS menyediakan dua scope tambahan:

- **`Scope.TRANSIENT`**: setiap konsumen yang meng-inject provider ini memperoleh instans tersendiri yang baru. Contohnya, bila `AlphaConsumer` dan `BetaConsumer` sama-sama meng-inject `TransientIdService`, keduanya masing-masing menerima instans `TransientIdService` dengan UUID yang berbeda, namun selama `AlphaConsumer` bersifat singleton (`DEFAULT`), instans transient miliknya tetap menempel sepanjang hidup singleton tersebut—perhatikan agar Anda tidak memicu [captive dependency](../../../05-lampiran/glosarium.md#captive-dependency) tanpa sengaja!
- **`Scope.REQUEST`**: NestJS menciptakan instans provider baru untuk setiap permintaan HTTP masuk dan menyerahkannya ke garbage collector sesudah respons selesai dikirim. **Dampak penting yang sering terlewat:** request scope bersifat menular ke atas (**scope bubbling**). Bila `RequestTraceService` (`Scope.REQUEST`) disuntikkan ke `DiController`, maka `DiController` ikut berubah menjadi request-scoped—termasuk seluruh chain service di antara keduanya! Akibatnya pada setiap HTTP request, NestJS merekonstruksi controller baru serta membangkitkan instans `TransientIdService` baru pada controller itu, yang menurunkan throughput bila diterapkan secara membabi-buta ke jalur traffic tinggi. Untuk sekadar membawa `correlationId` atau konteks tenant per request tanpa memicu alokasi pohon objek setiap permintaan, arsitektur Node modern umumnya memilih **`AsyncLocalStorage`** (`nestjs-cls`) bersama service `DEFAULT`.

### Dynamic Module (`forRoot` / `forRootAsync`), Lifecycle, dan `forwardRef`

Module statis dengan dekorator `@Module({...})` saja tidak bisa menerima konfigurasi dari pemanggilnya. Untuk membangun module reusable—seperti modul koneksi database, antrean, atau aturan tenant **`PolicyModule`** di **AntreRapi**—NestJS menstandarkan metode statis pengembali objek **`DynamicModule`**:

- **`forRoot(options)`**: menerima objek opsi sinkron saat compile/import module lalu mendaftarkannya lewat `useValue` pada `providers` sebelum menyertakan `Service` inti dan mengekspornya di `exports`.
- **`forRootAsync(options)`**: menerima `{ imports, inject, useFactory }` (dan variasi `useClass`/`useExisting`) agar opsi konfigurasi dapat dibaca secara asinkron atau dirakit setelah token dari module lain (seperti `ConfigService` di Modul 19 atau `PORTAL_LABEL_TOKEN` dari `NotifierModule`) selesai diinisialisasi.

Selain itu, IoC container NestJS menyediakan lifecycle hook eksplisit pada provider yang mengimplementasikan **`OnModuleInit`** (`onModuleInit()`) dan **`OnModuleDestroy`** (`onModuleDestroy()`). Penting diingat: `onModuleDestroy()` pada aplikasi HTTP hanya otomatis terpicu ketika server ditutup dengan `app.close()` atau ketika **`app.enableShutdownHooks()`** dipanggil sebelum `app.listen(...)` agar sinyal OS seperti `SIGTERM` / `SIGINT` dari Kubernetes diteruskan menjadi graceful shutdown.

Terakhir, apabila dua service atau dua module saling menyuntikkan di constructor (`A -> B` dan `B -> A`), container menghentikan startup dengan error **[circular dependency](../../../05-lampiran/glosarium.md#circular-dependency)** karena `design:paramtypes` di salah satu sisi bernilai `undefined` saat class pasangannya belum selesai dievaluasi. NestJS menyediakan **`@Inject(forwardRef(() => TargetService))`** sebagai katup penyelamat sementara, baik pada tingkat provider maupun tingkat `imports: [forwardRef(() => OtherModule)]`. Walau demikian, langkah desain paling sehat tetap mematahkan siklus melalui pemisahan tanggung jawab: ekstrak logika bersama ke komponen ketiga yang lebih rendah atau gunakan pola event-driven sehingga graf dependensi kembali bersih searah.

> [!NOTE]
> **Yang baru di versi berikutnya:** Sepanjang perkembangan **NestJS 11–12** dan **TypeScript 7** (`nodenext` Pure ESM), arsitektur dependency injection tetap bertumpu pada `reflect-metadata` bersama SWC (`unplugin-swc`) agar metadata constructor tetap akurat saat diuji sangat cepat lewat Vitest tanpa compiler `tsc` lambat. Untuk menghindari pembengkakan overhead GC dari `Scope.REQUEST`, praktik modern di ekosistem NestJS semakin mengandalkan **`ModuleRef`** / **`ContextIdFactory`** saat membutuhkan resolusi dinamis atau **`AsyncLocalStorage`** Node 26 untuk request context berbiaya nyaris nol pada rute ber-QPS tinggi.

---

## Praktik

Pada praktik ini, kita merakit project **NestJS 12 (`12.6.3`) Pure ESM** di atas **TypeScript 7.0.2** dan **Node 26** bernama `antrerapi-di` untuk domain multi-tenant **AntreRapi**, mempraktikkan custom provider (`useValue`, `useClass`, `useFactory`, `useExisting`), injection token `Symbol`, dynamic module (`forRoot` dan `forRootAsync`), lifetime `DEFAULT`/`REQUEST`/`TRANSIENT`, `forwardRef`, serta pengujian otomatis Vitest + Supertest.

> [!NOTE]
> Seluruh project lengkap berikut keempat solusi latihan tersedia di `./kode/antrerapi-di` dan `./solusi/`. Anda dapat langsung memverifikasi semuanya melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

### Langkah 1 · Menyiapkan manifest ESM, `tsconfig.json`, `vitest.config.ts`, dan token inti

Langkah pertama menetapkan konfigurasi Pure ESM (`"type": "module"`, `"module": "nodenext"`) bersama `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `reflect-metadata`, serta `unplugin-swc` untuk **Vitest 5**. Perhatikan penambahan `"types": ["node"]` pada `tsconfig.json`—pengaturan ini penting di **TypeScript 7** agar modul bawaan Node seperti `node:crypto`, `node:assert/strict`, dan variabel global `process` ikut dikenali saat kompilasi produksi `tsc -p tsconfig.build.json` yang mengecualikan folder `test/`.

Buat `kode/antrerapi-di/package.json`:

```json
{
  "name": "belajar-di-nestjs",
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

Buat `kode/antrerapi-di/tsconfig.json`, `kode/antrerapi-di/tsconfig.build.json`, dan `kode/antrerapi-di/nest-cli.json`:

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
    "esModuleInterop": true,
    "types": ["node"]
  },
  "include": ["src/**/*.ts", "test/**/*.ts", "vitest.config.ts"]
}
```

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

Selanjutnya, siapkan konfigurasi Vitest beserta kontrak token berbasis `Symbol(...)` untuk **AntreRapi** (`CLOCK_TOKEN`, `BOOKING_POLICY_TOKEN`, `NOTIFIER_TOKEN`, `PRIMARY_NOTIFIER_ALIAS`, `PORTAL_LABEL_TOKEN`, dan `DELIVERY_FORMATTER_TOKEN`):

```ts
// File: antrerapi-di/vitest.config.ts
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

```ts
// File: antrerapi-di/src/tokens.ts
import type { InjectionToken, ModuleMetadata } from '@nestjs/common';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');
export const BOOKING_POLICY_TOKEN = Symbol('BOOKING_POLICY_TOKEN');
export const NOTIFIER_TOKEN = Symbol('NOTIFIER_TOKEN');
export const PRIMARY_NOTIFIER_ALIAS = Symbol('PRIMARY_NOTIFIER_ALIAS');
export const PORTAL_LABEL_TOKEN = Symbol('PORTAL_LABEL_TOKEN');
export const DELIVERY_FORMATTER_TOKEN = Symbol('DELIVERY_FORMATTER_TOKEN');

export interface Clock {
  now(): Date;
}

export interface BookingPolicy {
  environmentLabel: string;
  platformFeePct: bigint;
  minBookingIdr: bigint;
}

export interface Notifier {
  readonly channel: string;
  sendBookingNotice(tenantSlug: string, message: string): string;
}

export type DeliveryFormatter = (channel: string, body: string) => string;

export interface PolicyModuleAsyncOptions extends Pick<ModuleMetadata, 'imports'> {
  inject?: InjectionToken[];
  useFactory: (...args: any[]) => BookingPolicy | Promise<BookingPolicy>;
}
```

Perhatikan bagaimana seluruh kontrak `Clock`, `BookingPolicy`, dan `Notifier` hanya berupa interface TypeScript tanpa implementasi kelas konkret yang bocor keluar, sedangkan `Symbol(...)` diekspor terpisah sebagai jembatan runtime menuju IoC container. Dengan pemisahan kontrak dan implementasi ini, paket penguji maupun modul fitur lain cukup mengenal token dan bentuk interface-nya tanpa harus mengimpor implementasi gateway produksi secara langsung.

### Langkah 2 · Menyusun Custom Providers (`NotifierModule`) & Dynamic Module (`PolicyModule`)

Di langkah kedua ini kita merangkai dua feature module dengan batas kepemilikan jelas. Pertama, `NotifierModule` menggabungkan seluruh ragam custom provider dalam satu wadah terstruktur: `useValue` untuk nilai string label gateway dan `systemClock`, `useFactory` + `inject` untuk merakit fungsi formatter `DELIVERY_FORMATTER_TOKEN`, `useClass` untuk mengikat implementasi aktif `SmsNotifierService`, dan `useExisting` untuk menciptakan `PRIMARY_NOTIFIER_ALIAS` yang berbagi objek singleton identik dengan `NOTIFIER_TOKEN`. Kedua, `PolicyModule` mengimplementasikan pola dynamic module (`forRoot` dan `forRootAsync`) serta menghitung tarif transaksi memakai tipe `bigint` (`*Idr`) sebelum diserialisasikan eksplisit ke string JSON melalui `.toString()`.

```ts
// File: antrerapi-di/src/notifier/notifier.module.ts
import { Inject, Injectable, Module } from '@nestjs/common';
import {
  CLOCK_TOKEN,
  DELIVERY_FORMATTER_TOKEN,
  NOTIFIER_TOKEN,
  PORTAL_LABEL_TOKEN,
  PRIMARY_NOTIFIER_ALIAS,
  type Clock,
  type DeliveryFormatter,
  type Notifier,
} from '../tokens.js';

@Injectable()
export class SmsNotifierService implements Notifier {
  public readonly channel = 'sms-gateway';
  private readonly formatter: DeliveryFormatter;

  public constructor(
    @Inject(DELIVERY_FORMATTER_TOKEN) formatter: DeliveryFormatter,
  ) {
    this.formatter = formatter;
  }

  public sendBookingNotice(tenantSlug: string, message: string): string {
    return this.formatter('SMS', `[${tenantSlug}] ${message}`);
  }
}

@Injectable()
export class WhatsAppNotifierService implements Notifier {
  public readonly channel = 'whatsapp-business';
  private readonly formatter: DeliveryFormatter;

  public constructor(
    @Inject(DELIVERY_FORMATTER_TOKEN) formatter: DeliveryFormatter,
  ) {
    this.formatter = formatter;
  }

  public sendBookingNotice(tenantSlug: string, message: string): string {
    return this.formatter('WA', `[${tenantSlug}] ${message}`);
  }
}

const systemClock: Clock = {
  now: () => new Date(),
};

@Module({
  providers: [
    SmsNotifierService,
    WhatsAppNotifierService,
    {
      provide: PORTAL_LABEL_TOKEN,
      useValue: 'AntreRapi Gateway',
    },
    {
      provide: CLOCK_TOKEN,
      useValue: systemClock,
    },
    {
      provide: DELIVERY_FORMATTER_TOKEN,
      useFactory: (label: string, clock: Clock): DeliveryFormatter => {
        return (channel: string, body: string) =>
          `${label} | ${channel} | ${clock.now().toISOString()} | ${body}`;
      },
      inject: [PORTAL_LABEL_TOKEN, CLOCK_TOKEN],
    },
    {
      provide: NOTIFIER_TOKEN,
      useClass: SmsNotifierService,
    },
    {
      provide: PRIMARY_NOTIFIER_ALIAS,
      useExisting: NOTIFIER_TOKEN,
    },
  ],
  exports: [
    CLOCK_TOKEN,
    PORTAL_LABEL_TOKEN,
    DELIVERY_FORMATTER_TOKEN,
    NOTIFIER_TOKEN,
    PRIMARY_NOTIFIER_ALIAS,
  ],
})
export class NotifierModule {}
```

```ts
// File: antrerapi-di/src/policy/policy.module.ts
import {
  BadRequestException,
  Inject,
  Injectable,
  Module,
  type DynamicModule,
} from '@nestjs/common';
import { NotifierModule } from '../notifier/notifier.module.js';
import {
  BOOKING_POLICY_TOKEN,
  CLOCK_TOKEN,
  type BookingPolicy,
  type Clock,
  type PolicyModuleAsyncOptions,
} from '../tokens.js';

const TENANT_TIMEZONES: Readonly<Record<string, string>> = {
  'salon-melati': 'Asia/Jakarta',
  'studio-senja': 'Asia/Makassar',
};

export interface BookingQuote {
  tenantSlug: string;
  timeZone: string;
  environmentLabel: string;
  basePriceIdr: string;
  feeIdr: string;
  totalPriceIdr: string;
  calculatedAtUtc: string;
}

@Injectable()
export class PolicyService {
  private readonly policy: BookingPolicy;
  private readonly clock: Clock;

  public constructor(
    @Inject(BOOKING_POLICY_TOKEN) policy: BookingPolicy,
    @Inject(CLOCK_TOKEN) clock: Clock,
  ) {
    this.policy = policy;
    this.clock = clock;
  }

  public calculateQuote(tenantSlug: string, basePriceIdr: bigint): BookingQuote {
    const timeZone = TENANT_TIMEZONES[tenantSlug];
    if (!timeZone) {
      throw new BadRequestException(`Tenant tidak dikenali: ${tenantSlug}`);
    }
    if (basePriceIdr < this.policy.minBookingIdr) {
      throw new BadRequestException(
        `Nominal minimal booking adalah ${this.policy.minBookingIdr.toString()} IDR.`,
      );
    }

    const feeIdr = (basePriceIdr * this.policy.platformFeePct) / 100n;
    const totalPriceIdr = basePriceIdr + feeIdr;

    return {
      tenantSlug,
      timeZone,
      environmentLabel: this.policy.environmentLabel,
      basePriceIdr: basePriceIdr.toString(),
      feeIdr: feeIdr.toString(),
      totalPriceIdr: totalPriceIdr.toString(),
      calculatedAtUtc: this.clock.now().toISOString(),
    };
  }
}

@Module({})
export class PolicyModule {
  public static forRoot(options: BookingPolicy): DynamicModule {
    return {
      module: PolicyModule,
      imports: [NotifierModule],
      providers: [
        {
          provide: BOOKING_POLICY_TOKEN,
          useValue: options,
        },
        PolicyService,
      ],
      exports: [BOOKING_POLICY_TOKEN, PolicyService],
    };
  }

  public static forRootAsync(options: PolicyModuleAsyncOptions): DynamicModule {
    return {
      module: PolicyModule,
      imports: [NotifierModule, ...(options.imports ?? [])],
      providers: [
        {
          provide: BOOKING_POLICY_TOKEN,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        PolicyService,
      ],
      exports: [BOOKING_POLICY_TOKEN, PolicyService],
    };
  }
}
```

Perhatikan satu detail krusial pada `tsconfig.json` Pure ESM: seluruh import antar-file lokal TypeScript (`../tokens.js`, `../notifier/notifier.module.js`) wajib ditulis memakai ekstensi `.js` agar hasil output ESM di folder `dist/` berjalan mulus langsung di Node 26. Selain itu, seluruh field constructor dideklarasikan eksplisit (`private readonly`) alih-alih menggunakan shorthand constructor parameter properties agar konsisten dengan dukungan era TypeScript modern (`erasableSyntaxOnly` / `emitDecoratorMetadata` eksplisit).

### Langkah 3 · Menyusun Scope Demo, `AppModule`, `main.ts`, dan `smoke.ts`

Di langkah ketiga ini kita membangun `ScopeModule` yang memadukan tiga provider berbeda scope (`SingletonCounterService` sebagai `DEFAULT`, `TransientIdService` ber-scope `Scope.TRANSIENT`, dan `RequestTraceService` ber-scope `Scope.REQUEST`), sekaligus `LifecycleTrackerService` yang menangkap hook `OnModuleInit` serta `OnModuleDestroy`. Karena `DiController` berada di bawah `AppModule`, seluruh keempat service pada `ScopeModule` wajib didaftarkan ke `exports` agar batas module tetap valid.

```ts
// File: antrerapi-di/src/scope/scope.module.ts
import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  Query,
  Scope,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NotifierModule } from '../notifier/notifier.module.js';
import { PolicyService, type BookingQuote } from '../policy/policy.module.js';
import {
  NOTIFIER_TOKEN,
  PORTAL_LABEL_TOKEN,
  PRIMARY_NOTIFIER_ALIAS,
  type Notifier,
} from '../tokens.js';

@Injectable()
export class SingletonCounterService {
  private hits = 0;

  public nextHit(): number {
    this.hits += 1;
    return this.hits;
  }
}

@Injectable({ scope: Scope.TRANSIENT })
export class TransientIdService {
  public readonly instanceId: string = randomUUID();
}

@Injectable({ scope: Scope.REQUEST })
export class RequestTraceService {
  public readonly requestTraceId: string = randomUUID();
  private readonly transientIdService: TransientIdService;

  public constructor(transientIdService: TransientIdService) {
    this.transientIdService = transientIdService;
  }

  public getServiceTransientId(): string {
    return this.transientIdService.instanceId;
  }
}

@Injectable()
export class LifecycleTrackerService implements OnModuleInit, OnModuleDestroy {
  private readonly events: string[] = [];

  public onModuleInit(): void {
    this.events.push('INIT');
  }

  public onModuleDestroy(): void {
    this.events.push('DESTROY');
  }

  public snapshot(): readonly string[] {
    return [...this.events];
  }
}

@Controller('api/v1/di')
export class DiController {
  private readonly policyService: PolicyService;
  private readonly notifier: Notifier;
  private readonly primaryAlias: Notifier;
  private readonly portalLabel: string;
  private readonly singletonCounter: SingletonCounterService;
  private readonly requestTrace: RequestTraceService;
  private readonly controllerTransient: TransientIdService;
  private readonly lifecycleTracker: LifecycleTrackerService;

  public constructor(
    policyService: PolicyService,
    @Inject(NOTIFIER_TOKEN) notifier: Notifier,
    @Inject(PRIMARY_NOTIFIER_ALIAS) primaryAlias: Notifier,
    @Inject(PORTAL_LABEL_TOKEN) portalLabel: string,
    singletonCounter: SingletonCounterService,
    requestTrace: RequestTraceService,
    controllerTransient: TransientIdService,
    lifecycleTracker: LifecycleTrackerService,
  ) {
    this.policyService = policyService;
    this.notifier = notifier;
    this.primaryAlias = primaryAlias;
    this.portalLabel = portalLabel;
    this.singletonCounter = singletonCounter;
    this.requestTrace = requestTrace;
    this.controllerTransient = controllerTransient;
    this.lifecycleTracker = lifecycleTracker;
  }

  @Get('policy')
  public getPolicyQuote(
    @Query('tenant') tenant = 'salon-melati',
    @Query('basePriceIdr') basePriceRaw = '150000',
  ): BookingQuote {
    let basePriceIdr: bigint;
    try {
      basePriceIdr = BigInt(basePriceRaw);
    } catch {
      throw new BadRequestException('Parameter basePriceIdr harus berupa bilangan bulat.');
    }
    return this.policyService.calculateQuote(tenant, basePriceIdr);
  }

  @Get('notify')
  public previewNotification(@Query('tenant') tenant = 'studio-senja') {
    const receipt = this.notifier.sendBookingNotice(
      tenant,
      'Antrean dikonfirmasi.',
    );
    return {
      portalLabel: this.portalLabel,
      channel: this.notifier.channel,
      sameInstanceAsAlias: this.notifier === this.primaryAlias,
      receipt,
    };
  }

  @Get('scopes')
  public inspectScopes() {
    return {
      singletonHits: this.singletonCounter.nextHit(),
      requestTraceId: this.requestTrace.requestTraceId,
      controllerTransientId: this.controllerTransient.instanceId,
      serviceTransientId: this.requestTrace.getServiceTransientId(),
      lifecycleEvents: this.lifecycleTracker.snapshot(),
    };
  }
}

@Module({
  imports: [NotifierModule],
  providers: [
    SingletonCounterService,
    TransientIdService,
    RequestTraceService,
    LifecycleTrackerService,
  ],
  exports: [
    SingletonCounterService,
    TransientIdService,
    RequestTraceService,
    LifecycleTrackerService,
  ],
})
export class ScopeModule {}
```

Sekarang hubungkan seluruh modul ke `AppModule`, tambahkan `enableShutdownHooks()` pada `main.ts`, dan buat `smoke.ts` guna menguji hasil build JavaScript Pure ESM secara langsung melalui Node 26:

```ts
// File: antrerapi-di/src/app.module.ts
import { Module } from '@nestjs/common';
import { NotifierModule } from './notifier/notifier.module.js';
import { PolicyModule } from './policy/policy.module.js';
import { DiController, ScopeModule } from './scope/scope.module.js';
import { PORTAL_LABEL_TOKEN } from './tokens.js';

@Module({
  imports: [
    NotifierModule,
    PolicyModule.forRootAsync({
      imports: [NotifierModule],
      inject: [PORTAL_LABEL_TOKEN],
      useFactory: (portalLabel: string) => ({
        environmentLabel: `${portalLabel} (Dynamic Async)`,
        platformFeePct: 5n,
        minBookingIdr: 50000n,
      }),
    }),
    ScopeModule,
  ],
  controllers: [DiController],
})
export class AppModule {}
```

```ts
// File: antrerapi-di/src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const port = Number(process.env['PORT'] ?? 3018);
  await app.listen(port, '0.0.0.0');
  console.log(`AntreRapi DI module listening on http://127.0.0.1:${port}`);
}

await bootstrap();
```

```ts
// File: antrerapi-di/src/smoke.ts
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { PolicyService } from './policy/policy.module.js';
import { LifecycleTrackerService } from './scope/scope.module.js';
import {
  NOTIFIER_TOKEN,
  PRIMARY_NOTIFIER_ALIAS,
  type Notifier,
} from './tokens.js';

async function verifyStandaloneContext(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  const policyService = app.get(PolicyService);
  const quote = policyService.calculateQuote('salon-melati', 200000n);
  assert.equal(quote.totalPriceIdr, '210000');

  const notifier = app.get<Notifier>(NOTIFIER_TOKEN);
  const alias = app.get<Notifier>(PRIMARY_NOTIFIER_ALIAS);
  assert.equal(notifier, alias);

  const tracker = app.get(LifecycleTrackerService);
  assert.deepEqual(tracker.snapshot(), ['INIT']);

  await app.close();
  assert.deepEqual(tracker.snapshot(), ['INIT', 'DESTROY']);
  console.log('ESM_DI_SMOKE_OK');
}

await verifyStandaloneContext();
```

### Langkah 4 · Menulis Pengujian Custom Provider, Scope, `forwardRef`, dan HTTP E2E

Suite pengujian kita terpecah menjadi dua berkas Vitest. Pertama, `custom-providers.spec.ts` menguji `PolicyModule.forRoot` sinkron, penggantian provider lewat `.overrideProvider(...).useValue(...)` dan `.useClass(...)`, keunikan `Scope.TRANSIENT` di antara dua consumer singleton (`AlphaTransientConsumer` dan `BetaTransientConsumer`), serta demonstrasi terisolasi cara `forwardRef(() => ...)` memecahkan circular dependency di dalam satu modul khusus tanpa mencemari `AppModule`. Kedua, `di.e2e.spec.ts` menjalankan aplikasi HTTP penuh memakai Supertest dan mengonfirmasi perilaku `Scope.REQUEST`, alias `useExisting`, perhitungan `bigint` ter-serialize string, serta pemicuan `OnModuleDestroy` saat `app.close()` dipanggil.

```ts
// File: antrerapi-di/test/custom-providers.spec.ts
import 'reflect-metadata';
import {
  forwardRef,
  Inject,
  Injectable,
  Module,
  Scope,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { NotifierModule, WhatsAppNotifierService } from '../src/notifier/notifier.module.js';
import { PolicyModule, PolicyService } from '../src/policy/policy.module.js';
import { TransientIdService } from '../src/scope/scope.module.js';
import {
  CLOCK_TOKEN,
  NOTIFIER_TOKEN,
  PRIMARY_NOTIFIER_ALIAS,
  type Notifier,
} from '../src/tokens.js';

@Injectable()
class AlphaTransientConsumer {
  public readonly transient: TransientIdService;

  public constructor(transient: TransientIdService) {
    this.transient = transient;
  }
}

@Injectable()
class BetaTransientConsumer {
  public readonly transient: TransientIdService;

  public constructor(transient: TransientIdService) {
    this.transient = transient;
  }
}

@Injectable()
class BookingScheduleCoord {
  private readonly reminder: unknown;

  public constructor(
    @Inject(forwardRef(() => ReminderDispatchCoord)) reminder: unknown,
  ) {
    this.reminder = reminder;
  }

  public describeLink(): string {
    const target = this.reminder as ReminderDispatchCoord;
    return `schedule->${target.channelName()}`;
  }
}

@Injectable()
class ReminderDispatchCoord {
  private readonly schedule: unknown;

  public constructor(
    @Inject(forwardRef(() => BookingScheduleCoord)) schedule: unknown,
  ) {
    this.schedule = schedule;
  }

  public channelName(): string {
    return 'wa-reminder';
  }

  public hasScheduleRef(): boolean {
    return Boolean(this.schedule);
  }
}

@Module({
  providers: [BookingScheduleCoord, ReminderDispatchCoord],
  exports: [BookingScheduleCoord, ReminderDispatchCoord],
})
class ForwardRefDemoModule {}

describe('NestJS DI Custom Providers, Scopes & forwardRef', () => {
  it('PolicyModule.forRoot + useValue override + useExisting identity', async () => {
    const fixedDate = new Date('2026-12-08T08:30:00Z');
    const moduleRef = await Test.createTestingModule({
      imports: [
        NotifierModule,
        PolicyModule.forRoot({
          environmentLabel: 'Staging Salon Rules',
          platformFeePct: 10n,
          minBookingIdr: 25000n,
        }),
      ],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue({ now: () => fixedDate })
      .overrideProvider(NOTIFIER_TOKEN)
      .useClass(WhatsAppNotifierService)
      .compile();

    const policyService = moduleRef.get(PolicyService);
    const quote = policyService.calculateQuote('studio-senja', 100000n);

    expect(quote.timeZone).toBe('Asia/Makassar');
    expect(quote.feeIdr).toBe('10000');
    expect(quote.totalPriceIdr).toBe('110000');
    expect(quote.calculatedAtUtc).toBe('2026-12-08T08:30:00.000Z');

    const notifier = moduleRef.get<Notifier>(NOTIFIER_TOKEN);
    const alias = moduleRef.get<Notifier>(PRIMARY_NOTIFIER_ALIAS);
    expect(notifier.channel).toBe('whatsapp-business');
    expect(notifier).toBe(alias);

    await moduleRef.close();
  });

  it('Scope.TRANSIENT menghasilkan instans berbeda pada tiap titik injeksi', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        { provide: TransientIdService, useClass: TransientIdService, scope: Scope.TRANSIENT },
        AlphaTransientConsumer,
        BetaTransientConsumer,
      ],
    }).compile();

    const alpha = moduleRef.get(AlphaTransientConsumer);
    const beta = moduleRef.get(BetaTransientConsumer);

    expect(alpha.transient).not.toBe(beta.transient);
    expect(alpha.transient.instanceId).not.toBe(beta.transient.instanceId);

    await moduleRef.close();
  });

  it('forwardRef memecahkan circular dependency antar dua provider jika terpaksa ada', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ForwardRefDemoModule],
    }).compile();

    const schedule = moduleRef.get(BookingScheduleCoord);
    const reminder = moduleRef.get(ReminderDispatchCoord);

    expect(schedule.describeLink()).toBe('schedule->wa-reminder');
    expect(reminder.hasScheduleRef()).toBe(true);

    await moduleRef.close();
  });
});
```

```ts
// File: antrerapi-di/test/di.e2e.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { LifecycleTrackerService } from '../src/scope/scope.module.js';
import { CLOCK_TOKEN } from '../src/tokens.js';

describe('AntreRapi DI HTTP & Lifecycle (E2E)', () => {
  it('memverifikasi policy bigint, useExisting, scope REQUEST, dan OnModuleDestroy', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue({ now: () => new Date('2026-12-08T10:00:00.000Z') })
      .compile();

    const app = moduleRef.createNestApplication();
    app.enableShutdownHooks();
    await app.init();

    const httpServer = app.getHttpServer();

    const policyRes = await request(httpServer)
      .get('/api/v1/di/policy?tenant=salon-melati&basePriceIdr=150000')
      .expect(200);

    expect(policyRes.body).toEqual({
      tenantSlug: 'salon-melati',
      timeZone: 'Asia/Jakarta',
      environmentLabel: 'AntreRapi Gateway (Dynamic Async)',
      basePriceIdr: '150000',
      feeIdr: '7500',
      totalPriceIdr: '157500',
      calculatedAtUtc: '2026-12-08T10:00:00.000Z',
    });

    const notifyRes = await request(httpServer)
      .get('/api/v1/di/notify?tenant=studio-senja')
      .expect(200);

    expect(notifyRes.body.channel).toBe('sms-gateway');
    expect(notifyRes.body.sameInstanceAsAlias).toBe(true);
    expect(notifyRes.body.receipt).toContain('[studio-senja]');

    const scope1 = await request(httpServer).get('/api/v1/di/scopes').expect(200);
    const scope2 = await request(httpServer).get('/api/v1/di/scopes').expect(200);

    expect(scope1.body.singletonHits).toBe(1);
    expect(scope2.body.singletonHits).toBe(2);
    expect(scope1.body.requestTraceId).not.toBe(scope2.body.requestTraceId);
    expect(scope1.body.controllerTransientId).not.toBe(scope1.body.serviceTransientId);
    expect(scope1.body.lifecycleEvents).toEqual(['INIT']);

    const tracker = moduleRef.get(LifecycleTrackerService);
    await app.close();
    expect(tracker.snapshot()).toEqual(['INIT', 'DESTROY']);
  });
});
```

### Langkah 5 · Memasang Dependensi dan Menjalankan Pengujian Otomatis

Pasang paket pnpm untuk `kode/antrerapi-di` dan `solusi` sekali saja, lalu jalankan skrip penguji PowerShell lengkap yang memeriksa typecheck TypeScript 7, kompilasi Pure ESM + eksekusi smoke Node 26, Vitest pada project utama, serta seluruh empat latihan di folder `solusi/`:

```powershell
pnpm --dir .\kode\antrerapi-di install
pnpm --dir .\solusi install
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 18 NestJS 12 (Pure ESM + TypeScript 7) ===
LULUS  kode/antrerapi-di (typecheck tsc --noEmit)
LULUS  kode/antrerapi-di (build dist/ + smoke ESM Node 26)
LULUS  kode/antrerapi-di (vitest custom providers & HTTP e2e)
LULUS  solusi/latihan-1 (typecheck + vitest)
LULUS  solusi/latihan-2 (typecheck + vitest)
LULUS  solusi/latihan-3 (typecheck + vitest)
LULUS  solusi/latihan-4 (typecheck + vitest)
SEMUA LULUS (7/7 pemeriksaan Modul 18 NestJS).
```

---

## Konvensi & best practice production

1. **Selalu pakai `Symbol(...)` untuk injection token non-class**: interface TypeScript terhapus di runtime dan string literal rentan bertabrakan antar-module; ekspor konstanta `Symbol` secara terpusat (seperti `CLOCK_TOKEN`) menjaga integritas refaktor di seluruh codebase.
2. **Jaga batas enkapsulasi `@Module`**: hanya ekspor token dan facade service publik dari sebuah feature module; simpan kelas helper internal dan detail adapter di dalam `providers` tanpa menambahkannya ke `exports` atau `@Global()`.
3. **Hindari parameter properties pada constructor**: tulis deklarasi field `private readonly` secara eksplisit di body class sebelum constructor agar kode bersih terhadap standar compiler TypeScript modern (`erasableSyntaxOnly`) dan konsisten dengan `emitDecoratorMetadata`.
4. **Lindungi throughput dari `Scope.REQUEST` yang tak perlu**: jangan memakai `Scope.REQUEST` semata-mata untuk membawa `requestId`, ID user, atau `tenantSlug` lintas lapisan. Gunakan konteks `AsyncLocalStorage` (`nestjs-cls`) agar seluruh service tetap berada di `Scope.DEFAULT` tanpa alokasi instans berulang tiap request.
5. **Aktifkan `app.enableShutdownHooks()` di `main.ts`**: tanpa baris ini di entrypoint produksi, event `OnModuleDestroy` maupun `OnApplicationShutdown` tidak akan terpanggil saat orkestrator kontainer mengirim `SIGTERM`, berisiko meninggalkan koneksi database atau antrean tidak tertutup rapi.

> [!IMPORTANT]
> **Di production:** Jangan mengandalkan **`forwardRef(() => ...)`** untuk membiarkan ketergantungan dua arah tumbuh di layanan inti! Setiap pemakaian `forwardRef` memaksa NestJS menyelesaikan graf module dua kali, menyulitkan test isolasi unit per service, dan menjadi sinyal kuat adanya pelanggaran batas domain (misalnya modul Booking dan modul Notifikasi saling memanggil bolak-balik). Patahkan siklus dengan mengekstrak store bersama atau menerbitkan event asinkron lewat mediator/event emitter.

---

## Kesalahan umum (anti-pattern)

### 1. Meng-inject Interface TypeScript Tanpa `@Inject(TOKEN)`

```ts
// Salah: TypeScript menghapus interface Clock menjadi Object saat dikompilasi ke .js!
@Injectable()
export class BrokenQuoteService {
  private readonly clock: Clock;

  public constructor(clock: Clock) {
    this.clock = clock; // Runtime error: Nest tidak menemukan provider bernama "Object"
  }
}
```

Akibatnya: aplikasi gagal bootstrap dengan pesan `Nest can't resolve dependencies of the BrokenQuoteService (?)`. Selalu pasang `@Inject(CLOCK_TOKEN)` di depan parameter constructor apabila tipenya berupa `interface`, tipe union, fungsi, atau nilai konfigurasi primitif.

### 2. Lupa Menambahkan Provider ke Array `exports` Module Asal

```ts
// Salah: PolicyService didaftarkan di providers, tetapi absen dari exports.
@Module({
  providers: [PolicyService],
})
export class BrokenPolicyModule {}
```

Akibatnya: module apa pun yang mengimpor `BrokenPolicyModule` tidak dapat melihat `PolicyService` dan gagal di startup. Pastikan provider yang dibutuhkan module luar masuk baik ke array `providers` maupun `exports` pada module pemiliknya.

### 3. Menganggap `useExisting` Sama Seperti `useClass`

Jika Anda menulis `{ provide: PRIMARY_NOTIFIER_ALIAS, useClass: SmsNotifierService }` alih-alih `useExisting: NOTIFIER_TOKEN`, NestJS menciptakan **dua instans `SmsNotifierService` berbeda** di memori! Apabila service tersebut memegang queue buffer atau metrik koneksi internal, state keduanya akan terpecah dua arah. Gunakan `useExisting` ketika tujuan Anda adalah membuat nama token alternatif bagi singleton yang sudah ada, misalnya saat melakukan migrasi bertahap dari kontrak token lama ke token baru tanpa memutus konsumen lama.

### 4. Menyuntikkan Provider `Scope.REQUEST` ke Service Ber-QPS Tinggi

Begitu sebuah service atau controller meminta satu saja dependensi ber-scope `Scope.REQUEST`, NestJS mengonversi seluruh rantai pemanggil di atasnya menjadi request-scoped. Pada endpoint webhook atau polling traffic tinggi, pembuatan ulang controller, guard, pipe, dan service pada setiap permintaan menaikkan beban garbage collector secara drastis.

> [!WARNING]
> **Jebakan:** Di TypeScript dengan `emitDecoratorMetadata` aktif, bila Anda memakai **`import type { PolicyService }`** (type-only import) pada parameter constructor class lain di runtime NestJS, compiler menghapus referensi class aslinya sehingga NestJS hanya melihat `Object` saat startup dan gagal menyuntikkan provider! Gunakan `import type` **hanya** untuk `interface`, tipe helper, atau tipe parameter ketika Anda sudah menempelkan `@Inject(TOKEN)`; untuk provider berupa class konkret (`PolicyService`, `LifecycleTrackerService`), selalu pakai `import` nilai biasa!

---

## Di dunia nyata

Dalam platform SaaS multi-tenant **AntreRapi** milik **PT Antre Rapi Nusantara** yang kelak berkembang di Modul 24–38, pola IoC container NestJS menyatukan seluruh komponen domain:

1. **Injeksi Konteks Tenant & Konfigurasi Tervalidasi**: melalui `DynamicModule.forRootAsync`, modul billing dan booking membaca konfigurasi rahasia serta limit kuota tiap paket secara aman sesudah modul environment selesai divalidasi saat startup—pola yang akan Anda dalami langsung pada Modul 19.
2. **Swap Driver Infrastruktur Tanpa Menyentuh Bisnis**: adapter WhatsApp, email, atau gateway pembayaran didaftarkan di balik simbol token (`NOTIFIER_TOKEN`) dan dipilih via `useClass`/`useFactory` sesuai variabel lingkungan `dev`, `staging`, maupun `production`, lalu otomatis ditukar saat integrasi test lewat `.overrideProvider(...).useValue(...)`.
3. **Graceful Shutdown di Klaster Kubernetes & Worker**: saat deployment bergulir (`rolling update`), `enableShutdownHooks()` memastikan seluruh adapter ber-implementasi `OnModuleDestroy` menyelesaikan transaksi yang masih menggantung sebelum proses Node 26 berhenti total.
4. **Menghindari Scope Bubbling pada Middleware & Logging Multi-Tenant**: tim platform **AntreRapi** menjaga controller booking, slot jadwal, dan pembayaran tetap `Scope.DEFAULT` dengan menyimpan `tenantSlug` dan `requestTraceId` ke dalam `AsyncLocalStorage`, bukan membubuhkan `Scope.REQUEST` ke seluruh graf service yang melayani ribuan antrean serentak.

```text
Graf Enkapsulasi IoC AntreRapi (NestJS 12 Pure ESM)
  AppModule
    ├─► NotifierModule (exports: CLOCK_TOKEN, NOTIFIER_TOKEN, PRIMARY_NOTIFIER_ALIAS)
    │     └─► useValue / useFactory / useClass / useExisting
    ├─► PolicyModule.forRootAsync (injects PORTAL_LABEL_TOKEN + CLOCK_TOKEN -> PolicyService)
    └─► ScopeModule (DEFAULT Singleton, REQUEST Trace, TRANSIENT ID, OnModuleInit/Destroy)
```

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji otomatis menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Injection Token `Symbol` & `useValue` Fake Clock (`solusi/latihan-1`)**: Buat modul `ScheduleStampModule` berisi token `CLOCK_TOKEN` (`Symbol`) dengan `useValue` default sistem serta `ScheduleStampService` yang memformat stempel waktu `tenantSlug|ISO-8601`, lalu verifikasi di Vitest menggunakan `.overrideProvider(CLOCK_TOKEN).useValue(...)`.
   *Kriteria selesai:* `schedule-stamp.spec.ts` lulus dan memverifikasi keluaran `salon-melati|2026-12-08T10:15:00.000Z`. Pembanding: [schedule-stamp.module.ts](./solusi/latihan-1/src/schedule-stamp.module.ts) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] `useFactory` & Alias `useExisting` dengan `bigint` (`solusi/latihan-2`)**: Rakit `PricingProviderModule` dengan `DISCOUNT_RATE_TOKEN` (`10n`), `PRICING_ENGINE_TOKEN` via `useFactory` (`inject: [DISCOUNT_RATE_TOKEN]`), dan `PRICING_ALIAS_TOKEN` via `useExisting: PRICING_ENGINE_TOKEN`, lalu verifikasi perhitungan diskon rupiah utuh `*Idr` dan kesamaan identitas instans (`===`).
   *Kriteria selesai:* `pricing-provider.spec.ts` mengonfirmasi `sharesExactInstance() === true` serta total `salon-melati` dari `200000n` menghasilkan `finalPriceIdr: '180000'`. Pembanding: [pricing-provider.module.ts](./solusi/latihan-2/src/pricing-provider.module.ts) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Dynamic Module `forRoot` & `forRootAsync` HTTP E2E (`solusi/latihan-3`)**: Implementasikan `TenantQuotaModule` dengan metode statis `forRoot` (sync) dan `forRootAsync` (`imports`, `inject`, `useFactory`), lalu expose melalui endpoint `GET /api/v1/quota` dan uji memakai Supertest.
   *Kriteria selesai:* `tenant-quota.e2e.spec.ts` membuktikan kedua skenario mengembalikan JSON `{ tenantSlug, tierName, maxMonthlyBookings }` yang sesuai konfigurasi masing-masing. Pembanding: [tenant-quota.module.ts](./solusi/latihan-3/src/tenant-quota.module.ts) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Mengatasi Circular Dependency: `forwardRef` vs Refaktor `CustomerPreferenceStore` (`solusi/latihan-4`)**: Buat dua pasang service yang menunjukkan solusi darurat `forwardRef(() => ...)` pada `LegacyCircularModule` sekaligus refaktor bersih tanpa siklus di `CleanAcyclicModule` dengan mengekstrak `CustomerPreferenceStore`.
   *Kriteria selesai:* `circular-and-clean.spec.ts` memastikan kedua modul mengembalikan `vip-001:whatsapp` dan `reg-009:sms` secara identik dengan desain akhir bebas `forwardRef`. Pembanding: [circular-and-clean.module.ts](./solusi/latihan-4/src/circular-and-clean.module.ts) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- **[IoC container](../../../05-lampiran/glosarium.md#ioc-container)** NestJS membaca metadata constructor via `reflect-metadata`, sementara interface TypeScript yang hilang di runtime wajib dipetakan ke **[injection token](../../../05-lampiran/glosarium.md#injection-token)** (`Symbol(...)` + `@Inject`).
- Setiap `@Module` bersifat terenkapsulasi secara default; hanya item dalam array `exports` yang dapat dipakai module pengimpor.
- Empat **[custom provider](../../../05-lampiran/glosarium.md#custom-provider)** (`useValue`, `useClass`, `useFactory`, `useExisting`) memberi kendali penuh atas pembuatan nilai, pertukaran implementasi, pabrik asinkron dengan `inject`, serta alias singleton sejati tanpa instans ganda.
- Pahami dampak **scope bubbling** ketika menggunakan `Scope.REQUEST`, aktifkan `app.enableShutdownHooks()` guna menjamin eksekusi `OnModuleDestroy`, dan gunakan **[dynamic module](../../../05-lampiran/glosarium.md#dynamic-module)** (`forRoot`/`forRootAsync`) daripada menyebar konfigurasi global tak terkendali.

---

## Referensi resmi

- [NestJS Documentation — Providers & Dependency Injection](https://docs.nestjs.com/providers)
- [NestJS Documentation — Custom Providers (`useValue`, `useClass`, `useFactory`, `useExisting`)](https://docs.nestjs.com/fundamentals/custom-providers)
- [NestJS Documentation — Injection Scopes (`DEFAULT`, `REQUEST`, `TRANSIENT`)](https://docs.nestjs.com/fundamentals/injection-scopes)
- [NestJS Documentation — Dynamic Modules & Circular Dependency (`forwardRef`)](https://docs.nestjs.com/fundamentals/dynamic-modules)

---

## Checkpoint capstone

Terapkan pola DI & IoC Modul 18 ke arsitektur [Capstone SaaS Booking Multi-tenant (M1)](../../capstone-saas-booking/README.md#9-fitur-per-milestone) milik **PT Antre Rapi Nusantara**:

- [ ] Bungkus setiap batas domain utama (`tenant/`, `service/`, `booking/`, `notification/`) sebagai `@Module` terenkapsulasi yang hanya mengekspor service kontrak atau interface publiknya.
- [ ] Ganti seluruh referensi langsung ke jam sistem (`new Date()`) dan driver pengiriman notifikasi menjadi provider berbasis `Symbol` token agar perhitungan slot antrean WIB (`salon-melati`) dan WITA (`studio-senja`) dapat diuji deterministik.
- [ ] Gunakan `forRootAsync` untuk menyuntikkan aturan kebijakan tenant tanpa hardcoded constant di dalam service domain, dan pastikan komponen bisnis inti tetap pada `Scope.DEFAULT` bebas dari circular dependency `forwardRef`.
- [ ] Tambahkan `app.enableShutdownHooks()` pada entrypoint `main.ts` serta uji minimal satu kasus integration test memakai `.overrideProvider(...).useValue(...)` di Vitest.

---

← [17 · Mengenal framework & anatomi project](../17-mengenal-framework-dan-anatomi-project/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [19 · Configuration & environment](../19-configuration-dan-environment/README.md) →
