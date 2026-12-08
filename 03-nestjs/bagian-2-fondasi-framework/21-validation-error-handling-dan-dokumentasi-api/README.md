<!-- status:draft -->
# Modul 21 · Validation, error handling & dokumentasi API

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam

Pada modul sebelumnya kamu sudah membangun endpoint REST dengan `@Controller`, pemetaan [DTO](../../../05-lampiran/glosarium.md#dto) eksplisit untuk menjaga batas tipe `bigint`, pagination offset vs keyset cursor, serta API versioning. Namun di produksi SaaS multi-tenant, permintaan HTTP sering datang dengan format cacat, jam selesai booking sebelum jam mulai, durasi slot melebihi batas layanan, tabrakan jadwal tenant, atau properti terlarang yang mencoba menembus batas input. Jika setiap controller menangani pemeriksaan tersebut dengan kondisi manual berserakan, kontrak error menjadi tidak seragam dan dokumentasi API segera tertinggal dari implementasi.

Studi kasus **PT AntreRapi Nusantara (AntreRapi)** — melayani tenant `salon-melati` (WIB) dan `studio-senja` (WITA) dengan nominal rupiah utuh bertipe [`bigint`](../../../05-lampiran/glosarium.md#bigint) — menunjukkan arsitektur lengkap di NestJS 12 ESM (`"type": "module"`): [validation](../../../05-lampiran/glosarium.md#validation) deklaratif berbasis [Standard Schema](../../../05-lampiran/glosarium.md#standard-schema) dengan [Zod](../../../05-lampiran/glosarium.md#zod) melalui `StandardSchemaValidationPipe`, dukungan berdampingan untuk endpoint legacy memakai [ValidationPipe](../../../05-lampiran/glosarium.md#validation-pipe) dan [class-validator](../../../05-lampiran/glosarium.md#class-validator), penyatuan respons gagal berstandar [RFC 9457](../../../05-lampiran/glosarium.md#rfc-9457) (`application/problem+json`) via global [exception filter](../../../05-lampiran/glosarium.md#exception-filter) `@Catch()`, serta penerbitan kontrak [OpenAPI](../../../05-lampiran/glosarium.md#openapi) dan [Swagger UI](../../../05-lampiran/glosarium.md#swagger-ui) menggunakan `@nestjs/swagger` `12.1.3`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, kamu mampu:

1. Mengonfigurasi `StandardSchemaValidationPipe` secara global untuk memvalidasi `@Body({ schema })`, `@Query({ schema })`, dan `@Param('id', { schema })` menggunakan skema [Zod](../../../05-lampiran/glosarium.md#zod) termasuk aturan lintas-field `.refine(...)`.
2. Mengelola transisi codebase klasik NestJS dengan mengaktifkan `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`, `errorFormat: 'grouped'`) bersama [class-validator](../../../05-lampiran/glosarium.md#class-validator) pada endpoint legacy secara aman tanpa bentrok dengan endpoint Standard Schema baru.
3. Merancang [exception filter](../../../05-lampiran/glosarium.md#exception-filter) global `@Catch()` (`APP_FILTER`) yang mengubah error skema, domain exception (`404`, `409`, `422`), `HttpException`, serta crash internal `500` menjadi [Problem Details](../../../05-lampiran/glosarium.md#problem-details) RFC 9457 lengkap dengan `timestamp` deterministik via `CLOCK_TOKEN` dan sanitasi rahasia infrastruktur.
4. Memanfaatkan dukungan native `errorCode` pada `HttpException` NestJS 12 untuk kode kesalahan mesin-stabil.
5. Menghasilkan spesifikasi `/docs-json` dan Swagger UI interaktif via `@nestjs/swagger` `12.1.3` memakai `z.toJSONSchema(...)` untuk endpoint Zod sekaligus `@ApiProperty()` untuk DTO berbasis class.

## Konsep

### 1. Siklus Pipe validasi dan ExceptionFilter di NestJS

Sebelum sebuah request menyentuh method handler di controller, NestJS menjalankan serangkaian komponen eksekusi secara terurut melalui pipeline HTTP internal framework. Dua komponen kunci pada modul ini adalah **Pipe** (berjalan tepat sebelum handler dipanggil untuk melakukan konversi serta validasi argumen) dan **ExceptionFilter** (berjalan setelah komponen mana pun di dalam route melempar error atau `HttpException`):

- **Layer transport (`express.json()`)**: mengurai stream byte HTTP menjadi objek JavaScript. JSON yang sintaksisnya cacat atau memiliki karakter tidak sah langsung berhenti pada fase transport sebagai `BadRequestException`, lalu diteruskan ke exception filter global untuk dibentuk menjadi `ProblemDetails` standar.
- **Validation [Pipe](../../../05-lampiran/glosarium.md#pipe)**: memvalidasi isi argumen yang sudah terurai baik dari `@Body`, `@Query`, maupun `@Param`. Jika endpoint baru memakai `@Body({ schema: createBookingSchema })`, `StandardSchemaValidationPipe` memanggil kontrak `schema['~standard'].validate(value)` secara standar tanpa perlu adaptor khusus library pihak ketiga, serta menyaring kunci berbahaya seperti `__proto__`. Sebaliknya, pada endpoint legacy `/legacy/coupons`, `@UsePipes(new ValidationPipe(...))` memeriksa decorator kelas `class-validator` beserta aturan whitelist.
- **Service domain & [invariant](../../../05-lampiran/glosarium.md#invariant)**: dijalankan setelah input dijamin sah secara skema. `BookingService` memeriksa apakah jadwal bertabrakan di tenant bersangkutan (`409 Conflict`), apakah durasi melebihi 240 menit (`422 Unprocessable Entity`), atau apakah ID booking tidak ditemukan (`404 Not Found`), lalu melempar `DomainProblemException` berisikan `errorCode` stabil.
- **Global `@Catch()` `ProblemDetailsExceptionFilter`**: menangkap seluruh exception dari transport, pipe, maupun domain, lalu menulis respons seragam berformat `application/problem+json` beserta header `Content-Type` yang sesuai standar IETF RFC 9457.

```mermaid
flowchart TD
  Req["HTTP Request JSON"] --> Pipe{"Validation Pipe (StandardSchemaValidationPipe / ValidationPipe)"}
  Pipe -- "Gagal Zod .refine() / regex" --> CustomEx["ValidationProblemException (400)"]
  Pipe -- "Gagal class-validator whitelist" --> LegacyEx["BadRequestException grouped (400)"]
  Pipe -- "Lolos dan terketik" --> Handler["BookingsController / LegacyCouponsController"]
  Handler --> Svc["BookingService (Slot Collision & bigint Price)"]
  Svc -- "404 / 409 / 422" --> DomainEx["DomainProblemException (errorCode + status)"]
  Svc -- "Crash runtime" --> RawErr["Error Internal (Pesan Rahasia)"]
  CustomEx --> Filter["@Catch() ProblemDetailsExceptionFilter + CLOCK_TOKEN"]
  LegacyEx --> Filter
  DomainEx --> Filter
  RawErr --> Filter
  Filter --> ResErr["application/problem+json (type, title, status, detail, instance, timestamp)"]
  Svc -- "Sukses" --> Res201["201 Created + Location + JSON DTO"]
```

### 2. Standard Schema + Zod di NestJS 12 vs class-validator klasik

Selama bertahun-tahun, ekosistem NestJS hampir identik dengan kombinasi `class-validator`, `class-transformer`, dan `ValidationPipe`. Walaupun masih berguna dan didukung penuh, pendekatan decorator kelas tersebut membawa beberapa gesekan nyata di proyek TypeScript modern:

1. **Komposisi aturan lintas-field yang canggung**: memeriksa apakah `endIso > startIso` di `class-validator` menuntut penulisan kelas validator kustom terpisah beserta registrasi constraint tambahan, sedangkan di Zod cukup satu panggilan `.refine((data) => ..., { path: ['endIso'] })` langsung pada definisi objek skema.
2. **Duplikasi definisi tipe vs skema runtime**: dengan `class-validator`, developer menulis class DTO beserta decorator lalu mengharapkan `reflect-metadata` tetap menyala dan kompatibel dengan toolchain bundler modern. Dengan Zod, tipe TypeScript dihasilkan langsung lewat `type CreateBookingInput = z.infer<typeof createBookingSchema>` sehingga tipe kompilasi dan aturan runtime bersumber dari satu definisi tunggal.
3. **Interoperabilitas Standard Schema (`~standard`)**: NestJS 12 mengadopsi spesifikasi terbuka [Standard Schema](../../../05-lampiran/glosarium.md#standard-schema). Baik Zod v4, Valibot, maupun ArkType mengimplementasikan protokol `~standard` yang sama. Artinya, `StandardSchemaValidationPipe` bawaan `@nestjs/common` bisa membaca opsi `{ schema }` langsung di `@Body`, `@Query`, `@Param`, maupun `@RawBody` tanpa menulis pipe adaptor sendiri, dan tim dapat mengganti library validator di masa depan tanpa mengubah definisi controller.

Di sisi lain, bagaimana jika tim mewarisi puluhan modul lama berbasis `class-validator`? Kamu tidak perlu menulis ulang seluruh proyek sekaligus dalam satu malam. Cukup daftarkan `StandardSchemaValidationPipe` secara global di `main.ts` — karena pipe ini otomatis melewati argumen yang tidak memiliki metadata `options.schema` (`if (!schema || !this.toValidate(metadata)) return value`) — lalu pasang `@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, errorFormat: 'grouped' }))` pada controller legacy agar migrasi dapat berjalan bertahap endpoint demi endpoint.

Opsi `whitelist: true` membuang properti tak dideklarasikan dengan `@ApiProperty` atau decorator `class-validator`, sedangkan `forbidNonWhitelisted: true` mengambil langkah lebih tegas: langsung menolak permintaan `400 Bad Request` apabila klien mencoba menyisipkan field asing seperti `"roleOverride": "admin"`. Mengaktifkan opsi `errorFormat: 'grouped'` yang tersedia di NestJS 12 mengembalikan struktur error terkelompok per field `Record<string, string[]>` sehingga kompatibel dengan format `ValidationProblemException` berbasis Zod pada global filter!

| Kriteria | Standard Schema + Zod (`StandardSchemaValidationPipe`) | Klasik (`ValidationPipe` + `class-validator`) |
| :--- | :--- | :--- |
| Bentuk definisi | Objek skema deklaratif (`z.object(...)`) | Class DTO dengan decorator properti |
| Inferensi tipe | Otomatis lewat `z.infer<typeof schema>` | Harus mendeklarasikan tipe kelas manual |
| Aturan lintas-field | Ringkas memakai `.refine()` atau `.superRefine()` | Perlu decorator dan kelas constraint tambahan |
| Ekspor OpenAPI | Memakai `z.toJSONSchema(schema)` pada `@ApiBody` | Membaca refleksi `@ApiProperty()` pada properti kelas |

### 3. Global ExceptionFilter RFC 9457 dan perlindungan prototipe & sanitasi

Secara default, NestJS menggunakan exception handler bawaan yang mengembalikan objek `{ statusCode, message, error }` untuk `HttpException` dan `{ statusCode: 500, message: "Internal server error" }` tanpa header `application/problem+json`, tanpa field `type` URI mesin, dan tanpa `instance` URL yang gagal. Dengan menggantikannya memakai `@Catch()` `ProblemDetailsExceptionFilter` yang didaftarkan lewat token `APP_FILTER` di `AppModule`, seluruh kegagalan otomatis mengikuti standar modern [RFC 9457](../../../05-lampiran/glosarium.md#rfc-9457).

Perhatikan empat detail teknis krusial pada desain `ProblemDetailsExceptionFilter` untuk AntreRapi:

- **Daftar via `APP_FILTER` di modul, bukan hanya `new` di `main.ts`**: mendaftarkan `{ provide: APP_FILTER, useClass: ProblemDetailsExceptionFilter }` membuat NestJS menyuntikkan dependensi container seperti `CLOCK_TOKEN` secara otomatis, termasuk ketika unit test atau E2E test menimpa `CLOCK_TOKEN` dengan `.overrideProvider(CLOCK_TOKEN).useValue(fixedClock)`. Selain menjaga arsitektur DI konsisten, cara ini menjamin perilaku filter di test integrasi persis sama dengan produksi.
- **Gunakan `exceptionFactory` pada `StandardSchemaValidationPipe`**: secara bawaan, `StandardSchemaValidationPipe` melempar `BadRequestException(messages[])` berupa array string datar (`"endIso: ..."`). Dengan menyuplai `exceptionFactory: (issues) => ValidationProblemException.fromStandardSchemaIssues(issues)`, setiap `issue.path` dipetakan kembali ke peta `errors: Record<string, string[]>` (misalnya `errors.endIso`, `errors.priceIdr`) yang jauh lebih mudah ditautkan langsung ke input formulir web.
- **Manfaatkan fitur `errorCode` pada `HttpException` NestJS 12**: constructor `HttpException(response, status, options)` di NestJS 12 menerima `options.errorCode`. Subkelas `DomainProblemException` meneruskannya lewat `super(detail, status, { errorCode })` dan mendeklarasikan `override readonly errorCode: string` agar kode mesin stabil seperti `SLOT_CONFLICT` atau `SLOT_DURATION_EXCEEDED` ikut terkirim di JSON `ProblemDetails`.
- **Perlindungan kunci berbahaya dan sanitasi `500`**: `StandardSchemaValidationPipe` secara internal memanggil `stripProtoKeys(value)` guna mencegah serangan prototype pollution sebelum validasi berjalan, sementara blok penangkap akhir di `ProblemDetailsExceptionFilter` tidak pernah meneruskan `exception.message` dari `Error` mentah (seperti kredensial atau URL `redis://internal-prod:6379`) ke klien HTTP.

> [!NOTE]
> **Yang baru di versi berikutnya:** Mulai NestJS 12, `@nestjs/common` menyertakan `StandardSchemaValidationPipe` resmi beserta properti `schema` pada `@Body`, `@Query`, `@Param`, dan `@Headers`, sekaligus dukungan native ESM (`"type": "module"`) serta opsi `errorFormat: 'grouped'` pada `ValidationPipe` klasik dan properti `errorCode` di `HttpException`. Pada Zod v4 (`4.6.7`), pemetaan ke OpenAPI juga makin ringkas berkat fungsi bawaan `z.toJSONSchema(schema)` tanpa bergantung pada paket konversi pihak ketiga tambahan.

### 4. Status kode konsisten dan konversi `bigint` aman

Sebagaimana pada track lainnya, memisahkan kesalahan skema permintaan dari konflik state aplikasi menjaga keandalan integrator API AntreRapi sehingga gateway proxy maupun aplikasi kasir mitra selalu menerima respons yang dapat diprediksi:

| Skenario kesalahan | Pemicu kode | Status HTTP & `errorCode` |
| :--- | :--- | :--- |
| Format tanggal ISO salah atau `endIso <= startIso` | `createBookingSchema` (`StandardSchemaValidationPipe`) | `400 Bad Request` (`VALIDATION_FAILED`) |
| Properti liar atau diskon > 50% pada DTO legacy | `LegacyCouponDto` (`ValidationPipe` grouped) | `400 Bad Request` |
| ID booking `BKG-9999-999` tidak ada di store | `BookingService.findOne` (`DomainProblemException`) | `404 Not Found` (`BOOKING_NOT_FOUND`) |
| Jam booking bertabrakan pada tenant yang sama | `BookingService.create` (`DomainProblemException`) | `409 Conflict` (`SLOT_CONFLICT`) |
| Durasi sesi booking melebihi batas 240 menit | `BookingService.create` (`DomainProblemException`) | `422 Unprocessable Entity` (`SLOT_DURATION_EXCEEDED`) |
| Bug tak terduga atau koneksi cache internal putus | Catch-all di `ProblemDetailsExceptionFilter` | `500 Internal Server Error` (`INTERNAL_ERROR`) |

Pada endpoint `POST /bookings`, harga rupiah diterima sebagai string angka bulat valid (`/^[1-9]\d{3,11}$/`) di skema Zod lalu segera dikonversi menjadi `BigInt(input.priceIdr)` di dalam `BookingService`, sementara DTO respons mengonversi kembali `priceIdr.toString()` sebelum dikembalikan ke Express sehingga tidak pernah memicu kegagalan serialisasi JSON maupun kehilangan ketelitian nominal besar.

### 5. Dokumentasi API otomatis dengan @nestjs/swagger 12 dan Zod JSON Schema

Paket `@nestjs/swagger` (`12.1.3`) membangkitkan spesifikasi OpenAPI 3 secara dinamis melalui `DocumentBuilder` dan `SwaggerModule.setup('docs', app, documentFactory)` menggunakan pola factory `() => SwaggerModule.createDocument(app, config)` — dokumen lengkap sekaligus tersedia di `/docs-json` dan halaman interaktif di `/docs`. Menggunakan fungsi factory alih-alih objek statis yang dibuat sebelumnya memastikan pembuatan dokumen berjalan lazy setiap kali `/docs-json` atau halaman UI diakses pertama kali.

Pada controller legacy (`LegacyCouponsController`), `@nestjs/swagger` membaca dekorator `@ApiProperty({ example, minimum, maximum })` dari class `LegacyCouponDto` melalui metadata refleksi TypeScript (`@ApiBody({ type: LegacyCouponDto })`). Sebaliknya, pada controller baru berbasis Standard Schema (`BookingsController`), tidak ada kelas DTO beranotasi `@ApiProperty`. Solusinya adalah mengonversi skema Zod secara langsung menjadi skema OpenAPI via `z.toJSONSchema(createBookingSchema)` lalu meneruskannya ke `@ApiBody({ schema: createBookingOpenApiSchema as unknown as SchemaArg })`. Dengan pola ini, baik endpoint lama maupun endpoint modern tercantum rapi di satu dokumen OpenAPI `/docs-json` untuk dipakai tim web maupun generator klien otomatis.

## Praktik

Mari bangun proyek **antrerapi-validation** di dalam direktori [antrerapi-validation](kode/antrerapi-validation/package.json) menggunakan NestJS `12.6.3`, `@nestjs/swagger` `12.1.3`, `zod` `4.6.7`, `class-validator` `0.15.1`, TypeScript `7.0.2`, dan Vitest `5.1.2`. Semua file menerapkan aturan ESM ketat: ekstensi import relatif `.js`, `"types": ["node"]` pada konfigurasi TypeScript, deklarasi field eksplisit tanpa parameter properties, serta pemisahan build produksi melalui [tsconfig.build.json](kode/antrerapi-validation/tsconfig.build.json).

### Langkah 1: Konfigurasi package.json ESM dan skrip verifikasi

Siapkan manifes proyek [package.json](kode/antrerapi-validation/package.json):

```json
{
  "name": "belajar-validation-nestjs",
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
    "@nestjs/swagger": "12.1.3",
    "class-transformer": "0.5.1",
    "class-validator": "0.15.1",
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

Lengkapi [vitest.config.ts](kode/antrerapi-validation/vitest.config.ts) memakai `unplugin-swc` agar dekorator metadata tetap berjalan lancar selama eksekusi test:

```ts
// File: antrerapi-validation/vitest.config.ts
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

### Langkah 2: Model ProblemDetails dan ExceptionFilter global @Catch()

Definisikan struktur `ProblemDetails` RFC 9457, kelas pembawa peta error validasi `ValidationProblemException` (beserta struktur minimal `StandardSchemaIssueLike` agar proyek tetap ringan tanpa mengimpor paket spesifikasi internal), dan kelas `DomainProblemException` yang mewarisi `HttpException` dengan `override readonly errorCode: string` pada [problem-details.ts](kode/antrerapi-validation/src/errors/problem-details.ts). Memetakan jalur error (`issue.path`) menjadi kunci dot-notation seperti `endIso` atau `pricing.amountIdr` mempermudah frontend menampilkan pesan tepat di samping komponen input terkait, sedangkan kasus error di tingkat objek root otomatis jatuh ke kunci `body` agar tidak ada pesan validasi yang hilang tanpa pemilik:

```ts
// File: antrerapi-validation/src/errors/problem-details.ts
import { HttpException, HttpStatus } from '@nestjs/common';

export interface StandardSchemaIssueLike {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  errorCode?: string;
  timestamp: string;
  errors?: Record<string, string[]>;
}

export class ValidationProblemException extends HttpException {
  readonly errors: Record<string, string[]>;

  constructor(errors: Record<string, string[]>, detail = 'Validasi input gagal.') {
    super(detail, HttpStatus.BAD_REQUEST, { errorCode: 'VALIDATION_FAILED' });
    this.errors = errors;
  }

  static fromStandardSchemaIssues(
    issues: readonly StandardSchemaIssueLike[],
  ): ValidationProblemException {
    const errors: Record<string, string[]> = {};
    for (const issue of issues) {
      const path =
        issue.path && issue.path.length > 0
          ? issue.path
              .map((seg) =>
                typeof seg === 'object' && seg !== null && 'key' in seg
                  ? String(seg.key)
                  : String(seg),
              )
              .join('.')
          : 'body';
      if (!errors[path]) {
        errors[path] = [];
      }
      errors[path].push(issue.message);
    }
    return new ValidationProblemException(
      errors,
      'Payload permintaan tidak memenuhi skema Standard Schema.',
    );
  }
}

export class DomainProblemException extends HttpException {
  override readonly errorCode: string;

  constructor(
    status: HttpStatus,
    errorCode: string,
    detail: string,
  ) {
    super(detail, status, { errorCode });
    this.errorCode = errorCode;
  }
}
```

Selanjutnya bangun global filter di [problem-details.filter.ts](kode/antrerapi-validation/src/errors/problem-details.filter.ts) yang menyuntikkan `CLOCK_TOKEN`, mengekstrak peta error dari `ValidationPipe` legacy (`extractValidationPipeErrors`), menyetel `Content-Type: application/problem+json`, dan menyanitasi error runtime tak terduga menjadi status `500`:

```ts
// File: antrerapi-validation/src/errors/problem-details.filter.ts
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Optional,
} from '@nestjs/common';
import {
  DomainProblemException,
  type ProblemDetails,
  ValidationProblemException,
} from './problem-details.js';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');

export interface Clock {
  nowIso(): string;
}

export const SYSTEM_CLOCK: Clock = {
  nowIso: () => new Date().toISOString(),
};

interface HttpRequestLike {
  url: string;
}

interface HttpResponseLike {
  status(code: number): HttpResponseLike;
  setHeader(name: string, value: string): unknown;
  json(body: unknown): unknown;
}

@Catch()
export class ProblemDetailsExceptionFilter implements ExceptionFilter {
  private readonly clock: Clock;

  constructor(@Optional() @Inject(CLOCK_TOKEN) clock?: Clock) {
    this.clock = clock ?? SYSTEM_CLOCK;
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<HttpRequestLike>();
    const response = ctx.getResponse<HttpResponseLike>();

    const problem = this.toProblemDetails(exception, request.url);
    response.setHeader('Content-Type', 'application/problem+json');
    response.status(problem.status).json(problem);
  }

  private toProblemDetails(exception: unknown, instance: string): ProblemDetails {
    const timestamp = this.clock.nowIso();

    if (exception instanceof ValidationProblemException) {
      return {
        type: 'https://errors.antrerapi.id/validation-failed',
        title: 'Validasi input gagal',
        status: HttpStatus.BAD_REQUEST,
        detail: exception.message,
        instance,
        errorCode: 'VALIDATION_FAILED',
        timestamp,
        errors: exception.errors,
      };
    }

    if (exception instanceof DomainProblemException) {
      const status = exception.getStatus();
      return {
        type: `https://errors.antrerapi.id/${exception.errorCode.toLowerCase()}`,
        title: resolveDomainTitle(status),
        status,
        detail: exception.message,
        instance,
        errorCode: exception.errorCode,
        timestamp,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();
      const errors = extractValidationPipeErrors(rawResponse);

      return {
        type: `https://errors.antrerapi.id/http-${status}`,
        title: status === 400 ? 'Validasi atau permintaan tidak valid' : 'Kesalahan permintaan HTTP',
        status,
        detail: errors
          ? 'Validasi DTO class-validator gagal.'
          : resolveHttpMessage(rawResponse, exception.message),
        instance,
        timestamp,
        ...(errors ? { errors } : {}),
      };
    }

    // Error tak terduga disanitasi agar stack trace maupun koneksi DB internal tidak bocor.
    return {
      type: 'https://errors.antrerapi.id/internal-error',
      title: 'Kesalahan internal server',
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: 'Terjadi kegagalan internal pada layanan AntreRapi.',
      instance,
      errorCode: 'INTERNAL_ERROR',
      timestamp,
    };
  }
}

function resolveDomainTitle(status: number): string {
  switch (status) {
    case HttpStatus.NOT_FOUND:
      return 'Data booking tidak ditemukan';
    case HttpStatus.CONFLICT:
      return 'Konflik jadwal booking';
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return 'Pelanggaran aturan operasional tenant';
    default:
      return 'Pelanggaran aturan bisnis';
  }
}

function extractValidationPipeErrors(
  rawResponse: string | object,
): Record<string, string[]> | undefined {
  if (typeof rawResponse !== 'object' || rawResponse === null || !('message' in rawResponse)) {
    return undefined;
  }
  const msg = (rawResponse as { message: unknown }).message;
  if (typeof msg === 'object' && msg !== null && !Array.isArray(msg)) {
    return msg as Record<string, string[]>;
  }
  if (Array.isArray(msg)) {
    return { body: msg.map(String) };
  }
  return undefined;
}

function resolveHttpMessage(rawResponse: string | object, fallback: string): string {
  if (typeof rawResponse === 'string') {
    return rawResponse;
  }
  if ('message' in rawResponse && typeof (rawResponse as { message: unknown }).message === 'string') {
    return (rawResponse as { message: string }).message;
  }
  return fallback;
}
```

### Langkah 3: Skema Zod v4, layanan booking multi-tenant, dan controller OpenAPI

Definisikan seluruh aturan Standard Schema beserta generator JSON Schema untuk OpenAPI di [booking.schemas.ts](kode/antrerapi-validation/src/bookings/booking.schemas.ts):

```ts
// File: antrerapi-validation/src/bookings/booking.schemas.ts
import { z } from 'zod';

export const tenantSlugSchema = z.enum(['salon-melati', 'studio-senja']);

export const createBookingSchema = z
  .object({
    tenant: tenantSlugSchema,
    customerName: z.string().trim().min(2).max(80),
    serviceCode: z.string().trim().regex(/^[A-Z0-9-]{4,24}$/),
    startIso: z.iso.datetime({ offset: true }),
    endIso: z.iso.datetime({ offset: true }),
    priceIdr: z.string().regex(/^[1-9]\d{3,11}$/, 'Harga rupiah wajib digit bulat minimal 1000.'),
  })
  .refine(
    (data) => Date.parse(data.endIso) > Date.parse(data.startIso),
    {
      message: 'Waktu selesai slot wajib lebih akhir daripada waktu mulai.',
      path: ['endIso'],
    },
  );

export const listBookingsQuerySchema = z.object({
  tenant: tenantSlugSchema.optional(),
});

export const bookingIdParamSchema = z
  .string()
  .regex(/^BKG-\d{4}-\d{3}$/, 'Format ID booking wajib BKG-YYYY-NNN.');

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type TenantSlug = z.infer<typeof tenantSlugSchema>;

export const createBookingOpenApiSchema = z.toJSONSchema(createBookingSchema);
```

Di [booking.service.ts](kode/antrerapi-validation/src/bookings/booking.service.ts), `BookingService` menegakkan aturan domain (maksimal 240 menit per sesi dan deteksi tabrakan jadwal per tenant) serta mengonversi nominal rupiah `priceIdr` ke `bigint` sebelum dipetakan kembali ke string DTO. Perhatikan bagaimana deteksi tabrakan memakai rumus tumpang-tindih interval standar `b.startMs < newEndMs && newStartMs < b.endMs` sehingga booking yang persis bersebelahan jam selesainya (misalnya 10:00-11:00 diikuti 11:00-12:00) tetap sah diterima, sedangkan irisan meski satu menit langsung ditolak dengan status `409 Conflict`:

```ts
// File: antrerapi-validation/src/bookings/booking.service.ts
import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import { DomainProblemException } from '../errors/problem-details.js';
import {
  CLOCK_TOKEN,
  type Clock,
  SYSTEM_CLOCK,
} from '../errors/problem-details.filter.js';
import type { CreateBookingInput, TenantSlug } from './booking.schemas.js';

export interface BookingDto {
  id: string;
  tenant: TenantSlug;
  timeZone: 'Asia/Jakarta' | 'Asia/Makassar';
  customerName: string;
  serviceCode: string;
  startIso: string;
  endIso: string;
  priceIdr: string;
  createdAtUtc: string;
}

interface BookingEntity extends Omit<BookingDto, 'priceIdr'> {
  priceIdr: bigint;
}

const TENANT_TIMEZONES: Record<TenantSlug, 'Asia/Jakarta' | 'Asia/Makassar'> = {
  'salon-melati': 'Asia/Jakarta',
  'studio-senja': 'Asia/Makassar',
};

@Injectable()
export class BookingService {
  private readonly clock: Clock;
  private readonly bookings: BookingEntity[] = [
    {
      id: 'BKG-2026-001',
      tenant: 'salon-melati',
      timeZone: 'Asia/Jakarta',
      customerName: 'Nadia Kartika',
      serviceCode: 'CUT-BASIC',
      startIso: '2026-05-01T10:00:00+07:00',
      endIso: '2026-05-01T11:00:00+07:00',
      priceIdr: 85000n,
      createdAtUtc: '2026-04-20T03:00:00.000Z',
    },
  ];
  private sequence = 1;

  constructor(@Optional() @Inject(CLOCK_TOKEN) clock?: Clock) {
    this.clock = clock ?? SYSTEM_CLOCK;
  }

  list(tenant?: TenantSlug): BookingDto[] {
    return this.bookings
      .filter((item) => !tenant || item.tenant === tenant)
      .map(toBookingDto);
  }

  findOne(id: string): BookingDto {
    const found = this.bookings.find((item) => item.id === id);
    if (!found) {
      throw new DomainProblemException(
        HttpStatus.NOT_FOUND,
        'BOOKING_NOT_FOUND',
        `Booking '${id}' tidak ditemukan.`,
      );
    }
    return toBookingDto(found);
  }

  create(input: CreateBookingInput): BookingDto {
    const durationMinutes =
      (Date.parse(input.endIso) - Date.parse(input.startIso)) / 60000;
    if (durationMinutes > 240) {
      throw new DomainProblemException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'SLOT_DURATION_EXCEEDED',
        'Durasi satu sesi booking tidak boleh melebihi 240 menit.',
      );
    }

    const startMs = Date.parse(input.startIso);
    const endMs = Date.parse(input.endIso);
    const conflict = this.bookings.some(
      (b) =>
        b.tenant === input.tenant &&
        Date.parse(b.startIso) < endMs &&
        startMs < Date.parse(b.endIso),
    );
    if (conflict) {
      throw new DomainProblemException(
        HttpStatus.CONFLICT,
        'SLOT_CONFLICT',
        `Slot waktu pada tenant '${input.tenant}' bertabrakan dengan booking lain.`,
      );
    }

    this.sequence += 1;
    const entity: BookingEntity = {
      id: `BKG-2026-${String(this.sequence).padStart(3, '0')}`,
      tenant: input.tenant,
      timeZone: TENANT_TIMEZONES[input.tenant],
      customerName: input.customerName,
      serviceCode: input.serviceCode,
      startIso: input.startIso,
      endIso: input.endIso,
      priceIdr: BigInt(input.priceIdr),
      createdAtUtc: this.clock.nowIso(),
    };

    this.bookings.push(entity);
    return toBookingDto(entity);
  }
}

function toBookingDto(entity: BookingEntity): BookingDto {
  return {
    id: entity.id,
    tenant: entity.tenant,
    timeZone: entity.timeZone,
    customerName: entity.customerName,
    serviceCode: entity.serviceCode,
    startIso: entity.startIso,
    endIso: entity.endIso,
    priceIdr: entity.priceIdr.toString(),
    createdAtUtc: entity.createdAtUtc,
  };
}
```

Rangkai controller utama di [bookings.controller.ts](kode/antrerapi-validation/src/bookings/bookings.controller.ts) dengan `{ schema }` pada `@Query`, `@Param`, dan `@Body`, disertai dekorator OpenAPI `@ApiTags`, `@ApiOperation`, `@ApiBody`, dan `@ApiResponse`. Perhatikan tipe `SchemaArg` diturunkan langsung dari signature `@ApiBody` sehingga tidak bergantung pada import jalur internal paket `@nestjs/swagger` yang dibatasi oleh export map ESM:

```ts
// File: antrerapi-validation/src/bookings/bookings.controller.ts
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
type SchemaArg = Extract<Parameters<typeof ApiBody>[0], { schema?: unknown }>['schema'];
import {
  type CreateBookingInput,
  type ListBookingsQuery,
  bookingIdParamSchema,
  createBookingOpenApiSchema,
  createBookingSchema,
  listBookingsQuerySchema,
} from './booking.schemas.js';
import { type BookingDto, BookingService } from './booking.service.js';

export interface HeaderWriter {
  setHeader(name: string, value: string): unknown;
}

@ApiTags('Booking AntreRapi (Zod Standard Schema)')
@Controller('bookings')
export class BookingsController {
  private readonly service: BookingService;

  constructor(@Inject(BookingService) service: BookingService) {
    this.service = service;
  }

  @Get()
  @ApiOperation({ summary: 'Daftar booking multi-tenant dengan query schema Zod' })
  @ApiQuery({ name: 'tenant', required: false, enum: ['salon-melati', 'studio-senja'] })
  @ApiResponse({ status: 200, description: 'Daftar booking berhasil dimuat' })
  @ApiResponse({ status: 400, description: 'Query parameter gagal Standard Schema' })
  list(
    @Query({ schema: listBookingsQuerySchema }) query: ListBookingsQuery,
  ): BookingDto[] {
    return this.service.list(query.tenant);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail booking berdasarkan ID tervalidasi Zod' })
  @ApiParam({ name: 'id', example: 'BKG-2026-001' })
  @ApiResponse({ status: 200, description: 'Booking ditemukan' })
  @ApiResponse({ status: 404, description: 'Booking tidak ditemukan (RFC 9457)' })
  findOne(
    @Param('id', { schema: bookingIdParamSchema }) id: string,
  ): BookingDto {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Membuat booking slot baru (Standard Schema Zod + ProblemDetails)' })
  @ApiBody({ schema: createBookingOpenApiSchema as unknown as SchemaArg })
  @ApiResponse({ status: 201, description: 'Booking berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Validasi skema gagal (RFC 9457)' })
  @ApiResponse({ status: 409, description: 'Bentrok jadwal slot (RFC 9457)' })
  @ApiResponse({ status: 422, description: 'Durasi slot melebihi batas (RFC 9457)' })
  create(
    @Body({ schema: createBookingSchema }) body: CreateBookingInput,
    @Res({ passthrough: true }) res: HeaderWriter,
  ): BookingDto {
    const created = this.service.create(body);
    res.setHeader('Location', `/bookings/${created.id}`);
    return created;
  }

  @Post('diagnostics/crash')
  @ApiOperation({ summary: 'Simulasi kegagalan server untuk verifikasi sanitasi error 500' })
  @ApiResponse({ status: 500, description: 'Kesalahan internal server tersanitasi (RFC 9457)' })
  simulateCrash(): never {
    throw new Error('Koneksi Redis redis://internal-prod:6379 gagal (rahasia).');
  }
}
```

### Langkah 4: Endpoint legacy class-validator + Swagger setup

Tambahkan DTO dan controller codebase lama pada [legacy-coupon.dto.ts](kode/antrerapi-validation/src/legacy/legacy-coupon.dto.ts) dan [legacy-coupons.controller.ts](kode/antrerapi-validation/src/legacy/legacy-coupons.controller.ts) untuk memperlihatkan cara berdampingan dengan controller Zod:

```ts
// File: antrerapi-validation/src/legacy/legacy-coupon.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Matches, Max, Min } from 'class-validator';

export class LegacyCouponDto {
  @ApiProperty({ example: 'MELATI20', description: 'Kode promo huruf kapital dan angka' })
  @IsString({ message: 'Kode promo wajib berupa teks.' })
  @Matches(/^[A-Z0-9]{4,16}$/, {
    message: 'Kode promo wajib 4-16 huruf kapital atau angka.',
  })
  code!: string;

  @ApiProperty({ example: 15, minimum: 5, maximum: 50 })
  @IsInt({ message: 'Persentase diskon wajib bilangan bulat.' })
  @Min(5, { message: 'Diskon minimal 5%.' })
  @Max(50, { message: 'Diskon maksimal 50%.' })
  discountPercent!: number;
}
```

Perhatikan bagaimana decorator `@ApiProperty` pada `LegacyCouponDto` sekaligus berfungsi sebagai metadata dokumentasi `@nestjs/swagger` dan daftar properti sah yang dibaca `ValidationPipe` (`whitelist: true`). Ketika properti yang tidak memiliki decorator tersebut — seperti `"roleOverride": "admin"` — dikirim oleh klien, opsi `forbidNonWhitelisted: true` menolak permintaan sejak batas controller dengan respons `400 Bad Request` dalam format `errorFormat: 'grouped'`, yang kemudian dinormalisasi menjadi `ProblemDetails` RFC 9457 oleh `ProblemDetailsExceptionFilter` global tanpa memerlukan filter tambahan khusus codebase lama.

```ts
// File: antrerapi-validation/src/legacy/legacy-coupons.controller.ts
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { LegacyCouponDto } from './legacy-coupon.dto.js';

@ApiTags('Legacy Coupons (class-validator + ValidationPipe)')
@Controller('legacy/coupons')
export class LegacyCouponsController {
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      errorFormat: 'grouped',
    }),
  )
  @ApiOperation({ summary: 'Endpoint codebase lama memakai ValidationPipe class-validator' })
  @ApiBody({ type: LegacyCouponDto })
  @ApiResponse({ status: 201, type: LegacyCouponDto })
  @ApiResponse({ status: 400, description: 'Gagal class-validator / properti asing ditolak' })
  registerCoupon(@Body() dto: LegacyCouponDto): LegacyCouponDto {
    return dto;
  }
}
```

Susun pembangkit dokumen OpenAPI pada [openapi.setup.ts](kode/antrerapi-validation/src/swagger/openapi.setup.ts), rakit modul utama pada [app.module.ts](kode/antrerapi-validation/src/app.module.ts) (termasuk token `CLOCK_TOKEN` dan `APP_FILTER`), dan aktifkan pipe global pada [main.ts](kode/antrerapi-validation/src/main.ts):

```ts
// File: antrerapi-validation/src/swagger/openapi.setup.ts
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupOpenApi(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('PT AntreRapi Nusantara — Validation & Booking API')
    .setVersion('1.0')
    .setDescription(
      'Kontrak API multi-tenant AntreRapi dengan Zod Standard Schema, legacy ValidationPipe, dan RFC 9457 ProblemDetails.',
    )
    .build();

  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, documentFactory);
}
```

```ts
// File: antrerapi-validation/src/app.module.ts
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { BookingService } from './bookings/booking.service.js';
import { BookingsController } from './bookings/bookings.controller.js';
import {
  CLOCK_TOKEN,
  ProblemDetailsExceptionFilter,
  SYSTEM_CLOCK,
} from './errors/problem-details.filter.js';
import { LegacyCouponsController } from './legacy/legacy-coupons.controller.js';

@Module({
  controllers: [BookingsController, LegacyCouponsController],
  providers: [
    { provide: CLOCK_TOKEN, useValue: SYSTEM_CLOCK },
    { provide: APP_FILTER, useClass: ProblemDetailsExceptionFilter },
    BookingService,
  ],
  exports: [BookingService],
})
export class AppModule {}
```

```ts
// File: antrerapi-validation/src/main.ts
import 'reflect-metadata';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationProblemException } from './errors/problem-details.js';
import { setupOpenApi } from './swagger/openapi.setup.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      transform: true,
      exceptionFactory: (issues) =>
        ValidationProblemException.fromStandardSchemaIssues(issues),
    }),
  );

  setupOpenApi(app);
  app.enableShutdownHooks();

  const port = Number(process.env['PORT'] ?? 3000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
```

### Langkah 5: Pengujian E2E Supertest dan pemeriksaan skrip

Tulis dua rangkaian pengujian integrasi pada [validation-and-errors.e2e.spec.ts](kode/antrerapi-validation/test/validation-and-errors.e2e.spec.ts) dan [openapi.e2e.spec.ts](kode/antrerapi-validation/test/openapi.e2e.spec.ts) untuk memverifikasi validasi lintas-field Zod, sanitasi `500`, penolakan properti liar legacy `ValidationPipe`, serta kelengkapan spesifikasi OpenAPI di `/docs-json`:

```ts
// File: antrerapi-validation/test/validation-and-errors.e2e.spec.ts
import 'reflect-metadata';
import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { ValidationProblemException } from '../src/errors/problem-details.js';
import { CLOCK_TOKEN, type Clock } from '../src/errors/problem-details.filter.js';

describe('Validasi Standard Schema, Legacy ValidationPipe, & RFC 9457 ProblemDetails', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const fixedClock: Clock = {
      nowIso: () => '2026-04-25T10:00:00.000Z',
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue(fixedClock)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new StandardSchemaValidationPipe({
        transform: true,
        exceptionFactory: (issues) =>
          ValidationProblemException.fromStandardSchemaIssues(issues),
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('menolak payload invalid Zod lintas-field dengan application/problem+json dan errors map', async () => {
    const res = await request(app.getHttpServer())
      .post('/bookings')
      .send({
        tenant: 'salon-melati',
        customerName: 'A',
        serviceCode: 'bad code',
        startIso: '2026-05-02T14:00:00+07:00',
        endIso: '2026-05-02T12:00:00+07:00',
        priceIdr: '500',
      });

    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.status).toBe(400);
    expect(res.body.errorCode).toBe('VALIDATION_FAILED');
    expect(res.body.timestamp).toBe('2026-04-25T10:00:00.000Z');
    expect(res.body.errors.endIso).toBeDefined();
    expect(res.body.errors.priceIdr).toBeDefined();
  });

  it('menerima booking valid (201 + Location) dan memetakan 404, 409, 422, serta 500 tersanitasi', async () => {
    const valid = await request(app.getHttpServer())
      .post('/bookings')
      .send({
        tenant: 'studio-senja',
        customerName: 'Bima Wijaya',
        serviceCode: 'BROW-SHAPE',
        startIso: '2026-05-03T10:00:00+08:00',
        endIso: '2026-05-03T11:00:00+08:00',
        priceIdr: '95000',
      });

    expect(valid.status).toBe(201);
    expect(valid.headers['location']).toBe('/bookings/BKG-2026-002');
    expect(valid.body.timeZone).toBe('Asia/Makassar');
    expect(valid.body.priceIdr).toBe('95000');

    // 409 Konflik slot bertabrakan
    const conflict = await request(app.getHttpServer())
      .post('/bookings')
      .send({
        tenant: 'studio-senja',
        customerName: 'Sinta Dewi',
        serviceCode: 'BROW-SHAPE',
        startIso: '2026-05-03T10:30:00+08:00',
        endIso: '2026-05-03T11:30:00+08:00',
        priceIdr: '95000',
      });
    expect(conflict.status).toBe(409);
    expect(conflict.headers['content-type']).toContain('application/problem+json');
    expect(conflict.body.errorCode).toBe('SLOT_CONFLICT');

    // 422 Durasi slot melebihi batas 240 menit
    const tooLong = await request(app.getHttpServer())
      .post('/bookings')
      .send({
        tenant: 'studio-senja',
        customerName: 'Tania Putri',
        serviceCode: 'SPA-FULL',
        startIso: '2026-05-04T09:00:00+08:00',
        endIso: '2026-05-04T15:00:00+08:00',
        priceIdr: '450000',
      });
    expect(tooLong.status).toBe(422);
    expect(tooLong.body.errorCode).toBe('SLOT_DURATION_EXCEEDED');

    // 404 Booking tidak ditemukan
    const missing = await request(app.getHttpServer()).get(
      '/bookings/BKG-9999-999',
    );
    expect(missing.status).toBe(404);
    expect(missing.body.errorCode).toBe('BOOKING_NOT_FOUND');

    // 500 Crash tersanitasi tanpa kebocoran URL Redis internal
    const crash = await request(app.getHttpServer()).post(
      '/bookings/diagnostics/crash',
    );
    expect(crash.status).toBe(500);
    expect(crash.headers['content-type']).toContain('application/problem+json');
    expect(JSON.stringify(crash.body)).not.toContain('redis://internal-prod');
  });

  it('menolak properti asing dan format salah di endpoint legacy ValidationPipe class-validator', async () => {
    const invalidLegacy = await request(app.getHttpServer())
      .post('/legacy/coupons')
      .send({
        code: 'bad',
        discountPercent: 90,
        roleOverride: 'admin',
      });

    expect(invalidLegacy.status).toBe(400);
    expect(invalidLegacy.headers['content-type']).toContain(
      'application/problem+json',
    );
    expect(invalidLegacy.body.errors).toBeDefined();

    const validLegacy = await request(app.getHttpServer())
      .post('/legacy/coupons')
      .send({
        code: 'MELATI20',
        discountPercent: 20,
      });
    expect(validLegacy.status).toBe(201);
    expect(validLegacy.body.code).toBe('MELATI20');
  });
});
```

```ts
// File: antrerapi-validation/test/openapi.e2e.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { setupOpenApi } from '../src/swagger/openapi.setup.js';

describe('@nestjs/swagger OpenAPI Spec & UI Setup', () => {
  it('menerbitkan dokumen /docs-json lengkap dengan endpoint Zod dan legacy DTO', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    setupOpenApi(app);
    await app.init();

    try {
      const specRes = await request(app.getHttpServer()).get('/docs-json');
      expect(specRes.status).toBe(200);
      expect(specRes.body.info.title).toBe(
        'PT AntreRapi Nusantara — Validation & Booking API',
      );
      expect(specRes.body.paths['/bookings']).toBeDefined();
      expect(specRes.body.paths['/legacy/coupons']).toBeDefined();
      expect(specRes.body.components.schemas.LegacyCouponDto).toBeDefined();
    } finally {
      await app.close();
    }
  });
});
```

Jalankan seluruh pemeriksaan proyek dan latihan melalui PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Skrip [uji.ps1](kode/uji.ps1) memeriksa `typecheck` TypeScript 7, kompilasi ESM via `tsconfig.build.json`, validasi import `.js` murni tanpa constructor parameter properties, eksekusi smoke test [smoke.ts](kode/antrerapi-validation/src/smoke.ts) (`node dist/smoke.js` -> `ESM_VALIDATION_SMOKE_OK`), seluruh test E2E Supertest, serta kompilasi dan empat suite latihan di `solusi/latihan-1..4`. Pengujian terpisah pada `smoke.ts` mengonfirmasi bahwa modul aplikasi dapat melakukan bootstrap dalam mode konteks headless tanpa server HTTP maupun transpiler Vitest, sedangkan pengujian Supertest membuktikan integrasi penuh antar pipe, filter global `APP_FILTER`, dan generator skema OpenAPI. Di bagian akhir eksekusi, blok `finally` langsung menghapus folder hasil kompilasi `dist` agar tidak ikut tersimpan ke Git. Saat server dijalankan (`pnpm build` lalu `pnpm start`), dokumen Swagger UI dapat dibuka di `http://localhost:3000/docs` dan file JSON OpenAPI di `http://localhost:3000/docs-json`.

## Konvensi & best practice production

1. **Aktifkan `whitelist: true` dan `forbidNonWhitelisted: true` pada `ValidationPipe` legacy**: menolak permintaan yang menyisipkan field tak terdaftar menjaga API lama tetap aman dari manipulasi atribut internal seperti status verifikasi atau tenant override selama migrasi bertahap berlangsung.
2. **Daftarkan global filter via `APP_FILTER` di `AppModule`**: mendaftarkan filter melalui token container menjamin seluruh dependensi seperti `CLOCK_TOKEN` atau logger disuntikkan secara penuh oleh DI dan tetap dapat di-override di test integrasi tanpa membuat dua konfigurasi pipeline yang berbeda antara aplikasi utama dan test.
3. **Konfigurasi `exceptionFactory` pada `StandardSchemaValidationPipe`**: tanpa factory kustom, pipe bawaan mengembalikan array pesan teks biasa; mengonversi `StandardSchemaV1.Issue[]` menjadi `ValidationProblemException` memastikan `errors` terstruktur persis dengan standar RFC 9457.
4. **Sertakan `errorCode` stabil pada `HttpException` NestJS 12**: manfaatkan opsi `{ errorCode }` di constructor `HttpException` supaya aplikasi klien melakukan percabangan perilaku berdasarkan kode konstan, bukan mencocokkan kalimat error yang mungkin berubah seiring penyempurnaan salinan bahasa produk.
5. **Batasi akses Swagger UI pada lingkungan produksi privat**: aktifkan `setupOpenApi(app)` hanya ketika environment bukan `production` (atau lindungi path `/docs` dan `/docs-json` di balik autentikasi admin / VPN internal) supaya kontrak endpoint privat tidak terekspos secara bebas di internet publik.
6. **Validasi nominal `bigint` rupiah sebagai string digit bulat**: menghindari pembulatan floating-point JavaScript `number` sebelum nilai uang dikonversi menjadi `BigInt(...)` di lapisan layanan bisnis, sekaligus menjaga kestabilan serialisasi angka besar saat dikirim kembali lewat JSON.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengembalikan pesan asli dari `Error` mentah, nama driver database, stack trace, atau connection string Redis di dalam `Catch()` filter global. Catat detail lengkap hanya ke logger terstruktur server sementara respons HTTP cukup mengirim `INTERNAL_ERROR` dengan status `500` dan stempel waktu `timestamp`.

## Kesalahan umum (anti-pattern)

1. **Lupa mendaftarkan `StandardSchemaValidationPipe` secara global saat memakai `@Body({ schema })`**: tanpa `app.useGlobalPipes(new StandardSchemaValidationPipe(...))`, dekorator `{ schema }` pada `@Body` atau `@Query` tidak mengeksekusi validasi apa pun sehingga payload rusak lolos langsung ke controller dan memicu bug runtime tak terduga!
2. **Mengimpor file internal `@nestjs/swagger/dist/...` pada proyek Node ESM**: `package.json` paket modern memakai peta `exports` yang menolak impor jalur dalam `dist/`; turunkan tipe dari signature publik seperti `Parameters<typeof ApiBody>[0]` agar kompilasi TypeScript 7 tetap bersih dan portabel di berbagai versi compiler.
3. **Menaruh `useGlobalFilters(new ProblemDetailsExceptionFilter())` di `main.ts` sementara unit/E2E test tidak memanggilnya**: berbeda dari `APP_FILTER` di `AppModule`, filter yang didaftarkan manual di `main.ts` tidak ikut terpasang ketika pengujian memakai `moduleRef.createNestApplication()`, sehingga test gagal menguji format RFC 9457 yang sebenarnya berjalan di produksi.
4. **Menjadikan `ValidationPipe` dan `StandardSchemaValidationPipe` bertabrakan lewat `whitelist` global**: jika sebuah `ValidationPipe` global dipasang tanpa opsi `skipMissingProperties` bersama `forbidNonWhitelisted` pada DTO tanpa dekorator `class-validator`, endpoint berbasis plain type Zod bisa ikut ditolak. Gunakan `StandardSchemaValidationPipe` secara global dan batasi `ValidationPipe` klasik per controller legacy via `@UsePipes(...)` selama masa transisi.
5. **Mengembalikan error bisnis atau slot bentrok memakai HTTP `200 OK` atau membiarkan `422` jatuh sebagai `500`**: gunakan `DomainProblemException` dengan status HTTP tepat (`404`, `409`, `422`) agar pemantauan metrik HTTP gateway dan kebijakan retry SDK klien bekerja secara akurat.
6. **Menyalin skema Zod secara manual ke `@ApiProperty()` ketika memakai Standard Schema**: menduplikasi definisi properti antara skema Zod dan kelas OpenAPI lambat laun memicu ketidaksesuaian antara validasi runtime dan dokumen Swagger UI. Gunakan `z.toJSONSchema(schema)` agar satu perubahan skema otomatis memperbarui kedua sisi sekaligus.

> [!WARNING]
> **Jebakan:** Pada NestJS 12, class `HttpException` sudah memiliki properti `errorCode?: string` di kelas dasarnya. Saat membuat subkelas custom dengan TypeScript `noImplicitOverride: true`, selalu tandai deklarasi field tersebut dengan `override readonly errorCode: string;` dan teruskan `{ errorCode }` ke `super(...)`, jika tidak compiler TypeScript akan menggagalkan build dengan `TS4114`.

## Di dunia nyata

Pola validasi Standard Schema, error handling RFC 9457, dan dokumentasi OpenAPI terpusat pada modul ini selaras dengan praktik industri SaaS modern:

- **API Pembayaran & SaaS Developer-First**: membekukan format JSON error RFC 9457 lintas seluruh endpoint dengan field `errors` terkelompok berdasarkan properti field formulir serta kode kesalahan konstan `errorCode`, sehingga tim SDK frontend hanya perlu membangun satu interceptor parser error global di portal merchant maupun aplikasi mobile.
- **Migrasi Codebase Enterprise Node.js / TypeScript**: ratusan repositori NestJS yang bermigrasi dari `class-validator` menuju skema fungsional berbasis Zod menjalankan kedua pipe secara berdampingan per controller menggunakan `@UsePipes` terisolasi untuk rute lama sementara seluruh fitur baru langsung memakai `StandardSchemaValidationPipe` dan `z.toJSONSchema` sampai modul lama selesai dipensiunkan.
- **Platform Multi-Tenant SaaS seperti PT AntreRapi Nusantara**: memisahkan validasi format ISO 8601 zona waktu tenant (`+07:00` WIB di `salon-melati` dan `+08:00` WITA di `studio-senja`) beserta konversi rupiah utuh `bigint` di batas skema agar konflik slot (`409 Conflict`) maupun batas sesi (`422`) segera tertangkap tanpa menodai data jadwal kasir maupun menyisakan kerentanan prototype pollution.

## Latihan

Uji penguasaanmu melalui empat latihan terfokus di direktori `solusi/` sebelum memeriksa pembahasan desainnya:

1. **[Dasar] Standard Schema Zod pada `@Body` dan `@Query`** — Bangun `StaffShiftController` yang memvalidasi shift karyawan memakai `staffShiftSchema` lintas-field (`endHour > startHour`) serta query filter tenant. Bandingkan hasilmu dengan [pembahasan solusi latihan 1](solusi/latihan-1/README.md).
2. **[Menengah] `ValidationPipe` `forbidNonWhitelisted` dan `errorFormat: 'grouped'`** — Buat endpoint voucher legacy yang menolak properti ekstra `adminFlag` dan mengembalikan error terkelompok per field. Tinjau penjelasannya di [pembahasan solusi latihan 2](solusi/latihan-2/README.md).
3. **[Menengah] Global `@Catch()` Filter RFC 9457** — Implementasikan `Rfc9457Filter` yang mengembalikan `application/problem+json` untuk status `409` dan menyembunyikan informasi kredensial `PG_PASSWORD` saat error `500` terjadi. Lihat keputusannya di [pembahasan solusi latihan 3](solusi/latihan-3/README.md).
4. **[Tantangan] `@nestjs/swagger` dengan `z.toJSONSchema`** — Hubungkan controller beranotasi Zod ke `SwaggerModule.setup('docs', ...)` dan buktikan bahwa `/docs-json` menampilkan path `/customer-notes`. Pelajari desainnya di [pembahasan solusi latihan 4](solusi/latihan-4/README.md).

## Ringkasan

- `StandardSchemaValidationPipe` bawaan NestJS 12 mengintegrasikan skema [Zod](../../../05-lampiran/glosarium.md#zod) langsung ke `@Body({ schema })`, `@Query({ schema })`, dan `@Param('id', { schema })` sekaligus menyertakan perlindungan `stripProtoKeys` agar mutasi objek prototipe tertahan di batas pipe.
- Untuk codebase klasik yang masih memakai `class-validator`, pasang `ValidationPipe` terisolasi per controller dengan `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`, dan `errorFormat: 'grouped'` agar transisi berjalan mulus tanpa bertabrakan dengan skema baru.
- Mendaftarkan `@Catch()` `ProblemDetailsExceptionFilter` via token `APP_FILTER` menyatukan error validasi, error domain (`404`, `409`, `422`), `HttpException`, dan fallback `500` tersanitasi menjadi payload RFC 9457 (`application/problem+json`) lengkap dengan `errorCode` dan `timestamp` dari `CLOCK_TOKEN`.
- `@nestjs/swagger` (`12.1.3`) dipasangkan dengan `z.toJSONSchema(...)` menyatukan validasi skema runtime dan dokumentasi `/docs-json` serta Swagger UI tanpa duplikasi dekorator properti manual, sehingga tim frontend, QA, maupun integrator mitra selalu mengakses kontrak payload terbaru yang teruji langsung oleh suite pengujian otomatis.

## Referensi resmi

- [NestJS Documentation — Validation](https://docs.nestjs.com/techniques/validation)
- [NestJS Documentation — Exception Filters](https://docs.nestjs.com/exception-filters)
- [NestJS Documentation — OpenAPI (Swagger)](https://docs.nestjs.com/openapi/introduction)
- [Standard Schema Specification](https://standardschema.dev/)
- [Zod Documentation — JSON Schema & API](https://zod.dev/)

## Checkpoint capstone

Kemampuan memvalidasi jadwal multi-tenant memakai Standard Schema Zod, memetakan konflik slot dan aturan durasi ke `ProblemDetails` RFC 9457 melalui `@Catch()` filter global, serta menerbitkan spesifikasi `/docs-json` menjadi pelengkap kontrak HTTP untuk milestone pertama pada [Capstone SaaS Booking Multi-tenant (M1)](../../capstone-saas-booking/README.md#9-fitur-per-milestone). Selain menjaga batas keamanan input dan sanitasi pesan internal `500`, kejelasan kode error terstandar serta dokumentasi interaktif OpenAPI mempercepat integrasi antara backend AntreRapi dengan portal kasir dan kalender pemesanan pelanggan. Sebelum berlanjut ke Modul 22 yang membahas request pipeline dan cross-cutting concerns (middleware, guard, interceptor, dan observability), pastikan API booking milikmu memenuhi seluruh kriteria kualitas berikut baik di environment pengujian maupun rilis produksi sehingga seluruh skema, status kode, dan filter error bekerja konsisten di berbagai endpoint.

*Kriteria selesai:* seluruh input booking melewati `StandardSchemaValidationPipe` dengan `exceptionFactory` berformat `errors`, setiap error (`400`, `404`, `409`, `422`, `500`) mengembalikan media type `application/problem+json` lengkap dengan `errorCode` dan `timestamp` tanpa membocorkan informasi internal, spesifikasi OpenAPI `/docs-json` memuat baik skema Zod maupun legacy DTO, dan skrip `kode/uji.ps1` lulus 7 dari 7 pemeriksaan ESM + Supertest.

---

← [20 · REST API: routing, DTO, pagination & versioning](../20-rest-api-routing-dto-pagination-dan-versioning/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md) →
