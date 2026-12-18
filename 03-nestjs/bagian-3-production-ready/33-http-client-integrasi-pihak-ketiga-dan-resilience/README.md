# Modul 33 · HTTP client, integrasi pihak ketiga & resilience

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [Modul 32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md)

Di modul sebelumnya, Anda sudah memisahkan pekerjaan internal AntreRapi (PT Antre Rapi Nusantara) ke queue dan outbox agar transaksi booking tetap cepat. Namun sistem SaaS reservasi tidak hidup sendirian: aplikasi harus memanggil payment gateway untuk menagih uang muka (DP) booking dan langganan tenant, mengirim pengingat lewat WhatsApp Cloud API, serta menerima notifikasi balik berupa webhook ketika pelanggan menyelesaikan pembayaran. Di titik inilah aplikasi Anda bersentuhan dengan jaringan luar yang latensinya tidak bisa ditebak dan ketersediaannya berada di luar kendali tim Anda.

Modul ini membahas cara membangun klien HTTP keluar yang tangguh menggunakan pola resilience—timeout eksplisit, retry selektif dengan exponential backoff, dan circuit breaker—serta cara menerima webhook secara aman melalui verifikasi signature constant-time, perlindungan raw body, dan deduplikasi idempotent. Semua pola tersebut dipraktikkan langsung pada proyek `antrerapi-resilience` berbasis NestJS 12 dan Node.js 26, lengkap dengan test deterministik menggunakan clock dan transport yang dapat di-override.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan `fetch` bawaan Node.js 26 (`AbortSignal.timeout`) dengan `@nestjs/axios` berdasarkan kebutuhan streaming, interceptor, tipe kembalian (Promise vs Observable), dan jejak dependency.
2. Menerapkan batas waktu ([timeout](../../../05-lampiran/glosarium.md#timeout)) eksplisit pada panggilan HTTP keluar menggunakan `AbortController` dan `AbortSignal` agar koneksi lambat tidak menguras memori atau event loop.
3. Merancang kebijakan [retry](../../../05-lampiran/glosarium.md#retry) selektif dengan exponential [backoff](../../../05-lampiran/glosarium.md#backoff) yang hanya mengulang gangguan sementara (`408`, `429`, `5xx`, dan timeout jaringan) serta menyertakan `Idempotency-Key` pada mutasi keluar.
4. Mengimplementasikan [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker) tiga status (`CLOSED`, `OPEN`, `HALF_OPEN`) dengan clock yang dapat dikendalikan saat test dan memetakan kegagalannya ke respons `503` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457), serta menghubungkannya dengan library `cockatiel` untuk kebutuhan production.
5. Mengamankan endpoint [webhook](../../../05-lampiran/glosarium.md#webhook) dengan mengaktifkan `rawBody`, memverifikasi [signature](../../../05-lampiran/glosarium.md#signature) SHA-512/[HMAC](../../../05-lampiran/glosarium.md#hmac) secara constant-time (`crypto.timingSafeEqual`), menegakkan [idempotency](../../../05-lampiran/glosarium.md#idempotency), dan memisahkan proses berat ke queue asinkron agar respons selesai di bawah 2 detik.

## Konsep

### Masalah yang diselesaikan

Bayangkan Jumat sore di akhir pekan gajian: puluhan pelanggan salon dan barbershop yang memakai **AntreRapi (PT Antre Rapi Nusantara)** sedang membayar DP booking secara bersamaan. Tiba-tiba layanan payment gateway mengalami degradasi—setiap request ke endpoint transaksi tidak langsung menolak, melainkan menggantung selama 60 hingga 120 detik sebelum putus, atau membalas `503 Service Unavailable`.

Jika service NestJS Anda memanggil gateway dengan `fetch(url)` polos tanpa timeout, setiap request pelanggan yang masuk akan membuka socket keluar dan menahannya tetap hidup. Dalam hitungan menit, ratusan atau ribuan promise menggantung di memori, connection pool database yang ditahan sebelum panggilan HTTP ikut tersumbat, dan bahkan endpoint internal lain seperti pengecekan jadwal ikut melambat karena event loop serta memori proses tertekan. Masalah kedua muncul ketika developer menambahkan retry secara membabi buta: mengulang request `400 Bad Request` karena nominal atau format `order_id` salah hanya membakar kuota API dan memperlambat error ke pengguna, sedangkan mengulang `503` tanpa jeda dan tanpa circuit breaker justru membanjiri gateway yang sedang sekarat (*retry storm*).

Di sisi sebaliknya, ketika pembayaran berhasil, payment gateway mengirimkan HTTP POST ke endpoint webhook AntreRapi. Tanpa verifikasi signature yang benar, siapa pun yang menebak URL webhook dapat mengirim payload palsu seolah-olah booking senilai Rp500.000 sudah dibayar. Tanpa perbandingan signature yang *constant-time*, penyerang bisa mengukur perbedaan waktu respons dalam skala mikrodetik untuk menebak hash valid (*timing attack*). Dan tanpa deduplikasi idempotent, pengiriman ulang webhook yang sama sebanyak dua atau tiga kali—perilaku normal setiap gateway saat mengalami gangguan jaringan—akan memicu perubahan status ganda atau pengiriman pesan WhatsApp konfirmasi berkali-kali ke pelanggan.

Untuk mengatasi seluruh rangkaian risiko ini secara terstruktur, kita membagi arsitektur integrasi pihak ketiga menjadi dua jalur yang jelas: jalur keluar (*outbound*) yang dilindungi timeout, retry selektif, dan circuit breaker, serta jalur masuk (*inbound* webhook) yang dilindungi verifikasi kriptografis, deduplikasi, dan pelepasan tugas berat ke queue.

```mermaid
flowchart LR
    C[Client / AntreRapi UI] -->|POST /v1/payments/charge| CTRL[ResilienceController]
    CTRL --> RC[ResilientClientService]
    RC -->|CLOSED / HALF_OPEN + Timeout| GW[Payment Gateway]
    RC -->|OPEN: Fail-fast 503| CTRL
    GW -->|POST /v1/payments/webhooks/payment| WH[WebhookService]
    WH -->|1. Cek SHA-512 timingSafeEqual| AUTH{Valid?}
    AUTH -->|Tidak: 401| GW
    AUTH -->|Ya: 2. Cek Dedupe Key| DEDUPE{Duplikat?}
    DEDUPE -->|Ya: 200 duplicate=true| GW
    DEDUPE -->|Tidak: Update + Queue| Q[Async Worker / Outbox]
```

### Memilih HTTP client: `fetch` bawaan Node.js 26 vs `@nestjs/axios`

Di ekosistem NestJS, pertanyaan pertama saat mengintegrasikan API eksternal adalah apakah kita harus memasang `@nestjs/axios` (`HttpModule`) atau cukup memakai `fetch` bawaan Node.js 26. Keduanya valid, tetapi membawa karakteristik arsitektur yang berbeda.

**`fetch` bawaan Node.js 26** didukung oleh mesin HTTP Undici di balik layar tanpa menambah satu pun dependency eksternal di `package.json`. API-nya berbasis `Promise` standar Web, mendukung `AbortSignal.timeout(ms)` dan `AbortController` secara native, serta langsung selaras dengan alur `async`/`await` di NestJS dan library resilience modern seperti `cockatiel`. Kelemahannya, `fetch` tidak melempar exception pada status HTTP `4xx` atau `5xx` (Anda wajib memeriksa `response.ok` atau `response.status`), dan tidak memiliki sistem *interceptor* terpusat bawaan seperti Axios—walaupun di NestJS hal itu mudah diganti dengan service wrapper atau abstraksi transport.

**`@nestjs/axios`** membungkus library Axios ke dalam sistem modul NestJS dan mengembalikan `Observable` dari RxJS alih-alih `Promise`. Pendekatan ini terasa familiar bagi tim yang sudah terbiasa mengolah stream dengan operator RxJS (`retry`, `timeout`, `catchError`, `firstValueFrom`) atau membutuhkan *request/response interceptor* bergaya Axios untuk menyisipkan header otentikasi dan logging di satu tempat. Namun, memakai `@nestjs/axios` berarti menambah dependency Axios, harus mengonversi `Observable` ke `Promise` dengan `firstValueFrom` di hampir setiap pemanggilan controller/service standar, dan tetap memerlukan konfigurasi timeout eksplisit (karena Axios secara default memiliki `timeout: 0` yang berarti tanpa batas waktu).

| Aspek | `fetch` (Node.js 26 native) | `@nestjs/axios` (`HttpModule`) |
|---|---|---|
| Dependency tambahan | Tidak ada (built-in runtime) | Membutuhkan `axios` dan `@nestjs/axios` |
| Tipe kembalian | `Promise<Response>` | `Observable<AxiosResponse>` |
| Mekanisme timeout | `AbortSignal.timeout(ms)` / `AbortController` | Opsi `timeout` di config Axios atau operator RxJS |
| Perilaku status `4xx`/`5xx` | Resolve normal; wajib cek `res.status` | Otomatis reject (`AxiosError`) |
| Kemudahan mocking di test | Sangat mudah dengan inject fungsi transport | Perlu mock `HttpService` dan bungkus `of(...)` RxJS |

Untuk codebase baru berbasis Node.js 26 dan NestJS 12 seperti **AntreRapi**, `fetch` yang dibungkus dalam service khusus (atau abstraksi `HttpTransportFn` seperti di proyek `kode/antrerapi-resilience`) menjadi pilihan default yang paling ringan, mudah diuji tanpa kerumitan RxJS, dan langsung kompatibel dengan standar Web API. Pilih `@nestjs/axios` hanya jika tim Anda memang sudah membangun pipeline berbasis RxJS atau mengandalkan fitur interceptor Axios yang kompleks di banyak modul sekaligus.

### Timeout eksplisit dan propagasi pembatalan

**Timeout** adalah batas waktu maksimum yang diberikan aplikasi untuk menunggu sebuah operasi I/O selesai sebelum membatalkannya secara paksa. Tanpa timeout, satu downstream yang mengalami *TCP blackhole* atau *thread starvation* akan menahan koneksi terbuka hingga batas OS atau proxy tercapai.

Penting untuk membedakan dua jenis timeout pada panggilan HTTP keluar:

1. **Connection timeout:** waktu maksimum menunggu *TCP/TLS handshake* berhasil terhubung ke server tujuan. Jika IP gateway tidak merespons sama sekali, koneksi harus putus cepat (misalnya 2–3 detik).
2. **Request/Response timeout (overall timeout):** waktu maksimum dari awal request dikirim hingga seluruh header dan body respons selesai diterima. Untuk panggilan ke payment gateway atau WhatsApp Cloud API di jalur sinkron, batas **5 detik** (`5000` ms) adalah angka awal yang sehat.

Di Node.js 26, cara paling ringkas memasang overall timeout pada `fetch` adalah `AbortSignal.timeout(5000)`. Namun ketika Anda perlu menggabungkan timeout dengan sinyal pembatalan dari pemanggil lain (misalnya saat request HTTP klien terputus atau NestJS sedang *graceful shutdown*), Anda dapat menggunakan `AbortController` secara eksplisit atau `AbortSignal.any([...])`.

Perhatikan pola penggunaan `AbortController` pada solusi Latihan 1 yang membuktikan mekanisme pembatalan bersih tanpa kebocoran timer:

```typescript
// File: solusi/latihan-1/timeout-abort.test.ts
export async function runWithTimeout<T>(work: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timeout')), timeoutMs);
  try {
    return await work(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
```

Dua hal krusial pada potongan di atas: pertama, `controller.abort(reason)` mengirimkan alasan kegagalan yang jelas (`Request timeout`) agar log dan metrik bisa membedakan error timeout dari error jaringan lain; kedua, `clearTimeout(timer)` wajib diletakkan di blok `finally` agar timer langsung dibersihkan begitu `work` selesai lebih cepat dari `timeoutMs`, mencegah penumpukan timer aktif di event loop.

### Retry selektif, exponential backoff, dan jitter

Tidak semua kegagalan layak diulang. Prinsip pertama dari **retry** adalah mengklasifikasikan error menjadi dua kelompok: **transient fault** (gangguan sementara yang berpeluang berhasil jika dicoba lagi) dan **permanent fault** (kesalahan yang hasilnya akan tetap sama seberapa pun sering diulang).

Status HTTP yang termasuk gangguan sementara dan layak di-retry adalah:

- `408 Request Timeout`: server tujuan menutup koneksi karena klien dianggap terlalu lambat mengirim payload.
- `429 Too Many Requests`: gateway membatasi laju request (*rate limit*); jika gateway mengirim header `Retry-After`, hormati durasi jedanya.
- `500`, `502`, `503`, `504` (`5xx`): error internal sementara, bad gateway, layanan sedang penuh/maintenance singkat, atau gateway timeout di sisi vendor.
- Error jaringan tingkat transport (`ECONNRESET`, `ETIMEDOUT`, `EAI_AGAIN`, atau `AbortError` akibat timeout).

Sebaliknya, status **`400 Bad Request`**, **`401 Unauthorized`**, **`403 Forbidden`**, **`404 Not Found`**, dan **`422 Unprocessable Entity`** adalah kesalahan permanen pada request atau kredensial Anda. Mengulang request `400` sebanyak tiga kali hanya menambah latensi tiga kali lipat bagi pengguna dan berisiko membuat akun API AntreRapi terkena blokir rate limit oleh vendor. Di proyek `antrerapi-resilience`, aturan klasifikasi ini ditegakkan secara eksplisit di `ResilientClientService` dan diuji ulang secara terisolasi pada Latihan 2 (`isRetryableStatus`).

Ketika retry memang perlu dilakukan, jangan langsung menembak ulang dalam `0` milidetik. Jika 200 tenant mengirim request saat gateway baru saja pulih, retry serentak tanpa jeda akan menciptakan gelombang trafik kedua yang langsung menjatuhkan gateway lagi (*thundering herd problem*). Gunakan **exponential backoff**—menggandakan jeda di setiap percobaan, misalnya `500 ms` lalu `1000 ms` lalu `2000 ms`—dan tambahkan **jitter** (variasi acak kecil, misalnya ±20% atau *full jitter*) agar percobaan ulang dari ratusan request menyebar merata sepanjang waktu.

Selain itu, pertimbangkan risiko **non-idempotent mutation**. Jika panggilan `POST /snap/v1/transactions` atau `POST /refund` sebenarnya sudah diproses oleh payment gateway, tetapi respons `200 OK`-nya hilang di tengah jalan karena timeout jaringan, maka retry tanpa pengaman bisa membuat tagihan atau refund ganda. Karena itu, selalu kirimkan header `Idempotency-Key` (atau `order_id` unik per transaksi) pada setiap mutasi keluar agar vendor mengenali percobaan ulang sebagai operasi yang sama.

### Circuit breaker dan integrasi Cockatiel di production

Retry membantu menghadapi gangguan sesaat yang berlangsung ratusan milidetik hingga beberapa detik. Namun, jika payment gateway benar-benar mati selama 5 menit, retry justru memperburuk keadaan: setiap request pelanggan yang datang masih mencoba menunggu timeout 5 detik × 3 percobaan = 15 detik sebelum akhirnya gagal. Akibatnya, antrean request menumpuk di server AntreRapi dan menyebar ke seluruh aplikasi (*cascading failure*).

Di sinilah **circuit breaker** bekerja layaknya sekering listrik. Alih-alih terus memanggil layanan yang jelas-jelas sedang down, circuit breaker memantau tingkat kegagalan dan memutus panggilan secara lokal (*fail-fast*) begitu ambang batas terlampaui. State machine circuit breaker memiliki tiga status:

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: Kegagalan beruntun >= threshold
    OPEN --> HALF_OPEN: Cooldown selesai
    HALF_OPEN --> CLOSED: Request percobaan sukses
    HALF_OPEN --> OPEN: Request percobaan gagal
```

- **`CLOSED`:** kondisi normal. Semua request diteruskan ke gateway. Jika request berhasil, penghitung kegagalan beruntun di-reset ke `0`. Jika seluruh percobaan retry habis dan tetap gagal (atau melempar exception jaringan), penghitung bertambah; bila mencapai `failureThreshold` (misalnya 3 kali berturut-turut), status berpindah ke `OPEN` dan timestamp `openedAtMs` dicatat.
- **`OPEN`:** kondisi sekering putus. Setiap request baru langsung ditolak seketika (`< 1 ms`) dengan HTTP `503 Service Unavailable` berformat Problem Details tanpa menyentuh jaringan maupun `HTTP_TRANSPORT`. Gateway diberi ruang bernapas selama masa `cooldownMs` (misalnya 30 detik).
- **`HALF_OPEN`:** setelah `cooldownMs` terlewati, circuit breaker mengizinkan panggilan percobaan masuk untuk menguji apakah gateway sudah pulih. Jika panggilan percobaan ini sukses, status kembali ke `CLOSED` dan penghitung di-reset. Jika gagal, status langsung kembali ke `OPEN` dan timer cooldown dimulai ulang dari awal.

Perhatikan bagaimana `ResilientClientService` di `kode/antrerapi-resilience` memisahkan logika bisnis resilience dari detail jaringan dan waktu melalui dua token injeksi: `HTTP_TRANSPORT` dan `RESILIENCE_CLOCK`.

```typescript
// File: kode/antrerapi-resilience/src/resilient-client.service.ts
  getCircuitState(): CircuitState {
    if (this.state === 'OPEN' && this.clock().getTime() - this.openedAtMs >= this.cooldownMs) {
      this.state = 'HALF_OPEN';
    }
    return this.state;
  }
```

Dengan menyuntikkan `RESILIENCE_CLOCK`, test integrasi di `test/resilience.spec.ts` dapat memajukan waktu sebesar `31_000` ms secara instan dan deterministik tanpa `sleep(30000)` yang lambat dan rapuh.

> [!NOTE]
> **Perbedaan stub offline di `kode/` vs implementasi live production:** Di proyek `kode/antrerapi-resilience`, `AppModule` mendaftarkan `HTTP_TRANSPORT` dengan stub in-memory (`async () => ({ status: 200, ... })`) dan `ResilientClientService` mengimplementasikan loop retry serta state machine circuit breaker secara mandiri tanpa dependency luar agar seluruh test berjalan 100% offline dan transparan. Di environment production AntreRapi, ganti `HTTP_TRANSPORT` dengan `fetch` asli yang dilengkapi `AbortSignal.timeout(5000)`, lalu gunakan library **`cockatiel`** (`handleWhen`, `retry` dengan `ExponentialBackoff`, `circuitBreaker`, `timeout`, dan `wrap`) agar Anda mendapatkan backoff + jitter penuh, *half-open concurrency limit*, serta event hook metrik/logging yang sudah teruji di ekosistem Node.js.

### Menerima webhook secara aman: raw body, constant-time HMAC/SHA-512, dan idempotency

Berbeda dengan panggilan keluar di mana kita yang berinisiatif menghubungi vendor, **webhook** membalik arah koneksi: server payment gateway yang menembak endpoint publik kita (`POST /v1/payments/webhooks/payment`) setiap kali status transaksi berubah (`pending`, `settlement`, `expire`, `cancel`). Karena endpoint ini terbuka di internet publik, ada tiga lapis pertahanan wajib yang harus selalu berjalan berurutan.

**Pertama, perlindungan raw body dan verifikasi signature constant-time.** Setiap payment gateway menyertakan tanda tangan kriptografis agar server kita yakin notifikasi benar-benar berasal dari gateway dan isinya tidak diubah di perjalanan. Untuk skema seperti Xendit atau WhatsApp Cloud API yang menghitung HMAC atas keseluruhan payload JSON mentah, NestJS menyediakan opsi `rawBody: true` saat bootstrap aplikasi:

```typescript
// Pseudo-code, tidak untuk dijalankan (ilustrasi bootstrap main.ts untuk webhook berbasis rawBody)
const app = await NestFactory.create(AppModule, { rawBody: true });
```

Dengan `rawBody: true`, NestJS menyimpan `Buffer` byte asli request di `req.rawBody` sebelum body parser mengurainya menjadi objek JavaScript. Anda **tidak boleh** menghitung HMAC dari `JSON.stringify(req.body)` karena perbedaan satu spasi, karakter escape Unicode, atau urutan properti JSON akan menghasilkan hash yang berbeda total.

Sementara itu, untuk kontrak notifikasi **Midtrans**, signature dihitung menggunakan `SHA-512` atas gabungan string persis: `order_id + status_code + gross_amount + server_key`. Perhatikan bahwa `gross_amount` wajib dipertahankan sebagai string asli dari payload (misalnya `'56000.00'`), bukan diubah ke tipe `number` yang akan menghilangkan `.00` dan merusak hash. Saat membandingkan `signature_key` kiriman pengirim dengan hash `expected` hasil hitungan server kita, jangan memakai operator `===` biasa karena operator string berhenti pada karakter pertama yang tidak cocok (*short-circuit*), membuka celah *timing attack*. Gunakan `crypto.timingSafeEqual` setelah memastikan panjang buffer keduanya sama:

```typescript
// File: kode/antrerapi-resilience/src/webhook.service.ts
  private verifySignature(payload: PaymentWebhookPayload): boolean {
    const expected = createHash('sha512')
      .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${this.serverKey}`)
      .digest('hex');
    const a = Buffer.from(payload.signature_key, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }
```

Jika signature tidak valid, segera balas `401 Unauthorized` tanpa menyentuh database atau mengubah status order apa pun.

**Kedua, deduplikasi idempotent.** Payment gateway menerapkan pengiriman *at-least-once*: jika respons `200 OK` dari server AntreRapi terlambat diterima gateway akibat gangguan jaringan singkat, gateway akan mengirim ulang payload yang persis sama beberapa kali. Jika webhook `settlement` diproses dua kali, saldo atau masa aktif langganan tenant bisa bertambah dua kali, atau pelanggan menerima dua email tanda terima. Solusinya adalah membentuk kunci deduplikasi unik, misalnya `${payload.order_id}:${payload.transaction_status}` (atau `event_id` unik dari header/payload vendor). Di proyek latihan `kode/antrerapi-resilience`, kunci ini disimpan dalam `Set<string>` in-memory di `WebhookService` untuk memperlihatkan mekanismenya secara ringkas; di production, simpan kunci tersebut di tabel database seperti `WebhookInbox` dengan *unique constraint* pada `(provider, eventKey)` dalam transaksi yang sama dengan pembaruan status, sehingga dua worker atau dua pod Kubernetes yang menerima webhook bersamaan tetap hanya memproses satu kali.

**Ketiga, respons cepat di bawah 2 detik dan verifikasi ulang status.** Sebagian besar payment gateway menganggap pengiriman webhook gagal jika tidak menerima HTTP `2xx` dalam waktu singkat (sering kali 2–5 detik). Karena itu, handler webhook sebaiknya hanya melakukan verifikasi signature, mencatat deduplikasi / menyimpan event ke `WebhookInbox` atau queue BullMQ, lalu langsung mengembalikan `200 OK`. Pekerjaan berat seperti membuat faktur PDF atau mengirim notifikasi WhatsApp dilakukan oleh worker asinkron. Selain itu, untuk perubahan kritis seperti aktivasi langganan atau pencairan saldo, praktik terbaik adalah melakukan konfirmasi ulang ke endpoint `GET /status` milik gateway sebelum finalisasi.

## Praktik

Pada bagian ini kita menelusuri implementasi lengkap proyek `antrerapi-resilience` di folder `kode/antrerapi-resilience/`. Proyek ini memakai NestJS 12, TypeScript 7 (`strict: true`, ESM), dan Vitest 5 + Supertest 7 untuk menguji seluruh skenario resilience dan webhook secara terpadu.

### Langkah 1 · Memeriksa struktur dan konfigurasi `package.json`

Buka `kode/antrerapi-resilience/package.json` untuk melihat versi dependency yang di-pin dan script yang tersedia:

```json
{
  "name": "antrerapi-resilience",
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

Proyek dikonfigurasi sebagai ESM (`"type": "module"`), sehingga seluruh import relatif di berkas `.ts` memakai ekstensi `.js` sesuai aturan TypeScript NodeNext/ESM.

### Langkah 2 · Merancang `ResilientClientService` (retry selektif dan circuit breaker)

Perhatikan `src/resilient-client.service.ts`. Service ini mendefinisikan dua token injeksi (`HTTP_TRANSPORT` dan `RESILIENCE_CLOCK`), tipe `CircuitState`, serta metode `postWithResilience` yang membungkus panggilan keluar.

```typescript
// File: kode/antrerapi-resilience/src/resilient-client.service.ts
import { BadRequestException, HttpStatus, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';

export const HTTP_TRANSPORT = Symbol('HTTP_TRANSPORT');
export const RESILIENCE_CLOCK = Symbol('RESILIENCE_CLOCK');

export interface TransportResponse {
  status: number;
  body: Record<string, unknown>;
}

export type HttpTransportFn = (url: string, body: Record<string, unknown>) => Promise<TransportResponse>;

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

@Injectable()
export class ResilientClientService {
  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private openedAtMs = 0;
  private readonly failureThreshold = 3;
  private readonly cooldownMs = 30_000;

  constructor(
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransportFn,
    @Inject(RESILIENCE_CLOCK) private readonly clock: () => Date,
  ) {}

  getCircuitState(): CircuitState {
    if (this.state === 'OPEN' && this.clock().getTime() - this.openedAtMs >= this.cooldownMs) {
      this.state = 'HALF_OPEN';
    }
    return this.state;
  }

  async postWithResilience(url: string, payload: Record<string, unknown>, maxAttempts = 3): Promise<TransportResponse> {
    if (this.getCircuitState() === 'OPEN') {
      throw new ServiceUnavailableException({
        type: 'https://antrerapi.test/errors/circuit-open',
        title: 'Service Unavailable',
        status: HttpStatus.SERVICE_UNAVAILABLE,
        detail: 'Circuit breaker gateway sedang OPEN; request diputus cepat.',
      });
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const res = await this.transport(url, payload);
        if (res.status >= 200 && res.status < 300) {
          this.consecutiveFailures = 0;
          this.state = 'CLOSED';
          return res;
        }
        // Error 4xx tidak di-retry dan tidak membuka circuit breaker
        if (res.status >= 400 && res.status < 500) {
          throw new BadRequestException({
            type: 'https://antrerapi.test/errors/gateway-rejected',
            title: 'Bad Request',
            status: HttpStatus.BAD_REQUEST,
            detail: `Gateway menolak request (${res.status}); tidak di-retry.`,
          });
        }
        if (attempt === maxAttempts) {
          this.recordFailure();
          throw new ServiceUnavailableException({
            type: 'https://antrerapi.test/errors/gateway-unavailable',
            title: 'Service Unavailable',
            status: HttpStatus.SERVICE_UNAVAILABLE,
            detail: `Gateway gagal dengan status ${res.status} setelah ${maxAttempts} percobaan.`,
          });
        }
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        if (err instanceof ServiceUnavailableException) throw err;
        if (attempt === maxAttempts) {
          this.recordFailure();
          throw new ServiceUnavailableException('Timeout atau error jaringan gateway.');
        }
      }
    }

    throw new ServiceUnavailableException('Percobaan habis.');
  }

  reset(): void {
    this.state = 'CLOSED';
    this.consecutiveFailures = 0;
    this.openedAtMs = 0;
  }

  private recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.state === 'HALF_OPEN' || this.consecutiveFailures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAtMs = this.clock().getTime();
    }
  }
}
```

Beberapa detail penting yang perlu Anda perhatikan pada implementasi ini:

1. **Penanganan `4xx` di luar circuit breaker:** saat gateway membalas `400`–`499`, service langsung melempar `BadRequestException` tanpa me-retry dan tanpa memanggil `recordFailure()`. Tujuannya agar kesalahan input dari satu tenant (misalnya nominal tidak valid) tidak ikut membuka circuit breaker dan memblokir tenant lain yang request-nya valid. (Catatan: jika Anda mengintegrasikan endpoint dengan rate limit `429`, klasifikasikan `429` secara khusus sebelum blok `400`–`499` agar di-retry sesuai `Retry-After`.)
2. **Satu panggilan logis = satu kegagalan circuit breaker:** `recordFailure()` hanya dipanggil ketika `attempt === maxAttempts`, bukan di setiap attempt individual di dalam loop. Jadi satu request `charge` yang gagal 3 kali retry dihitung sebagai `1` kegagalan beruntun; diperlukan 3 request `charge` yang gagal berturut-turut (`failureThreshold = 3`) untuk membuka circuit.
3. **Pemulihan via `HALF_OPEN`:** begitu `clock().getTime() - openedAtMs >= 30_000`, panggilan `getCircuitState()` memindahkan status ke `HALF_OPEN`. Jika panggilan percobaan berikutnya berhasil (`2xx`), `state` kembali ke `CLOSED` dan `consecutiveFailures` kembali `0`. Jika gagal di `HALF_OPEN`, `recordFailure()` langsung mengembalikan status ke `OPEN` dan memperbarui `openedAtMs`.

### Langkah 3 · Merancang `WebhookService` (SHA-512 constant-time dan deduplikasi)

Selanjutnya, buka `src/webhook.service.ts`. Service ini menangani notifikasi pembayaran masuk dengan kontrak field gaya Midtrans (`order_id`, `status_code`, `gross_amount`, `transaction_status`, `signature_key`).

```typescript
// File: kode/antrerapi-resilience/src/webhook.service.ts
import { HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';

export const GATEWAY_SERVER_KEY = Symbol('GATEWAY_SERVER_KEY');

export interface PaymentWebhookPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  transaction_status: string;
  signature_key: string;
}

@Injectable()
export class WebhookService {
  private readonly processedKeys = new Set<string>();
  private readonly orderStatus = new Map<string, string>();
  private readonly transitionCounts = new Map<string, number>();

  constructor(@Inject(GATEWAY_SERVER_KEY) private readonly serverKey: string) {}

  handleWebhook(payload: PaymentWebhookPayload): {
    accepted: boolean;
    duplicate: boolean;
    mappedStatus: string;
  } {
    if (!this.verifySignature(payload)) {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/invalid-webhook-signature',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'Signature webhook tidak valid.',
      });
    }

    const dedupeKey = `${payload.order_id}:${payload.transaction_status}`;
    if (this.processedKeys.has(dedupeKey)) {
      return {
        accepted: true,
        duplicate: true,
        mappedStatus: this.orderStatus.get(payload.order_id) ?? 'UNKNOWN',
      };
    }

    this.processedKeys.add(dedupeKey);
    const mappedStatus = payload.transaction_status === 'settlement' ? 'PAID' : 'PENDING';
    this.orderStatus.set(payload.order_id, mappedStatus);
    this.transitionCounts.set(payload.order_id, (this.transitionCounts.get(payload.order_id) ?? 0) + 1);

    return { accepted: true, duplicate: false, mappedStatus };
  }

  getOrderSummary(orderId: string) {
    return {
      orderId,
      status: this.orderStatus.get(orderId) ?? 'UNKNOWN',
      transitions: this.transitionCounts.get(orderId) ?? 0,
    };
  }

  reset(): void {
    this.processedKeys.clear();
    this.orderStatus.clear();
    this.transitionCounts.clear();
  }

  private verifySignature(payload: PaymentWebhookPayload): boolean {
    const expected = createHash('sha512')
      .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${this.serverKey}`)
      .digest('hex');
    const a = Buffer.from(payload.signature_key, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
```

Perhatikan bagaimana `handleWebhook` membedakan respons untuk request invalid vs request duplikat: signature yang salah memicu `401 Unauthorized` berformat Problem Details agar pengirim palsu ditolak, sedangkan webhook valid yang dikirim ulang tetap menerima respons sukses (`accepted: true, duplicate: true`) agar gateway berhenti melakukan retry. Map `transitionCounts` mencatat berapa kali state order benar-benar berubah—nilainya tetap `1` meskipun webhook yang sama dikirim tiga kali.

### Langkah 4 · Menghubungkan `ResilienceController` dan `AppModule`

Controller dan module wiring menghubungkan kedua service di atas ke endpoint REST:

```typescript
// File: kode/antrerapi-resilience/src/resilience.controller.ts
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import { ResilientClientService } from './resilient-client.service.js';
import { type PaymentWebhookPayload, WebhookService } from './webhook.service.js';

@Controller('v1/payments')
export class ResilienceController {
  constructor(
    @Inject(ResilientClientService) private readonly client: ResilientClientService,
    @Inject(WebhookService) private readonly webhook: WebhookService,
  ) {}

  @Post('charge')
  charge(@Body() body: Record<string, unknown>) {
    return this.client.postWithResilience('https://payment-sim.local/snap/v1/transactions', body);
  }

  @Get('circuit-state')
  circuitState() {
    return { state: this.client.getCircuitState() };
  }

  @Post('webhooks/payment')
  @HttpCode(HttpStatus.OK)
  receiveWebhook(@Body() body: PaymentWebhookPayload) {
    return this.webhook.handleWebhook(body);
  }

  @Get('orders/:orderId')
  getOrder(@Param('orderId') orderId: string) {
    return this.webhook.getOrderSummary(orderId);
  }
}
```

Perhatikan `@HttpCode(HttpStatus.OK)` pada `receiveWebhook`: secara default `@Post()` di NestJS mengembalikan `201 Created`, padahal banyak payment gateway mengharapkan `200 OK` untuk konfirmasi penerimaan webhook.

Sedangkan `src/app.module.ts` menyediakan nilai default untuk `HTTP_TRANSPORT`, `RESILIENCE_CLOCK`, dan `GATEWAY_SERVER_KEY` yang nantinya di-override di test suite (atau di production diganti dengan `fetch` + `ConfigService`):

```typescript
// File: kode/antrerapi-resilience/src/app.module.ts
import { Module } from '@nestjs/common';
import { ResilienceController } from './resilience.controller.js';
import { HTTP_TRANSPORT, RESILIENCE_CLOCK, ResilientClientService } from './resilient-client.service.js';
import { GATEWAY_SERVER_KEY, WebhookService } from './webhook.service.js';

@Module({
  controllers: [ResilienceController],
  providers: [
    ResilientClientService,
    WebhookService,
    {
      provide: HTTP_TRANSPORT,
      useValue: async () => ({ status: 200, body: { redirectUrl: 'https://pay.test/ok' } }),
    },
    {
      provide: RESILIENCE_CLOCK,
      useValue: () => new Date(),
    },
    {
      provide: GATEWAY_SERVER_KEY,
      useValue: 'SB-Mid-server-local-test',
    },
  ],
})
export class AppModule {}
```

### Langkah 5 · Menguji skenario resilience dan webhook dengan Vitest + Supertest

Test integrasi di `test/resilience.spec.ts` me-mount `AppModule` secara penuh lewat `@nestjs/testing`, lalu melakukan `.overrideProvider(HTTP_TRANSPORT)` dan `.overrideProvider(RESILIENCE_CLOCK)` untuk memverifikasi tiga skenario utama:

1. Retry pada `503` hingga sukses di percobaan ke-3 (`transportMock` terpanggil 3 kali), dan *tidak* me-retry `400` (`transportMock` hanya terpanggil 1 kali).
2. Pembukaan circuit breaker setelah 3 kegagalan `503` beruntun (`state === 'OPEN'`), *fail-fast* tanpa memanggil `transportMock`, lalu pemulihan lewat `HALF_OPEN` -> `CLOSED` setelah `fakeNowMs` dimajukan `31_000` ms.
3. Penolakan webhook dengan signature salah (`401`) dan pemrosesan webhook valid yang dikirim 3 kali berturut-turut dengan `transitions === 1`.

```typescript
// File: kode/antrerapi-resilience/test/resilience.spec.ts
  it('membuka circuit breaker setelah kegagalan beruntun lalu memutus cepat sebelum cooldown habis', async () => {
    transportMock.mockResolvedValue({ status: 503, body: {} });

    for (let i = 0; i < 3; i += 1) {
      const res = await request(app.getHttpServer())
        .post('/v1/payments/charge')
        .send({ orderId: `ORD-FAIL-${i}` });
      expect(res.status).toBe(503);
    }

    const stateRes = await request(app.getHttpServer()).get('/v1/payments/circuit-state');
    expect(stateRes.body.state).toBe('OPEN');

    // Saat OPEN, transport tidak boleh dipanggil lagi
    transportMock.mockClear();
    const fastFail = await request(app.getHttpServer())
      .post('/v1/payments/charge')
      .send({ orderId: 'ORD-FAST-FAIL' });
    expect(fastFail.status).toBe(503);
    expect(transportMock).not.toHaveBeenCalled();

    // Setelah cooldown 30 detik -> HALF_OPEN -> sukses menutup kembali circuit
    fakeNowMs += 31_000;
    transportMock.mockResolvedValueOnce({ status: 200, body: { ok: true } });
    const recovered = await request(app.getHttpServer())
      .post('/v1/payments/charge')
      .send({ orderId: 'ORD-RECOVER' });
    expect(recovered.status).toBe(201);

    const closedState = await request(app.getHttpServer()).get('/v1/payments/circuit-state');
    expect(closedState.body.state).toBe('CLOSED');
  });
```

### Menjalankan dan menguji

Dari root folder modul ini di PowerShell, masuk ke folder proyek `kode\antrerapi-resilience`, pasang dependency, lalu jalankan build, typecheck, dan test:

```powershell
cd 03-nestjs\bagian-3-production-ready\33-http-client-integrasi-pihak-ketiga-dan-resilience\kode\antrerapi-resilience
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis langsung dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
> antrerapi-resilience@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-resilience@0.1.0 typecheck
> tsc --noEmit

> antrerapi-resilience@0.1.0 test
> vitest run

 RUN  v5.1.2

 ✓ test/resilience.spec.ts (3 tests)

 Test Files  1 passed (1)
      Tests  3 passed (3)

LULUS  Modul 33 NestJS (antrerapi-resilience)
```

## Konvensi & best practice production

- **Pisahkan policy resilience per downstream:** Payment gateway dan WhatsApp Cloud API tidak boleh berbagi satu instance `circuitBreaker`. Jika layanan WhatsApp sedang gangguan, pengingat chat boleh tertunda di queue tanpa memutus checkout DP booking yang memakai payment gateway.
- **Sertakan `Idempotency-Key` pada panggilan mutasi keluar:** Saat memanggil endpoint pembuatan transaksi, *capture*, atau *refund*, kirimkan kunci unik per operasi (misalnya `refund:${paymentId}`) agar retry jaringan tidak menimbulkan transaksi ganda di sisi vendor.
- **Simpan state deduplikasi webhook di database, bukan di memori proses:** `Set<string>` di memori cocok untuk unit/integration test seperti di `kode/`, tetapi di production aplikasi bisa di-restart atau berjalan di beberapa instance container sekaligus. Simpan kunci idempotency di tabel `WebhookInbox` dengan *unique constraint* PostgreSQL agar aman lintas replika dan restart.
- **Jangan pernah mencatat secret ke log:** Pastikan `serverKey`, token Bearer WhatsApp, atau payload header otorisasi tidak pernah ikut tercetak saat mencatat error request HTTP atau webhook yang gagal verifikasi.
- **Gunakan `cockatiel` untuk komposisi policy production:** Library `cockatiel` menyediakan `handleWhen`, `retry` dengan `ExponentialBackoff` + jitter, `circuitBreaker` dengan sampling/consecutive breaker, dan `timeout` yang dapat digabung lewat `wrap(...)` tanpa perlu menulis ulang logika backoff manual.

> [!IMPORTANT]
> **Di production:** Gunakan `cockatiel` (`handleWhen(...)`, `retry(...)`, `circuitBreaker(...)`, `wrap(...)`) bersama `fetch` ber-timeout `5000` ms untuk panggilan keluar ke payment gateway dan WhatsApp Cloud API, serta konfirmasi ulang status akhir lewat endpoint status gateway sebelum mengubah saldo, entitlement plan, atau status langganan tenant.

## Kesalahan umum (anti-pattern)

### 1. Memanggil `fetch` tanpa timeout eksplisit

```typescript
// Salah: tidak ada AbortSignal, koneksi bisa menggantung tanpa batas
const res = await fetch('https://api.gateway.test/v1/transactions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});
```

Akibatnya: saat payment gateway mengalami *hang* jaringan tanpa menutup koneksi TCP, promise `fetch` terus tertahan di memori, request klien ikut menggantung hingga load balancer memutus dengan `504`, dan kapasitas server terkuras habis.

```typescript
// Benar: pasang AbortSignal.timeout eksplisit (5 detik)
const res = await fetch('https://api.gateway.test/v1/transactions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
  signal: AbortSignal.timeout(5000),
});
```

### 2. Melakukan retry pada error klien `4xx`

```typescript
// Salah: mengulang semua status non-2xx termasuk 400 dan 401
if (res.status >= 400) {
  throw new RetryableError(`HTTP ${res.status}`);
}
```

Akibatnya: request dengan payload cacat (`400`) atau kredensial salah (`401`) diulang sia-sia berkali-kali, memperlambat respons error ke pengguna, mengotori log, dan berisiko memicu pemblokiran akun API karena dianggap melakukan spam request gagal.

```typescript
// Benar: hanya ulang error transien (408, 429, 5xx)
const isTransient = res.status === 408 || res.status === 429 || (res.status >= 500 && res.status <= 599);
if (!isTransient && res.status >= 400) {
  throw new BadRequestException(`Gateway menolak request (${res.status}); tidak di-retry.`);
}
```

### 3. Mengurai JSON terlebih dahulu sebelum verifikasi HMAC webhook

```typescript
// Salah: JSON.stringify mengubah spasi/urutan key sehingga HMAC gagal cocok
const expected = createHmac('sha256', secret)
  .update(JSON.stringify(req.body))
  .digest('hex');
```

Akibatnya: webhook asli dari vendor ditolak dengan `401 Unauthorized` di production hanya karena formatter JSON di server vendor berbeda spasi atau urutan properti dibanding hasil `JSON.stringify` Node.js.

```typescript
// Benar: pakai rawBody (Buffer asli) dan bandingkan dengan timingSafeEqual
const expected = createHmac('sha256', secret).update(req.rawBody).digest('hex');
const a = Buffer.from(signatureHeader, 'utf8');
const b = Buffer.from(expected, 'utf8');
if (a.length !== b.length || !timingSafeEqual(a, b)) {
  throw new UnauthorizedException('Signature webhook tidak valid.');
}
```

> [!WARNING]
> **Jebakan:** Membandingkan signature webhook dengan operator `===` atau menghitung HMAC dari `JSON.stringify(req.body)` sama-sama berbahaya di production—yang pertama membuka celah *timing attack*, sedangkan yang kedua membuat webhook sah dari vendor gagal terverifikasi. Selalu aktifkan `rawBody: true` di `NestFactory.create` untuk skema HMAC payload mentah dan gunakan `crypto.timingSafeEqual`.

### 4. Memproses email/WhatsApp sinkron di dalam handler webhook

```typescript
// Salah: menahan respons HTTP webhook hingga semua notifikasi selesai dikirim
@Post('webhooks/payment')
async receiveWebhook(@Body() body: PaymentWebhookPayload) {
  const result = this.webhook.handleWebhook(body);
  await this.mailer.sendInvoicePdf(body.order_id);
  await this.whatsapp.sendConfirmation(body.order_id);
  return result;
}
```

Akibatnya: jika layanan email atau WhatsApp sedang lambat (misalnya 4 detik), total waktu respons webhook melewati batas timeout gateway. Gateway menganggap webhook gagal, lalu mengirim ulang webhook yang sama berkali-kali.

```typescript
// Benar: verifikasi, catat idempotency, lalu antrekan efek samping ke queue
@Post('webhooks/payment')
@HttpCode(HttpStatus.OK)
async receiveWebhook(@Body() body: PaymentWebhookPayload) {
  const result = this.webhook.handleWebhook(body);
  if (!result.duplicate) {
    await this.notificationQueue.add('payment.settled', { orderId: body.order_id });
  }
  return result;
}
```

## Di dunia nyata

Pada arsitektur **AntreRapi (PT Antre Rapi Nusantara)**, integrasi pihak ketiga terpusat di dua titik kritis: penagihan DP booking serta langganan tenant (melalui simulator lokal yang meniru kontrak Midtrans), dan pengiriman pengingat jadwal lewat WhatsApp Cloud API. Setiap tenant memiliki kredensial atau konfigurasi akun pembayaran masing-masing, namun tetap memakai lapisan *resilience policy* yang seragam di level platform.

Saat seorang pemilik salon mengaktifkan paket Pro atau pelanggan salon membayar DP booking Rp100.000, service billing dan payment memanggil gateway dengan batas waktu **5 detik**, retry maksimal **3 kali** dengan *exponential backoff* hanya untuk `5xx`/timeout, dan **circuit breaker** per downstream. Ketika simulator gateway mengalami gangguan di jam sibuk, circuit breaker segera terbuka selama cooldown 30 detik sehingga halaman checkout langsung memberi pesan status sementara (`503`) alih-alih membuat seluruh server booking ikut melambat. Sementara itu, ketika pembayaran berhasil dan webhook masuk ke `/v1/payments/webhooks/payment`, server memvalidasi `signature_key` SHA-512 secara *constant-time*, menolak request palsu dengan `401`, mengabaikan duplikasi pengiriman ulang dengan aman, dan langsung mengembalikan `200 OK` kurang dari 2 detik sambil menyerahkan pembuatan invoice dan pengiriman pesan WhatsApp ke worker queue.

## Latihan

Seluruh solusi latihan tersedia di folder [`solusi/`](solusi/) dan dapat dijalankan langsung menggunakan Node.js 26 (`node --test`).

1. **[Dasar]** Buat fungsi `runWithTimeout(work, timeoutMs)` di luar NestJS menggunakan `AbortController` dan `setTimeout`, pastikan timer dibersihkan pada blok `finally` saat `work` selesai lebih cepat, dan uji kasus pembatalan saat batas waktu terlampaui. (Lihat [`solusi/latihan-1/`](solusi/latihan-1/README.md))
   - *Kriteria selesai:* perintah `node --test .\timeout-abort.test.ts` di `solusi/latihan-1/` lulus dan membuktikan `runWithTimeout` menolak dengan error `Request timeout` saat `work` melewati batas waktu.
2. **[Dasar]** Implementasikan fungsi `isRetryableStatus(statusCode)` yang hanya mengembalikan `true` untuk status transien (`408`, `429`, `500`–`599`) dan `false` untuk error klien permanen (`400`, `401`, `403`, `404`, `422`). (Lihat [`solusi/latihan-2/`](solusi/latihan-2/README.md))
   - *Kriteria selesai:* perintah `node --test .\retry-classifier.test.ts` di `solusi/latihan-2/` lulus untuk seluruh kasus `503`, `429`, `400`, dan `401`.
3. **[Menengah]** Bangun kelas `SimpleCircuitBreaker` yang menerima `threshold` dan `cooldownMs`, memodelkan transisi `CLOSED` → `OPEN` → `HALF_OPEN` → `CLOSED`, serta menerima parameter waktu `nowMs` agar pengujian cooldown berlangsung instan tanpa `sleep`. (Lihat [`solusi/latihan-3/`](solusi/latihan-3/README.md))
   - *Kriteria selesai:* perintah `node --test .\circuit-breaker.test.ts` di `solusi/latihan-3/` lulus memverifikasi transisi state lengkap dari `CLOSED` ke `OPEN`, penolakan sebelum cooldown, `HALF_OPEN` setelah cooldown, dan kembali `CLOSED` saat sukses.
4. **[Tantangan]** Buat fungsi `verifyAndDedupeWebhook(rawBody, signature, secret, eventKey, seen)` yang menghitung HMAC SHA-256 atas `rawBody`, membandingkannya dengan `timingSafeEqual`, mengembalikan `'UNAUTHORIZED'` bila signature salah, `'ACCEPTED'` pada event valid pertama, dan `'DUPLICATE'` pada pengiriman ulang dengan `eventKey` yang sama. (Lihat [`solusi/latihan-4/`](solusi/latihan-4/README.md))
   - *Kriteria selesai:* perintah `node --test .\webhook-verifier.test.ts` di `solusi/latihan-4/` lulus membuktikan penolakan signature tidak valid dan deteksi event duplikat.

## Ringkasan

- Gunakan `fetch` bawaan Node.js 26 dengan `AbortSignal.timeout(5000)` atau `AbortController` untuk mencegah koneksi HTTP keluar menggantung tanpa batas.
- Klasifikasikan kegagalan secara ketat: hanya lakukan retry dengan *exponential backoff* + *jitter* pada gangguan sementara (`408`, `429`, `5xx`, timeout jaringan), jangan pernah me-retry `400`/`401`/`422`.
- Pasang circuit breaker (`CLOSED` → `OPEN` → `HALF_OPEN`) yang terpisah per downstream agar gangguan satu vendor langsung diputus cepat (`503` Problem Details) tanpa meruntuhkan layanan lain.
- Suntikkan abstraksi transport dan clock (`HTTP_TRANSPORT`, `RESILIENCE_CLOCK`) agar seluruh skenario retry dan cooldown circuit breaker bisa diuji deterministik dalam milidetik.
- Amankan endpoint webhook dengan `rawBody: true`, verifikasi signature SHA-512/HMAC memakai `crypto.timingSafeEqual`, deduplikasi idempotent, dan respons `200 OK` di bawah 2 detik dengan melempar tugas lanjutan ke queue asinkron.

## Referensi resmi

- [Node.js Documentation: Global `fetch` & `AbortSignal.timeout`](https://nodejs.org/api/globals.html#fetch)
- [Node.js Documentation: `crypto.timingSafeEqual`](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b)
- [NestJS Documentation: HTTP Module](https://docs.nestjs.com/techniques/http-module)
- [NestJS Documentation: Raw Body](https://docs.nestjs.com/faq/raw-body)
- [Cockatiel: Resilience & Transient-Fault-Handling for JS/TS](https://github.com/connor4312/cockatiel)
- [Midtrans Documentation: Handle Notifications](https://docs.midtrans.com/reference/handle-notifications)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md):

- [ ] Panggilan keluar ke simulator payment gateway dan WhatsApp memakai timeout 5 detik, retry backoff eksponensial khusus `5xx`/timeout (maksimal 3 kali), serta circuit breaker (`cockatiel`) yang terpisah per downstream.
- [ ] Seluruh pembacaan waktu pada logic cooldown/retry di capstone memakai provider `Clock` yang dapat di-inject (aturan bisnis BR-02).
- [ ] Endpoint webhook simulator gateway memverifikasi signature secara constant-time (`401` bila tidak valid tanpa mengubah data), menegakkan idempotency saat webhook yang sama dikirim 3 kali, dan merespons di bawah 2 detik dengan memindahkan pemrosesan lanjutan ke queue.

---

← [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [34 · File, dokumen & notifikasi](../34-file-dokumen-dan-notifikasi/README.md) →
