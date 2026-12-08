<!-- status:draft -->
# Modul 19 · Configuration & environment

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±4 jam
>
> **Prasyarat:** [Modul 18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md)

Di Modul 18 kita melihat bagaimana NestJS 12 merangkai provider ber-scope terenkapsulasi untuk aplikasi SaaS multi-tenant **AntreRapi** milik **PT Antre Rapi Nusantara**. Agar tarif platform `bigint` (`ANTRERAPI_PLATFORM_FEE_PCT`), batas minimal pemesanan (`ANTRERAPI_MIN_BOOKING_IDR`), URL origin publik (`ANTRERAPI_PUBLIC_ORIGIN`), hingga rahasia tanda tangan webhook (`ANTRERAPI_WEBHOOK_SECRET`) berubah aman antara komputer developer, lingkungan CI, dan klaster production tanpa mengedit kode sumber, Anda membutuhkan sistem **[konfigurasi](../../../05-lampiran/glosarium.md#configuration)** terstruktur. Berbeda dari Java atau C# yang memakai reflection JVM/CLR atau binder JSON hierarkis bawaan, ekosistem Node.js dan NestJS bertumpu pada **`@nestjs/config`**, pasangan file **[dotenv](../../../05-lampiran/glosarium.md#dotenv)** lokal, validasi skema runtime berbasis **[Standard Schema](../../../05-lampiran/glosarium.md#standard-schema)** v1 dengan **[Zod](../../../05-lampiran/glosarium.md#zod)** 4, serta pengelompokan **[Config namespace](../../../05-lampiran/glosarium.md#config-namespace)** menggunakan `registerAs` dan `ConfigType`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan cara kerja `ConfigModule.forRoot(...)` dan `ConfigService` di **`@nestjs/config` 12**, termasuk perilaku `isGlobal`, `cache`, dan urutan prioritas `.env` terhadap `process.env`.
2. Menerapkan validasi **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)** saat aplikasi menyala memakai kontrak **[Standard Schema](../../../05-lampiran/glosarium.md#standard-schema)** v1 (`schema['~standard'].validate`) dengan **[Zod](../../../05-lampiran/glosarium.md#zod)** 4, termasuk aturan kondisional per lingkungan via `.superRefine()`.
3. Merancang **[Config namespace](../../../05-lampiran/glosarium.md#config-namespace)** menggunakan `registerAs(...)` dan menyuntikkan objek konfigurasi bertipe kuat lewat `ConfigType<typeof ...>` bersama konversi nilai `bigint` rupiah utuh (`*Idr`).
4. Memisahkan konfigurasi per environment sesuai disiplin **[Twelve-Factor App](../../../05-lampiran/glosarium.md#twelve-factor-app)** (`.env.example` di Git, `.env` di `.gitignore`, serta penonaktifan pembacaan file `.env` di lingkungan `production`).
5. Mengenali mekanisme evaluasi **`ConfigModule.forRoot()`** pada Pure ESM (static import hoisting) sehingga pengujian integrasi berjalan bersih tanpa membocorkan mutasi `process.env` antar test.

## Konsep

### Masalah yang diselesaikan

Dalam backend SaaS booking **AntreRapi**, tenant **salon-melati** (WIB) dan **studio-senja** (WITA) mengandalkan parameter lingkungan untuk menghitung biaya platform `bigint` dan memverifikasi integrasi webhook mitra. Jika pengembang membaca `process.env.ANTRERAPI_PLATFORM_FEE_PCT` langsung secara mentah di banyak service bisnis, empat masalah kritis langsung muncul:

1. **Semua variabel environment selalu bertipe `string | undefined`**: Node.js tidak otomatis mengonversi `"3019"` menjadi `number` ataupun `"50000"` menjadi `bigint`. Lupa memeriksa `undefined` atau mem-parse `BigInt(...)` di sepuluh tempat berbeda menghasilkan bug diam-diam (`NaN` atau exception runtime acak berjam-jam sesudah deploy).
2. **Gagal mendeteksi variabel yang hilang di startup**: tanpa schema validator di bootstrap, server HTTP tetap menyala dan lolos health check padahal `ANTRERAPI_WEBHOOK_SECRET` kosong!
3. **Sulit diuji dan di-mock di Vitest**: kode bisnis yang mengikat dirinya ke objek global `process.env` memaksa setiap test memodifikasi state global secara rapuh alih-alih cukup melakukan `.overrideProvider(...)` melalui NestJS IoC container.
4. **Risiko kebocoran rahasia ke Git**: menaruh `.env` berisi API key atau kredensial staging ke repositori menyebabkan rahasia tersebar permanen ke seluruh riwayat commit Git.

Kombinasi **`@nestjs/config` + Standard Schema v1 (`Zod 4`) + `registerAs` namespace** menyelesaikan seluruh persoalan tersebut dari lapisan akar aplikasi.

### `@nestjs/config`, `.env`, dan `ConfigService`

Modul resmi **`@nestjs/config`** membungkus parser `dotenv` ke dalam ekosistem modul NestJS dengan dua komponen utama:

- **`ConfigModule.forRoot(options)`**: mendaftarkan konfigurasi global maupun per modul pada saat bootstrap aplikasi. Opsi kuncinya meliputi:
  - `isGlobal: true`: membuat `ConfigService` tersedia di seluruh module tanpa harus mengimpor `ConfigModule` berulang kali di tiap fitur.
  - `cache: true`: menyimpan nilai hasil pembacaan `process.env` di memori internal sehingga panggilan `configService.get(...)` berikutnya tidak membaca `process.env` sistem operasi berulang kali pada rute ber-QPS tinggi.
  - `ignoreEnvFile: process.env['NODE_ENV'] === 'production'`: memastikan kontainer production hanya membaca environment variable asli dari Kubernetes/cloud runtime dan mengabaikan file `.env` liar jika sempat tertinggal di disk.
  - `envFilePath`: menerima array jalur berkas prioritas, misalnya `['.env.development.local', '.env']`.
- **`ConfigService<EnvSchema, true>`**: memberi akses bertipe kuat lewat `.get('PORT', { infer: true })` atau `.getOrThrow(...)`. Parameter generik kedua (`true`, `WasValidated`) memberi tahu TypeScript bahwa variabel yang lolos schema validator dijamin ada dan bertipe tepat sesuai inferensi `z.infer<typeof envSchema>`. Selain memakai `ConfigModule.forRoot` di modul akar aplikasi, Anda juga dapat mendaftarkan konfigurasi khusus modul fitur lewat **`ConfigModule.forFeature(billingConfig)`** sehingga modul billing, antrean, dan database tetap memiliki kepemilikan konfigurasi masing-masing tanpa menumpuk ratusan properti ke satu file raksasa.

| Pendekatan Pembacaan | Kelebihan Utama | Kapan Dipilih |
|---|---|---|
| **`ConfigService.get('PORT', { infer: true })`** | Praktis di entrypoint `main.ts` dan skrip cepat setelah `WasValidated = true` | Mengambil satu atau dua variabel root seperti `PORT` |
| **`registerAs` + `ConfigType`** | Membungkus konversi `bigint`/URL ke kontrak immutable bertipe jelas dan mudah di-override | Seluruh service bisnis, adapter, dan guard di feature module |
| **Raw `process.env['...']`** | Tidak ada ketergantungan pada IoC NestJS | Hanya di skrip bootstrap pre-NestJS, **hindari** di service bisnis |

```mermaid
flowchart LR
    ENV["OS process.env<br/>(Prioritas Tertinggi)"] -->|"Override"| DOT["File .env.{NODE_ENV}.local -> .env<br/>(Diabaikan saat production)"]
    DOT --> CM["ConfigModule.forRoot({ validate })"]
    CM -->|"~standard.validate()"| ZOD["Zod 4 Standard Schema v1<br/>(Coercion + superRefine Fail-Fast)"]
    ZOD -->|"Pass"| NS["registerAs('booking' / 'security')<br/>Token ConfigType (bigint + masked)"]
    ZOD -->|"Issues"| FAIL["Throw Startup Error<br/>(Pod Berhenti Sebelum Listen)"]
    NS --> SVC["PricingService & ConfigController"]
```

### Validasi Environment dengan Standard Schema (Zod 4)

Alih-alih menulis puluhan `if (!process.env.X)` manual atau memakai library decorator lawas yang lambat di Pure ESM, proyek TypeScript modern mengandalkan spesifikasi lintas-library **Standard Schema v1** (`schema['~standard'].validate(input)`). **Zod 4** mengimplementasikan interface Standard Schema v1 secara bawaan!

Keunggulan memakai helper tipis **`validateWithStandardSchema(schema, rawConfig)`** dibandingkan memanggil `.parse()` milik library spesifik secara langsung ialah portabilitas penuh: fungsi validator Anda cukup memeriksa kontrak resmi `['~standard'].validate(rawConfig)`, menolak `Promise` bila schema bersifat asinkron karena hook `validate` startup `ConfigModule` wajib sinkron, lalu merangkum seluruh `issues` beserta jalur key (`path`) menjadi satu pesan error komprehensif. Di atas skema dasar Zod, Anda dapat menambahkan:
- **Coercion aman**: `z.coerce.number().int().min(1024).max(65535)` untuk port HTTP agar string `"3019"` berubah menjadi angka bertipe `number` yang terverifikasi rentangnya.
- **Regex + `BigInt` refinement**: memeriksa bahwa `ANTRERAPI_MIN_BOOKING_IDR` murni berisi digit bilangan bulat utuh (`^\d+$`) dan `BigInt(val) >= 10000n` sebelum dibungkus ke `bigint` di namespace.
- **Guard kondisional per environment via `.superRefine(...)`**: mewajibkan `ANTRERAPI_PUBLIC_ORIGIN` diawali skema `https://` **hanya** ketika `NODE_ENV === 'production'`, sementara `http://localhost:3019` tetap diizinkan mulus saat `development` atau `test`.

> [!NOTE]
> **Yang baru di versi berikutnya:** Ekosistem **TypeScript 7 + NestJS 12 + Zod 4** menandai pergeseran jelas dari validasi runtime berbasis class/decorator lama menuju kontrak terbuka **Standard Schema v1** (yang juga diadopsi bersama oleh Zod 4, Valibot, dan ArkType). Karena interface `['~standard']` bersifat murni struktural tanpa dekorator metadata tambahan, validator startup berjalan sangat ringan baik saat dibundel via SWC di **Vitest 5** maupun ketika dijalankan langsung sebagai modul **Pure ESM** di **Node 26**.

### Config Namespace (`registerAs`) dan `ConfigType`

Menyuntikkan `ConfigService` dan memanggil `.get('ANTRERAPI_PLATFORM_FEE_PCT')` di puluhan class domain tetap memiliki kelemahan: apabila ada sepuluh modul yang sama-sama membutuhkannya, setiap modul harus tahu nama string environment variabelnya masing-masing dan melakukan parsing `BigInt(...)` berulang kali.

Solusi resmi NestJS adalah memecah konfigurasi menjadi **[Config namespace](../../../05-lampiran/glosarium.md#config-namespace)** menggunakan fungsi **`registerAs(namespaceKey, factory)`**:

1. `bookingConfig = registerAs('booking', (): BookingConfigValues => ...)` membungkus konfigurasi domain bisnis (`platformFeePct: bigint`, `minBookingIdr: bigint`, `defaultTenantSlug`, `environment`) menjadi objek bertipe murni.
2. `securityConfig = registerAs('security', (): SecurityConfigValues => ...)` memisahkan kredensial sensitif (`webhookSecret`, `publicOrigin`) agar tidak ikut terbawa ke modul kalkulasi yang tidak memerlukannya (prinsip least privilege).
3. NestJS otomatis menghasilkan token injeksi unik pada properti `bookingConfig.KEY` (berformat internal string/simbol khusus milik `@nestjs/config`). Pada constructor service, Anda cukup memasang `@Inject(bookingConfig.KEY) booking: ConfigType<typeof bookingConfig>`.
4. Hasilnya: di dalam service, Anda langsung bekerja dengan properti TypeScript bertipe `bigint` (`this.booking.minBookingIdr`) tanpa pernah memanggil `.get('STRING_KEY')`, dan di test Vitest Anda dapat menimpa seluruh konfigurasi dengan satu panggilan bersih `.overrideProvider(bookingConfig.KEY).useValue(...)`!

### Konfigurasi per Environment dan Timing `ConfigModule.forRoot` di Pure ESM

Urutan prioritas di **`@nestjs/config`** mengikuti konvensi **[externalized configuration](../../../05-lampiran/glosarium.md#externalized-configuration)** yang tegas:
1. Variabel **`process.env` dari sistem operasi atau kontainer** selalu menang (tidak pernah ditimpa oleh file `.env` bila `override` dibiarkan default `false`).
2. Berkas pertama pada array `envFilePath` (misalnya `.env.development.local` atau `.env.development`) mengalahkan berkas di belakangnya (`.env`).
3. Berkas `.env` dasar menyediakan default pengembangan non-rahasia, sedangkan `.env.example` di-commit ke Git sebagai kontrak dokumentasi wajib bagi setiap anggota tim baru.

Ada satu perilaku teknis super penting di `@nestjs/config@12` yang wajib Anda pahami saat memakai **Pure ESM (`"type": "module"`)**: **metode `ConfigModule.forRoot({ validate })` langsung mengeksekusi pembacaan `.env` dan fungsi `validate` secara sinkron pada saat `forRoot(...)` dipanggil** (kemudian mengembalikan `Promise<DynamicModule>` jika memuat file env secara async)! Artinya, apabila Anda menaruh `ConfigModule.forRoot(...)` di dalam dekorator kelas statis `@Module({ imports: [...] }) export class AppModule {}`, pemanggilan `validate` akan terjadi **tepat saat file `app.module.ts` dimuat oleh modul JavaScript** (ESM static import hoisting)—bahkan sebelum baris kode pertama di dalam fungsi `it(...)` test Vitest atau fungsi `async main()` sempat berjalan!

Untuk pengujian otomatis dalam skenario Pure ESM di mana skrip CI tidak memakai file `.env` fisik di disk, ada dua pola resmi yang aman dipakai secara konsisten:
- Gunakan dynamic **`await import('./app.module.js')`** sesudah menyetel variabel `process.env` uji di dalam blok `try ... finally` agar status `process.env` asli mesin pemanggil selalu pulih kembali seusai tiap kasus uji, **atau**
- Bungkus modul root uji menggunakan metode pabrik `static async register(): Promise<DynamicModule>` yang meng-`await ConfigModule.forRoot(...)` di dalam tiap skenario test (`Latihan 4`) agar kasus gagal startup (HTTP polos pada `production`) dan kasus berhasil startup (`https://` pada `production`) dapat diverifikasi terisolasi dalam satu file test Vitest yang sama tanpa konflik mutasi global.

---

## Praktik

Pada praktik ini kita merakit project **NestJS 12 (`12.6.3`) Pure ESM** di atas **TypeScript 7.0.2**, **Node 26**, dan **Vitest 5** bernama `antrerapi-config` untuk backend **AntreRapi**, mempraktikkan Standard Schema v1 (`Zod 4`), dua config namespace `registerAs` bertipe `bigint`, penyensoran secret di API summary, dynamic module env precedence, serta pengujian Vitest + Supertest.

> [!NOTE]
> Project lengkap, file contoh `.env.example`, serta solusi empat latihan tersedia lengkap di `./kode/antrerapi-config` dan `./solusi/`. Jalankan `pwsh -NoProfile -File .\kode\uji.ps1` untuk mengeksekusi seluruh rangkaian verifikasi secara otomatis.

### Langkah 1 · Menyiapkan Manifest ESM, `.env.example`, dan `vitest.config.ts`

Mulai dengan menambahkan **`@nestjs/config`** (`12.1.1`) dan **`zod`** (`4.6.7`) ke `package.json` ber-mode `"type": "module"`, menyertakan `"types": ["node"]` pada `tsconfig.json` untuk API bawaan Node 26 (`process`, `node:assert/strict`), serta menuliskan `.env.example` yang aman untuk di-commit ke Git sebagai panduan pengembang baru.

Buat `kode/antrerapi-config/package.json`:

```json
{
  "name": "belajar-config-nestjs",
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
    "@nestjs/config": "12.1.1",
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

Buat `kode/antrerapi-config/.env.example`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`, dan `vitest.config.ts`:

```dotenv
# Template environment lokal AntreRapi (salin ke .env secara lokal, jangan commit .env asli)
NODE_ENV=development
PORT=3019
ANTRERAPI_DEFAULT_TENANT=salon-melati
ANTRERAPI_PLATFORM_FEE_PCT=5
ANTRERAPI_MIN_BOOKING_IDR=50000
ANTRERAPI_WEBHOOK_SECRET=ganti-dengan-secret-lokal-minimal-16-karakter
ANTRERAPI_PUBLIC_ORIGIN=http://localhost:3019
```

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

```ts
// File: antrerapi-config/vitest.config.ts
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

Mengapa `.env.example` diletakkan di root `antrerapi-config` sementara `.env` asli masuk daftar abaikan Git (`.gitignore`)? Berkas `.env.example` berperan sebagai dokumentasi kontrak hidup bagi developer maupun pipeline otomasi: setiap variabel lingkungan wajib lengkap dengan contoh format aman (misalnya panjang minimum secret dan tenant slug `salon-melati`) tercatat eksplisit di satu berkas, sedangkan nilai asli milik masing-masing mesin pengembangan tetap terisolasi di berkas `.env` lokal atau variabel sistem operasi. Selain itu, penetapan `rootDir: "./src"` pada `tsconfig.build.json` memastikan kompilasi produksi hanya memasukkan kode aplikasi ke folder `dist/` tanpa menyertakan skrip test Vitest.

### Langkah 2 · Menyusun Schema Standard Schema (Zod 4) & Config Namespace `registerAs`

Buat berkas `src/config/env.schema.ts` yang mengekspor `envSchema` bersama runner generik `validateWithStandardSchema` agar seluruh error di `process.env` dikumpulkan sekaligus dengan jalur field yang informatif. Kemudian pisahkan dua namespace di `src/config/booking.config.ts` dan `src/config/security.config.ts` sehingga nilai biaya `platformFeePct` serta `minBookingIdr` langsung berubah menjadi tipe native `bigint` begitu container menyala.

```ts
// File: antrerapi-config/src/config/env.schema.ts
import { z } from 'zod';

export interface StandardSchemaFailure {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
}

export interface StandardSchemaLike<Output> {
  readonly '~standard': {
    readonly validate: (
      value: unknown,
    ) =>
      | { readonly value: Output; readonly issues?: undefined }
      | { readonly issues: ReadonlyArray<StandardSchemaFailure> }
      | Promise<unknown>;
  };
}

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1024).max(65535).default(3019),
    ANTRERAPI_DEFAULT_TENANT: z
      .enum(['salon-melati', 'studio-senja'])
      .default('salon-melati'),
    ANTRERAPI_PLATFORM_FEE_PCT: z.coerce.number().int().min(0).max(50).default(5),
    ANTRERAPI_MIN_BOOKING_IDR: z
      .string()
      .regex(/^\d+$/, 'ANTRERAPI_MIN_BOOKING_IDR wajib berupa bilangan bulat IDR')
      .default('50000')
      .refine((val) => BigInt(val) >= 10000n, {
        message: 'ANTRERAPI_MIN_BOOKING_IDR minimal 10000 IDR',
      }),
    ANTRERAPI_WEBHOOK_SECRET: z
      .string()
      .min(16, 'ANTRERAPI_WEBHOOK_SECRET minimal 16 karakter'),
    ANTRERAPI_PUBLIC_ORIGIN: z
      .string()
      .url('ANTRERAPI_PUBLIC_ORIGIN wajib berupa URL valid')
      .default('http://localhost:3019'),
  })
  .superRefine((env, ctx) => {
    if (
      env.NODE_ENV === 'production' &&
      !env.ANTRERAPI_PUBLIC_ORIGIN.startsWith('https://')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['ANTRERAPI_PUBLIC_ORIGIN'],
        message: 'ANTRERAPI_PUBLIC_ORIGIN wajib HTTPS di lingkungan production',
      });
    }
  });

