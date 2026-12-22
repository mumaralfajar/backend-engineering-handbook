# Modul 53 — Serverless NestJS

> **Track:** NestJS (TypeScript) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 52 · Monorepo & shared library](../52-monorepo-dan-shared-library/README.md)

Pada aplikasi **AntreRapi (PT Antre Rapi Nusantara)**, tidak semua komponen memiliki pola trafik yang sama. API utama menerima trafik stabil dari dashboard admin dan widget booking sepanjang jam operasional, worker BullMQ memproses antrean pengingat WhatsApp secara kontinu, dan koneksi Socket.IO harus bertahan terbuka selama berjam-jam. Sebaliknya, endpoint penerima [webhook](../../../05-lampiran/glosarium.md#webhook) dari Midtrans, Xendit, atau WhatsApp Cloud API bersifat sporadis: sangat sibuk saat jam makan siang atau promo akhir pekan, lalu sunyi pada pukul 03:00 WIB. Menjaga banyak [container](../../../05-lampiran/glosarium.md#container) khusus hanya untuk menunggu webhook masuk membuang biaya komputasi, tetapi memindahkan NestJS secara naif ke platform [serverless](../../../05-lampiran/glosarium.md#serverless) justru melahirkan masalah baru: [cold start](../../../05-lampiran/glosarium.md#cold-start) tinggi, memory leak, dan kehabisan koneksi PostgreSQL saat instance meledak secara paralel.

Di modul ini Anda akan merancang batas arsitektur antara workload yang layak di-deploy ke Cloud Run functions atau AWS Lambda dan workload yang tetap membutuhkan Cloud Run worker pool maupun Cloud Run service dengan `min-instances >= 1`. Kita juga akan membedah mekanisme cached bootstrap promise agar container [IoC](../../../05-lampiran/glosarium.md#ioc) NestJS hanya diinisialisasi sekali per instance, menghitung anggaran koneksi database secara eksplisit sebelum scaling, serta membedakan fungsi konektivitas aman Cloud SQL Auth Proxy dari connection pooler sejati.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menganalisis komponen waktu [cold start](../../../05-lampiran/glosarium.md#cold-start) pada aplikasi NestJS di lingkungan Cloud Run functions dan AWS Lambda, termasuk perbedaan antara cold invocation dan warm invocation.
2. Menerapkan pola cached bootstrap promise di scope modul (dan singleton provider) untuk mencegah inisialisasi ulang container [IoC](../../../05-lampiran/glosarium.md#ioc) serta menangani race condition ketika banyak request tiba bersamaan.
3. Membedakan pendekatan `NestFactory.create()`, `NestFactory.createApplicationContext()`, dan [lazy loading](../../../05-lampiran/glosarium.md#lazy-loading) modul guna memangkas jejak startup agar tetap di bawah anggaran 5.000 ms pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md).
4. Menghitung anggaran koneksi PostgreSQL dengan rumus `maxInstances * poolPerInstance <= dbMaxConnections` dan menjelaskan mengapa Cloud SQL Auth Proxy harus tetap dipasangkan dengan [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling) (PgBouncer, Managed Connection Pooling, atau Amazon RDS Proxy).
5. Mengklasifikasikan workload backend (`webhook-receiver`, `bullmq-worker`, `nats-consumer`, `socketio-realtime`) ke target runtime Cloud Run yang tepat beserta konsekuensi biaya, konektivitas, dan keandalannya.
6. Menguji guard bootstrap tunggal, batas cold start, penempatan workload, dan proteksi pool database secara deterministik menggunakan Vitest, Supertest, dan `node:test`.

## Konsep

### Masalah yang diselesaikan

Menjalankan NestJS di server atau container yang hidup terus terasa nyaman selama seluruh beban kerja cocok dengan model proses jangka panjang. Pada kondisi nyata di SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)**, beban kerja terbagi menjadi tiga karakter:

1. **Trafik meledak singkat dan [stateless](../../../05-lampiran/glosarium.md#stateless):** Notifikasi pembayaran DP dari gateway berdatangan dalam hitungan detik saat promo ramai, lalu turun mendekati nol di luar jam itu.
2. **Consumer pull-based jangka panjang:** Worker BullMQ (pengingat BR-31–BR-33) dan consumer [message broker](../../../05-lampiran/glosarium.md#message-broker) NATS (`notification-service`, `billing-service`) aktif menarik pesan dari Redis atau NATS tanpa menunggu request HTTP.
3. **Koneksi persisten dua arah:** Dashboard admin memakai Socket.IO atau SSE yang menahan socket terbuka lama.

Menaruh seluruh beban tersebut dalam satu deployment serverless scale-to-zero memicu empat kegagalan klasik:

- **Cold start storm:** Bootstrap NestJS yang berat membuat respons webhook melewati timeout gateway sehingga memicu pengiriman ulang duplikat.
- **Exhaustion koneksi database:** Seratus instance paralel dengan pool default 10 koneksi langsung membuka 1.000 koneksi ke PostgreSQL dan memicu `FATAL: sorry, too many clients already`.
- **Job dan pesan tertahan:** Scale-to-zero mematikan proses saat trafik HTTP kosong sehingga worker BullMQ dan consumer NATS ikut berhenti.
- **Reconnect massal real-time:** Saat instance di-scale down, koneksi Socket.IO terputus dan membebani server saat dashboard seluruh tenant tersambung ulang.

> [!NOTE]
> Proyek lab di `kode/antrerapi-serverless` dan `solusi/` adalah **simulasi in-memory lokal** untuk menguji kontrak arsitektur (cached bootstrap, rekomendasi runtime, dan guard anggaran koneksi). Lab ini **tidak** terhubung ke Google Cloud Run, AWS Lambda, PostgreSQL, PgBouncer, Redis, maupun NATS sungguhan.

### Arsitektur serverless dan anatomi cold start

Pada platform [serverless](../../../05-lampiran/glosarium.md#serverless) berbasis fungsi maupun container—seperti Google Cloud Run functions dan AWS Lambda—siklus hidup sebuah instance umumnya terbagi menjadi tiga fase utama: **init (cold start)**, **invoke (warm execution)**, dan **shutdown**.

Saat request pertama tiba dan belum ada instance menganggur yang tersedia, platform mengalokasikan execution environment baru. Waktu total sebelum baris pertama business logic Anda dieksekusi terdiri atas beberapa lapisan berurutan:

1. **Provisioning runtime & container:** Platform menjadwalkan microVM atau sandbox, menyiapkan sistem file, dan memulai proses Node.js.
2. **Module resolution & parsing:** Node.js memuat file JavaScript dari bundle `dist/` dan seluruh dependency di `node_modules/`. Semakin besar pohon dependency yang di-import di level atas (top-level import), semakin lama fase ini berlangsung.
3. **Bootstrap [IoC](../../../05-lampiran/glosarium.md#ioc) NestJS:** `NestFactory` memindai metadata decorator (`reflect-metadata`), membangun graph [dependency injection](../../../05-lampiran/glosarium.md#dependency-injection), menginisialisasi modul serta middleware, lalu menjalankan hook lifecycle seperti `onModuleInit()` dan `onApplicationBootstrap()`.
4. **Warm-up koneksi eksternal:** Pembentukan koneksi TLS awal ke PostgreSQL pooler, Redis, atau pengambilan secret dari Secret Manager.

Seluruh fase 1 sampai 4 inilah yang disebut [cold start](../../../05-lampiran/glosarium.md#cold-start). Setelah fase init selesai, execution environment berada dalam kondisi **warm**. Pada invocation berikutnya yang jatuh ke instance yang sama, platform langsung melompat ke penanganan request (fase invoke). Di antara invocation, platform dapat membekukan (freeze) alokasi CPU container—terutama di AWS Lambda dan Cloud Run dengan alokasi CPU berbasis request—lalu mencairkannya kembali saat request baru datang.

```mermaid
flowchart LR
    WH["Webhook Midtrans / Xendit"] --> GW["Cloud Run Functions / Lambda"]
    GW --> CHK{"Instance warm dan cache siap?"}
    CHK -->|Tidak: Cold start| INIT["Init runtime + Minimal Nest context"]
    INIT --> CACHE["Simpan Promise di scope modul"]
    CACHE --> HND["Handle request webhook"]
    CHK -->|Ya: Warm invocation| HND
    HND --> OUT["Acknowledge cepat + Pooler / Queue"]
```

Ada dua konsekuensi penting dari pembekuan CPU tersebut. Pertama, proses background seperti `setInterval()` atau promise fire-and-forget setelah response dikirim tidak dijamin selesai. Kedua, pada Cloud Run dengan `concurrency > 1`, satu instance Node.js melayani beberapa request serentak di satu [event loop](../../../05-lampiran/glosarium.md#event-loop)—sehingga shared mutable state saat inisialisasi wajib dilindungi dari race condition.

### Cached bootstrap promise dan mitigasi race condition

Mengapa Anda tidak boleh memanggil `NestFactory.create(AppModule)` di dalam body handler HTTP? Karena setiap invocation akan membangun ulang container DI, mendaftarkan ulang route Express/Fastify, membuka ulang koneksi resource, dan memicu [memory leak](../../../05-lampiran/glosarium.md#memory-leak) apabila `app.close()` lupa dipanggil. Jika Anda memanggil `app.close()` di setiap request, aplikasi tetap selamat dari leak tetapi membayar ongkos cold start penuh pada **setiap** request.

Jalan keluarnya adalah menyimpan hasil bootstrap di luar handler, sehingga instance warm langsung memakainya ulang. Namun di sini banyak tim melakukan kesalahan halus: mereka menyimpan *nilai aplikasi yang sudah selesai di-await* (`let cachedApp: INestApplication | null = null`), bukan menyimpan `Promise`-nya (`let initPromise: Promise<...> | null = null`).

Mari kita bandingkan perilaku kedua pendekatan ketika 10 webhook tiba bersamaan saat instance baru menyala:

- Jika Anda menyimpan **instance hasil `await`**, request #1 melihat `cachedApp === null`, mulai menjalankan `await NestFactory.create(...)`, lalu melepas [event loop](../../../05-lampiran/glosarium.md#event-loop). Sebelum promise tersebut resolve, request #2 sampai #10 masuk, melihat `cachedApp` **masih** `null`, lalu ikut memanggil `NestFactory.create(...)`. Hasilnya: bootstrap berjalan 10 kali secara paralel (thundering herd), waktu cold start meledak, dan 9 instance bocor di memori.
- Jika Anda menyimpan **`Promise` secara sinkron** sebelum `await` pertama, request #1 segera mengisi `initPromise` dengan referensi promise yang sedang berjalan. Ketika request #2 sampai #10 masuk satu milidetik kemudian, `initPromise` sudah bernilai truthy. Seluruh request tersebut menunggu (`await`) promise yang sama. Container DI hanya dibangun **tepat satu kali**, dan `bootCount` tetap `1`.

Di proyek referensi modul ini, pola tersebut dimodelkan dalam `ServerlessBootstrapService`:

```typescript
// File: src/serverless-bootstrap.service.ts
import { BadRequestException, Injectable } from '@nestjs/common';

export type WorkloadKind = 'webhook-receiver' | 'bullmq-worker' | 'nats-consumer' | 'socketio-realtime';

@Injectable()
export class ServerlessBootstrapService {
  private initPromise: Promise<{ bootCount: number }> | null = null;
  private bootCounter = 0;

  async getOrInitHandler(): Promise<{ bootCount: number; coldStart: boolean }> {
    if (!this.initPromise) {
      this.initPromise = Promise.resolve().then(() => {
        this.bootCounter++;
        return { bootCount: this.bootCounter };
      });
      const res = await this.initPromise;
      return { bootCount: res.bootCount, coldStart: true };
    }
    const res = await this.initPromise;
    return { bootCount: res.bootCount, coldStart: false };
  }
```

Perhatikan satu detail penting di baris `if (!this.initPromise)`: penetapan `this.initPromise = ...` berlangsung **secara sinkron** sebelum kata kunci `await` pertama. Di JavaScript single-threaded [event loop](../../../05-lampiran/glosarium.md#event-loop), tidak ada kode lain yang bisa menyela antara pengecekan `if (!this.initPromise)` dan penugasan `this.initPromise = ...`. Begitu `await` dijalankan, kontrol berpindah ke antrean microtask, tetapi variabel `this.initPromise` sudah terisi.

Ada satu edge case produksi penting pada pola cache promise: **kegagalan bootstrap (reject)**. Bila jaringan sementara terputus saat mengambil secret atau memverifikasi database, promise yang *rejected* akan tersimpan selamanya bila tidak di-reset—mengubah instance menjadi *poisoned instance*. Di production, tambahkan `.catch((err) => { initPromise = null; throw err; })` agar invocation berikutnya dapat mencoba ulang.

Di Cloud Run functions atau AWS Lambda nyata, `cachedHandlerPromise` diletakkan di **scope modul** di luar fungsi entrypoint HTTP agar `NestFactory.create(...)` sendiri ikut di-cache. Di lab lokal `antrerapi-serverless`, `AppModule` sudah dibuat oleh `Test.createTestingModule` atau `main.ts`, lalu `ServerlessBootstrapService` bertindak sebagai singleton provider yang memodelkan semantik cache promise tersebut.

### Memangkas bundle, standalone context, dan lazy loading

Caching bootstrap promise hanya mempercepat **warm invocation**, bukan **cold start pertama**. Tiga tuas utama untuk menjaga startup serverless di bawah 5.000 ms (idealnya di bawah 1.500 ms):

1. **Dedicated root module:** Buat modul ramping seperti `WebhookFunctionModule` yang hanya memuat validasi config, verifikasi HMAC signature, dan publisher event—tanpa GraphQL, Socket.IO, atau SDK AI dari `apps/api`.
2. **Pilih `NestFactory.createApplicationContext()` untuk non-HTTP:** Untuk trigger event (Pub/Sub, SQS, Cloud Storage) atau CLI, `createApplicationContext()` membangun container [IoC](../../../05-lampiran/glosarium.md#ioc) tanpa HTTP listener maupun overhead Express/Fastify. Gunakan `NestFactory.create()` hanya bila butuh pipeline HTTP NestJS penuh.
3. **Kurangi bundle dan batasi [lazy loading](../../../05-lampiran/glosarium.md#lazy-loading):** Keluarkan dependency berat dari `package.json` fungsi. `LazyModuleLoader` memangkas cold start awal tetapi memindahkan jeda inisialisasi ke request pertama yang menyentuh modul tersebut—kurang ideal untuk jalur kritis webhook pembayaran.

Tabel berikut merangkum trade-off ketiga strategi bootstrap di NestJS:

| Strategi | Overhead Startup | Fitur HTTP NestJS | Kapan Dipilih |
|---|---|---|---|
| `NestFactory.create(AppModule)` (monolith penuh) | Tinggi (memuat seluruh modul) | Lengkap | Container API persisten (`min-instances >= 1`), bukan function kecil |
| `NestFactory.create(WebhookModule)` (ramping) | Rendah–sedang | Lengkap | Penerima webhook HTTP di Cloud Run functions / Lambda Function URL |
| `NestFactory.createApplicationContext(Module)` | Paling rendah | Tidak ada (tanpa listener HTTP) | Event trigger non-HTTP (Pub/Sub, SQS, Storage event), batch script |

Di luar kode NestJS, versi Node.js, alokasi CPU startup (misalnya *startup CPU boost* di Cloud Run), dan ukuran dependency kriptografi juga memengaruhi angka aktual—selalu ukur di staging, bukan laptop lokal.

### Anggaran koneksi database dan peran connection pooler

Salah satu jebakan paling mahal saat memigrasikan service stateful ke serverless adalah lupa bahwa skala komputasi dan skala database tidak simetris. Platform serverless dapat menumbuhkan puluhan hingga ratusan instance dalam hitungan detik, sedangkan PostgreSQL menggunakan model **process-per-connection**: setiap koneksi client memunculkan satu proses backend OS baru dengan alokasi memori dan overhead penjadwalan CPU tersendiri.

Formula dasar anggaran koneksi yang wajib Anda hitung sebelum setiap deployment serverless adalah:

$$\text{worstCase} = \text{maxInstances} \times \text{poolPerInstance}$$

$$\text{worstCase} \le \text{dbMaxConnections} - \text{reservedConnections}$$

Sisakan `reservedConnections` untuk admin, migrasi, `apps/api`, `billing-service`, dan `worker`. Contoh: bila `max_connections = 100` dengan 60 koneksi dipakai layanan inti dan cadangan, sisa anggaran fungsi webhook hanya **40 koneksi** (`maxInstances = 20` bila `poolPerInstance = 2`). Membiarkan default Cloud Run `max-instances = 100` dengan pool ORM `10` memicu `1.000` koneksi dan menjatuhkan database seluruh tenant.

```mermaid
flowchart LR
    F1["Function Instance 1 (pool=1)"] --> PX["Cloud SQL Auth Proxy (IAM/TLS saja)"]
    F2["Function Instance 2 (pool=1)"] --> PX
    F3["Function Instance N (pool=1)"] --> PX
    PX --> PL["PgBouncer / Managed Connection Pooling"]
    PL --> DB[("PostgreSQL (max_connections terbatas)")]
```

Di sinilah terjadi kesalahpahaman paling umum di ekosistem Google Cloud:

> **Cloud SQL Auth Proxy bukanlah connection pooler.**

Menurut dokumentasi resmi Google Cloud, **Cloud SQL Auth Proxy** bertugas menyediakan konektivitas aman menggunakan enkripsi TLS otomatis dan autentikasi berbasis IAM tanpa perlu mengelola daftar IP yang diizinkan atau sertifikat SSL manual. Jika 200 instance Cloud Run masing-masing membuka 5 koneksi melalui Cloud SQL Auth Proxy, maka proxy tetap meneruskan 1.000 koneksi ke PostgreSQL. Anda **tetap** wajib memasangkan salah satu lapisan pooling sejati:

- **Google Cloud:** Managed Connection Pooling bawaan Cloud SQL PostgreSQL, atau PgBouncer.
- **AWS:** Amazon RDS Proxy dengan transaction-level multiplexing.
- **Aplikasi serverless:** Setel `poolPerInstance = 1`–`2` dan batasi `max-instances` secara eksplisit.

Keterkaitan dengan [Modul 50](../50-multi-tenancy-lanjutan/README.md): bila database memakai [Row-Level Security](../../../05-lampiran/glosarium.md#row-level-security) (`FORCE ROW LEVEL SECURITY`), **PgBouncer mode transaction pooling** tetap aman selama Anda memanggil `set_config('app.tenant_id', $1, true)` (`isLocal = true`) di dalam `BEGIN ... COMMIT`. Dokumentasi PgBouncer menegaskan `SET` level sesi tidak didukung pada mode transaction pooling karena koneksi dikembalikan ke pool setiap transaksi selesai, sehingga berisiko membocorkan konteks tenant.

Praktik terbaik untuk **webhook pembayaran** di AntreRapi adalah menghindari penulisan bisnis berat ke PostgreSQL dari fungsi webhook: verifikasi signature atas raw body, validasi payload minimal, terbitkan event ke queue/Pub/Sub dengan [idempotency](../../../05-lampiran/glosarium.md#idempotency) key, lalu balas `200 OK` dalam `< 2 detik`. Pemrosesan domain berat ditangani worker pool dengan [concurrency](../../../05-lampiran/glosarium.md#concurrency) terkendali.

### Matriks penempatan workload: serverless vs worker pool vs service persisten

Serverless bukan pengganti semua infrastruktur container. Kesalahan memilih model runtime mengakibatkan tagihan membengkak atau sistem diam-diam kehilangan keandalan. Pada arsitektur AntreRapi di GCP (lihat [Capstone SaaS Booking bagian 11.3](../../capstone-saas-booking/README.md)), kita membedakan tiga target runtime Cloud Run berdasarkan karakteristik beban kerja:

| Karakteristik Workload | Jenis di Kode | Runtime Cloud Run | Alasan Teknis & Trade-off |
|---|---|---|---|
| **Penerima webhook sporadis** | `webhook-receiver` | `cloud-run-functions` | Stateless, dipicu HTTP push, cepat selesai (< 2 detik), scale-to-zero hemat biaya saat sepi. Trade-off: menerima risiko cold start pada trafik pertama setelah idle. |
| **Worker antrean Redis (BullMQ)** | `bullmq-worker` | `cloud-run-worker-pool` | Pull-based terhadap Redis, tidak mengekspos port HTTP, wajib proses hidup terus agar delayed job (BR-31..BR-33, hold DP kedaluwarsa) tidak tertunda. |
| **Consumer event NATS** | `nats-consumer` | `cloud-run-worker-pool` | Pull/push subscription persisten ke [message broker](../../../05-lampiran/glosarium.md#message-broker) NATS. Tanpa proses hidup, event `booking.confirmed` atau `billing.invoice.paid` tertumpuk atau hilang (terutama pada core NATS at-most-once). |
| **Socket.IO / SSE real-time** | `socketio-realtime` | `cloud-run-service-min1` | Koneksi TCP/WebSocket panjang. Jika diizinkan scale-to-zero atau CPU dibekukan saat idle, socket putus dan dashboard admin kehilangan event real-time. Wajib `min-instances >= 1` dan CPU selalu dialokasikan (always-on CPU) saat memakai transport stateful. |

Pada [dokumentasi Cloud Run worker pools](https://cloud.google.com/run/docs/deploy-worker-pools), worker pool dirancang khusus untuk proses latar belakang non-request (default manual scaling 1 instance, opsi CPU autoscaling) tanpa keharusan listen di `$PORT`. Ini menghilangkan trik lama berupa server HTTP palsu pada Cloud Run service. Untuk `apps/api` utama, `min-instances = 0` memadai di staging, tetapi `min-instances = 1` menjaga p95 latensi tetap stabil di production.

### Graceful shutdown, idempotency, dan batas simulasi lokal

Dua sifat operasional serverless yang sering terlewat saat beralih dari lokal ke cloud:

1. **[Graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown):** Panggil `app.enableShutdownHooks()` agar hook `onModuleDestroy()` dan `onApplicationShutdown()` berjalan saat `SIGTERM` tiba, sehingga pool database tertutup bersih dan trace OpenTelemetry terkuras sebelum container berhenti.
2. **At-least-once & [idempotency](../../../05-lampiran/glosarium.md#idempotency):** Webhook gateway bisa terkirim ulang bila cold start mendekati timeout. Jangan melakukan deduplikasi dengan `Set`/`Map` di memori instance—gunakan unique constraint pada tabel inbox database (bersama [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern)) atau kunci Redis ber-TTL.

**Batas simulasi lokal:** Proyek `kode/antrerapi-serverless` memverifikasi kontrak cached promise, klasifikasi runtime, dan guard anggaran koneksi tanpa jaringan eksternal. Cold start cloud aktual, TLS/IAM Cloud SQL Auth Proxy, dan pooling PgBouncer wajib diuji terpisah di sandbox GCP/AWS.

## Praktik

Pada bagian ini kita menelusuri seluruh file nyata di `kode/antrerapi-serverless/` beserta alasan desain di balik setiap bagian. Semua perintah dijalankan di **PowerShell** pada root modul `03-nestjs/bagian-7-topik-khusus/53-serverless-nestjs/`.

### Langkah 1 · Memeriksa struktur project dan dependency

Struktur project `kode/antrerapi-serverless` sengaja dibuat ramping—tidak ada `@nestjs/graphql`, `@nestjs/websockets`, Prisma, maupun SDK AI—untuk mencerminkan prinsip bundle minimal pada fungsi serverless:

```text
kode/
├── uji.ps1
└── antrerapi-serverless/
    ├── package.json
    ├── pnpm-lock.yaml
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── app.module.ts
    │   ├── main.ts
    │   ├── serverless-bootstrap.service.ts
    │   └── webhook-function.controller.ts
    └── test/
        └── serverless.spec.ts
```

Isi `kode/antrerapi-serverless/package.json` memperlihatkan dependency inti yang di-pin secara eksplisit (tanpa rentang wildcard) pada baseline NestJS 12 dan TypeScript 7:

```json
{
  "name": "antrerapi-serverless",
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

Perhatikan `"type": "module"` (ESM native) dan pemisahan `tsconfig.json` dari `tsconfig.build.json`. Berikut isi `kode/antrerapi-serverless/tsconfig.json`:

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

Sedangkan `kode/antrerapi-serverless/tsconfig.build.json` mengecualikan folder `test/` agar artefak build di `dist/` hanya memuat kode production sehingga image/bundle fungsi tetap kecil:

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

Untuk menjalankan test Vitest dengan metadata decorator NestJS (`emitDecoratorMetadata`), `kode/antrerapi-serverless/vitest.config.ts` memakai `unplugin-swc` alih-alih transform esbuild bawaan (yang tidak menghasilkan metadata tipe decorator untuk DI NestJS):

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

### Langkah 2 · Meninjau `ServerlessBootstrapService`

Seluruh logika inti modul ini berada di `src/serverless-bootstrap.service.ts`. Class ini memiliki tiga tanggung jawab kohesif: mengelola cached bootstrap promise, memetakan rekomendasi target runtime Cloud Run, dan memvalidasi anggaran koneksi database.

```typescript
// File: src/serverless-bootstrap.service.ts
import { BadRequestException, Injectable } from '@nestjs/common';

export type WorkloadKind = 'webhook-receiver' | 'bullmq-worker' | 'nats-consumer' | 'socketio-realtime';

@Injectable()
export class ServerlessBootstrapService {
  private initPromise: Promise<{ bootCount: number }> | null = null;
  private bootCounter = 0;

  async getOrInitHandler(): Promise<{ bootCount: number; coldStart: boolean }> {
    if (!this.initPromise) {
      this.initPromise = Promise.resolve().then(() => {
        this.bootCounter++;
        return { bootCount: this.bootCounter };
      });
      const res = await this.initPromise;
      return { bootCount: res.bootCount, coldStart: true };
    }
    const res = await this.initPromise;
    return { bootCount: res.bootCount, coldStart: false };
  }

  recommendRuntime(kind: WorkloadKind): 'cloud-run-functions' | 'cloud-run-worker-pool' | 'cloud-run-service-min1' {
    switch (kind) {
      case 'webhook-receiver':
        return 'cloud-run-functions';
      case 'bullmq-worker':
      case 'nats-consumer':
        return 'cloud-run-worker-pool';
      case 'socketio-realtime':
        return 'cloud-run-service-min1';
    }
  }

  validateDbConnectionBudget(maxInstances: number, poolPerInstance: number, dbMaxConnections: number) {
    const worstCase = maxInstances * poolPerInstance;
    if (worstCase > dbMaxConnections) {
      throw new BadRequestException(
        `Anggaran koneksi (${worstCase}) melebihi batas DB (${dbMaxConnections}); gunakan pooler atau turunkan maxInstances`,
      );
    }
    return { worstCase, dbMaxConnections, safe: true };
  }
}
```

Beberapa catatan teknis penting saat membaca file ini:

- **`getOrInitHandler()`:** Pada panggilan pertama, `this.initPromise` masih `null`, sehingga dibuat promise asinkron yang menaikkan `this.bootCounter` dan mengembalikan `{ bootCount: 1, coldStart: true }`. Panggilan berikutnya (termasuk panggilan paralel yang masuk sebelum microtask pertama selesai) membaca `this.initPromise` yang sudah terisi dan mengembalikan `{ bootCount: 1, coldStart: false }`.
- **`recommendRuntime(kind)`:** Memanfaatkan union type `WorkloadKind` dan `switch` exhaustive. Jika nanti Anda menambah jenis workload baru pada `WorkloadKind` (misalnya `'scheduled-cron'`), TypeScript `strict: true` akan membantu mendeteksi cabang yang belum ditangani saat Anda memperketat tipe return atau menambah `never` check.
- **`validateDbConnectionBudget(...)`:** Mengalikan `maxInstances * poolPerInstance`. Apabila melampaui `dbMaxConnections`, method melempar `BadRequestException` (HTTP `400` jika dipanggil dari controller) dengan pesan yang langsung menyebutkan angka skenario terburuk dan tindakan mitigasinya. Di CI atau script startup nyata, guard semacam ini sebaiknya dijalankan **fail-fast** sebelum container mulai menerima trafik.

> [!TIP]
> Di aplikasi production, pertimbangkan juga memvalidasi bahwa `maxInstances`, `poolPerInstance`, dan `dbMaxConnections` adalah bilangan bulat positif (`> 0`) serta menyisakan headroom `reservedConnections` untuk API utama, worker, dan sesi migrasi database—tidak sekadar membandingkan terhadap `dbMaxConnections` mentah.

### Langkah 3 · Merakit `WebhookFunctionController`, `AppModule`, dan `main.ts`

Controller tipis di `src/webhook-function.controller.ts` mengekspos dua endpoint di bawah prefix `/serverless`: `POST /serverless/webhook` untuk menguji transisi cold start ke warm invocation, serta `GET /serverless/placement` untuk memeriksa rekomendasi runtime berdasarkan query string `kind`.

```typescript
// File: src/webhook-function.controller.ts
import { Controller, Get, Post, Query } from '@nestjs/common';
import { ServerlessBootstrapService, type WorkloadKind } from './serverless-bootstrap.service.js';

@Controller('serverless')
export class WebhookFunctionController {
  constructor(private readonly service: ServerlessBootstrapService) {}

  @Post('webhook')
  async handleWebhook() {
    const boot = await this.service.getOrInitHandler();
    return { accepted: true, ...boot };
  }

  @Get('placement')
  placement(@Query('kind') kind: WorkloadKind = 'webhook-receiver') {
    return { kind, target: this.service.recommendRuntime(kind) };
  }
}
```

Perhatikan bagaimana controller tidak pernah melakukan logika inisialisasi maupun perhitungan pool sendiri; ia hanya meneruskan ke `ServerlessBootstrapService` yang di-inject. Perhatikan pula bahwa pada kode lab ini, `Query('kind')` belum divalidasi runtime dengan Zod atau `ParseEnumPipe`—di production, tambahkan validasi skema agar nilai query asing ditolak dengan `400 Bad Request` alih-alih mengembalikan `target: undefined`.

Selanjutnya, `src/app.module.ts` mendaftarkan controller dan provider dalam satu modul ramping:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { ServerlessBootstrapService } from './serverless-bootstrap.service.js';
import { WebhookFunctionController } from './webhook-function.controller.js';

@Module({
  controllers: [WebhookFunctionController],
  providers: [ServerlessBootstrapService],
  exports: [ServerlessBootstrapService],
})
export class AppModule {}
```

Terakhir, `src/main.ts` menyediakan entry point HTTP standar dengan guard `import.meta.url` agar mengimpor file tidak otomatis memanggil `app.listen(...)`:

```typescript
// File: src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void bootstrap();
}
```

Catatan praktis untuk Windows: ekspresi `import.meta.url === \`file://${process.argv[1]}\`` adalah pola POSIX umum yang mungkin tidak cocok persis dengan path Windows ber-backslash (`C:\...`). Untuk menjalankan test dan build modul ini, `main.ts` tidak dieksekusi langsung; apabila Anda ingin menjalankan entry point langsung di Windows lintas OS, gunakan `pathToFileURL(process.argv[1]).href` dari `node:url`.

### Langkah 4 · Memverifikasi perilaku dengan Vitest dan Supertest

File `test/serverless.spec.ts` menguji aplikasi HTTP end-to-end menggunakan `@nestjs/testing` dan Supertest sekaligus memanggil `ServerlessBootstrapService.validateDbConnectionBudget` secara langsung:

```typescript
// File: test/serverless.spec.ts
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { ServerlessBootstrapService } from '../src/serverless-bootstrap.service.js';

describe('WebhookFunctionController & Serverless (Modul 53)', () => {
  let app: INestApplication;
  let service: ServerlessBootstrapService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(ServerlessBootstrapService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menjalankan cold start sekali dan memakai ulang warm bootstrap', async () => {
    const first = await request(app.getHttpServer()).post('/serverless/webhook');
    const second = await request(app.getHttpServer()).post('/serverless/webhook');
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ accepted: true, bootCount: 1, coldStart: true });
    expect(second.body).toEqual({ accepted: true, bootCount: 1, coldStart: false });
  });

  it('memetakan placement workload dan menjaga anggaran koneksi DB', async () => {
    const w = await request(app.getHttpServer()).get('/serverless/placement?kind=bullmq-worker');
    expect(w.body.target).toBe('cloud-run-worker-pool');

    expect(service.validateDbConnectionBudget(20, 2, 100)).toMatchObject({ worstCase: 40, safe: true });
    expect(() => service.validateDbConnectionBudget(80, 5, 100)).toThrow(/melebihi batas DB/);
  });
});
```

Pengujian pertama memastikan panggilan `POST /serverless/webhook` ke-1 mengembalikan `coldStart: true` dengan `bootCount: 1`, sementara panggilan ke-2 memakai ulang bootstrap yang sama (`coldStart: false`, `bootCount: 1`). Pengujian kedua memastikan `bullmq-worker` dipetakan ke `cloud-run-worker-pool`, konfigurasi `20 * 2 = 40 <= 100` lolos, sedangkan `80 * 5 = 400 > 100` melempar exception dengan pesan tentang batas DB.

### Menjalankan dan menguji

Skrip `kode/uji.ps1` merangkai empat pemeriksaan berurutan (`pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run typecheck`, dan `pnpm test`):

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
Lockfile is up to date, resolution step is skipped
Already up to date
Done in 1s using pnpm v10.15.0

> antrerapi-serverless@0.1.0 build ...\kode\antrerapi-serverless
> tsc -p tsconfig.build.json

> antrerapi-serverless@0.1.0 typecheck ...\kode\antrerapi-serverless
> tsc --noEmit

> antrerapi-serverless@0.1.0 test ...\kode\antrerapi-serverless
> vitest run

 ✓ test/serverless.spec.ts (2 tests) 553ms

 Test Files  1 passed (1)
      Tests  2 passed (2)

LULUS antrerapi-serverless
```

Untuk memverifikasi keempat solusi latihan mandiri menggunakan test runner bawaan Node.js (`node --test`):

```powershell
Push-Location .\solusi
node --test latihan-1/cached-handler-init.test.ts latihan-2/cold-start-budget.test.ts latihan-3/workload-placement.test.ts latihan-4/serverless-pool-guard.test.ts
Pop-Location
```

Hasil yang diharapkan:

```text
▶ Latihan 1 — Cached Handler Init
  ✔ hanya memanggil bootstrap sekali saat 10 request paralel tiba (0.9416ms)
✔ Latihan 1 — Cached Handler Init (2.4072ms)
▶ Latihan 2 — Cold Start Budget
  ✔ menerima boot <= 5000 ms dan menandai pelanggaran jika melebihi batas (2.2825ms)
✔ Latihan 2 — Cold Start Budget (3.6871ms)
▶ Latihan 3 — Workload Placement
  ✔ memisahkan webhook serverless dari worker pool dan Socket.IO persisten (0.507ms)
✔ Latihan 3 — Workload Placement (1.3111ms)
▶ Latihan 4 — Serverless Pool Guard
  ✔ mencegah kehabisan koneksi database saat skala instance memuncak (0.645ms)
✔ Latihan 4 — Serverless Pool Guard (1.6188ms)
ℹ tests 4
ℹ suites 4
ℹ pass 4
ℹ fail 0
```

## Konvensi & best practice production

Ketika Anda memindahkan pola serverless NestJS dari simulasi lokal ke environment GCP atau AWS sungguhan, terapkan disiplin berikut secara konsisten:

- **Cache `Promise` bootstrap di scope modul** dan reset via `.catch()` bila gagal agar instance tidak rusak permanen.
- **Rampingkan modul root** untuk setiap fungsi serverless dan pakai `createApplicationContext()` pada trigger non-HTTP.
- **Tetapkan `max-instances` konservatif** (default Cloud Run adalah `100` per revisi) lalu sesuaikan berdasarkan metrik pooler.
- **Pasangkan Cloud SQL Auth Proxy dengan connection pooler** (PgBouncer, Managed Connection Pooling, atau RDS Proxy) serta `poolPerInstance = 1`–`2`.
- **Pertahankan `set_config(..., true)`** di dalam transaksi saat memakai RLS di balik PgBouncer transaction pooling.
- **Catat metrik `coldStartMs` di log/trace** tanpa label `tenantId` di metrik Prometheus untuk mencegah ledakan cardinality.
- **Aktifkan `app.enableShutdownHooks()`** agar koneksi database dan exporter OpenTelemetry tertutup bersih saat `SIGTERM`.

> [!IMPORTANT]
> **Di production:** Hitung anggaran koneksi database (`max_instances * pool_per_instance`) sebelum men-deploy function serverless, dan pastikan nilainya berada di bawah kapasitas efektif PostgreSQL (setelah dikurangi cadangan API utama, worker, dan operasi migrasi) atau arahkan seluruh lalu lintas lewat connection pooler seperti PgBouncer, Cloud SQL Managed Connection Pooling, atau Amazon RDS Proxy. Ingat bahwa **Cloud SQL Auth Proxy** menyediakan konektivitas aman (IAM/TLS), *bukan* connection pooling.

## Kesalahan umum (anti-pattern)

### 1. Memanggil `NestFactory.create()` di dalam handler setiap request

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
export async function webhookHandler(req: Request, res: Response) {
  const app = await NestFactory.create(AppModule);
  await app.init();
  const expressApp = app.getHttpAdapter().getInstance();
  return expressApp(req, res);
}
```

Akibatnya: setiap request memicu cold start penuh (membangun ulang container DI, memindai metadata, membuka koneksi baru) dan objek `INestApplication` tidak pernah ditutup sehingga pemakaian memori naik terus hingga instance mati karena Out-Of-Memory (OOM).

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
let serverPromise: Promise<ExpressHandler> | null = null;

function getServer(): Promise<ExpressHandler> {
  if (!serverPromise) {
    serverPromise = NestFactory.create(WebhookFunctionModule)
      .then(async (app) => {
        app.enableShutdownHooks();
        await app.init();
        return app.getHttpAdapter().getInstance() as ExpressHandler;
      })
      .catch((err) => {
        serverPromise = null;
        throw err;
      });
  }
  return serverPromise;
}

export async function webhookHandler(req: Request, res: Response) {
  const handler = await getServer();
  return handler(req, res);
}
```

> [!WARNING]
> **Jebakan:** Memanggil `NestFactory.create()` di dalam body handler setiap request akan memicu cold start penuh dan [memory leak](../../../05-lampiran/glosarium.md#memory-leak) di setiap pemanggilan fungsi serverless.

### 2. Meng-cache instance hasil `await` alih-alih menyimpan `Promise`

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
let cachedApp: INestApplication | null = null;

export async function getHandler() {
  if (!cachedApp) {
    // Saat await berjalan, request paralel lain masih melihat cachedApp === null!
    cachedApp = await NestFactory.create(WebhookFunctionModule);
    await cachedApp.init();
  }
  return cachedApp;
}
```

Akibatnya: pada platform ber-[concurrency](../../../05-lampiran/glosarium.md#concurrency) tinggi seperti Cloud Run (banyak request serentak per instance), bila 10 request tiba pada saat cold start, seluruhnya melewati cek `if (!cachedApp)` dan men-spawn 10 container NestJS paralel.

```typescript
// File: src/serverless-bootstrap.service.ts (pola yang benar di proyek lab)
  async getOrInitHandler(): Promise<{ bootCount: number; coldStart: boolean }> {
    if (!this.initPromise) {
      this.initPromise = Promise.resolve().then(() => {
        this.bootCounter++;
        return { bootCount: this.bootCounter };
      });
      const res = await this.initPromise;
      return { bootCount: res.bootCount, coldStart: true };
    }
    const res = await this.initPromise;
    return { bootCount: res.bootCount, coldStart: false };
  }
```

Penugasan `this.initPromise` terjadi secara sinkron sebelum `await`, sehingga 9 request paralel lainnya ikut menunggu promise yang sama dan bootstrap hanya berjalan sekali.

### 3. Meng-cache promise yang sudah rejected tanpa reset

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
let cachedInit: Promise<AppContext> | null = null;

export function getApp(): Promise<AppContext> {
  if (!cachedInit) {
    // Jika gagal konek Secret Manager sekali saja, instance ini gagal selamanya
    cachedInit = bootstrapWithRemoteSecrets();
  }
  return cachedInit;
}
```

Akibatnya: satu gangguan jaringan sementara saat cold start mengunci promise pada status *rejected*. Selama container masih warm, setiap invocation berikutnya langsung gagal tanpa pernah mencoba bootstrap ulang.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
let cachedInit: Promise<AppContext> | null = null;

export function getApp(): Promise<AppContext> {
  if (!cachedInit) {
    cachedInit = bootstrapWithRemoteSecrets().catch((err) => {
      cachedInit = null;
      throw err;
    });
  }
  return cachedInit;
}
```

### 4. Mengira Cloud SQL Auth Proxy menggantikan connection pooler

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
// Deploy Cloud Run dengan max-instances=100 dan pool default = 10 lewat Auth Proxy saja
const poolConfig = {
  host: '/cloudsql/antrerapi:asia-southeast2:main-pg', // Auth Proxy socket, BUKAN pooler
  max: 10, // 100 * 10 = 1.000 koneksi langsung ke PostgreSQL!
};
```

Akibatnya: meskipun trafik sudah lewat Unix socket Cloud SQL Auth Proxy dengan TLS dan IAM aman, PostgreSQL tetap menerima 1.000 proses koneksi fisik saat puncak trafik dan menolak query dari API utama maupun transaksi booking.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
// Validasi anggaran terlebih dahulu dan arahkan ke PgBouncer / Managed Connection Pooling
service.validateDbConnectionBudget(maxInstances, poolPerInstance, effectiveDbBudget);

const poolConfig = {
  host: process.env.PGBOUNCER_HOST, // PgBouncer / Managed Connection Pooling
  max: 1, // Kecil per instance; multiplexing terjadi di pooler
};
```

### 5. Memasukkan worker pull-based atau Socket.IO ke function scale-to-zero

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
// Menaruh consumer BullMQ dan Socket.IO di dalam Cloud Run function HTTP biasa
export function deployConfig(kind: WorkloadKind) {
  return { target: 'cloud-run-functions', minInstances: 0 };
}
```

Akibatnya: saat tidak ada request HTTP masuk, platform menurunkan instance ke `0` atau membekukan CPU. Job pengingat WhatsApp BR-31 dan pelepasan hold DP BR-11 tertahan tanpa batas waktu, sementara koneksi WebSocket dashboard terputus setiap kali instance berhenti.

```typescript
// File: src/serverless-bootstrap.service.ts (benar)
  recommendRuntime(kind: WorkloadKind): 'cloud-run-functions' | 'cloud-run-worker-pool' | 'cloud-run-service-min1' {
    switch (kind) {
      case 'webhook-receiver':
        return 'cloud-run-functions';
      case 'bullmq-worker':
      case 'nats-consumer':
        return 'cloud-run-worker-pool';
      case 'socketio-realtime':
        return 'cloud-run-service-min1';
    }
  }
```

> [!CAUTION]
> **Keamanan:** Jangan menyimpan hasil deduplikasi webhook (seperti `externalOrderId` Midtrans atau `eventId`) di `Map` atau `Set` dalam memori instance serverless. Penyerang atau retry gateway yang jatuh ke instance berbeda akan melewati pengecekan tersebut dan memicu perubahan status ganda atau pemrosesan ulang transaksi DP. Selalu gunakan penyimpanan bersama ber-constraint unik (database inbox atau Redis).

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**—startup SaaS reservasi di Bandung yang melayani UMKM seperti salon, barbershop, klinik kecantikan, dan studio—pola trafik harian sangat timpang antara pagi hingga malam dibandingkan dini hari:

- **Webhook pembayaran DP & WhatsApp (`webhook-receiver`):** Saat `salon-melati` atau `klinik-senja` membuka promo akhir pekan, puluhan notifikasi `settlement` dari Midtrans/Xendit dan status `delivered`/`read` dari WhatsApp Cloud API bisa membanjiri sistem dalam beberapa detik. Pada pukul 02:00–06:00 WIB, trafik ini nyaris nol. Menjalankannya sebagai fungsi serverless ramping (Cloud Run functions) dengan verifikasi HMAC/SHA-512 di tepi dan enqueue cepat ke antrean membuat biaya idle tetap minim sembari menjaga respons `< 2 detik`.
- **Pengingat terjadwal & dunning (`bullmq-worker`):** Jadwal pengingat H-1 pukul 18:00 waktu lokal tenant (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) serta pengecekan masa tenggang dunning (BR-26) tidak boleh bergantung pada ada tidaknya trafik HTTP. Oleh karena itu `apps/worker` dijalankan di **Cloud Run worker pool** dengan koneksi stabil ke Memorystore Redis.
- **Integrasi antar-service (`nats-consumer`):** Ketika `billing-service` dan `notification-service` mendengarkan event `booking.confirmed` atau `billing.invoice.paid` dari NATS, keduanya membutuhkan proses worker pool yang aktif mendengarkan broker—bukan endpoint HTTP scale-to-zero.
- **Dashboard real-time (`socketio-realtime`):** Resepsionis klinik dan pemilik salon membiarkan tab dashboard terbuka sepanjang hari. Jika server Socket.IO ikut scale-to-zero, notifikasi booking baru dari widget Instagram tidak masuk sampai pengguna melakukan refresh manual. Menjalankan service dengan `min-instances >= 1`, CPU selalu aktif, dan Redis adapter Socket.IO menjaga pengalaman real-time tetap mulus.

Dengan memisahkan keempat workload ini secara sadar—menggunakan `pnpm workspace` dari Modul 52 agar hanya aplikasi yang berubah yang di-build ulang—tim kecil AntreRapi tidak terjebak pada dua ekstrem buruk: membayar cluster Kubernetes raksasa yang sebagian besar menganggur, atau memaksakan seluruh arsitektur ke dalam fungsi serverless hingga tersandung cold start dan ledakan koneksi PostgreSQL.

## Latihan

Kerjakan 4 latihan berikut tanpa membuka folder `solusi/`, lalu jalankan verifikasinya dengan `node --test <NamaFile>.test.ts`. Bandingkan pendekatan Anda dengan `solusi/latihan-N/README.md` setelah selesai.

1. **[Dasar] Cached Handler Init** — Tulis fungsi `getHandler()` yang menyimpan promise bootstrap di scope modul sehingga meskipun 10 panggilan `getHandler()` dijalankan serentak lewat `Promise.all(...)`, counter `bootCount` tetap bernilai `1`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-1\cached-handler-init.test.ts` lulus dengan `bootCount === 1` saat 10 request paralel tiba.
2. **[Dasar] Cold Start Budget** — Implementasikan fungsi `isWithinColdStartBudget(bootMs, maxBudgetMs = 5000)` yang mengembalikan `true` hanya untuk durasi non-negatif `<= maxBudgetMs` dan `false` jika melebihi batas atau bernilai negatif. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-2\cold-start-budget.test.ts` lulus untuk input `1450` (`true`) dan `6200` (`false`).
3. **[Menengah] Workload Placement** — Buat fungsi `pickRuntime(kind)` yang memetakan `'webhook'` ke `'cloud-run-functions'`, `'bullmq-worker'` ke `'cloud-run-worker-pool'`, dan `'socketio'` ke `'cloud-run-service-min1'`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-3\workload-placement.test.ts` lulus untuk ketiga jenis workload tanpa salah klasifikasi.
4. **[Tantangan] Serverless Pool Guard** — Implementasikan fungsi `isPoolBudgetSafe(maxInstances, poolPerInstance, dbMaxConn)` yang menolak konfigurasi ketika `maxInstances * poolPerInstance` melampaui kapasitas database. Sebagai tantangan tambahan, coba kembangkan versi Anda sendiri di project `kode/` agar ikut memvalidasi `reservedConnections` (cadangan untuk API utama dan migrasi) serta menolak angka `<= 0`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-4\serverless-pool-guard.test.ts` lulus (`(25, 2, 100) === true` dan `(100, 5, 100) === false`).

## Ringkasan

- Serverless paling cocok untuk workload HTTP yang sporadis, [stateless](../../../05-lampiran/glosarium.md#stateless), dan cepat selesai (seperti penerima webhook gateway pembayaran atau WhatsApp), bukan untuk consumer queue pull-based atau koneksi WebSocket persisten.
- Cold start pada NestJS dipicu oleh provisioning runtime, pemuatan bundle `node_modules/`, bootstrap container IoC beserta metadata decorator, dan koneksi awal ke layanan eksternal.
- Menyimpan **`Promise`** bootstrap secara sinkron di scope modul (bukan hasil `await`-nya) mencegah thundering herd dan memory leak saat beberapa request paralel tiba bersamaan di fase cold start; tambahkan `.catch()` yang mereset cache agar instance tidak terjebak dalam status *rejected*.
- Rampingkan root module fungsi webhook agar tidak menyeret dependency berat; pilih `NestFactory.createApplicationContext()` untuk trigger non-HTTP agar bebas overhead HTTP listener.
- Selalu hitung `maxInstances * poolPerInstance <= dbMaxConnections` (setelah dikurangi cadangan koneksi operasional) dan setel `max-instances` secara eksplisit.
- **Cloud SQL Auth Proxy bukan connection pooler**—ia hanya menangani konektivitas aman (TLS/IAM); Anda tetap membutuhkan PgBouncer, Cloud SQL Managed Connection Pooling, atau Amazon RDS Proxy dengan `poolPerInstance = 1`–`2`.
- Di balik pooler transaksi seperti PgBouncer, selalu gunakan `set_config('app.tenant_id', ..., true)` di dalam transaksi (dari Modul 50) agar konteks RLS tidak bocor antar-tenant.

## Referensi resmi

- [Google Cloud Docs — About the Cloud SQL Auth Proxy](https://docs.cloud.google.com/sql/docs/mysql/sql-proxy)
- [Google Cloud Run — Deploy worker pools](https://cloud.google.com/run/docs/deploy-worker-pools)
- [Google Cloud Run — Set maximum instances (`max-instances`)](https://cloud.google.com/run/docs/configuring/max-instances)
- [Google Cloud Run — Set minimum instances (`min-instances`)](https://cloud.google.com/run/docs/configuring/min-instances)
- [Google Cloud Functions — Cloud Run functions documentation](https://cloud.google.com/functions/docs)
- [NestJS Documentation — Serverless FAQ](https://docs.nestjs.com/faq/serverless)
- [NestJS Documentation — Standalone applications](https://docs.nestjs.com/standalone-applications)
- [NestJS Documentation — Lifecycle events](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [AWS Documentation — Lambda execution environment](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html)
- [AWS Documentation — Amazon RDS Proxy](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html)
- [PgBouncer Documentation — SQL feature map for pooling modes](https://www.pgbouncer.org/features.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking](../../capstone-saas-booking/README.md) (milestone **M5**):

- [ ] Penerima webhook gateway dapat di-deploy secara terpisah sebagai Cloud Run functions (opsional di M5) dengan modul NestJS ramping dan cached bootstrap promise di luar handler (termasuk reset cache saat bootstrap gagal).
- [ ] Startup cold start diukur dan memenuhi target container siap melayani trafik `<= 5 detik` (NFR Capstone).
- [ ] Worker BullMQ, `notification-service`, dan `billing-service` ditempatkan di Cloud Run worker pool (bukan function scale-to-zero), sementara layanan Socket.IO real-time memakai `min-instances >= 1`.
- [ ] Anggaran koneksi PostgreSQL (`maxInstances * poolPerInstance`) terdokumentasi dan berada di bawah kapasitas efektif database atau diarahkan melalui connection pooler (PgBouncer / Cloud SQL Managed Connection Pooling), bukan hanya Cloud SQL Auth Proxy.
- [ ] Seluruh pengujian di `kode/uji.ps1` dan keempat test di `solusi/latihan-1..4/` lulus.

---

← [52 · Monorepo & shared library](../52-monorepo-dan-shared-library/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [Capstone SaaS Booking](../../capstone-saas-booking/README.md) →
