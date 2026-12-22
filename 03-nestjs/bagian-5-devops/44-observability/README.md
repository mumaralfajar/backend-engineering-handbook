# Modul 44 — Observability di NestJS

> **Track:** NestJS (TypeScript) · **Bagian V:** DevOps & operasi · **Level:** Menengah-Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md)

Di **AntreRapi (PT Antre Rapi Nusantara)**, sebuah request booking dari widget pelanggan melintasi HTTP API NestJS, query PostgreSQL lewat Prisma, antrean BullMQ, broker NATS, hingga `notification-service` yang mengirim pengingat WhatsApp. Ketika seorang pemilik salon melapor bahwa pengingat booking terlambat atau sebagian request gagal dengan HTTP 500, pesan log polos di satu container tidak cukup untuk menemukan titik macetnya.

Modul ini memandu Anda membangun fondasi [observability](../../../05-lampiran/glosarium.md#observability) yang siap dipakai di lingkungan production: tiga pilar telemetri yang saling berkorelasi melalui [Trace ID](../../../05-lampiran/glosarium.md#trace-id) W3C, [structured logging](../../../05-lampiran/glosarium.md#structured-logging) bergaya [Pino](../../../05-lampiran/glosarium.md#pino) dengan [log redaction](../../../05-lampiran/glosarium.md#log-redaction) untuk data pribadi (PII), metrik RED ber-kardinalitas rendah dalam format Prometheus, pemisahan [health check](../../../05-lampiran/glosarium.md#health-check) liveness dan readiness, serta perhitungan [SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo) burn rate. Proyek praktik di `kode/antrerapi-obs/` menggunakan **OpenTelemetry SDK v2 nyata** (`@opentelemetry/sdk-trace-base`) dengan `InMemorySpanExporter` sebagai pengganti offline bagi OTLP exporter dan OpenTelemetry Collector.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan peran trace, log, dan [metric](../../../05-lampiran/glosarium.md#metric) dalam [distributed tracing](../../../05-lampiran/glosarium.md#distributed-tracing) serta menjelaskan bagaimana `trace_id` mengorelasikan ketiga pilar tersebut lintas layanan asinkron.
2. Mengonfigurasi `BasicTracerProvider` dari `@opentelemetry/sdk-trace-base` v2 menggunakan opsi konstruktor `spanProcessors`, termasuk mem-parse header W3C `traceparent` dan melakukan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) agar span ter-flush.
3. Menerapkan penyensoran data pribadi (PII) pada structured log dan atribut span agar nomor telepon, email, serta token otorisasi tidak bocor ke sistem telemetri.
4. Merancang metrik RED dalam format teks Prometheus (`text/plain; version=0.0.4`) sambil membatasi label ber-kardinalitas rendah agar memori time-series database tetap terkendali.
5. Memisahkan endpoint liveness (`/health/live`) dari readiness (`/health/ready`) dan menjelaskan risiko restart loop berantai jika dependency eksternal dimasukkan ke liveness probe.
6. Menghitung SLO burn rate dari target ketersediaan dan error rate teramati untuk menentukan kapan alert operasional harus dipicu tanpa menimbulkan alert fatigue.

## Konsep

### Masalah yang diselesaikan

Saat aplikasi masih berupa monolith tunggal, bug cukup dilacak dari log terminal lokal. Begitu **AntreRapi** terpecah menjadi `api`, `worker` BullMQ, `notification-service`, dan `billing-service` di belakang NATS, pola kegagalan berubah. Admin di `salon-melati` bisa menerima HTTP 201 saat membuat booking, tetapi pengingat WhatsApp gagal terkirim lima menit kemudian. Baris `console.log` polos di empat container tanpa ID korelasi memaksa Anda menebak pasangan event dari timestamp yang belum tentu sinkron.

Status up/down juga tidak cukup. Endpoint `/health/live` bisa terus mengembalikan HTTP 200 sementara latensi p95 `POST /v1/bookings` melonjak dari 120 ms menjadi 4.200 ms atau error rate naik menjadi 3% saat jam sibuk. Terakhir, mencetak seluruh payload request ke log atau menambahkan `tenantId` ke label metrik menimbulkan dua risiko fatal sekaligus: kebocoran data pribadi (pelanggaran UU PDP, lihat BR-34 dan BR-38 di [spesifikasi capstone](../../capstone-saas-booking/README.md)) dan kehabisan memori Prometheus akibat ledakan kardinalitas.

### Tiga pilar observability dan keterbatasannya