export type ValidatedEnv = z.infer<typeof envSchema>;

function formatPath(
  path: StandardSchemaFailure['path'],
): string {
  if (!path || path.length === 0) {
    return '(root)';
  }
  return path
    .map((segment) =>
      typeof segment === 'object' && segment !== null && 'key' in segment
        ? String(segment.key)
        : String(segment),
    )
    .join('.');
}

export function validateWithStandardSchema<Output>(
  schema: StandardSchemaLike<Output>,
  input: unknown,
): Output {
  const result = schema['~standard'].validate(input);
  if (result instanceof Promise) {
    throw new Error('Validasi environment di startup NestJS harus sinkron.');
  }
  if ('issues' in result && result.issues) {
    const details = result.issues
      .map((issue) => `${formatPath(issue.path)}: ${issue.message}`)
      .join('; ');
    throw new Error(`Konfigurasi environment tidak valid: ${details}`);
  }
  return (result as { readonly value: Output }).value;
}

export function validateEnv(rawConfig: Record<string, unknown>): ValidatedEnv {
  return validateWithStandardSchema(envSchema, rawConfig);
}
```

```ts
// File: antrerapi-config/src/config/booking.config.ts
import { registerAs } from '@nestjs/config';
import { validateEnv } from './env.schema.js';

export interface BookingConfigValues {
  readonly environment: 'development' | 'test' | 'production';
  readonly defaultTenantSlug: 'salon-melati' | 'studio-senja';
  readonly platformFeePct: bigint;
  readonly minBookingIdr: bigint;
}

