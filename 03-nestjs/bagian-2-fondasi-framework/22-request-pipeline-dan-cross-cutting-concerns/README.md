<!-- status:draft -->
# Modul 22 · Request pipeline & cross-cutting concerns

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md)

Di modul ini Anda menata pekerjaan yang dibutuhkan hampir semua endpoint AntreRapi: mengenali tenant, memberi setiap request sebuah ID, mencatat log yang bisa ditelusuri, menolak fitur di luar plan, dan mengatur origin browser mana yang boleh membaca response. Kuncinya adalah tahu persis kapan setiap komponen NestJS berjalan, karena salah menempatkan satu baris membuat log tanpa ID atau pemeriksaan yang tidak pernah dijalankan.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan urutan middleware, guard, interceptor, pipe, handler, dan exception filter di tingkat global, controller, dan route, termasuk jalur saat salah satu tahap melempar exception.
2. Memilih komponen yang tepat untuk sebuah kebutuhan lintas endpoint.
3. Membuat custom parameter decorator dan decorator metadata, lalu membacanya dari guard.
4. Mengonfigurasi `nestjs-pino` agar log berbentuk JSON, tersensor, dan membawa konteks request.
5. Meneruskan correlation ID dengan `AsyncLocalStorage` tanpa menambah parameter di setiap method.
6. Mengatur CORS dengan daftar origin eksplisit dan menguji preflight.

## Konsep

### Masalah yang diselesaikan

Suatu sore pemilik `studio-senja` melapor: "Booking saya gagal sekitar jam tiga." Server mencatat ribuan baris dari banyak tenant yang saling berselang-seling. Satu baris berbunyi "booking dibuat", baris lain "koneksi gagal", dan tidak ada yang menunjukkan bahwa keduanya berasal dari request yang sama. Anda juga tidak tahu apakah request itu milik `studio-senja` atau `salon-melati`.