[Observability](../../../05-lampiran/glosarium.md#observability) adalah kemampuan menilai kondisi internal sistem dari sinyal yang dipancarkan ke luar. Tiga pilar utamanya saling melengkapi:

| Pilar | Pertanyaan utama | Bentuk data | Keterbatasan tunggal |
|---|---|---|---|
| Metrics | **Apakah** sistem sehat, ramai, atau lambat? | Angka teragregasi berlabel (counter, gauge, histogram) | Tidak menunjuk satu booking spesifik yang gagal |
| Logs | **Apa** yang terjadi pada satu eksekusi? | Event diskrit JSON/NDJSON ber-timestamp | Mahal di-index dan terputus lintas service tanpa ID korelasi |
| Traces | **Di mana** latensi dan error muncul dalam satu alur? | Pohon span parent-child dengan atribut terbatas | Butuh sampling di trafik besar untuk menekan biaya |

Satu pilar saja menyisakan titik buta. Metrik RED menunjukkan lonjakan error 5xx pukul 19:00 WIB tanpa menyebut `tenantId` maupun `bookingId`. Anda membuka trace ter-sampling pada rentang waktu tersebut untuk menemukan span yang lambat atau gagal, lalu menyalin `trace_id`-nya untuk mem-filter seluruh structured log (termasuk [access log](../../../05-lampiran/glosarium.md#access-log)) lintas layanan dalam hitungan detik.

```mermaid
flowchart LR
    REQ["Client + traceparent"] --> API["NestJS API"]
    API --> DB["PostgreSQL (Prisma)"]
    API --> Q["BullMQ / NATS"]
    Q --> NOTIF["notification-service"]
    API -- "OTLP traces & logs" --> COL["OpenTelemetry Collector"]
    NOTIF -- "OTLP traces & logs" --> COL
    API -- "Scrape /metrics" --> PROM["Prometheus / Mimir"]
    COL --> TEMPO["Tempo (Traces)"]
    COL --> LOKI["Loki (Logs)"]
    PROM --> GRAF["Grafana (Dashboard & Alert)"]
    TEMPO --> GRAF
    LOKI --> GRAF
```

Diagram di atas memetakan stack production (LGTM: Loki, Grafana, Tempo, dan Mimir/Prometheus), tempat aplikasi NestJS mengirim sinyal via OTLP ke OpenTelemetry Collector. Di proyek lab offline `kode/antrerapi-obs`, OTLP exporter dan Collector diganti dengan `InMemorySpanExporter`, array log lokal, dan formatter `/metrics` sederhana agar pengujian berjalan tanpa Docker stack eksternal.

### Distributed tracing, W3C Trace Context, dan OpenTelemetry SDK v2

[Distributed tracing](../../../05-lampiran/glosarium.md#distributed-tracing) membentuk pohon **span**. Setiap unit pekerjaan — request HTTP, query database, atau job BullMQ — direkam sebagai satu span dengan durasi, atribut terbatas, status, dan `parentSpanId`. Seluruh span dalam satu alur berbagi satu [Trace ID](../../../05-lampiran/glosarium.md#trace-id).

Korelasi lintas proses dijaga oleh header standar **W3C Trace Context** (`traceparent`), berisi empat segmen heksadesimal:

```text
00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
│  │                                │                └─ trace-flags (01 = sampled, 00 = tidak sampled)
│  │                                └─ parent-id / span-id (16 hex, 8 byte)
│  └─ trace-id (32 hex, 16 byte)
└─ version (00 untuk spesifikasi saat ini)
```

Menurut spesifikasi W3C, `trace-id` dan `parent-id` tidak boleh seluruhnya nol serta versi `ff` tidak valid. Layanan mengekstrak `traceId` dan `parentSpanId`, menandainya `isRemote: true`, lalu memulai span baru yang mewarisi `traceId` tersebut dengan `spanId` lokal baru. Bila header tidak ada atau tidak valid, layanan memulai root span (`ROOT_CONTEXT`).

[OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry) (OTel) adalah standar terbuka lintas bahasa tanpa vendor lock-in. Pada `@opentelemetry/sdk-trace-base` **v2.x**, method imperatif `addSpanProcessor()` dari v1.x telah **dihapus**: semua processor wajib didaftarkan lewat opsi konstruktor `spanProcessors` agar konfigurasi provider tidak bermutasi di tengah runtime.

Implementasi di `kode/antrerapi-obs/src/observability.service.ts`:

```typescript
// File: src/observability.service.ts
  // Exporter in-memory: lab offline tanpa OTLP Collector. Di production ganti dengan OTLPTraceExporter.
  private readonly spanExporter = new InMemorySpanExporter();
  private readonly tracerProvider = new BasicTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(this.spanExporter)],
  });
  private readonly tracer = this.tracerProvider.getTracer('antrerapi-obs', '1.0.0');

  async onModuleDestroy(): Promise<void> {
    await this.tracerProvider.shutdown();
  }
```

`SimpleSpanProcessor` mengekspor span secara sinkron saat `span.end()` dipanggil sehingga cocok untuk test dan lab offline (`InMemorySpanExporter`). Di production, ganti keduanya dengan `BatchSpanProcessor` dan `OTLPTraceExporter` agar span dikirim secara berkala dalam batch tanpa memblokir request HTTP.

> [!NOTE]
> **Perbandingan lintas track (M44):** Track ASP.NET Core memakai `ActivitySource` + `AddOpenTelemetry().AddInMemoryExporter(...)`; Spring Boot 4.x memakai `spring-boot-starter-opentelemetry` + `Tracer` + Micrometer `Counter` + `@TestConfiguration` `InMemorySpanExporter`; dan NestJS memakai `BasicTracerProvider` v2 `spanProcessors` + `InMemorySpanExporter`. Di production, ketiganya mengganti exporter in-memory menjadi OTLP exporter menuju OpenTelemetry Collector.

Berikut cara `traceBookingOperation` membentuk konteks induk dari `traceparent`:

```typescript
// File: src/observability.service.ts
  traceBookingOperation(
    traceparent: string | undefined,
    tenantSlug: string,
    rawContext: Record<string, unknown>,
  ): { traceId: string; log: StructuredLogEntry } {
    const match = traceparent ? TRACEPARENT_PATTERN.exec(traceparent) : null;
    const parentContext = match
      ? trace.setSpanContext(ROOT_CONTEXT, {
          traceId: match[1]!.toLowerCase(),
          spanId: match[2]!.toLowerCase(),
          traceFlags: TraceFlags.SAMPLED,
          isRemote: true,
        })
      : ROOT_CONTEXT;

    const span = this.tracer.startSpan(
      'booking.trace',
      {
        attributes: {
          'tenant.slug': tenantSlug,
          'customer.phone.redacted': '[REDACTED]',
        },
      },
      parentContext,
    );
    const traceId = span.spanContext().traceId;
    try {
      return { traceId, log: this.recordRedactedLog(traceId, 'Booking diproses', rawContext) };
    } finally {
      span.end();
    }
  }
```

Dua detail penting di atas:
1. **`try ... finally { span.end(); }` wajib** agar span tidak menggantung bila exception terjadi (di production tambahkan `recordException` dan `SpanStatusCode.ERROR` pada blok `catch`).
2. **Regex vs propagator resmi:** `TRACEPARENT_PATTERN` memudahkan pembelajaran di lab, tetapi menetapkan `TraceFlags.SAMPLED` tanpa memeriksa byte flag masuk (`00`/`01`) dan belum menolak ID all-zero. Di production, pakai `W3CTraceContextPropagator` / `propagation.extract(...)`.

### Structured logging, korelasi `trace_id`, dan PII redaction

[Structured logging](../../../05-lampiran/glosarium.md#structured-logging) menulis setiap log sebagai satu objek JSON per baris (NDJSON) dengan field konsisten (`level`, `time`, `trace_id`, `message`, `context`) agar mudah di-filter tanpa regex rapuh yang rentan terhadap [log injection](../../../05-lampiran/glosarium.md#log-injection). Di NestJS, [Pino](../../../05-lampiran/glosarium.md#pino) (`nestjs-pino`) menyediakan dua kapabilitas utama:

- **[Child logger](../../../05-lampiran/glosarium.md#child-logger) dan [correlation ID](../../../05-lampiran/glosarium.md#correlation-id):** mengikat `trace_id`, `span_id`, dan `tenantSlug` ke seluruh baris log dalam satu request (diotomatisasi lewat `@opentelemetry/instrumentation-pino`).
- **[Log redaction](../../../05-lampiran/glosarium.md#log-redaction) (`fast-redact`):** menyensor path seperti `req.headers.authorization`, `*.phone`, atau `**.password` menjadi `"[REDACTED]"` (atau menghapus key dengan `remove: true`) sebelum keluar ke [sink](../../../05-lampiran/glosarium.md#log-sink) `stdout`.

Simulasi eksplisit di `kode/antrerapi-obs/src/observability.service.ts`:

```typescript
// File: src/observability.service.ts
  recordRedactedLog(traceId: string, message: string, rawContext: Record<string, unknown>, isError = false): StructuredLogEntry {
    this.totalRequests += 1;
    if (isError) this.totalErrors += 1;

    const sensitiveKeys = new Set(['phone', 'email', 'authorization', 'token', 'secret']);
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawContext)) {
      sanitized[key] = sensitiveKeys.has(key.toLowerCase()) ? '[REDACTED]' : value;
    }

    const entry: StructuredLogEntry = {
      level: isError ? 'error' : 'info',
      trace_id: traceId,
      message,
      context: sanitized,
    };
    this.logs.push(entry);
    return entry;
  }
```

Keterbatasan lab: redaction hanya bekerja pada level pertama (flat object) dan `this.logs.push(entry)` menyimpan log di heap untuk assertion test. Di production, streaming log ke `stdout` (prinsip 12-factor) memakai `fast-redact` untuk path bersarang, dan bersihkan atribut `url.full` / `url.query` pada span agar kredensial atau token signed link tidak ikut terekam.

### Prometheus RED metrics dan ledakan kardinalitas

[Metric](../../../05-lampiran/glosarium.md#metric) HTTP umumnya mengikuti pola **RED**: **Rate** (counter jumlah request), **Errors** (rasio error `5xx`, terpisah dari `409 Conflict` bisnis), dan **Duration** (histogram untuk menghitung p50/p95/p99 via `histogram_quantile`). Prometheus menarik (scrape) `/metrics` berformat `text/plain; version=0.0.4` dengan header `# HELP` dan `# TYPE`:

```text
# HELP antrerapi_http_requests_total Total HTTP requests
# TYPE antrerapi_http_requests_total counter
antrerapi_http_requests_total 1
# HELP antrerapi_http_errors_total Total HTTP error responses
# TYPE antrerapi_http_errors_total counter
antrerapi_http_errors_total 0
```

Di `observability.service.ts`, kita menggunakan dua counter agregat sederhana untuk mempermudah pembacaan format teks Prometheus:

```typescript
// File: src/observability.service.ts
  formatPrometheusMetrics(): string {
    return [
      '# HELP antrerapi_http_requests_total Total HTTP requests',
      '# TYPE antrerapi_http_requests_total counter',
      `antrerapi_http_requests_total ${this.totalRequests}`,
      '# HELP antrerapi_http_errors_total Total HTTP error responses',
      '# TYPE antrerapi_http_errors_total counter',
      `antrerapi_http_errors_total ${this.totalErrors}`,
    ].join('\n');
  }
```

Setiap kombinasi unik nama metrik dan nilai label membentuk **satu time series** di memori TSDB Prometheus. Pada 20 endpoint × 4 method × 5 status code, kardinalitas hanya **400** series; menambahkan `tenant_id` untuk 10.000 tenant melipatgandakannya menjadi **4.000.000** series (belum dikali bucket histogram). Sesuai pedoman Prometheus dan risiko #14 pada [spesifikasi capstone](../../capstone-saas-booking/README.md), gunakan hanya label rendah kardinalitas (`route` ternormalisasi seperti `/v1/bookings/:id`, `method`, `status_code`), dan simpan ID spesifik di trace atau log.

### Health check: liveness, readiness, dan startup probe

Orkestrator (Kubernetes pada Modul 45 dan Cloud Run) mengandalkan endpoint [health check](../../../05-lampiran/glosarium.md#health-check) terpisah (lazimnya lewat `@nestjs/terminus`):

| Probe | Endpoint | Pemeriksaan | Aksi saat gagal |
|---|---|---|---|
| Startup | `/health/startup` | Inisialisasi awal aplikasi selesai | Menahan probe lain; kill bila lewat `failureThreshold` |
| Liveness | `/health/live` | Proses hidup dan event loop responsif | **Restart container** |
| Readiness | `/health/ready` | Dependency (PostgreSQL, Redis) siap | **Cabut dari load balancer**, tanpa restart |

Mengecek PostgreSQL di `/health/live` memicu restart loop berantai saat database terganggu sesaat; semua pod cold start bersamaan justru memperpanjang outage. Pada lab offline `kode/antrerapi-obs`, `/health/ready` masih berupa respons statis simulasi — di production, `@nestjs/terminus` harus menjalankan ping ber-timeout singkat dan mengembalikan HTTP 503 saat dependency gagal.

### SLI, SLO, error budget, dan alert burn rate

**SLI** adalah ukuran kualitas layanan terukur (mis. rasio request non-5xx), sedangkan **SLO** adalah targetnya. AntreRapi menetapkan SLO ketersediaan **99,5% per 30 hari**, sehingga **error budget**-nya adalah `0,5%` (±216 menit gagal). Dibanding threshold statis yang bising, Google SRE Workbook menyarankan **burn rate** — kecepatan error rate saat ini menghabiskan budget:

$$\text{burnRate} = \frac{\text{observedErrorRatePct}}{100 - \text{sloTargetPct}}$$

Pada SLO `99,5%`, error rate `0,5%` memberi burn rate `1×` (budget habis tepat 30 hari). Error rate `7,2%` memberi burn rate `14,4×` — menghabiskan **2%** budget bulanan hanya dalam **1 jam** — itulah dasar ambang batas **`> 14`** untuk alert cepat di lab ini.

| Tingkat burn rate | Jendela panjang / pendek | Persentase budget terpakai | Jenis alert yang lazim |
|---|---|---|---|
| **14,4×** (di lab: `> 14`) | 1 jam / 5 menit | 2% dalam 1 jam | Page (bangunkan on-call sekarang) |
| **6×** | 6 jam / 30 menit | 5% dalam 6 jam | Page (gangguan menengah persisten) |
| **1×** | 3 hari / 6 jam | 10% dalam 3 hari | Ticket (tindak lanjuti saat jam kerja) |

Di production, tim SRE menggabungkan jendela panjang dan jendela pendek (**multiwindow, multi-burn-rate**) agar dua masalah sekaligus terselesaikan: jendela panjang mencegah alert menyala akibat kedipan error 30 detik, sedangkan jendela pendek memastikan alert segera mati (reset) begitu perbaikan selesai di-deploy. Berikut implementasi perhitungan burn rate satu jendela di `observability.service.ts`:

```typescript
// File: src/observability.service.ts
  calculateBurnRate(sloTargetPct: number, observedErrorRatePct: number): { burnRate: number; alertFiring: boolean } {
    const errorBudgetPct = 100 - sloTargetPct;
    const burnRate = errorBudgetPct > 0 ? Number((observedErrorRatePct / errorBudgetPct).toFixed(2)) : 0;
    return { burnRate, alertFiring: burnRate > 14 };
  }
```

Perhatikan guard `errorBudgetPct > 0`: jika seseorang secara keliru mengirim target SLO `100%` (yang berarti error budget nol dan tidak realistis secara operasional), fungsi mencegah pembagian dengan nol (`Infinity`/`NaN`) dengan mengembalikan `0`. Di kode production, input juga harus divalidasi dengan skema Zod agar nilai negatif atau `sloTargetPct >= 100` ditolak dengan HTTP 400.

## Praktik

Pada bagian praktik ini, kita membedah proyek offline **`kode/antrerapi-obs`** ([petunjuk ringkas di `kode/README.md`](kode/README.md)) baris demi baris. Semua kode berjalan lokal di mesin Anda menggunakan Node.js, TypeScript 7, NestJS 12, `@opentelemetry/sdk-trace-base` v2.12.0, dan Vitest 5 tanpa memerlukan server Prometheus, Grafana Tempo, atau OpenTelemetry Collector yang sedang menyala.

### Langkah 1 · Memeriksa struktur dan dependency proyek

Struktur folder `kode/` pada modul ini sebagai berikut:

```text
44-observability/
├── README.md
├── kode/
│   ├── README.md
│   ├── uji.ps1
│   └── antrerapi-obs/
│       ├── package.json
│       ├── pnpm-lock.yaml
│       ├── tsconfig.json
│       ├── tsconfig.build.json
│       ├── vitest.config.ts
│       ├── src/
│       │   ├── app.module.ts
│       │   ├── main.ts
│       │   ├── observability.controller.ts
│       │   └── observability.service.ts
│       └── test/
│           └── observability.spec.ts
└── solusi/
    ├── latihan-1/
    ├── latihan-2/
    ├── latihan-3/
    └── latihan-4/
```

Dependency dan script utama di `kode/antrerapi-obs/package.json` di-pin tanpa wildcard agar build selalu dapat direproduksi:

```json
{
  "name": "antrerapi-obs",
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
    "@opentelemetry/api": "1.10.0",
    "@opentelemetry/sdk-trace-base": "2.12.0",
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

Perhatikan bahwa proyek memakai `"type": "module"` (ESM), sehingga setiap impor lokal TypeScript di `src/` dan `test/` memakai ekstensi `.js` (seperti `./observability.service.js`). Konfigurasi `tsconfig.json` mengaktifkan `strict: true`, `moduleResolution: "nodenext"`, serta `experimentalDecorators` dan `emitDecoratorMetadata` yang dibutuhkan dependency injection NestJS.

Catatan akurasi: package `zod` tercantum pada template bersama `antrerapi-obs`, tetapi belum diimpor oleh kode sumber modul ini. Sementara itu, package OpenTelemetry yang aktif bekerja adalah `@opentelemetry/api` (`ROOT_CONTEXT`, `TraceFlags`, `trace`) dan `@opentelemetry/sdk-trace-base` (`BasicTracerProvider`, `InMemorySpanExporter`, `SimpleSpanProcessor`, `ReadableSpan`).

### Langkah 2 · Menyiapkan lifecycle OpenTelemetry SDK v2 dan graceful shutdown

`ObservabilityService` mengimplementasikan interface `OnModuleDestroy` dari NestJS agar `tracerProvider.shutdown()` dipanggil otomatis ketika aplikasi ditutup. Pada sisi bootstrap di `main.ts`, kita mengaktifkan `app.enableShutdownHooks()` agar sinyal sistem operasi seperti `SIGTERM` (saat pod Kubernetes dihentikan atau Cloud Run melakukan scale-down) memicu hook `OnModuleDestroy` tersebut.

```typescript
// File: src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
```

Inisialisasi `ObservabilityService` di `src/observability.service.ts` menyiapkan tiga hal: state penghitung metrik sederhana (`totalRequests`, `totalErrors`), array log in-memory untuk keperluan uji lab, dan pipeline OpenTelemetry SDK v2:

```typescript
// File: src/observability.service.ts
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ROOT_CONTEXT, TraceFlags, trace } from '@opentelemetry/api';
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
  type ReadableSpan,
} from '@opentelemetry/sdk-trace-base';
import { randomBytes } from 'node:crypto';

export interface StructuredLogEntry {
  level: 'info' | 'error';
  trace_id: string;
  message: string;
  context: Record<string, unknown>;
}

const TRACEPARENT_PATTERN = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;

@Injectable()
export class ObservabilityService implements OnModuleDestroy {
  private totalRequests = 0;
  private totalErrors = 0;
  private readonly logs: StructuredLogEntry[] = [];

  // Exporter in-memory: lab offline tanpa OTLP Collector. Di production ganti dengan OTLPTraceExporter.
  private readonly spanExporter = new InMemorySpanExporter();
  private readonly tracerProvider = new BasicTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(this.spanExporter)],
  });
  private readonly tracer = this.tracerProvider.getTracer('antrerapi-obs', '1.0.0');

  async onModuleDestroy(): Promise<void> {
    await this.tracerProvider.shutdown();
  }
```

Mengapa `InMemorySpanExporter` sangat membantu di lab ini? Karena ia benar-benar menjalankan mekanisme pembuatan `SpanContext`, hierarki parent-child, atribut span, dan siklus processor milik OpenTelemetry SDK — hanya tujuan pengirimannya saja yang diarahkan ke memori lokal alih-alih endpoint HTTP/gRPC OTLP. Saat beralih ke lingkungan staging atau production, kita memindahkan inisialisasi SDK ke file preload terpisah (`tracing.ts`) memakai `NodeSDK` dengan `BatchSpanProcessor` dan `OTLPTraceExporter`.

### Langkah 3 · Mem-parse W3C `traceparent` dan membuat span non-PII

`ObservabilityService` menyediakan helper `resolveTraceId` untuk ekstraksi cepat serta method utama `traceBookingOperation` yang membangun span nyata:

```typescript
// File: src/observability.service.ts
  resolveTraceId(traceparent?: string): string {
    if (traceparent) {
      const parts = traceparent.split('-');
      if (parts.length >= 2 && /^[0-9a-f]{32}$/i.test(parts[1]!)) {
        return parts[1]!;
      }
    }
    return randomBytes(16).toString('hex');
  }
```

Perhatikan beda ketat validasi antara kedua method: `resolveTraceId` hanya memeriksa segmen kedua berupa 32 karakter heksadesimal (sehingga string parsial tetap lolos), sedangkan `traceBookingOperation` mencocokkan seluruh format empat segmen via `TRACEPARENT_PATTERN` sebelum membangun `SpanContext` induk bertanda `isRemote: true`. Ketika header valid masuk, `span.spanContext().traceId` otomatis mewarisi `traceId` milik caller tetapi menghasilkan `spanId` unik baru untuk span `booking.trace`. Kita juga menyediakan helper `getFinishedSpans()` dan `resetSpans()` untuk inspeksi selama test otomatis.

### Langkah 4 · Menyaring PII di log terstruktur dan memformat metrik Prometheus

Setiap panggilan `traceBookingOperation` diteruskan ke `recordRedactedLog` dengan `traceId` yang sama. Method tersebut menaikkan `totalRequests` (serta `totalErrors` bila `isError` bernilai `true`), memeriksa setiap key terhadap `Set(['phone', 'email', 'authorization', 'token', 'secret'])` secara case-insensitive, dan mengganti nilai sensitif menjadi `'[REDACTED]'`. Setelah itu, `formatPrometheusMetrics()` merangkai counter menjadi teks standar `text/plain; version=0.0.4` yang siap di-scrape oleh Prometheus.

### Langkah 5 · Mengekspos endpoint HTTP dan kalkulasi SLO burn rate

Seluruh fitur dirangkai di `src/observability.controller.ts` dan didaftarkan bersama `ObservabilityService` di `src/app.module.ts`:

```typescript
// File: src/observability.controller.ts
import { Body, Controller, Get, Header, Headers, Post, Query } from '@nestjs/common';
import { ObservabilityService } from './observability.service.js';

@Controller()
export class ObservabilityController {
  constructor(private readonly obs: ObservabilityService) {}

  @Get('health/live')
  live() {
    return { status: 'ok' };
  }

  @Get('health/ready')
  ready() {
    return { status: 'ok', checks: { postgres: 'up', redis: 'up' } };
  }

  @Post('v1/obs/bookings/trace')
  traceBooking(
    @Headers('traceparent') traceparent: string | undefined,
    @Body() body: { tenantSlug: string; phone?: string },
  ) {
    const { traceId, log } = this.obs.traceBookingOperation(traceparent, body.tenantSlug, body);
    return { traceId, log };
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4')
  metrics() {
    return this.obs.formatPrometheusMetrics();
  }

  @Get('v1/obs/slo-burn-rate')
  burnRate(@Query('slo') slo = '99.5', @Query('errorRate') errorRate = '0.2') {
    return this.obs.calculateBurnRate(Number(slo), Number(errorRate));
  }
}
```

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { ObservabilityController } from './observability.controller.js';
import { ObservabilityService } from './observability.service.js';

@Module({
  controllers: [ObservabilityController],
  providers: [ObservabilityService],
})
export class AppModule {}
```

Ada dua detail perilaku NestJS yang perlu diperhatikan: pertama, `@Post('v1/obs/bookings/trace')` mengembalikan status HTTP **201 Created** secara default (bukan 200). Kedua, decorator `@Header('Content-Type', 'text/plain; version=0.0.4')` pada endpoint `/metrics` memastikan Prometheus parser menerima respons sebagai format eksposisi teks klasik tanpa mencoba mem-parse JSON.

### Langkah 6 · Memverifikasi dengan test integrasi Vitest dan Supertest

File `test/observability.spec.ts` menguji seluruh alur secara end-to-end menggunakan `@nestjs/testing` dan Supertest: mengirim `traceparent` valid bersama nomor telepon contoh `'081234567890'`, memastikan korelasi `traceId` antara respons HTTP, log terstruktur, dan span OpenTelemetry nyata (`obs.getFinishedSpans()`), memastikan nomor telepon tidak muncul di atribut span maupun log, mengecek `/health/live`, `/health/ready`, `/metrics`, serta memicu `alertFiring: true` saat `slo=99.5&errorRate=8` (burn rate `16`).

```typescript
// File: test/observability.spec.ts
    const obs = app.get(ObservabilityService);
    const spans = obs.getFinishedSpans();
    const bookingSpan = spans.find((s) => s.name === 'booking.trace');
    expect(bookingSpan).toBeDefined();
    expect(bookingSpan!.spanContext().traceId).toBe(traceId);
    expect(bookingSpan!.attributes['tenant.slug']).toBe('salon-cantik');
    expect(JSON.stringify(bookingSpan!.attributes)).not.toContain('081234567890');
```

Perhatikan betapa pentingnya assertion terakhir: `expect(JSON.stringify(bookingSpan!.attributes)).not.toContain('081234567890')`. Pengujian semacam ini menjadi jaring pengaman otomatis di CI agar perubahan kode di masa depan tidak secara tidak sengaja menyelipkan data pribadi ke dalam atribut span.

### Menjalankan dan menguji

Jalankan skrip verifikasi lengkap dari root folder modul `03-nestjs/bagian-5-devops/44-observability` di PowerShell (skrip `kode/uji.ps1` menjalankan `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run typecheck`, dan `pnpm test` secara berurutan):

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
> antrerapi-obs@0.1.0 build ...\03-nestjs\bagian-5-devops\44-observability\kode\antrerapi-obs
> tsc -p tsconfig.build.json

> antrerapi-obs@0.1.0 typecheck ...\03-nestjs\bagian-5-devops\44-observability\kode\antrerapi-obs
> tsc --noEmit

> antrerapi-obs@0.1.0 test ...\03-nestjs\bagian-5-devops\44-observability\kode\antrerapi-obs
> vitest run

 Test Files  1 passed (1)
      Tests  1 passed (1)

LULUS antrerapi-obs
```

Untuk menjalankan keempat test solusi latihan secara langsung dengan runner bawaan Node.js:

```powershell
node --test .\solusi\latihan-1\trace-context-propagator.test.ts
node --test .\solusi\latihan-2\pino-pii-redactor.test.ts
node --test .\solusi\latihan-3\red-metrics-registry.test.ts
node --test .\solusi\latihan-4\slo-burn-rate.test.ts
```

## Konvensi & best practice production

Menerapkan observability di production bukan sekadar memasang SDK, melainkan membangun disiplin operasional yang menjaga performa, biaya, dan privasi.

| Komponen | Simulasi lab offline (`kode/antrerapi-obs`) | Pengganti live production |
|---|---|---|
| Trace exporter | `InMemorySpanExporter` + `SimpleSpanProcessor` | `OTLPTraceExporter` + `BatchSpanProcessor` → OpenTelemetry Collector |
| Inisialisasi SDK | Di dalam provider NestJS (`ObservabilityService`) | File preload terpisah (`tracing.ts`) yang dimuat sebelum `@nestjs/core` |
| Structured logging | Array `this.logs` + redaction key level-1 | `nestjs-pino` (`pino-http`) streaming NDJSON ke `stdout` dengan `fast-redact` |
| Health checks | Payload JSON statis pada `/health/ready` | `@nestjs/terminus` dengan timeout probe nyata ke PostgreSQL dan Redis |
| Metrics | Counter manual tanpa label di memori | `@opentelemetry/sdk-metrics` atau `prom-client` (RED counter + histogram) |
| Visualisasi & alerting | Endpoint JSON burn rate satu jendela | Prometheus/Grafana dengan alert multiwindow multi-burn-rate |

> [!IMPORTANT]
> **Di production:** inisialisasi OpenTelemetry SDK (misalnya file `tracing.ts` yang di-compile menjadi `dist/tracing.js`) **wajib dijalankan sebelum mengimpor `@nestjs/core`**, Express, Prisma, maupun driver HTTP/Redis/NATS. Gunakan flag startup Node.js `node --import ./dist/tracing.js dist/main.js` agar modul auto-instrumentation dapat melakukan monkey-patching terhadap modul-modul tersebut sebelum cache modul ESM/CJS terkunci. Jika SDK baru dinyalakan di dalam constructor NestJS, trace otomatis untuk HTTP masuk, query Prisma, dan antrean BullMQ tidak akan menempel.

Berikut konvensi tambahan yang dijaga tim backend profesional:

- **Gunakan OpenTelemetry Collector sebagai perantara.** Mengirim telemetri ke Collector (bukan langsung ke SaaS vendor) memusatkan kredensial API, kompresi, retry, sampling berbasis ekor (tail-based sampling agar 100% trace error tetap tersimpan sambil mengambil hanya 5% trace sukses), serta pembersihan PII tambahan melalui processor sebelum data meninggalkan cluster.
- **Pertahankan konsistensi nama metrik Prometheus.** Pakai `snake_case`, awalan namespace aplikasi (`antrerapi_`), satuan dasar (`_seconds`, `_bytes`), dan akhiran `_total` untuk counter monotonik.
- **Terapkan graceful shutdown dengan deadline.** Selalu panggil `app.enableShutdownHooks()` dan pastikan `tracerProvider.shutdown()` serta `meterProvider.shutdown()` memiliki batas waktu flush yang lebih pendek dari `terminationGracePeriodSeconds` Kubernetes agar pod tidak di-kill dengan `SIGKILL` sebelum batch span terakhir terkirim.
- **Pisahkan error bisnis dari error SLI.** Status `409 Conflict` akibat dua pelanggan berebut slot booking yang sama (aturan BR-10) adalah perilaku bisnis yang benar, bukan gangguan ketersediaan. Jangan menghitungnya sebagai error `5xx` pada SLI ketersediaan API atau alert burn rate.

## Kesalahan umum (anti-pattern)

### 1. Mengimpor `@nestjs/core` sebelum inisialisasi OpenTelemetry SDK

```typescript
// Pseudo-code (salah): modul aplikasi sudah ter-load sebelum OTel menempel
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { startOtel } from './tracing.js';

async function bootstrap() {
  startOtel(); // Terlambat: modul HTTP dan Prisma sudah di-cache
  const app = await NestFactory.create(AppModule);
  await app.listen(3000);
}
```

Akibatnya: auto-instrumentation gagal mem-patch modul HTTP, Prisma, atau Redis yang sudah terlanjur dievaluasi saat `import`. Request tetap dilayani normal tanpa error startup, tetapi dashboard trace tampak kosong atau kehilangan span database dan antrean.

```powershell
# Benar: muat modul OTel terlebih dahulu lewat flag --import Node.js
node --import ./dist/tracing.js ./dist/main.js
```

### 2. Menjadikan `tenantId` atau `bookingId` sebagai label metrik Prometheus

```typescript
// Pseudo-code (salah): dimensi label ber-kardinalitas tak terbatas
httpRequestsCounter.add(1, {
  route: req.originalUrl, // memuat UUID booking seperti /v1/bookings/9f1c...
  tenant_id: req.tenantId,
  booking_id: booking.id,
});
```

Akibatnya: setiap booking dan setiap tenant baru menciptakan time series baru di TSDB Prometheus. Memori server Prometheus melonjak drastis (OOM kill), query dashboard Grafana menjadi lambat, dan biaya penyimpanan membengkak.

```typescript
// Pseudo-code (benar): label metrik rendah kardinalitas; ID spesifik masuk ke span/log
httpRequestsCounter.add(1, {
  route: '/v1/bookings/:id',
  method: req.method,
  status_code: String(res.statusCode),
});
span.setAttribute('tenant.slug', req.tenantSlug);
```

### 3. Memasukkan pengecekan database ke endpoint `/health/live`

```typescript
// Pseudo-code (salah): liveness probe bergantung pada PostgreSQL eksternal
@Get('health/live')
async live() {
  await this.prisma.$queryRaw`SELECT 1`;
  return { status: 'ok' };
}
```

Akibatnya: saat PostgreSQL mengalami failover atau jeda jaringan singkat selama beberapa detik, seluruh replica container dianggap mati dan di-restart serentak oleh Kubernetes. Badai restart tersebut memperparah beban koneksi database justru ketika database sedang berusaha pulih.

```typescript
// Pseudo-code (benar): liveness ringan; cek dependency hanya di readiness
@Get('health/live')
live() {
  return { status: 'ok' };
}

@Get('health/ready')
async ready() {
  return this.health.check([() => this.prismaHealth.pingCheck('postgres')]);
}
```

### 4. Menulis data pribadi mentah ke log atau atribut span dan menyimpan log di heap

```typescript
// Pseudo-code (salah): kebocoran PII dan potensi memory leak
this.logger.log({ traceId, body: req.body }); // memuat phone, email, token mentah
span.setAttribute('customer.phone', req.body.phone);
this.logs.push({ message: 'Booking dibuat', body: req.body }); // heap terus tumbuh
```

Akibatnya: nomor HP, email, atau header `Authorization` tersimpan di server log dan trace backend sehingga melanggar prinsip pelindungan data pribadi (UU PDP). Selain itu, array in-memory yang terus di-`push` di production akan menghabiskan heap Node.js hingga crash.

```typescript
// File: src/observability.service.ts (pola redaction non-PII sebelum export)
    const sensitiveKeys = new Set(['phone', 'email', 'authorization', 'token', 'secret']);
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawContext)) {
      sanitized[key] = sensitiveKeys.has(key.toLowerCase()) ? '[REDACTED]' : value;
    }
```

Di production, ganti penyimpanan array `this.logs` dengan streaming NDJSON via Pino ke `stdout` yang dikonfigurasi dengan opsi `redact` (`fast-redact`), termasuk wildcard bersarang seperti `**.phone` dan `req.headers.authorization`.

### 5. Memakai API `addSpanProcessor()` gaya v1 pada SDK v2 dan lupa `shutdown()`

```typescript
// Pseudo-code (salah): API v1 dihapus di @opentelemetry/sdk-trace-base v2.x
const provider = new BasicTracerProvider();
provider.addSpanProcessor(new SimpleSpanProcessor(exporter)); // TypeError / error compile
```

Akibatnya: build TypeScript gagal pada `@opentelemetry/sdk-trace-base` v2.12.0 karena method `addSpanProcessor` sudah dihapus. Selain itu, aplikasi yang tidak memanggil `provider.shutdown()` saat `OnModuleDestroy` berisiko kehilangan batch span terakhir ketika proses dihentikan saat deployment bergilir.

```typescript
// File: src/observability.service.ts (benar: API v2 + shutdown hook)
  private readonly spanExporter = new InMemorySpanExporter();
  private readonly tracerProvider = new BasicTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(this.spanExporter)],
  });
  private readonly tracer = this.tracerProvider.getTracer('antrerapi-obs', '1.0.0');

  async onModuleDestroy(): Promise<void> {
    await this.tracerProvider.shutdown();
  }
```

> [!WARNING]
> **Jebakan:** Jangan tertipu oleh status `200 OK` pada halaman pengujian lokal saat `InMemorySpanExporter` aktif. Exporter in-memory tidak memvalidasi jaringan, TLS, autentikasi header OTLP, maupun batas ukuran batch di OpenTelemetry Collector. Selain itu, memakai `SimpleSpanProcessor` di trafik tinggi akan memblokir alur ekspor per span; pastikan environment staging memakai `BatchSpanProcessor` dan `OTLPTraceExporter` sungguhan sebelum rilis ke production.

## Di dunia nyata

Bayangkan skenario insiden nyata pada **AntreRapi (PT Antre Rapi Nusantara)** di akhir pekan ketika dua tenant besar (`salon-melati` di Jakarta dan `klinik-senja` di Jayapura) menjalankan promo musiman bersamaan.

Pukul 14:05 WIB, alert burn rate multiwindow menyala di kanal on-call karena laju error `5xx` pada `POST /v1/bookings` dan timeout pada alur notifikasi melonjak menembus burn rate **14,4×** (lebih tinggi dari anggaran 0,5% pada SLO 99,5%). Berkat tiga pilar observability yang terhubung, insinyur piket tidak perlu lagi login SSH ke banyak container:

1. **Triage lewat Grafana (Metrics RED):** Grafik menunjukkan rate request naik 3× lipat, namun error hanya terkonsentrasi pada lonjakan durasi p99 endpoint konfirmasi DP, bukan kegagalan query ketersediaan slot. Metrik tetap ringan dan responsif selama lonjakan karena label hanya memakai `route`, `method`, dan `status_code`.
2. **Isolasi lewat Tempo (Distributed Tracing):** Dari salah satu trace lambat pada rentang 14:00–14:05 WIB, terlihat span `booking.trace` selesai dalam 190 ms di API, tetapi span turunan di `notification-service` menunggu 4.800 ms saat melakukan panggilan keluar ke gateway WhatsApp karena pool HTTP eksternal jenuh dan retry belum dibatasi jitter.
3. **Investigasi detail lewat Loki (Structured Logs):** Menyalin `trace_id` dari trace tersebut langsung menampilkan seluruh baris log JSON terurut dari API, relay outbox, BullMQ, hingga `notification-service`. Atribut `tenant.slug` memastikan insiden berpusat pada tenant yang menjalankan kampanye promo masif (efek noisy neighbor), sementara seluruh nomor HP dan email pelanggan tetap aman tampil sebagai `"[REDACTED]"` sehingga insinyur dapat membagikan potongan log ke laporan post-mortem tanpa melanggar kewajiban pelindungan data pribadi (UU PDP).

Hasilnya, waktu diagnosis akar masalah (**MTTR**) turun dari puluhan menit tebak-tebakan menjadi kurang dari lima menit, dan tim segera tahu tindakan mitigasi paling tepat (mengatur concurrency limit per tenant pada worker notifikasi serta circuit breaker gateway).

## Latihan

Kerjakan keempat latihan berjenjang di bawah ini secara mandiri tanpa membuka folder `solusi/` terlebih dahulu. Setiap solusi dilengkapi file uji mandiri yang dapat dijalankan dengan `node --test`.

1. **[Dasar] Trace Context Propagator** — Buat fungsi `extractTraceId(traceparent: string): string` yang memisahkan header W3C `traceparent`, memvalidasi bahwa `trace-id` terdiri dari tepat 32 karakter heksadesimal, dan melempar error jelas jika formatnya tidak valid. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-1\trace-context-propagator.test.ts` lulus (1 passed, 0 failed) dan input `'00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01'` mengembalikan `'4bf92f3577b34da6a3ce929d0e0e4736'`.
2. **[Dasar] Pino PII Redactor** — Implementasikan fungsi `redactPii(record: Record<string, unknown>)` yang menyensor key sensitif (`phone`, `email`, `authorization`) secara case-insensitive menjadi `'[REDACTED]'` sambil mempertahankan field non-PII seperti `tenant`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-2\pino-pii-redactor.test.ts` lulus (1 passed, 0 failed) dan objek keluaran mempertahankan `tenant` asli sembari mengganti `phone` serta `email` menjadi `'[REDACTED]'`.
3. **[Menengah] RED Metrics Registry** — Bangun class `RedRegistry` dengan method `observe(statusCode: number)` (menghitung error hanya untuk status `>= 500`) dan `exportText()` yang mengembalikan metrik `http_requests_total` serta `http_errors_total` dalam format teks Prometheus. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-3\red-metrics-registry.test.ts` lulus (1 passed, 0 failed) dan setelah mengamati status `200` dan `503`, `exportText()` mengembalikan `'http_requests_total 2\nhttp_errors_total 1'`.
4. **[Tantangan] SLO Burn Rate Alert** — Tulis fungsi `shouldAlertBurnRate(sloPct: number, observedErrorPct: number): boolean` yang menghitung error budget (`100 - sloPct`) dan burn rate (`observedErrorPct / budget`), lalu mengembalikan `true` hanya ketika burn rate melebihi `14`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-4\slo-burn-rate.test.ts` lulus (1 passed, 0 failed), mengembalikan `false` untuk `(99.5, 0.5)` dan `true` untuk `(99.5, 7.5)`.

## Ringkasan

- Tiga pilar observability (metrics, logs, traces) saling melengkapi: metrik mendeteksi anomali, trace melokalisasi bottleneck lintas service, dan structured log memberikan detail kejadian lewat korelasi `trace_id`.
- Header W3C `traceparent` (`version-traceId-parentId-traceFlags`) membawa konteks trace lintas HTTP, BullMQ, dan NATS; di production gunakan propagator resmi SDK agar edge case seperti ID all-zero dan flag sampling tertangani dengan benar.
- `@opentelemetry/sdk-trace-base` v2 mewajibkan pendaftaran processor melalui opsi konstruktor `spanProcessors` (method `addSpanProcessor()` sudah dihapus) dan selalu memanggil `tracerProvider.shutdown()` melalui hook `OnModuleDestroy`.
- `InMemorySpanExporter` dengan `SimpleSpanProcessor` pada proyek `kode/antrerapi-obs` adalah substitusi offline untuk lab; di production ganti dengan `BatchSpanProcessor`, `OTLPTraceExporter`, dan OpenTelemetry Collector, serta muat SDK sebelum mengimpor `@nestjs/core`.
- Seluruh field PII (`phone`, `email`, `authorization`, `token`, `secret`) wajib di-redact sebelum ditulis ke log maupun sebelum dilampirkan ke atribut span demi menjaga privasi dan kepatuhan UU PDP.
- Metrik RED Prometheus harus memakai label ber-kardinalitas rendah (`route`, `method`, `status_code`); jangan pernah memasang `tenantId`, `userId`, atau `bookingId` sebagai label metrik.
- Pisahkan `/health/live` (kesehatan proses) dari `/health/ready` (kesiapan dependency seperti PostgreSQL dan Redis), lalu pantau kualitas layanan dengan error budget dan alert SLO burn rate (`> 14×` untuk page cepat pada SLO 99,5%).

## Referensi resmi

- [OpenTelemetry Documentation — Node.js Getting Started](https://opentelemetry.io/docs/languages/js/getting-started/nodejs/)
- [OpenTelemetry Documentation — JavaScript Exporters (OTLP)](https://opentelemetry.io/docs/languages/js/exporters/)
- [OpenTelemetry Collector Documentation](https://opentelemetry.io/docs/collector/)
- [OpenTelemetry Semantic Conventions — URL Attributes](https://opentelemetry.io/docs/specs/semconv/attributes-registry/url/)
- [W3C Trace Context Specification (`traceparent`)](https://www.w3.org/TR/trace-context/)
- [NestJS Documentation — Terminus Health Checks](https://docs.nestjs.com/recipes/terminus)
- [Pino Documentation — Log Redaction](https://getpino.io/#/docs/redaction)
- [Prometheus Documentation — Exposition Formats](https://prometheus.io/docs/instrumenting/exposition_formats/)
- [Prometheus Documentation — Metric and Label Naming Best Practices](https://prometheus.io/docs/practices/naming/)
- [Kubernetes Documentation — Configure Liveness, Readiness and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [Google SRE Workbook — Chapter 5: Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)

## Checkpoint capstone

Terapkan konsep modul ini pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md) untuk memenuhi acceptance criteria **Milestone M4**:

- [ ] Trace OpenTelemetry tersambung dalam satu `trace_id` dari HTTP → Prisma → BullMQ → NATS → `notification-service`, dengan SDK diinisialisasi sebelum `@nestjs/core` dan dikirim lewat OTLP ke Collector/Tempo.
- [ ] Structured log Pino memuat `trace_id` di setiap baris JSON dan melakukan redaction otomatis pada `phone`, `email`, `authorization`, serta secret tenant.
- [ ] Metrik RED Prometheus diekspos di `/metrics` per endpoint dengan label ber-kardinalitas rendah (tanpa `tenantId` maupun `bookingId`).
- [ ] Endpoint `/health/live` dan `/health/ready` terpisah memakai `@nestjs/terminus` (PostgreSQL dan Redis hanya diperiksa di readiness).
- [ ] SLO ketersediaan API `99,5%` terdokumentasi di dashboard beserta minimal satu alert burn rate multiwindow.
- [ ] Seluruh pengujian modul lulus lokal melalui `pwsh -NoProfile -File .\kode\uji.ps1` dan keempat latihan lulus dengan `node --test`.

---

← [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [45 · Kubernetes](../45-kubernetes/README.md) →