export const bookingConfig = registerAs('booking', (): BookingConfigValues => {
  const parsed = validateEnv(process.env);
  return {
    environment: parsed.NODE_ENV,
    defaultTenantSlug: parsed.ANTRERAPI_DEFAULT_TENANT,
    platformFeePct: BigInt(parsed.ANTRERAPI_PLATFORM_FEE_PCT),
    minBookingIdr: BigInt(parsed.ANTRERAPI_MIN_BOOKING_IDR),
  };
});
```

```ts
// File: antrerapi-config/src/config/security.config.ts
import { registerAs } from '@nestjs/config';
import { validateEnv } from './env.schema.js';

export interface SecurityConfigValues {
  readonly webhookSecret: string;
  readonly publicOrigin: string;
}

export const securityConfig = registerAs('security', (): SecurityConfigValues => {
  const parsed = validateEnv(process.env);
  return {
    webhookSecret: parsed.ANTRERAPI_WEBHOOK_SECRET,
    publicOrigin: parsed.ANTRERAPI_PUBLIC_ORIGIN,
  };
});
```

Perhatikan satu detail berharga pada `validateWithStandardSchema`: pada objek `~standard.validate`, setiap segmen path di Standard Schema v1 bisa berupa `PropertyKey` (`string` | `number` | `symbol`) maupun objek `{ key: PropertyKey }` tergantung implementasi library validator. Fungsi pembantu `formatPath` menormalisasi keduanya secara seragam agar pesan gagal startup tetap bersih dan mudah dibaca di Zod maupun validator Standard Schema lain. Selain itu, panggilan `registerAs` memisahkan parsing `bigint` dari service kalkulasi sehingga `PricingService` tidak perlu berurusan lagi dengan validasi string `ANTRERAPI_MIN_BOOKING_IDR` di setiap permintaan HTTP.

### Langkah 3 · Menyusun Service `bigint`, Controller, `AppModule`, `main.ts`, dan `smoke.ts`

Sekarang rakit `PricingService` yang menyuntikkan `@Inject(bookingConfig.KEY)` dan `@Inject(securityConfig.KEY)` bertipe `ConfigType`, bersama `ConfigService<ValidatedEnv, true>`, dan `CLOCK_TOKEN`. Seluruh nilai `bigint` diserialisasikan eksplisit via `.toString()` sebelum dikembalikan ke JSON HTTP, sedangkan `webhookSecret` hanya dievaluasi panjangnya untuk memancarkan flag aman `webhookSecretConfigured`.

```ts
// File: antrerapi-config/src/pricing/pricing.service.ts
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService, type ConfigType } from '@nestjs/config';
import { bookingConfig } from '../config/booking.config.js';
import type { ValidatedEnv } from '../config/env.schema.js';
import { securityConfig } from '../config/security.config.js';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');