Kebutuhan seperti ini disebut [cross-cutting concern](../../../05-lampiran/glosarium.md#cross-cutting-concern): urusan yang memotong banyak fitur sekaligus, bukan milik satu fitur. Bila ditulis di dalam setiap handler, hasilnya salinan yang pelan-pelan berbeda satu sama lain, dan endpoint baru lupa memasangnya. NestJS menyediakan [request pipeline](../../../05-lampiran/glosarium.md#request-pipeline), yaitu rangkaian titik sisip sebelum dan sesudah handler, sehingga urusan itu ditulis sekali.

### Peta lifecycle

```mermaid
flowchart TD
    A[Request masuk] --> B[Middleware]
    B --> C[Guard]
    C --> D[Interceptor: sebelum]
    D --> E[Pipe]
    E --> F[Handler dan service]
    F --> G[Interceptor: sesudah, urutan terbalik]
    G --> H[Response]
    B -. exception .-> X[Exception filter]
    C -. exception .-> X
    D -. exception .-> X
    E -. lewat interceptor .-> X
    F -. lewat interceptor .-> X
    X --> H
```

Setiap komponen punya satu pertanyaan yang ia jawab:

| Komponen | Pertanyaan | Tahu handler mana yang akan jalan? | Contoh di AntreRapi |
|---|---|---|---|
| [Middleware](../../../05-lampiran/glosarium.md#middleware) | Apa yang perlu disiapkan pada request mentah? | Tidak | Request ID, tenant |
| [Guard](../../../05-lampiran/glosarium.md#guard) | Bolehkah request ini diteruskan? | Ya | Fitur DP sesuai plan |
| [Interceptor](../../../05-lampiran/glosarium.md#interceptor) | Apa yang dilakukan di sekeliling handler? | Ya | Durasi dan hasil handler |
| [Pipe](../../../05-lampiran/glosarium.md#pipe) | Apakah argumen ini valid, dan apa bentuk akhirnya? | Ya, per argumen | Skema Zod body |
| [Exception filter](../../../05-lampiran/glosarium.md#nest-exception-filter) | Bagaimana kegagalan dijadikan response? | Tidak lewat `ArgumentsHost` | Problem Details |

[`ArgumentsHost`](../../../05-lampiran/glosarium.md#arguments-host) di baris terakhir adalah object pembungkus argumen eksekusi yang diterima filter. Lewat `switchToHttp()` filter mengambil request dan response, tetapi berbeda dengan `ExecutionContext`, ia tidak punya `getClass()` atau `getHandler()`.

Kolom "tahu handler" menjelaskan pembagian kerjanya. Guard, interceptor, dan pipe berjalan setelah router memilih handler, sehingga bisa membaca metadata handler tersebut. Middleware berjalan sebelum pemilihan itu, jadi ia tidak tahu apakah route tujuan memerlukan fitur DP atau tidak.

### Urutan global, controller, dan route

Satu jenis komponen bisa dipasang di tiga tingkat. **Global** berlaku untuk seluruh aplikasi, lewat `app.useGlobalGuards()` dan sejenisnya atau lewat provider ber-token `APP_GUARD`, `APP_INTERCEPTOR`, `APP_PIPE`, dan `APP_FILTER`. **Controller** berlaku untuk semua route di sebuah class. **Route** berlaku untuk satu method.

Aturan dasarnya: guard, interceptor, dan pipe berjalan dari luar ke dalam (global, controller, route). Sisi balik interceptor berjalan terbalik. Exception filter justru dicari dari yang paling dekat: route, lalu controller, lalu global, dan hanya satu yang menangani.

Jangan percaya begitu saja pada daftar seperti ini, termasuk dari materi ini. Folder `kode/` berisi modul kecil yang setiap komponennya hanya menulis namanya ke sebuah array, dan test membandingkan isi array itu. Interceptor pencatatnya:

```typescript
// File: antrerapi-pipeline/src/lifecycle/trace-components.ts
export function traceInterceptor(label: string): NestInterceptor {
  return {
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
      const request = context.switchToHttp().getRequest<IncomingMessage>();
      step(`interceptor:${label}:before`, request.headers);
      return next.handle().pipe(
        tap({
          next: () => trace.push(`interceptor:${label}:after`),
          error: () => trace.push(`interceptor:${label}:error`),
        }),
      );
    },
  };
}
```

`next.handle()` mengembalikan [`Observable`](../../../05-lampiran/glosarium.md#observable) dari [RxJS](../../../05-lampiran/glosarium.md#rxjs), yaitu aliran nilai yang baru dijalankan saat ada yang berlangganan. Kode sebelum `return` berjalan saat request menuju handler; operator di dalam `pipe()` berjalan saat hasil atau error kembali. Karena interceptor global membungkus interceptor controller, yang membungkus interceptor route, sisi baliknya otomatis terbalik seperti lapisan bawang.

Test utamanya menyatakan urutan lengkap:

```typescript
// File: antrerapi-pipeline/test/lifecycle.e2e.spec.ts
  it('menjalankan middleware, guard, interceptor, pipe, handler, lalu interceptor terbalik', async () => {
    await get('/lifecycle/a?q=b').expect(200);

    const pipes = trace.filter((entry) => entry.startsWith('pipe:'));
    expect(trace).toEqual([
      ...middleware,
      ...guards,
      ...before,
      ...pipes,
      'handler',
      'interceptor:route:after',
      'interceptor:controller:after',
      'interceptor:global:after',
    ]);
  });
```

Daftar `middleware` di test itu berisi empat entri, dan urutannya ditentukan oleh tingkat module (bukan urutan `imports` antar-tingkat): `app.use()` lebih dulu, lalu module `@Global()`, lalu module root, lalu module lain sesuai kedalaman impor (di kedalaman yang sama, urutan `imports` tetap berlaku). Feature module di contoh sengaja diimpor sebelum global module untuk membuktikannya. Ini penting karena `LoggerModule` dari `nestjs-pino` bersifat global, sehingga middleware Pino sudah terpasang sebelum middleware milik `AppModule`.

Satu kasus yang jarang dibahas: bila Anda memakai `APP_GUARD` dan `useGlobalGuards()` sekaligus, test menunjukkan guard dari `APP_GUARD` berjalan lebih dulu, walau keduanya "global". Jangan membangun logika yang bergantung pada campuran ini. Pilih provider `APP_*` sebagai cara utama, karena komponennya mendapat [dependency injection](../../../05-lampiran/glosarium.md#dependency-injection), sedangkan instance yang Anda buat sendiri di `main.ts` tidak.

### Urutan pipe saat argumennya banyak

Jaminan urutan pipe berlaku **per argumen**: satu nilai melewati pipe global, controller, route, lalu pipe parameter, dan setiap pipe ditunggu sampai selesai. Antar-argumen tidak ada giliran. NestJS 12.6.3 memulai rantai semua argumen sekaligus dan menunggunya dengan `Promise.all`, sehingga urutan silangnya bergantung pada seberapa cepat tiap pipe selesai.

Dengan pipe yang semuanya sinkron, rekaman demo `kode/` tampak rapi "tingkat demi tingkat": pipe global untuk semua argumen, lalu pipe controller, dan seterusnya. Urutan seperti itu juga yang ditulis dokumentasi lifecycle. Satu pipe `async` sudah cukup untuk mengubahnya. Test berikut memasang pipe global yang menunda hanya argumen `q`, ditambah pipe route sinkron:

```typescript
// File: antrerapi-pipeline/test/pipe-order.e2e.spec.ts
  it('menjaga urutan per argumen, bukan per tingkat', async () => {
    // ...
      await request(app.getHttpServer()).get('/items/a?q=b').expect(200);

      expect(order).toEqual(['global:id', 'route:id', 'global:q', 'route:q']);
    // ...
  });
```

Pipe route untuk `id` berjalan sebelum pipe global selesai untuk `q`. Ini bukan kasus buatan: `StandardSchemaValidationPipe` yang dipakai AntreRapi bersifat `async`. Jangan menulis pipe yang berasumsi argumen lain sudah divalidasi. Aturan lintas field tempatnya di satu skema untuk satu object, seperti `refine` di modul 21.

### Jalur saat sesuatu melempar exception

Tahap setelah exception tidak dijalankan. Yang berbeda adalah siapa saja yang sempat melihatnya.

| Yang melempar | Interceptor melihat error? | Handler jalan? | Filter yang dipakai |
|---|---|---|---|
| Middleware | Tidak | Tidak | Global saja |
| Guard | Tidak | Tidak | Route, controller, atau global |
| Interceptor sebelum `handle()` | Hanya yang berada di luarnya | Tidak | Route, controller, atau global |
| Pipe | Ya, route lalu controller lalu global | Tidak | Route, controller, atau global |
| Handler | Ya, route lalu controller lalu global | Sudah | Route, controller, atau global |
| Route tidak ditemukan | Tidak | Tidak | Global saja |

Buktinya, untuk guard controller yang melempar:

```typescript
// File: antrerapi-pipeline/test/lifecycle.e2e.spec.ts
  it('guard yang melempar menghentikan interceptor, pipe, dan handler', async () => {
    const res = await get('/lifecycle/a?q=b').set('x-fail-at', 'guard:controller').expect(400);

    expect(trace).toEqual([...middleware, 'guard:global', 'guard:controller', 'filter:route']);
    expect(res.body).toEqual({ filter: 'route' });
  });
```

Guard route tidak pernah dipanggil, interceptor mana pun tidak tersentuh, dan hanya filter route yang berjalan. Perhatikan implikasinya untuk pencatatan: interceptor logging **tidak** melihat request yang ditolak guard. Log akses harus berasal dari tempat yang lebih luar, yaitu middleware.

Pipe berbeda karena ia dijalankan sebagai bagian dari `next.handle()`:

```typescript
// File: antrerapi-pipeline/test/lifecycle.e2e.spec.ts
  it('pipe yang melempar melewati handler, terlihat di interceptor, lalu ke filter route', async () => {
    await get('/lifecycle/fail-param-id?q=b').expect(400);

    expect(trace).not.toContain('handler');
    expect(trace.slice(-4)).toEqual([
      'interceptor:route:error',
      'interceptor:controller:error',
      'interceptor:global:error',
      'filter:route',
    ]);
  });
```

Dari sini ada dua kesimpulan. Pertama, guard dan sisi "sebelum" interceptor menerima input yang **belum divalidasi**; jangan memperlakukan `request.body` di sana sebagai data bersih. Kedua, interceptor yang tidak memanggil `next.handle()`, misalnya cache yang langsung mengembalikan `of(nilai)`, melewati handler sekaligus pipe. `test/short-circuit.e2e.spec.ts` membuktikannya.

Route yang tidak ada tetap melewati middleware, lalu `NotFoundException`-nya hanya bisa ditangani filter global. Karena itu filter Problem Details dipasang global.

### Execution context dan custom decorator

Guard dan interceptor menerima [`ExecutionContext`](../../../05-lampiran/glosarium.md#execution-context), object yang menjelaskan eksekusi saat ini. `switchToHttp().getRequest()` memberi request, `getClass()` memberi class controller, dan `getHandler()` memberi method yang akan dipanggil. Dua method terakhir inilah yang memungkinkan sebuah guard membaca penanda yang Anda tempel di route.

[Custom decorator](../../../05-lampiran/glosarium.md#custom-decorator) yang sering Anda butuhkan ada dua macam:

- **Parameter decorator** (`createParamDecorator`) mengambil nilai dari request dan menyerahkannya sebagai argumen handler. Handler tidak perlu tahu bentuk object request Express.
- **Metadata decorator** (`Reflector.createDecorator`) menempelkan data ke route atau controller. Data itu diam saja sampai ada guard atau interceptor yang membacanya lewat [`Reflector`](../../../05-lampiran/glosarium.md#reflector).

Bila beberapa decorator selalu dipakai bersama, `applyDecorators()` menggabungkannya menjadi satu nama. Pakai seperlunya: gabungan yang menyembunyikan guard membuat pembaca sulit tahu apa yang melindungi sebuah route.

Perlu diingat, nilai dari parameter decorator tetap melewati pipe global dengan `metadata.type` bernilai `custom`. `ValidationPipe` dan `StandardSchemaValidationPipe` secara default tidak memvalidasinya; aktifkan `validateCustomDecorators` bila nilainya berasal dari input client.

### Log terstruktur dengan Pino

[Structured logging](../../../05-lampiran/glosarium.md#structured-logging) berarti setiap baris adalah data, biasanya satu object JSON, bukan kalimat yang harus diurai dengan regex. Pertanyaan "semua request gagal milik `studio-senja` setelah pukul 15.00" berubah menjadi filter atas field `tenant`, `level`, dan `time`.

[Pino](../../../05-lampiran/glosarium.md#pino) adalah logger JSON untuk Node.js. `nestjs-pino` menghubungkannya ke NestJS lewat tiga hal:

1. Middleware `pino-http` yang menulis satu baris penutup untuk setiap request, berisi status dan `responseTime`.
2. Pengganti logger bawaan, sehingga `new Logger(NamaClass.name)` dari `@nestjs/common` menghasilkan JSON.
3. [Child logger](../../../05-lampiran/glosarium.md#child-logger) per request, yaitu logger turunan yang menyimpan field tambahan dan menyertakannya di setiap baris, sehingga data request ikut otomatis.

Butir ketiga adalah alasan memakai library ini ketimbang memanggil Pino langsung. Kode service tetap memakai `Logger` bawaan NestJS dan tidak bergantung pada Pino.

[Log level](../../../05-lampiran/glosarium.md#log-level) menyatakan tingkat kepentingan. Pino menulisnya sebagai angka: 30 untuk `info`, 40 untuk `warn`, 50 untuk `error`. Method `log` milik NestJS menjadi `info`.

### Correlation ID dan AsyncLocalStorage

[Correlation ID](../../../05-lampiran/glosarium.md#correlation-id) adalah ID yang menempel pada satu request, muncul di semua barisnya, dan dikembalikan ke client lewat header `X-Request-Id`. Saat pengguna melapor dengan ID itu, pencarian Anda selesai dalam satu filter.

Pertanyaannya: bagaimana service yang berada tiga lapis di bawah controller tahu ID-nya? Menambah parameter `requestId` ke setiap method mengotori seluruh kode. Variabel global jelas salah, karena satu proses Node.js menangani banyak request secara bergantian di satu thread.

[`AsyncLocalStorage`](../../../05-lampiran/glosarium.md#asynclocalstorage) dari `node:async_hooks` menjawabnya. `storage.run(store, callback)` menjalankan callback dengan `store` yang bisa dibaca lewat `storage.getStore()`, termasuk setelah `await`, timer, dan promise yang lahir di dalamnya. Dua request yang berjalan bersamaan melihat store masing-masing.

```mermaid
sequenceDiagram
    participant C as Client
    participant M as Middleware
    participant S as BookingService
    participant L as Log Pino
    C->>M: POST /bookings, X-Request-Id
    M->>M: storage.run dengan requestId
    M->>S: next, konteks ikut terbawa
    S->>S: await operasi I/O
    S->>L: booking dibuat, requestId sama
    M-->>C: response dan X-Request-Id
    M->>L: request completed, requestId sama
```

Batasnya perlu dipahami: konteks mengikuti rantai async yang **dibuat** di dalam `run`. Loop consumer yang sudah berjalan sejak startup tidak mewarisi konteks request yang menaruh pekerjaan ke antreannya. Latihan 4 membuktikan dan memperbaikinya.

### CORS dan preflight

Browser menerapkan [same-origin policy](../../../05-lampiran/glosarium.md#same-origin-policy): JavaScript dari satu [origin](../../../05-lampiran/glosarium.md#origin) (skema, host, dan port) tidak boleh membaca response dari origin lain. Dashboard di `http://localhost:5173` yang memanggil API di `http://localhost:3000` sudah termasuk lintas origin. [CORS](../../../05-lampiran/glosarium.md#cors) adalah cara server melonggarkan aturan itu lewat header response.

Sebelum mengirim request lintas origin tertentu, browser lebih dulu mengirim [preflight](../../../05-lampiran/glosarium.md#preflight-request): request `OPTIONS` yang bertanya apakah method dan header tersebut diizinkan. Bila jawabannya tidak cocok, request asli tidak dikirim. Preflight terjadi bila salah satu syarat ini terpenuhi:

- method selain `GET`, `HEAD`, atau `POST`;
- ada header di luar daftar aman, misalnya `Authorization` atau `X-Tenant`;
- `Content-Type` selain `application/x-www-form-urlencoded`, `multipart/form-data`, atau `text/plain`.

Perhatikan akibatnya: ukurannya bukan "apakah request mengubah data". `POST` berbentuk form tidak di-preflight, jadi tetap dikirim dan dijalankan server walaupun datang dari website asing. Parser `urlencoded` aktif secara default di NestJS dengan Express, sehingga body form diterima seperti JSON bila Anda tidak mencegahnya. Langkah 10 menutup celah itu.

CORS bukan otorisasi. Aturannya ditegakkan browser, bukan server. `curl`, aplikasi mobile, dan server lain tidak peduli.

## Praktik

Kita merakit pipeline AntreRapi dengan dua tenant: `salon-melati` (WIB, plan dengan fitur DP) dan `studio-senja` (WITA, tanpa DP). Kode lengkap ada di [`kode/antrerapi-pipeline`](kode/README.md).

Praktik ini menelusuri project jadi, bukan membangunnya dari folder kosong. Potongan kode di bawah menghilangkan `import` dan sebagian isi; versi lengkapnya ada di file yang disebut pada baris pertama tiap potongan. Bila ingin mengetik sendiri, salin dulu `package.json`, `tsconfig.json`, `tsconfig.build.json`, `vitest.config.ts`, dan `nest-cli.json` dari folder itu, lalu tulis file `src/` satu per satu. Aplikasi baru bisa dikompilasi setelah semuanya ada, karena `AppModule` merujuk komponen dari beberapa langkah.

### Langkah 1 · Menjalankan project jadi

Dari folder modul ini:

```powershell
cd kode/antrerapi-pipeline
pnpm install
pnpm typecheck
pnpm test
```

Hasil yang diharapkan: typecheck tanpa error dan 10 file test lulus. Dibanding modul 21, dependency barunya adalah `nestjs-pino` 5.3.2, `pino` 10.4.0, `pino-http` 11.0.0, dan `pino-pretty` 13.2.0 untuk development. `pino` dan `pino-http` ditulis eksplisit karena keduanya [peer dependency](../../../05-lampiran/glosarium.md#peer-dependency) `nestjs-pino`: package yang harus disediakan oleh project pemakainya. Konvensi modul 21 tetap berlaku: ESM murni, import relatif berakhiran `.js`, constructor injection tanpa parameter property, dan SWC untuk Vitest.

### Langkah 2 · Memberi setiap request sebuah ID

ID dari client dipakai ulang agar jejaknya tersambung dengan log frontend atau gateway di depan API. Namun header adalah input dari luar. ID yang diterima menjadi field di setiap baris log, jadi panjang dan karakternya dibatasi. Header mentahnya juga harus dijauhkan dari log, yang diurus di Langkah 3.

```typescript
// File: antrerapi-pipeline/src/context/request-id.ts
const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

export function resolveRequestId(incoming: string | string[] | undefined): string {
  return typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming)
    ? incoming
    : randomUUID();
}

// Middleware fungsi biasa agar bisa dipasang lewat app.use(), sebelum body parser dan CORS.
export function assignRequestId(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  const requestId = resolveRequestId(req.headers['x-request-id']);
  // pino-http memakai req.id yang sudah ada alih-alih membuat nomor sendiri.
  req.id = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}
```

Fungsi `assignRequestId` sengaja berbentuk middleware Express biasa. Ia akan dipasang lewat `app.use()` sebelum `app.init()`, sehingga berjalan lebih dulu daripada body parser bawaan NestJS. Alasannya terlihat saat client mengirim JSON rusak: body parser gagal sebelum middleware module mana pun, termasuk middleware Pino, sempat berjalan. Dengan ID dipasang di depan, response `400` tersebut tetap punya `X-Request-Id`.

`pino-http` memakai `req.id` yang sudah ada. Bila tidak ada, ia memberi nomor urut per proses, yang akan bertabrakan antar-instance.

Hasil yang diharapkan: test `hanya menerima ID sepanjang 8 sampai 64 karakter` lulus.

### Langkah 3 · Mengonfigurasi Pino

Semua pilihan `pino-http` dikumpulkan dalam satu function agar mudah ditinjau.

```typescript
// File: antrerapi-pipeline/src/logging/logger-options.ts
// Daftar header yang boleh masuk log. Tiga yang terakhir hanya menandai kehadirannya
// karena nilainya disensor. x-request-id tidak perlu: nilai yang lolos validasi ada di req.id.
const LOGGED_HEADERS = [
  'host',
  'user-agent',
  'content-type',
  'content-length',
  'origin',
  'x-tenant',
  'authorization',
  'cookie',
  'x-api-key',
];

// Nilai header dan path berasal dari client, jadi panjangnya dibatasi.
const MAX_LOGGED_LENGTH = 200;

function pickHeaders(headers: Record<string, unknown>): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const name of LOGGED_HEADERS) {
    const value = headers[name];
    if (value !== undefined) {
      picked[name] = String(value).slice(0, MAX_LOGGED_LENGTH);
    }
  }
  return picked;
}

export function buildPinoOptions(level: string): Options {
  return {
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["x-api-key"]',
        'res.headers["set-cookie"]',
      ],
      censor: '[REDACTED]',
    },
    serializers: {
      // Query string sering memuat nomor telepon atau token, jadi hanya path yang dicatat.
      req: (req: SerializedRequest) => ({
        id: req.id,
        method: req.method,
        url: req.url.split('?')[0]?.slice(0, MAX_LOGGED_LENGTH),
        headers: pickHeaders(req.headers),
      }),
    },
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= 500) {
        return 'error';
      }
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
  };
}
```

Ada tiga keputusan di sana. Pertama, serializer `req`, yaitu function yang mengubah object menjadi bentuk yang dicatat. Tanpa itu seluruh header masuk ke setiap baris, termasuk `Referer` yang memuat query string, `Proxy-Authorization`, dan `X-Request-Id` mentah yang sudah ditolak. Daftar yang diizinkan membuang semua header yang tidak Anda sebut, memotong nilai di 200 karakter, dan membuang query string dari URL. Kedua, [log redaction](../../../05-lampiran/glosarium.md#log-redaction) menyensor `authorization`, `cookie`, `x-api-key`, dan `set-cookie`, sehingga Anda tahu header itu dikirim tanpa melihat isinya. Ketiga, `customLogLevel` menjadikan 5xx `error` dan 4xx `warn`, sehingga alert tidak perlu membaca status code.

Hasil yang diharapkan: test di kelompok `isi log` dan `test/logger-options.spec.ts` lulus.

Module logging mendaftarkan `LoggerModule` sekali:

```typescript
// File: antrerapi-pipeline/src/logging/logging.module.ts
export const LOG_DESTINATION = Symbol('LOG_DESTINATION');

// Tujuan log dijadikan provider agar test bisa menangkap baris log.
@Module({
  providers: [{ provide: LOG_DESTINATION, useFactory: () => destination(1) }],
  exports: [LOG_DESTINATION],
})
export class LogDestinationModule {}

@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [LogDestinationModule],
      inject: [LOG_DESTINATION],
      useFactory: (stream: DestinationStream) => ({
        pinoHttp: [buildPinoOptions(process.env['LOG_LEVEL'] ?? 'info'), stream],
        // Field dari PinoLogger.assign ikut muncul di log "request completed".
        assignResponse: true,
      }),
    }),
  ],
})
export class LoggingModule {}
```

`destination(1)` menulis ke stdout. Tujuan itu dijadikan provider supaya test bisa menggantinya dengan array dan memeriksa isi log. `assignResponse: true` membuat field yang ditambahkan lewat `PinoLogger.assign` ikut muncul di baris penutup request; tanpa opsi ini, baris yang paling sering Anda cari justru tidak membawa field tersebut.

### Langkah 4 · Menyimpan konteks request

Store sengaja kecil: ID dan tenant. Ia bukan tempat menaruh apa saja.

```typescript
// File: antrerapi-pipeline/src/context/request-context.ts
export interface RequestStore {
  readonly requestId: string;
  tenant?: Tenant;
}

// Satu instance untuk seluruh proses; isinya terpisah per rantai async.
export const requestStorage = new AsyncLocalStorage<RequestStore>();

export function currentRequestId(): string | undefined {
  return requestStorage.getStore()?.requestId;
}

// Header untuk panggilan keluar, dibaca dari konteks tanpa parameter tambahan.
export function outgoingHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const requestId = currentRequestId();
  const tenant = requestStorage.getStore()?.tenant;
  if (requestId) {
    headers['X-Request-Id'] = requestId;
  }
  if (tenant) {
    headers['X-Tenant'] = tenant.slug;
  }
  return headers;
}
```

Middleware pertama membungkus sisa request dengan `run`, dan menempelkan `requestId` ke logger:

```typescript
// File: antrerapi-pipeline/src/context/request-context.middleware.ts
export class RequestContextMiddleware implements NestMiddleware {
  // ...
  use(req: IncomingMessage, _res: ServerResponse, next: () => void): void {
    const requestId = String(req.id);
    // Semua log selama request ini membawa field requestId.
    this.logger.assign({ requestId });
    requestStorage.run({ requestId }, () => next());
  }
}
```

Dokumentasi NestJS menyediakan `AsyncLocalStorage` sebagai provider yang di-inject. Di sini kita mengekspor satu instance dari module TypeScript biasa, agar function di luar container DI juga bisa membacanya. Keduanya sah. Library `nestjs-cls` membungkus pola yang sama dan baru dipakai capstone di modul 50.

Mengapa `nestjs-pino` tidak cukup? Ia memang punya store sendiri untuk logger. Store milik kita melayani kebutuhan di luar logging. Contohnya `BookingNotifier`, yang dipanggil `BookingService` untuk memberi tahu service notifikasi (pengirimnya tiruan, tanpa jaringan):

```typescript
// File: antrerapi-pipeline/src/bookings/booking-notifier.ts
export class BookingNotifier {
  // ...
  async bookingCreated(bookingId: string): Promise<void> {
    // Tidak ada parameter requestId atau tenant: keduanya dibaca dari konteks request.
    // Booking sudah tersimpan, jadi kegagalan di sini tidak boleh menjadi 500: client akan
    // mencoba ulang dan membuat booking ganda. Pengiriman andal butuh outbox atau antrean.
    try {
      await this.send(`/notifications/bookings/${bookingId}`, outgoingHeaders());
    } catch (error) {
      this.logger.warn({ bookingId, err: error }, 'notifikasi gagal dikirim');
    }
  }
}
```

Tidak ada parameter `requestId` di controller, service, maupun notifier, tetapi panggilan keluarnya membawa `X-Request-Id` dan `X-Tenant` yang benar. Test di akhir Praktik membuktikannya.

Kegagalan pengiriman hanya dicatat sebagai `warn`, dan client tetap menerima `201`. Batasnya: notifikasi yang gagal hilang, dan pengirim yang tidak kunjung selesai menahan response. HTTP client sungguhan perlu timeout; pengiriman andal memakai outbox atau antrean di modul lanjutan.

### Langkah 5 · Mengenali tenant di middleware

Capstone M1 mengambil tenant dari header `X-Tenant` atau subdomain. Bila keduanya ada dan berbeda, tolak, jangan memilih diam-diam.

```typescript
// File: antrerapi-pipeline/src/tenancy/tenant-resolution.middleware.ts
const BASE_DOMAIN = '.antrerapi.test';

export function resolveTenantSlug(headers: IncomingHttpHeaders): string {
  const fromHeader = headers['x-tenant'];
  // Titik di akhir host (bentuk FQDN) menunjuk host yang sama, jadi dibuang dulu.
  const host = headers.host?.split(':')[0]?.toLowerCase().replace(/\.+$/, '');
  const fromHost = host?.endsWith(BASE_DOMAIN)
    ? host.slice(0, -BASE_DOMAIN.length)
    : undefined;

  if (typeof fromHeader === 'string' && fromHost && fromHeader !== fromHost) {
    throw new BadRequestException('Header X-Tenant tidak cocok dengan subdomain.');
  }
  const slug = fromHost ?? fromHeader;
  if (typeof slug !== 'string' || slug === '') {
    throw new BadRequestException('Tenant wajib dikirim lewat subdomain atau X-Tenant.');
  }
  return slug;
}
```

```typescript
// File: antrerapi-pipeline/src/tenancy/tenant-resolution.middleware.ts
export class TenantResolutionMiddleware implements NestMiddleware {
  // ...
  use(req: TenantRequest, _res: ServerResponse, next: () => void): void {
    const tenant = this.directory.find(resolveTenantSlug(req.headers));
    if (!tenant) {
      throw new NotFoundException('Tenant tidak dikenal.');
    }

    req.tenant = tenant;
    const store = requestStorage.getStore();
    if (store) {
      store.tenant = tenant;
    }
    this.logger.assign({ tenant: tenant.slug });
    next();
  }
}
```

Tenant ditaruh di dua tempat dengan alasan berbeda: `req.tenant` untuk komponen yang punya `ExecutionContext`, store untuk kode yang tidak punya. `assign` menambahkan `tenant` ke semua baris berikutnya.

> [!CAUTION]
> **Keamanan:** tenant resolution hanya menjawab "request ini ditujukan ke tenant mana", bukan "apakah pengirimnya berhak". Siapa pun bisa mengisi `X-Tenant`. Sampai autentikasi ada (modul 26 dan 27), jangan membuka API ini ke internet.

Pendaftaran middleware dilakukan di `AppModule`:

```typescript
// File: antrerapi-pipeline/src/app.module.ts
@Module({
  imports: [LoggingModule],
  controllers: [BookingsController, HealthController],
  providers: [
    BookingService,
    BookingNotifier,
    { provide: NOTIFICATION_SENDER, useValue: FAKE_SENDER },
    TenantDirectory,
    { provide: CLOCK, useValue: SYSTEM_CLOCK },
    { provide: APP_GUARD, useClass: FeatureGuard },
    { provide: APP_PIPE, useValue: new StandardSchemaValidationPipe() },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Urutan apply menentukan urutan eksekusi. Awali '/' agar NestJS 12 mengenalinya sebagai wildcard.
    consumer.apply(RequestContextMiddleware).forRoutes('/{*splat}');
    consumer
      .apply(requireJsonContentType, TenantResolutionMiddleware)
      .forRoutes(BookingsController);
  }
}
```

Urutan `apply` menentukan urutan eksekusi. Konteks request dibuat untuk semua path (`/{*splat}` memakai sintaks wildcard Express 5; awalan `/` diperlukan agar `RouteInfoPathExtractor` NestJS 12 mengenalinya sebagai wildcard saat digabung dengan global prefix atau URI versioning), sedangkan tenant hanya diwajibkan untuk `BookingsController`, sehingga `/health` tetap bisa dipanggil load balancer tanpa tenant. `requireJsonContentType` dijelaskan di Langkah 10, dan `FeatureGuard` serta `ProblemDetailsFilter` di Langkah 7 dan 9.

Hasil yang diharapkan: test kelompok `tenant resolution` lulus.

### Langkah 6 · Custom decorator untuk tenant

Handler tidak perlu menyentuh object request:

```typescript
// File: antrerapi-pipeline/src/tenancy/current-tenant.decorator.ts
export const CurrentTenant = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Tenant => {
    const request = context.switchToHttp().getRequest<TenantRequest>();
    if (!request.tenant) {
      // Kesalahan pemrograman: route ini lupa didaftarkan ke middleware tenant.
      throw new InternalServerErrorException('Middleware tenant belum dipasang.');
    }
    return request.tenant;
  },
);
```

Bila tenant kosong, itu bukan kesalahan client melainkan route yang lupa didaftarkan ke middleware. Menjawab 500 membuat kekeliruan itu ketahuan di test pertama, bukan menghasilkan data kosong yang tampak wajar. Latihan 1 memperluas decorator ini.

### Langkah 7 · Guard fitur dengan metadata

Tenant tanpa fitur DP tidak boleh meminta perhitungan DP (selaras dengan aturan capstone BR-18). Penandanya ada di route, keputusannya di guard:

```typescript
// File: antrerapi-pipeline/src/tenancy/feature.guard.ts
// Decorator metadata bertipe: @RequiresFeature('deposit').
export const RequiresFeature = Reflector.createDecorator<Feature>();

@Injectable()
export class FeatureGuard implements CanActivate {
  private readonly reflector: Reflector;

  constructor(@Inject(Reflector) reflector: Reflector) {
    this.reflector = reflector;
  }

  canActivate(context: ExecutionContext): boolean {
    const feature = this.reflector.getAllAndOverride(RequiresFeature, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!feature) {
      return true;
    }

    const { tenant } = context.switchToHttp().getRequest<TenantRequest>();
    if (!tenant?.features.includes(feature)) {
      throw new ForbiddenException(`Plan tenant tidak mencakup fitur ${feature}.`);
    }
    return true;
  }
}
```

`getAllAndOverride` memeriksa method lebih dulu, lalu class, dan mengambil nilai pertama yang ada. Guard dipasang global lewat `APP_GUARD`; route tanpa penanda dilewati. Guard ini bergantung pada middleware tenant, dan urutan lifecycle menjamin middleware selalu lebih dulu.

Controller kini membaca seperti daftar aturan:

```typescript
// File: antrerapi-pipeline/src/bookings/bookings.controller.ts
@Controller('bookings')
@UseInterceptors(HandlerLogInterceptor)
export class BookingsController {
  private readonly service: BookingService;

  constructor(@Inject(BookingService) service: BookingService) {
    this.service = service;
  }

  @Get()
  list(@CurrentTenant() tenant: Tenant): Booking[] {
    return this.service.list(tenant);
  }

  @Post()
  create(
    @CurrentTenant() tenant: Tenant,
    @Body({ schema: createBookingSchema }) body: CreateBookingInput,
  ): Promise<Booking> {
    return this.service.create(tenant, body);
  }

  @Post(':id/deposit-quote')
  @RequiresFeature('deposit')
  quoteDeposit(@CurrentTenant() tenant: Tenant, @Param('id') id: string) {
    return this.service.quoteDeposit(tenant, id);
  }
}
```

Perhitungan DP di service memakai `bigint` dan pembulatan eksplisit ke atas ke kelipatan Rp1.000 (BR-17). Harga Rp85.000 dengan DP 30% menjadi Rp26.000.

Hasil yang diharapkan: test kelompok `guard dan pipe` lulus, yaitu `403` untuk `studio-senja` dan `26000` untuk `salon-melati`.

### Langkah 8 · Interceptor untuk hasil handler

Baris penutup dari `pino-http` tahu URL dan status, tetapi tidak tahu method controller mana yang bekerja. Interceptor tahu:

```typescript
// File: antrerapi-pipeline/src/http/handler-log.interceptor.ts
export class HandlerLogInterceptor implements NestInterceptor {
  // ...
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const handler = `${context.getClass().name}.${context.getHandler().name}`;
    const startedAt = this.clock.monotonicMs();
    const done = (outcome: 'success' | 'error') => {
      const durationMs = Math.round(this.clock.monotonicMs() - startedAt);
      this.logger.log({ handler, outcome, durationMs }, 'handler selesai');
    };

    return next.handle().pipe(
      tap({
        next: () => done('success'),
        error: () => done('error'),
      }),
    );
  }
}
```

`tap` hanya mengamati; hasil dan error tetap diteruskan apa adanya. Durasi dibaca dari [monotonic clock](../../../05-lampiran/glosarium.md#monotonic-clock) yang di-inject, bukan `Date`, karena jam kalender bisa melompat saat disinkronkan. Karena pipe berjalan di dalam `next.handle()`, body yang gagal validasi tercatat sebagai `outcome: "error"`, dan durasinya mencakup waktu pipe.

### Langkah 9 · Problem Details dengan request ID

Filter dari modul 21 dipadatkan dan ditambah `requestId`, agar pengguna bisa menyalinnya dari pesan error.

```typescript
// File: antrerapi-pipeline/src/errors/problem-details.filter.ts
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  // ...
  catch(exception: unknown, host: ArgumentsHost): void {
    // ...
    if (!Object.hasOwn(request, 'log')) {
      // Penolakan atau kegagalan sebelum middleware Pino tidak punya log penutup,
      // jadi tetap dicatat agar error 5xx prapipeline tidak kehilangan stack trace.
      const path = request.url.split('?')[0]?.slice(0, 200);
      if (status >= 500) {
        this.logger.error(
          { requestId: request.id, method: request.method, path, status, err: exception },
          'kegagalan sebelum pipeline',
        );
      } else {
        this.logger.warn(
          { requestId: request.id, method: request.method, path, status },
          'request ditolak sebelum pipeline',
        );
      }
    } else if (status >= 500) {
      // pino-http menaruh res.err di log penutup request, lengkap dengan stack.
      response.err = exception;
    }
    // ...
  }
}
```

Untuk request yang sudah melewati middleware Pino, filter tidak menulis log 5xx sendiri: ia menaruh exception di `res.err`, dan `pino-http` memasukkannya ke baris penutup beserta stack. Hasilnya satu baris per kegagalan, bukan dua. Library ini juga menyediakan `LoggerErrorInterceptor` untuk tujuan serupa, tetapi seperti tabel di atas, interceptor tidak melihat exception dari guard dan middleware, sedangkan filter global melihatnya.

Cabang pertama menangani request yang gagal atau ditolak sebelum sampai ke middleware Pino: JSON rusak (`400`), body kebesaran (`413`), encoding yang tidak didukung (`415`), path dengan percent-encoding rusak seperti `/%ZZ` (`400`), atau error 5xx pada middleware `app.use()` di depan Pino. Karena tidak ada baris `request completed` untuknya, method dan path ikut dicatat di sini—5xx dicatat sebagai `error` lengkap dengan `err` agar stack trace tidak hilang, sedangkan penolakan 4xx dicatat sebagai `warn`.

Hasil yang diharapkan: test JSON rusak dan body kebesaran lulus, dan `test/server-error.e2e.spec.ts` menunjukkan satu baris `request errored` beserta penyebabnya.

### Langkah 10 · CORS dan perakitan aplikasi

```typescript
// File: antrerapi-pipeline/src/http/cors.ts
export function buildCorsOptions(origins: string[]): CorsOptions {
  return {
    origin: origins,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-Tenant', 'X-Request-Id'],
    // Tanpa ini JavaScript di browser tidak bisa membaca header X-Request-Id.
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  };
}
```

`exposedHeaders` sering terlupa: tanpa itu, `response.headers.get('x-request-id')` di browser mengembalikan `null` untuk panggilan lintas origin, walaupun header terlihat di tab Network. `maxAge` membolehkan browser menyimpan jawaban preflight selama 600 detik. Daftar origin berasal dari `CORS_ORIGINS`, dan `parseAllowedOrigins` menggagalkan startup bila isinya mengandung `*` (termasuk `https://*.antrerapi.test`), berisi path, atau berakhiran garis miring, karena perbandingan origin dilakukan persis.

CORS saja tidak menahan `POST` form dari website asing. Bila tenant dikenali dari subdomain, form semacam itu bahkan tidak butuh header khusus. Karena itu request tulis ke `BookingsController` wajib berjenis JSON, selain itu dijawab `415`:

```typescript
// File: antrerapi-pipeline/src/http/require-json.middleware.ts
// Mewajibkan JSON membuat request tulis lintas origin selalu melewati preflight.
export function requireJsonContentType(
  req: IncomingMessage,
  _res: ServerResponse,
  next: () => void,
): void {
  const mediaType = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
  if (WRITE_METHODS.includes(req.method ?? '') && mediaType !== 'application/json') {
    throw new UnsupportedMediaTypeException('Content-Type harus application/json.');
  }
  next();
}
```

`Content-Type: application/json` selalu memicu preflight, sehingga daftar origin kembali berlaku. Akibatnya, `POST` tanpa body seperti `deposit-quote` juga harus mengirim header itu. Pemeriksaan ini bukan pengganti perlindungan CSRF yang lengkap saat autentikasi memakai cookie.

Semua pemasangan di level aplikasi ada di satu function yang dipakai `main.ts` dan test:

```typescript
// File: antrerapi-pipeline/src/http/configure-app.ts
export function configureApp(app: INestApplication): void {
  app.useLogger(app.get(Logger));
  // Urutan penting: request ID dipasang sebelum CORS agar preflight juga memilikinya.
  app.use(assignRequestId);
  app.enableCors(buildCorsOptions(parseAllowedOrigins(process.env['CORS_ORIGINS'])));
}
```

```typescript
// File: antrerapi-pipeline/src/main.ts
async function bootstrap(): Promise<void> {
  // bufferLogs menahan log startup sampai logger Pino terpasang.
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(Number(process.env['PORT'] ?? 3000), '0.0.0.0');
}
```

`bufferLogs: true` menahan log startup sampai `useLogger` memasang Pino, sehingga tidak ada baris bergaya teks yang lolos di awal.

### Menjalankan dan menguji

Masih di `kode/antrerapi-pipeline`:

```powershell
pnpm build
pnpm start:pretty
```

Dari terminal lain:

```powershell
curl.exe -i http://localhost:3000/bookings -H "X-Tenant: salon-melati" -H "X-Request-Id: coba-000001"
```

Response membawa `X-Request-Id: coba-000001`, dan terminal server menampilkan baris `handler selesai` serta `request completed` dengan ID yang sama. Dengan `pnpm start`, bentuknya JSON. Contoh yang dipendekkan:

```text
{"level":30,"requestId":"coba-000001","tenant":"salon-melati","context":"HandlerLogInterceptor","handler":"BookingsController.list","outcome":"success","msg":"handler selesai"}
{"level":30,"requestId":"coba-000001","tenant":"salon-melati","res":{"statusCode":200},"msg":"request completed"}
```

Test yang paling penting membuktikan konteks tidak tertukar. Ada dua, karena ada dua store. Yang pertama memeriksa field log, yang berasal dari store milik `nestjs-pino`: dua puluh request dikirim bersamaan, berselang-seling antar-tenant.

```typescript
// File: antrerapi-pipeline/test/pipeline.e2e.spec.ts
    it('tidak mencampur konteks antar-request yang berjalan bersamaan', async () => {
      const ids = Array.from({ length: 20 }, (_, i) => `parallel-${String(i).padStart(4, '0')}`);
      const tenantOf = (i: number) => (i % 2 === 0 ? 'salon-melati' : 'studio-senja');

      await Promise.all(
        ids.map((id, i) =>
          http()
            .post('/bookings')
            .set('X-Tenant', tenantOf(i))
            .set('X-Request-Id', id)
            .send(booking)
            .expect(201),
        ),
      );

      const created = ctx.logs().filter((line) => line.msg === 'booking dibuat');
      expect(created).toHaveLength(20);
      for (const line of created) {
        const index = ids.indexOf(String(line['requestId']));
        expect(line['tenant']).toBe(tenantOf(index));
      }
      expect(new Set(created.map((line) => line['requestId'])).size).toBe(20);
    });
```

Yang kedua memeriksa `requestStorage` milik kita. Pengirim notifikasi diganti dengan perekam yang menunda satu giliran, lalu setiap header keluar dicocokkan dengan request asalnya:

```typescript
// File: antrerapi-pipeline/test/request-context.e2e.spec.ts
  it('memberi setiap panggilan keluar ID dan tenant milik request-nya sendiri', async () => {
    // ...
      expect(sent.size).toBe(20);
      responses.forEach((res, i) => {
        expect(sent.get(`/notifications/bookings/${res.body.id}`)).toEqual({
          'X-Request-Id': ids[i],
          'X-Tenant': tenantOf(i),
        });
      });
    // ...
  });
```

Hapus `requestStorage.run` di middleware, maka test ini gagal sementara test log tetap lulus.

Test CORS memeriksa preflight sekaligus mengungkap sesuatu yang berguna:

```typescript
// File: antrerapi-pipeline/test/cors.e2e.spec.ts
  it('menjawab preflight 204 tanpa tenant, guard, maupun log request', async () => {
    ctx.clear();
    const res = await http()
      .options('/bookings')
      .set('Origin', ALLOWED)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-tenant')
      .expect(204);

    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-headers']).toBe(
      'Content-Type,X-Tenant,X-Request-Id',
    );
    expect(res.headers['access-control-max-age']).toBe('600');
    expect(res.headers['x-request-id']).toBeDefined();
    expect(ctx.rawLines).toHaveLength(0);
  });
```

Karena CORS dipasang lewat `enableCors` sebelum `init`, preflight dijawab sebelum middleware module. Ia tidak butuh tenant, tidak menyentuh guard, dan tidak menghasilkan baris log request. Bila Anda perlu menghitung preflight, lakukan di load balancer atau middleware `app.use()`.

> [!WARNING]
> **Jebakan:** `nestjs-pino` 5.3.2 membuat satu instance `pino-http` per proses. Aplikasi NestJS kedua dalam file test yang sama tetap menulis ke tujuan milik aplikasi pertama, sehingga array penangkap log milik aplikasi kedua kosong. Pisahkan test yang butuh konfigurasi logger berbeda ke file lain. `test/nestjs-pino-behavior.e2e.spec.ts` mengunci perilaku ini agar Anda tahu bila versi baru mengubahnya.

## Konvensi & best practice production

**Pilih komponen menurut informasi yang dibutuhkan.** Perlu request mentah dan harus mencakup route yang tidak ada? Middleware. Keputusan boleh atau tidak yang bergantung pada metadata route? Guard. Membungkus handler? Interceptor. Mengubah atau memeriksa satu argumen? Pipe. Aturan bisnis seperti benturan jadwal tetap di service, bukan di salah satu komponen ini.

**Daftarkan komponen global lewat `APP_*`.** Test yang mengimpor `AppModule` otomatis mendapatkannya. Yang terpaksa dipasang di level aplikasi (`use`, `enableCors`, `useLogger`) kumpulkan di satu function seperti `configureApp`, agar test tidak menguji pipeline yang berbeda dari production.

**Tulis object lebih dulu, lalu pesan.** `logger.log({ bookingId }, 'booking dibuat')`. Pesan dibuat tetap, nilai yang berubah menjadi field. Pesan yang berisi ID tidak bisa dikelompokkan.

**Pakai nama field yang sama di seluruh tim:** `requestId`, `tenant`, `bookingId`. `tenant` boleh menjadi field log, tetapi di modul 44 Anda akan melihat mengapa ia tidak boleh menjadi label metrik.

> [!IMPORTANT]
> **Di production:** tulis log JSON ke stdout dan biarkan platform (Docker, Kubernetes, Cloud Run) mengumpulkannya. Jangan menulis file log di dalam container, dan jangan menjalankan `pino-pretty` di production. `pino-pretty` dipakai lewat pipe shell saat development saja.

**Perhatikan flush saat shutdown.** `destination(1)` di contoh menulis secara sinkron. Bila Anda beralih ke destination asinkron atau transport (pemroses log Pino di worker thread terpisah) demi throughput, baris terakhir bisa hilang saat proses mati. README `nestjs-pino` menyarankan `app.enableShutdownHooks(undefined, { useProcessExit: true })` untuk kasus itu, dengan catatan exit code ikut berubah.

**Anggap log sebagai tempat data bocor.** Jangan mencatat body request, nama pelanggan, atau nomor telepon. Log redaction berbasis daftar path hanya menyensor yang Anda sebutkan; field baru yang sensitif tidak otomatis tertutup. Karena itu serializer `req` memakai daftar header yang diizinkan: header baru dari proxy atau platform tidak masuk log sebelum Anda menambahkannya dengan sengaja. Header response masih dicatat utuh selain `set-cookie`, dan stack error bisa memuat nilai input, jadi tinjau keduanya.

**Perlakukan request ID sebagai alat penelusuran, bukan identitas.** Client bisa mengirim ID yang sama berulang kali. Jangan memakainya sebagai idempotency key (modul 25) atau bukti apa pun. Untuk menelusuri lintas service dengan span dan durasi, modul 44 menambahkan distributed tracing dengan OpenTelemetry.

**Perlakukan CORS sebagai bagian dari konfigurasi per environment.** Origin staging dan production berbeda. AntreRapi memberi subdomain per tenant, sehingga daftar statis tidak akan cukup saat tenant bertambah. Saat itu, opsi `origin` berbentuk function atau daftar dari database diperlukan; cocokkan seluruh origin secara persis, dan jangan memakai regex yang longgar. Jangan menggabungkan `origin: true` dengan `credentials: true`, karena setiap website akan bisa mengirim request atas nama pengguna yang sedang login.

## Kesalahan umum (anti-pattern)

### 1. Menyimpan request ID di property singleton

```typescript
// File: antrerapi-pipeline/src/context/current-request.ts (salah)
@Injectable()
export class CurrentRequest {
  requestId = '';
}
```

Akibatnya: provider ini hanya punya satu instance. Request A mengisi nilainya, lalu berhenti di `await`; request B menimpanya; saat A lanjut, log-nya memakai ID milik B. Test satu request selalu lulus, dan kekacauannya baru muncul saat trafik ramai. Memakai provider request-scoped memang memisahkan nilai, tetapi memaksa seluruh rantai provider di atasnya dibuat ulang per request.

```typescript
// File: antrerapi-pipeline/src/context/request-context.ts
export const requestStorage = new AsyncLocalStorage<RequestStore>();

export function currentRequestId(): string | undefined {
  return requestStorage.getStore()?.requestId;
}
```

### 2. Menaruh pesan sebelum object

```typescript
// File: antrerapi-pipeline/src/bookings/booking.service.ts (salah)
this.logger.log('booking dibuat', { bookingId: booking.id });
```

Akibatnya: dengan logger `nestjs-pino`, argumen setelah pesan diperlakukan sebagai nilai interpolasi. Pesannya tidak punya placeholder, jadi `bookingId` hilang tanpa peringatan. Kebiasaan ini lazim terbawa dari logger bawaan.

```typescript
// File: antrerapi-pipeline/src/bookings/booking.service.ts
export class BookingService {
  // ...
    this.logger.log({ bookingId: booking.id }, 'booking dibuat');
  // ...
}
```

### 3. Mencatat penolakan akses di interceptor

```typescript
// File: antrerapi-pipeline/src/http/denied-log.interceptor.ts (salah)
return next.handle().pipe(
  tap({
    error: (error) => {
      if (error instanceof ForbiddenException) this.logger.warn('akses ditolak');
    },
  }),
);
```

Akibatnya: guard berjalan sebelum interceptor, jadi penolakan dari `FeatureGuard` tidak pernah sampai ke sini. Dashboard penolakan akses selalu nol dan terlihat sehat.

Andalkan baris penutup `pino-http`, yang mencakup semua response yang sudah melewati middleware Pino, termasuk penolakan guard. Dua pengecualiannya: preflight tidak dicatat sama sekali, dan penolakan sebelum middleware Pino (body parser, atau path dengan encoding rusak) hanya muncul sebagai baris `warn` dari exception filter.

```typescript
// File: antrerapi-pipeline/src/logging/logger-options.ts
export function buildPinoOptions(level: string): Options {
  return {
    // ...
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= 500) {
        return 'error';
      }
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
  };
}
```

### 4. Membuka CORS selebar mungkin dan menganggapnya pelindung

```typescript
// File: antrerapi-pipeline/src/main.ts (salah)
app.enableCors();
```

Akibatnya: tanpa opsi `origin`, response menyertakan `Access-Control-Allow-Origin: *`, sehingga website mana pun bisa memanggil API dari browser pengunjung dan membaca hasilnya. Kekeliruan kebalikannya sama bahayanya: mengira daftar origin yang ketat sudah mengamankan API. Test `tidak memberi izin ke origin asing` menunjukkan server tetap menjalankan handler dan menjawab `201` untuk request ber-origin asing; hanya header izinnya yang tidak ada. Browser memang menahan `POST` JSON seperti itu di tahap preflight, tetapi tidak menahan `POST` form, dan `curl` atau server lain tidak melakukan preflight sama sekali.

```typescript
// File: antrerapi-pipeline/src/http/configure-app.ts
export function configureApp(app: INestApplication): void {
  // ...
  app.enableCors(buildCorsOptions(parseAllowedOrigins(process.env['CORS_ORIGINS'])));
}
```

Batasi origin, tolak body selain JSON pada request tulis, lalu lindungi data dengan autentikasi dan otorisasi.

### 5. Membuat ID hanya di middleware module

```typescript
// File: antrerapi-pipeline/src/app.module.ts (salah)
consumer.apply(assignRequestId, RequestContextMiddleware).forRoutes('/{*splat}');
```

Akibatnya: preflight sudah dijawab CORS sebelum middleware ini, dan JSON rusak sudah ditolak body parser. Kedua response keluar tanpa `X-Request-Id`, padahal request gagal adalah yang paling perlu ditelusuri.

```typescript
// File: antrerapi-pipeline/src/http/configure-app.ts
export function configureApp(app: INestApplication): void {
  // ...
  app.use(assignRequestId);
  // ...
}
```

## Di dunia nyata

Di produk SaaS multi-tenant, request ID biasanya menjadi bahasa bersama antara tim support dan engineer. Halaman error di frontend menampilkan kode pendek atau ID tersebut, support menyalinnya ke tiket, dan engineer memfilternya di sistem log. Tanpa ID, percakapannya berubah menjadi tebak-tebakan jam kejadian.

ID juga lazim dibuat paling depan, oleh load balancer atau API gateway, lalu diteruskan ke belakang. Karena itu aplikasi sebaiknya menerima ID yang masuk, dengan validasi bentuk, ketimbang selalu menimpanya. Bila gateway Anda memakai format lain, sesuaikan pola yang diterima daripada membuang ID-nya.

Tenant sebagai field log membuat pertanyaan operasional cepat terjawab: apakah gangguan menimpa semua tenant atau hanya satu, dan tenant mana yang tiba-tiba mengirim trafik berlipat saat promosi. Namun log juga berbiaya. Volume yang dikirim ke layanan log umumnya ditagih, sehingga tim sering menurunkan level health check atau mematikan log otomatisnya lewat opsi `autoLogging` milik `pino-http`.

Pada sistem yang berkembang, pipeline menjadi tempat favorit untuk menumpuk logika. Gejalanya: guard yang memanggil tiga service, interceptor yang diam-diam mengubah bentuk data, middleware yang menulis ke database. Perilaku yang tidak terlihat di controller sulit dilacak. Jaga komponen tetap tipis, dan beri test yang menyatakan urutan bila satu komponen bergantung pada hasil komponen lain.

## Latihan

Kerjakan di project Anda sendiri sebelum membuka `solusi/`.

1. **[Dasar]** Perluas `@CurrentTenant()` agar menerima argumen, misalnya `@CurrentTenant('timeZone')`, dan mengembalikan satu property.
   - *Kriteria selesai:* test membuktikan kedua bentuk bekerja, dan sebuah pipe pencatat melihat `metadata.type` bernilai `custom`. Rujukan: [`solusi/latihan-1`](solusi/latihan-1/README.md).
2. **[Menengah]** Buat interceptor yang memasang header `Server-Timing: app;dur=<ms>` dengan jam yang di-inject.
   - *Kriteria selesai:* header ada pada response sukses dan `404` dari handler, tidak ada pada `403` dari guard, dan test tidak memakai `setTimeout`. Rujukan: [`solusi/latihan-2`](solusi/latihan-2/README.md).
3. **[Menengah]** Buat guard mode pemeliharaan global dengan decorator `@AllowDuringMaintenance()`.
   - *Kriteria selesai:* route biasa menjawab `503` dengan `Retry-After`, controller yang diberi izin tetap jalan, dan satu route di dalamnya bisa membatalkan izin itu. Rujukan: [`solusi/latihan-3`](solusi/latihan-3/README.md).
4. **[Tantangan]** Teruskan correlation ID dari request HTTP ke consumer antrean di memori yang dimulai saat bootstrap, lalu ke header panggilan keluar (pengirimnya boleh function tiruan).
   - *Kriteria selesai:* test menunjukkan konteks di consumer bernilai `undefined` sebelum dipulihkan, dan dua pekerjaan dari dua request menghasilkan header `X-Request-Id` masing-masing. Rujukan: [`solusi/latihan-4`](solusi/latihan-4/README.md).

## Ringkasan

- Urutannya: middleware, guard, interceptor, pipe, handler, lalu interceptor dalam urutan terbalik. Exception filter dicari dari route ke global.
- Middleware module global berjalan sebelum middleware module root; `app.use()` sebelum `init` berjalan paling awal.
- Exception dari guard dan middleware tidak terlihat oleh interceptor. Exception dari pipe terlihat, karena pipe berjalan di dalam `next.handle()`.
- Urutan global, controller, route, parameter dijamin untuk tiap argumen. Antar-argumen, pipe berjalan bersamaan dan urutannya tidak boleh diandalkan.
- Parameter decorator mengambil nilai; metadata decorator menandai route untuk dibaca guard lewat `Reflector`.
- `nestjs-pino` memberi log JSON dengan konteks request. Tulis object sebelum pesan, sensor header rahasia, dan jangan mencatat data pribadi.
- `AsyncLocalStorage` membawa request ID melewati `await`, tetapi tidak melewati antrean yang consumer-nya lahir di luar konteks.
- CORS mengatur apa yang boleh dibaca browser, bukan siapa yang boleh memakai API. `POST` form tidak di-preflight, jadi request tulis diwajibkan berjenis JSON.

## Referensi resmi

- [NestJS · Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle)
- [NestJS · Middleware](https://docs.nestjs.com/middleware)
- [NestJS · Guards](https://docs.nestjs.com/guards)
- [NestJS · Interceptors](https://docs.nestjs.com/interceptors)
- [NestJS · Pipes](https://docs.nestjs.com/pipes)
- [NestJS · Exception filter](https://docs.nestjs.com/exception-filters)
- [NestJS · Custom route decorators](https://docs.nestjs.com/custom-decorators)
- [NestJS · Execution context dan Reflector](https://docs.nestjs.com/fundamentals/execution-context)
- [NestJS · Async Local Storage](https://docs.nestjs.com/recipes/async-local-storage)
- [NestJS · CORS](https://docs.nestjs.com/security/cors)
- [Node.js · Asynchronous context tracking](https://nodejs.org/api/async_context.html)
- [nestjs-pino · README](https://github.com/iamolegga/nestjs-pino#readme)
- [pino-http · README](https://github.com/pinojs/pino-http#readme)
- [Pino · Redaction](https://github.com/pinojs/pino/blob/main/docs/redaction.md)
- [Express · Middleware cors](https://github.com/expressjs/cors#readme)
- [Pino · Transports](https://github.com/pinojs/pino/blob/main/docs/transports.md)
- [MDN · Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)

## Checkpoint capstone

Terapkan modul ini ke [capstone SaaS Booking](../../capstone-saas-booking/README.md). Di [peta checkpoint per modul](../../capstone-saas-booking/README.md#96-peta-checkpoint-per-modul), modul 22 menambahkan middleware tenant resolution, correlation ID, dan Pino, sebagai bagian dari milestone M1.

- [ ] Middleware tenant resolution membaca tenant dari subdomain atau `X-Tenant`, menolak tenant asing, dan menolak dua sumber yang bertentangan. `/health` tidak memerlukannya.
- [ ] `@CurrentTenant()` menjadi satu-satunya cara controller memperoleh tenant (persiapan BR-35).
- [ ] Setiap request punya `X-Request-Id`, termasuk yang ditolak karena JSON rusak, dan ID itu muncul di log Pino. Ini memenuhi acceptance criteria M1 untuk modul 22.
- [ ] Header `authorization`, `cookie`, dan `x-api-key` tersensor, header lain dicatat hanya bila diizinkan; ada test yang membuktikannya.
- [ ] Request tulis dengan `Content-Type` selain `application/json` dijawab `415`.
- [ ] CORS memakai daftar origin dari konfigurasi yang divalidasi seperti di modul 19, dan `X-Request-Id` diekspos.
- [ ] Ada test e2e yang mengirim request paralel lintas tenant dan memastikan log serta isi `AsyncLocalStorage` tidak tertukar.

---

← [21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md) →