export interface Clock {
  now(): Date;
}

const TENANT_TIMEZONES: Readonly<Record<string, string>> = {
  'salon-melati': 'Asia/Jakarta',
  'studio-senja': 'Asia/Makassar',
};

export interface PricingQuoteDto {
  tenantSlug: string;
  timeZone: string;
  basePriceIdr: string;
  feeIdr: string;
  totalPriceIdr: string;
  quotedAtUtc: string;
}

export interface SafeConfigSummaryDto {
  environment: string;
  defaultTenantSlug: string;
  port: number;
  platformFeePct: string;
  minBookingIdr: string;
  publicOrigin: string;
  webhookSecretConfigured: boolean;
}

@Injectable()
export class PricingService {
  private readonly booking: ConfigType<typeof bookingConfig>;
  private readonly security: ConfigType<typeof securityConfig>;
  private readonly configService: ConfigService<ValidatedEnv, true>;
  private readonly clock: Clock;

  public constructor(
    @Inject(bookingConfig.KEY) booking: ConfigType<typeof bookingConfig>,
    @Inject(securityConfig.KEY) security: ConfigType<typeof securityConfig>,
    configService: ConfigService<ValidatedEnv, true>,
    @Inject(CLOCK_TOKEN) clock: Clock,
  ) {
    this.booking = booking;
    this.security = security;
    this.configService = configService;
    this.clock = clock;
  }

  public getSafeSummary(): SafeConfigSummaryDto {
    const port = this.configService.get('PORT', { infer: true });
    return {
      environment: this.booking.environment,
      defaultTenantSlug: this.booking.defaultTenantSlug,
      port,
      platformFeePct: this.booking.platformFeePct.toString(),
      minBookingIdr: this.booking.minBookingIdr.toString(),
      publicOrigin: this.security.publicOrigin,
      webhookSecretConfigured: this.security.webhookSecret.length >= 16,
    };
  }

  public calculateQuote(
    tenantSlug: string,
    basePriceIdr: bigint,
  ): PricingQuoteDto {
    const timeZone = TENANT_TIMEZONES[tenantSlug];
    if (!timeZone) {
      throw new BadRequestException(`Tenant tidak dikenali: ${tenantSlug}`);
    }
    if (basePriceIdr < this.booking.minBookingIdr) {
      throw new BadRequestException(
        `Nominal minimal booking adalah ${this.booking.minBookingIdr.toString()} IDR.`,
      );
    }

    const feeIdr = (basePriceIdr * this.booking.platformFeePct) / 100n;
    const totalPriceIdr = basePriceIdr + feeIdr;

    return {
      tenantSlug,
      timeZone,
      basePriceIdr: basePriceIdr.toString(),
      feeIdr: feeIdr.toString(),
      totalPriceIdr: totalPriceIdr.toString(),
      quotedAtUtc: this.clock.now().toISOString(),
    };
  }
}
```

```ts
// File: antrerapi-config/src/pricing/config.controller.ts
import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import {
  PricingService,
  type PricingQuoteDto,
  type SafeConfigSummaryDto,
} from './pricing.service.js';

@Controller('api/v1/config')
export class ConfigController {
  private readonly pricingService: PricingService;

  public constructor(pricingService: PricingService) {
    this.pricingService = pricingService;
  }

  @Get('summary')
  public getSummary(): SafeConfigSummaryDto {
    return this.pricingService.getSafeSummary();
  }

  @Get('quote')
  public getQuote(
    @Query('tenant') tenant = 'salon-melati',
    @Query('basePriceIdr') basePriceRaw = '150000',
  ): PricingQuoteDto {
    let parsedPrice: bigint;
    try {
      parsedPrice = BigInt(basePriceRaw);
    } catch {
      throw new BadRequestException(
        'Parameter basePriceIdr wajib berupa bilangan bulat IDR.',
      );
    }
    return this.pricingService.calculateQuote(tenant, parsedPrice);
  }
}
```

```ts
// File: antrerapi-config/src/app.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { bookingConfig } from './config/booking.config.js';
import { validateEnv } from './config/env.schema.js';
import { securityConfig } from './config/security.config.js';
import { ConfigController } from './pricing/config.controller.js';
import { CLOCK_TOKEN, PricingService, type Clock } from './pricing/pricing.service.js';

const systemClock: Clock = {
  now: () => new Date(),
};

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      ignoreEnvFile: process.env['NODE_ENV'] === 'production',
      envFilePath: [`.env.${process.env['NODE_ENV'] ?? 'development'}.local`, '.env'],
      validate: validateEnv,
      load: [bookingConfig, securityConfig],
    }),
  ],
  controllers: [ConfigController],
  providers: [
    {
      provide: CLOCK_TOKEN,
      useValue: systemClock,
    },
    PricingService,
  ],
})
export class AppModule {}
```

```ts
// File: antrerapi-config/src/main.ts
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import type { ValidatedEnv } from './config/env.schema.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const configService = app.get(ConfigService<ValidatedEnv, true>);
  const port = configService.get('PORT', { infer: true });

  await app.listen(port, '0.0.0.0');
  console.log(`AntreRapi Config module listening on http://127.0.0.1:${port}`);
}

await bootstrap();
```

```ts
// File: antrerapi-config/src/smoke.ts
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { PricingService } from './pricing/pricing.service.js';

async function verifyConfigSmoke(): Promise<void> {
  const prevSecret = process.env['ANTRERAPI_WEBHOOK_SECRET'];
  process.env['ANTRERAPI_WEBHOOK_SECRET'] ??= 'smoke-test-secret-minimum-16-chars';

  try {
    const { AppModule } = await import('./app.module.js');
    const app = await NestFactory.createApplicationContext(AppModule, {
      logger: false,
    });

    const pricing = app.get(PricingService);
    const summary = pricing.getSafeSummary();
    assert.equal(summary.webhookSecretConfigured, true);

    const quote = pricing.calculateQuote('studio-senja', 200000n);
    assert.equal(quote.totalPriceIdr, '210000');

    await app.close();
    console.log('ESM_CONFIG_SMOKE_OK');
  } finally {
    if (prevSecret === undefined) {
      delete process.env['ANTRERAPI_WEBHOOK_SECRET'];
    } else {
      process.env['ANTRERAPI_WEBHOOK_SECRET'] = prevSecret;
    }
  }
}

await verifyConfigSmoke();
```

Perhatikan bagaimana di `smoke.ts` dan pengujian E2E kita memuat `AppModule` via `await import('./app.module.js')` setelah mengisi nilai `process.env['ANTRERAPI_WEBHOOK_SECRET']`, lalu memulihkan kembali nilai environment aslinya di blok `finally`! Pola ini mencegah static import hoisting ESM mengeksekusi `ConfigModule.forRoot({ validate: validateEnv })` sebelum test sempat menyuntikkan variabel lingkungan pengujinya.

Selain itu, perhatikan peran ganda blok `finally` pada kedua file tersebut maupun pada file `test/env-validation.spec.ts`: setiap kali sebuah test menyentuh `process.env`, nilai sebelum test (termasuk kondisi `undefined`) wajib disimpan dan dikembalikan persis seperti semula agar kasus uji berikutnya—baik di dalam berkas yang sama maupun di runner paralel—tidak menerima sisa variabel lingkungan palsu yang membocorkan status test.

Pada layanan HTTP `ConfigController`, mari cermati mengapa `basePriceIdr` di-parse secara defensif menjadi `bigint` di dalam blok `try ... catch` dan mengembalikan status `400 Bad Request` via `BadRequestException` ketika pengguna mengirim huruf atau bilangan desimal berkoma: seluruh domain uang **AntreRapi** menggunakan satuan rupiah utuh (`*Idr`) bertipe `bigint` agar perhitungan komisi 5% atau 10% tidak pernah mengalami error pembulatan floating-point IEEE-754 `number`, lalu tiap nilai `bigint` langsung dikonversi menjadi string JSON lewat `.toString()` agar `JSON.stringify` bawaan Express tidak gagal dengan `TypeError: Do not know how to serialize a BigInt`.

### Langkah 4 · Menulis Pengujian Standard Schema v1, Namespace `bigint`, dan HTTP E2E

Buat dua suite pengujian di folder `test/`: `env-validation.spec.ts` menguji pemanggil `validateWithStandardSchema` secara langsung (termasuk kasus gagal startup ketika secret terlalu pendek dan mode `production` memakai URL `http://` tidak terenkripsi) beserta perilaku `registerAs('booking', ...)` terhadap `process.env`, sementara `config.e2e.spec.ts` mengonfirmasi override namespace `bookingConfig.KEY` lewat `Test.createTestingModule`, masking secret di `/api/v1/config/summary`, serta perhitungan biaya `bigint` deterministik di `/api/v1/config/quote`. Perhatikan penggunaan `overrideProvider(bookingConfig.KEY)` dan `overrideProvider(CLOCK_TOKEN)` di atas: kedua token bisa diganti langsung tanpa menyalakan database maupun menyentuh konfigurasi eksternal, membuktikan integrasi kuat antara modul DI (Modul 18) dan sistem konfigurasi terstruktur (Modul 19).

```ts
// File: antrerapi-config/test/env-validation.spec.ts
import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import {
  bookingConfig,
  type BookingConfigValues,
} from '../src/config/booking.config.js';
import {
  envSchema,
  validateEnv,
  validateWithStandardSchema,
} from '../src/config/env.schema.js';

describe('Standard Schema v1 (Zod 4) & Typed Config Namespace', () => {
  it('memvalidasi input valid memakai Standard Schema v1 secara sinkron', () => {
    const parsed = validateWithStandardSchema(envSchema, {
      NODE_ENV: 'development',
      PORT: '4020',
      ANTRERAPI_PLATFORM_FEE_PCT: '7',
      ANTRERAPI_MIN_BOOKING_IDR: '75000',
      ANTRERAPI_WEBHOOK_SECRET: 'rahasia-lokal-16-karakter-aman',
    });

    expect(parsed.PORT).toBe(4020);
    expect(parsed.ANTRERAPI_PLATFORM_FEE_PCT).toBe(7);
    expect(parsed.ANTRERAPI_MIN_BOOKING_IDR).toBe('75000');
  });

  it('gagal cepat (fail-fast) ketika secret pendek atau HTTPS production tidak terpenuhi', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        ANTRERAPI_WEBHOOK_SECRET: 'terlalu-pendek',
        ANTRERAPI_PUBLIC_ORIGIN: 'http://antrerapi.test',
      }),
    ).toThrowError(/ANTRERAPI_WEBHOOK_SECRET.*ANTRERAPI_PUBLIC_ORIGIN/);
  });

  it('memuat bookingConfig namespace dengan nilai bigint', () => {
    const prevSecret = process.env['ANTRERAPI_WEBHOOK_SECRET'];
    const prevFee = process.env['ANTRERAPI_PLATFORM_FEE_PCT'];
    const prevMin = process.env['ANTRERAPI_MIN_BOOKING_IDR'];

    process.env['ANTRERAPI_WEBHOOK_SECRET'] = 'test-secret-valid-min-16-chars';
    process.env['ANTRERAPI_PLATFORM_FEE_PCT'] = '10';
    process.env['ANTRERAPI_MIN_BOOKING_IDR'] = '100000';

    try {
      const cfg: BookingConfigValues = bookingConfig();
      expect(cfg.platformFeePct).toBe(10n);
      expect(cfg.minBookingIdr).toBe(100000n);
    } finally {
      if (prevSecret === undefined) delete process.env['ANTRERAPI_WEBHOOK_SECRET'];
      else process.env['ANTRERAPI_WEBHOOK_SECRET'] = prevSecret;

      if (prevFee === undefined) delete process.env['ANTRERAPI_PLATFORM_FEE_PCT'];
      else process.env['ANTRERAPI_PLATFORM_FEE_PCT'] = prevFee;

      if (prevMin === undefined) delete process.env['ANTRERAPI_MIN_BOOKING_IDR'];
      else process.env['ANTRERAPI_MIN_BOOKING_IDR'] = prevMin;
    }
  });
});
```

```ts
// File: antrerapi-config/test/config.e2e.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { bookingConfig } from '../src/config/booking.config.js';
import { CLOCK_TOKEN } from '../src/pricing/pricing.service.js';

describe('AntreRapi Config HTTP & Override Namespace (E2E)', () => {
  it('menyembunyikan secret di /summary dan menghitung bigint di /quote', async () => {
    const prevSecret = process.env['ANTRERAPI_WEBHOOK_SECRET'];
    const injectedSecret = 'e2e-webhook-secret-must-never-leak';
    process.env['ANTRERAPI_WEBHOOK_SECRET'] = injectedSecret;

    try {
      const { AppModule } = await import('../src/app.module.js');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(bookingConfig.KEY)
        .useValue({
          environment: 'test',
          defaultTenantSlug: 'studio-senja',
          platformFeePct: 10n,
          minBookingIdr: 50000n,
        })
        .overrideProvider(CLOCK_TOKEN)
        .useValue({ now: () => new Date('2026-12-08T11:00:00.000Z') })
        .compile();

      const app = moduleRef.createNestApplication();
      await app.init();

      const server = app.getHttpServer();

      const summaryRes = await request(server)
        .get('/api/v1/config/summary')
        .expect(200);

      expect(summaryRes.text).not.toContain(injectedSecret);
      expect(summaryRes.body).toEqual({
        environment: 'test',
        defaultTenantSlug: 'studio-senja',
        port: 3019,
        platformFeePct: '10',
        minBookingIdr: '50000',
        publicOrigin: 'http://localhost:3019',
        webhookSecretConfigured: true,
      });

      const quoteRes = await request(server)
        .get('/api/v1/config/quote?tenant=salon-melati&basePriceIdr=200000')
        .expect(200);

      expect(quoteRes.body).toEqual({
        tenantSlug: 'salon-melati',
        timeZone: 'Asia/Jakarta',
        basePriceIdr: '200000',
        feeIdr: '20000',
        totalPriceIdr: '220000',
        quotedAtUtc: '2026-12-08T11:00:00.000Z',
      });

      await app.close();
    } finally {
      if (prevSecret === undefined) delete process.env['ANTRERAPI_WEBHOOK_SECRET'];
      else process.env['ANTRERAPI_WEBHOOK_SECRET'] = prevSecret;
    }
  });
});
```

### Langkah 5 · Memasang Dependensi dan Menjalankan Pengujian Otomatis

Pasang paket pnpm untuk `kode/antrerapi-config` dan `solusi` sekali saja, lalu jalankan skrip PowerShell untuk memeriksa typecheck `tsc --noEmit`, build `tsc -p tsconfig.build.json` + smoke ESM Node 26, Vitest pada project utama, serta seluruh empat latihan di folder `solusi/`. Langkah smoke ESM pada Node 26 sengaja dipisahkan dari `vitest run` untuk memastikan hasil kompilasi `dist/*.js` dapat dieksekusi murni di runtime Node.js tanpa bantuan loader Vitest maupun SWC:

```powershell
pnpm --dir .\kode\antrerapi-config install
pnpm --dir .\solusi install
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 19 NestJS 12 (Pure ESM + TypeScript 7) ===
LULUS  kode/antrerapi-config (typecheck tsc --noEmit)
LULUS  kode/antrerapi-config (build dist/ + smoke ESM Node 26)
LULUS  kode/antrerapi-config (vitest Standard Schema & HTTP e2e)
LULUS  solusi/latihan-1 (typecheck + vitest)
LULUS  solusi/latihan-2 (typecheck + vitest)
LULUS  solusi/latihan-3 (typecheck + vitest)
LULUS  solusi/latihan-4 (typecheck + vitest)
SEMUA LULUS (7/7 pemeriksaan Modul 19 NestJS).
```

---

## Konvensi & best practice production

1. **Aktifkan `ignoreEnvFile: process.env['NODE_ENV'] === 'production'` di `ConfigModule.forRoot`**: kontainer production harus murni menerima konfigurasi tervalidasi dari orkestrator (Kubernetes, AWS ECS, atau secret manager), bukan membaca file `.env` yang tersisa di sistem berkas.
2. **Suntikkan config via namespace `registerAs` (`@Inject(bookingConfig.KEY)`), bukan membaca `process.env` langsung**: mempermudah pemisahan akses antar-modul dan membuat seluruh service bisa diuji dengan `.overrideProvider(...).useValue(...)` tanpa menyentuh `process.env` global.
3. **Wajibkan validasi schema sinkron saat startup dan konversi uang ke `bigint` di batas konfigurasi**: `env.schema.ts` memastikan string angka rupiah utuh memiliki format valid saat server dinyalakan sehingga domain bisnis langsung bekerja dengan `bigint` murni tanpa parse string berulang.
4. **Commit `.env.example`, bukan `.env`**: jaga daftar lengkap seluruh variabel wajib di `.env.example` lengkap dengan nilai contoh non-rahasia, dan tambahkan `.env`, `.env.*.local` ke `.gitignore`.
5. **Lindungi rahasia di endpoint diagnostik dan log startup**: ekspos hanya status boolean (`webhookSecretConfigured: true`), tidak pernah menampilkan sebagian maupun keseluruhan `webhookSecret` ke konsol ataupun JSON API.
6. **Validasi tipe variabel secara eksplisit saat konversi**: pastikan angka port (`z.coerce.number().int()`), string URL (`z.string().url()`), dan nilai boolean string (`"true"` / `"false"`) diuji baik untuk skenario sukses maupun penolakan dini supaya tidak muncul koersi tipe JavaScript yang mengejutkan.

> [!IMPORTANT]
> **Di production:** Jangan pernah memasukkan file `.env` ke dalam `Dockerfile` memakai perintah `COPY . .` tanpa `.dockerignore` yang ketat! Apabila berkas `.env` staging/production ikut terpaket di dalam layer Docker image, siapa pun yang memiliki izin pull dari container registry bisa mengekstrak seluruh kredensial database dan webhook secret dari filesystem image. Selalu cantumkan `.env` serta `.env.*` (kecuali `!.env.example`) di kedua file `.gitignore` dan `.dockerignore`!

---

## Kesalahan umum (anti-pattern)

### 1. Membaca `process.env` Langsung di Dalam Service atau Domain Logic

```ts
// Salah: tidak divalidasi di startup, konversi string manual berulang, dan sulit di-mock di unit test!
@Injectable()
export class BrokenQuoteService {
  public feePct(): bigint {
    return BigInt(process.env['ANTRERAPI_PLATFORM_FEE_PCT'] ?? '0');
  }
}
```

Akibatnya: typo satu huruf pada nama env var memicu bug diam-diam bernilai `0n`, dan pengujian memaksa modifikasi global `process.env`. Gunakan `@Inject(bookingConfig.KEY)` dari namespace `registerAs`.

### 2. Memakai `z.coerce.boolean()` di Zod Tanpa Hati-Hati dengan String `"false"`

Di JavaScript/Zod, ekspresi `Boolean("false")` bernilai **`true`** karena setiap string non-kosong bersifat truthy! Jika Anda memakai `z.coerce.boolean()` untuk environment variable `FEATURE_X_ENABLED=false`, hasil parse-nya akan keliru menjadi `true`. Untuk variabel boolean dari environment variable, gunakan transformasi eksplisit:

```ts
z.enum(['true', 'false']).transform((v) => v === 'true')
```

### 3. Menganggap `ConfigModule.forRoot()` Berjalan Saat `app.init()` di Pure ESM

Seperti ditemukan langsung saat praktik, `ConfigModule.forRoot({ validate })` mengeksekusi hook validasi **segera ketika `ConfigModule.forRoot(...)` dipanggil** dan mengembalikan `Promise<DynamicModule>`. Jika Anda menulis `import { AppModule } from './app.module.js'` di bagian atas file test Pure ESM lalu baru mengisi `process.env.SECRET = '...'` di dalam blok `it(...)`, Node ESM terlebih dahulu mengeksekusi dekorator `@Module` di `app.module.ts` dan gagal sebelum test sempat dimulai! Gunakan file `.env` lokal saat dijalankan langsung, `--env-file=.env` milik Node, `await import(...)` di dalam test, atau factory `static async register(): Promise<DynamicModule>` yang di-`await` per kasus uji.

### 4. Mengimpor `ConfigService` Secara Type-Only atau Melupakan `.js` pada Relative Import

Sama seperti di Modul 18, menuliskan `import type { ConfigService }` pada parameter constructor menghilangkan metadata `design:paramtypes` di runtime NestJS (`?`), sedangkan melupakan akhiran `.js` pada import lokal membuat eksekusi Pure ESM hasil `tsc` (`node dist/main.js`) langsung gagal dengan `ERR_MODULE_NOT_FOUND`.

> [!WARNING]
> **Jebakan:** Jangan lupa bahwa `Vitest` secara bawaan menjalankan suite test dengan **`NODE_ENV='test'`**, sedangkan sebagian pipeline CI menjalankannya dengan variabel kosong atau `CI=true`! Apabila Zod schema Anda hanya menulis `NODE_ENV: z.enum(['development', 'production'])` tanpa menyertakan `'test'`, seluruh test Vitest yang memanggil validator terhadap `process.env` akan langsung gagal di step pertama karena menerima `'test'` yang tidak diizinkan! Selalu cantumkan `'test'` pada enum `NODE_ENV` (dan perlakukan hanya `NODE_ENV === 'production'` sebagai mode ketat klaster nyata).

---

## Di dunia nyata

Pada platform SaaS multi-tenant **AntreRapi** milik **PT Antre Rapi Nusantara** di Modul 20 hingga 46:

1. **Integrasi Kontainer Kubernetes + AWS/GCP Secret Manager**: kontainer aplikasi NestJS 12 Node 26 dijalankan tanpa berkas `.env` dengan `NODE_ENV=production`; secret `DATABASE_URL`, `REDIS_URL`, dan `ANTRERAPI_WEBHOOK_SECRET` disuntikkan ke environment proses oleh Secret CSI Driver sebelum `node dist/main.js` menyala, sehingga `ConfigModule.forRoot` langsung memvalidasi seluruh skema Zod 4 Standard Schema dalam kurang dari satu milidetik.
2. **Pemisahan Namespace per Modul Fitur**: modul `DatabaseModule` mengonsumsi `databaseConfig.KEY`, modul `QueueModule` membaca `redisConfig.KEY`, dan modul `PricingModule` hanya menerima `bookingConfig.KEY`—tidak ada satu kelas pun yang bisa membaca rahasia milik modul lain tanpa menyatakannya secara eksplisit di constructor.
3. **Konvensi `--env-file` Native Node.js**: pada mesin pengembang modern di atas Node 22–26, insinyur dapat pula meluncurkan skrip CLI migrasi atau seeding ringan langsung memakai `node --env-file=.env dist/smoke.js` sebelum beralih ke service HTTP lengkap lewat NestJS `ConfigModule`.
4. **Zero-Secret Health Check dan Diagnosa Deployment**: saat engineer SRE melakukan roll-out klaster baru untuk tenant **salon-melati** atau **studio-senja**, endpoint status konfigurasi membantu memverifikasi bahwa `platformFeePct`, `minBookingIdr`, dan `webhookSecretConfigured` sudah terisi benar sesuai lingkungan masing-masing tanpa pernah membuka rahasia ke jaringan monitoring ataupun log agregator seperti Loki dan Datadog. Sementara itu, menjaga `.env.example` selalu selaras dengan skema `envSchema` setiap kali ada penambahan variabel baru pada pull request mencegah kegagalan start container mendadak ketika cabang kode berpindah tangan ke anggota tim lain atau pipeline staging.

```text
Alur Konfigurasi AntreRapi (NestJS 12 ESM + Zod 4 Standard Schema)
  [OS process.env > .env.{env}.local > .env]
                    │
         ConfigModule.forRoot({ validate })
                    ▼
     validateWithStandardSchema(envSchema)  ──(invalid)──► Gagalkan Startup (Fail-Fast)
                    │
                 (valid)
                    ▼
   registerAs('booking' -> bigint) & ('security' -> secret)
                    │
                    ▼
       PricingService & ConfigController (Inject ConfigType)
```

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji otomatis menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Standard Schema v1 (`Zod 4`) Validator (`solusi/latihan-1`)**: Implementasikan `validatePortalEnv` yang memanggil `portalEnvSchema['~standard'].validate(raw)` secara sinkron serta menggabungkan seluruh path error bila `APP_PORT` atau `WEBHOOK_API_KEY` tidak valid.
   *Kriteria selesai:* `portal-env.spec.ts` membuktikan koersi angka `APP_PORT` menjadi `8080` pada kasus valid dan melempar pesan error yang memuat nama field pada input rusak. Pembanding: [portal-env.ts](./solusi/latihan-1/src/portal-env.ts) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Config Namespace `registerAs` & `ConfigType` (`solusi/latihan-2`)**: Bangun `BillingNamespaceModule` menggunakan `ConfigModule.forFeature(tenantBillingConfig)` berisi properti `bigint` (`monthlyFeeIdr`) serta uji override nilai namespace melalui `tenantBillingConfig.KEY` di Vitest.
   *Kriteria selesai:* `billing-namespace.spec.ts` mengonfirmasi `estimateAnnualFeeIdr('salon-melati')` mengembalikan `annualFeeIdr: '3000000'` saat di-override ke `250000n`. Pembanding: [billing-namespace.module.ts](./solusi/latihan-2/src/billing-namespace.module.ts) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Urutan Prioritas `.env` dan `process.env` (`solusi/latihan-3`)**: Buat direktori sementara (`mkdtemp`) berisi `.env` dan `.env.development`, jalankan `PrecedenceModule.forFiles([envDev, envBase])`, dan buktikan prioritas `process.env` > `.env.development` > `.env` serta bersihkan kembali direktori dan `process.env` di `finally`.
   *Kriteria selesai:* `precedence.spec.ts` mengembalikan `LAT3_APP_TITLE` dari base, `LAT3_QUEUE_NAME` dari dev file, dan `LAT3_OS_WINNER` dari OS env. Pembanding: [precedence.module.ts](./solusi/latihan-3/src/precedence.module.ts) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Guard Production Ketat via `.superRefine()` (`solusi/latihan-4`)**: Rancang `GuardAppModule.register()` yang meng-`await ConfigModule.forRoot({ validate: validateProdGuard })`, menolak `http://` serta secret di bawah 32 karakter saat `NODE_ENV === 'production'`, dan mengizinkannya ketika memakai `https://` + secret 32+ karakter.
   *Kriteria selesai:* `guard-app.e2e.spec.ts` memastikan promise `GuardAppModule.register()` reject pada konfigurasi HTTP tak aman dan endpoint `GET /api/v1/guard/status` merespons `200 OK` pada konfigurasi sah. Pembanding: [guard-app.module.ts](./solusi/latihan-4/src/guard-app.module.ts) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- **`@nestjs/config`** membaca file `.env` berurutan sementara **`process.env` OS selalu menang**; atur `ignoreEnvFile: process.env['NODE_ENV'] === 'production'` dan `cache: true` untuk performa serta keamanan produksi.
- Gunakan **`Zod` 4** lewat interface **[Standard Schema](../../../05-lampiran/glosarium.md#standard-schema)** (`['~standard'].validate`) plus `.superRefine(...)` agar aplikasi menerapkan validasi **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)** terhadap variabel kosong, port invalid, maupun syarat HTTPS production sebelum port terbuka.
- Bungkus kelompok konfigurasi ke **[Config namespace](../../../05-lampiran/glosarium.md#config-namespace)** memakai `registerAs(...)` dan suntikkan lewat `ConfigType<typeof ...>` supaya seluruh konversi angka `bigint` terpusat dan mudah di-mock di pengujian.
- Hormati prinsip **[Twelve-Factor App](../../../05-lampiran/glosarium.md#twelve-factor-app)**: commit hanya `.env.example`, abaikan `.env` di `.gitignore`/`.dockerignore`, dan jangan pernah membocorkan rahasia lewat log maupun HTTP endpoint.

---

## Referensi resmi

- [NestJS Documentation — Configuration (`@nestjs/config`, `registerAs`, Validation)](https://docs.nestjs.com/techniques/configuration)
- [Standard Schema Specification — Common Validation Interface (`~standard`)](https://standardschema.dev/)
- [Zod Documentation — Validation & Refinements (`superRefine`)](https://zod.dev/)
- [The Twelve-Factor App — III. Config](https://12factor.net/config)

---

## Checkpoint capstone

Terapkan pola konfigurasi Modul 19 ke arsitektur [Capstone SaaS Booking Multi-tenant (M1)](../../capstone-saas-booking/README.md#9-fitur-per-milestone) milik **PT Antre Rapi Nusantara**:

- [ ] Buat berkas `.env.example` di akar project capstone dan pastikan `.env` serta `.env.*.local` tercantum di `.gitignore` dan `.dockerignore`.
- [ ] Tambahkan `envSchema` berbasis Zod 4 Standard Schema v1 dengan aturan `.superRefine()` ketat untuk mode `production` (`https://` origin, minimal panjang secret, dan validasi format bilangan `bigint` tarif IDR).
- [ ] Ganti semua pembacaan mentah `process.env` di modul domain (`tenant/`, `service/`, `booking/`, `notification/`) menjadi config namespace `registerAs(...)` dengan `ConfigType` bertipe eksplisit.
- [ ] Verifikasi via minimal satu integration test di Vitest bahwa startup aplikasi langsung gagal (reject) apabila salah satu environment variable wajib tidak disetel.

---

← [18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [20 · REST API: routing, DTO, pagination & versioning](../20-rest-api-routing-dto-pagination-dan-versioning/README.md) →
