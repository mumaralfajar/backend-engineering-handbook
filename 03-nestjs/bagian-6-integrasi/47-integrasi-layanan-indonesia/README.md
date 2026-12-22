# Modul 47 — Integrasi Layanan Indonesia di NestJS

> **Track:** NestJS (TypeScript) · **Bagian VI:** Integrasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md)

Di dunia SaaS lokal, aplikasi booking yang lolos uji lokal belum tentu siap menerima uang sungguhan atau mengirim pengingat ke ponsel pelanggan di Indonesia. **AntreRapi (PT Antre Rapi Nusantara)** harus berbicara dengan penyedia pembayaran domestik (Midtrans dan Xendit) memakai akun milik masing-masing tenant, memverifikasi [webhook](../../../05-lampiran/glosarium.md#webhook) yang bisa datang ganda atau tidak berurutan, mengirim pengingat lewat WhatsApp Business Platform sesuai aturan jendela layanan 24 jam, serta mengirimkan email transaksional secara aman ketika worker melakukan retry.

Modul ini memandu Anda membangun lapisan integrasi layanan Indonesia di NestJS 12 dengan TypeScript `strict: true`: merancang batas [adapter](../../../05-lampiran/glosarium.md#adapter) untuk payment gateway multi-tenant, mengamankan verifikasi [signature](../../../05-lampiran/glosarium.md#signature) SHA-512 dan [HMAC](../../../05-lampiran/glosarium.md#hmac)-SHA256 secara constant-time atas raw body, menjaga konsistensi status pembayaran dengan state machine satu arah serta [idempotency key](../../../05-lampiran/glosarium.md#idempotency-key) komposit, dan memetakan `phone_number_id` WhatsApp ke tenant yang tepat. Contoh kode di `kode/antrerapi-indo/` berjalan **secara offline** (menggunakan secret placeholder sandbox dan penyimpanan in-memory `Map`/`Set` tanpa memanggil API live Midtrans, Xendit, Meta Graph API, atau SMTP), sehingga Anda dapat menguji seluruh kontrak keamanan dan skenario kegagalan secara deterministik sebelum menyambungkannya ke sandbox resmi dan database persisten pada Capstone M5.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang batas port-and-adapter untuk payment gateway multi-tenant (simulator, Midtrans Snap, dan Xendit Invoice) dengan akun gateway milik tenant masing-masing agar platform terhindar dari risiko menampung dana pihak ketiga.
2. Memverifikasi notifikasi Midtrans (`signature_key` SHA-512 dengan string `gross_amount` persis) dan callback Xendit (`x-callback-token`) menggunakan perbandingan constant-time (`crypto.timingSafeEqual`) serta kredensial yang bersumber eksklusif dari server.
3. Mengklasifikasikan status pembayaran Midtrans dan Xendit ke dalam state machine satu arah—termasuk menjaga `capture` dengan `fraud_status` `challenge` tetap berstatus `PENDING`—dan menolak webhook yang datang tidak berurutan (out-of-order).
4. Menyusun idempotency key komposit untuk webhook pembayaran dan email transaksional agar retry jaringan atau pengiriman duplikat tidak mengubah state ganda maupun mengirim notifikasi berulang.
5. Mengonfigurasi `NestFactory.create(AppModule, { rawBody: true })` untuk menangani handshake `GET` dan verifikasi HMAC-SHA256 `x-hub-signature-256` pada `POST` webhook WhatsApp Cloud API menggunakan `req.rawBody` asli.
6. Menguji seluruh jalur keamanan, deduplikasi, dan pemetaan tenant WhatsApp dengan integration test Vitest dan Supertest terhadap modul NestJS nyata.

## Konsep

### Masalah yang diselesaikan

Saat **AntreRapi** mulai melayani salon, barbershop, klinik kecantikan, dan studio di Indonesia, ada empat kegagalan klasik saat backend terhubung ke layanan eksternal:

1. **Webhook palsu dan kesalahan sumber secret.** Endpoint `/webhooks/midtrans` dan `/webhooks/xendit` terekspos ke internet publik. Tanpa verifikasi kriptografis memakai secret eksklusif dari server, penyerang yang menebak `order_id` dapat mengirim payload `settlement` palsu dan melunasi booking tanpa uang muka (DP). Kesalahan halus yang sering lolos review adalah menerima kunci verifikasi dari header caller atau membandingkan token dengan `===` yang rentan terhadap timing attack.
2. **Normalisasi payload yang merusak signature.** Midtrans menghitung SHA-512 atas string dengan `gross_amount` persis seperti dikirim (misalnya `"56000.00"`), sedangkan Meta menandatangani byte mentah HTTP request body dengan HMAC-SHA256. Mengubah `"56000.00"` menjadi `number` atau memanggil `JSON.stringify(body)` sudah cukup menggagalkan verifikasi di production meskipun logika bisnis Anda benar.
3. **Notifikasi duplikat, `challenge`, dan out-of-order.** Gateway menjamin pengiriman at-least-once tanpa jaminan urutan. Notifikasi `expire` bisa tiba setelah `settlement`; transaksi kartu dengan `transaction_status: 'capture'` dan `fraud_status: 'challenge'` tampak seperti sukses padahal masih ditahan untuk review fraud. Tanpa idempotency key komposit dan state machine satu arah, status booking bisa mundur atau terkonfirmasi prematur.
4. **Isolasi multi-tenant pada notifikasi.** Di WhatsApp Business Platform, pengingat di luar customer service window 24 jam wajib memakai template kategori `utility`. Tenant Pro memakai nomor bersama platform, sedangkan tenant Business dapat memakai `phone_number_id` sendiri. Tanpa pemetaan nomor yang ketat dan idempotency key pada email, retry antrean bisa mengirim pesan salah tenant atau membanjiri pelanggan dengan email kembar.

### Arsitektur port-adapter untuk payment gateway multi-tenant

Pada arsitektur [hexagonal](../../../05-lampiran/glosarium.md#hexagonal-architecture), inti domain **AntreRapi** (seperti `BookingModule` dan `BookingPaymentModule`) tidak boleh mengimpor SDK Midtrans atau Xendit secara langsung. Semua interaksi pembayaran melewati satu kontrak port `PaymentGateway` dengan tiga [adapter](../../../05-lampiran/glosarium.md#adapter): simulator lokal untuk pengujian harian tanpa internet, Midtrans Snap, dan Xendit Invoice.

Pada **AntreRapi**, setiap tenant memakai akun payment gateway miliknya sendiri (bukan platform menampung dana DP ke rekening AntreRapi lalu meneruskannya). Secara teknis ini menambah kebutuhan envelope encryption untuk `serverKey`/`callbackToken` per tenant, tetapi secara hukum menghindarkan platform dari posisi menampung dana pihak ketiga yang bersinggungan dengan regulasi perizinan sistem pembayaran di Indonesia. Opsi sub-account atau split payment dapat dievaluasi belakangan dengan kajian hukum tersendiri.

```mermaid
flowchart LR
    T["Booking App (Per Tenant)"] --> PG["Port PaymentGateway"]
    PG --> SIM["Simulator Adapter (Lokal)"]
    PG --> MID["Midtrans Snap Adapter"]
    PG --> XEN["Xendit Invoice Adapter"]
    MID -->|"POST /webhooks/midtrans (SHA-512)"| WH["Webhook Verifier"]
    XEN -->|"POST /webhooks/xendit (x-callback-token)"| WH
    WH --> IDEM["Idempotency Guard"]
    IDEM --> SM["State Machine Satu Arah"]
    SM --> CONF["Konfirmasi Ulang Status API"]
```

Agar pergantian provider per tenant tidak menimbulkan perilaku tak terduga, ketiga adapter pada Capstone M5 harus lulus contract test yang sama. Di dalam modul ini, kita memfokuskan implementasi pada lapisan inti penerimaan webhook, pemetaan status, state machine, dan notifikasi melalui `PaymentGatewayIntegrationService` di `kode/antrerapi-indo/src/payment-gateway.service.ts`.

### Verifikasi signature Midtrans (SHA-512) dan Xendit (`x-callback-token`)

Setiap penyedia pembayaran Indonesia memiliki mekanisme pembuktian keaslian webhook yang berbeda. Anda tidak bisa menyamaratakan verifikasinya ke satu helper tunggal tanpa memahami format input dan titik rapuh masing-masing.

| Aspek | Midtrans (Snap & Notifikasi) | Xendit (Invoice & Callback) | WhatsApp Cloud API |
|---|---|---|---|
| Endpoint checkout / kirim | `POST /snap/v1/transactions` | `POST /v2/invoices` | Graph API Messages (template `utility`) |
| Mekanisme autentikasi webhook | Field `signature_key` di body JSON | Header HTTP `x-callback-token` | Header HTTP `x-hub-signature-256` |
| Algoritma kriptografi | `SHA-512` atas gabungan field string | Perbandingan secret statis | `HMAC-SHA256` atas byte raw body |
| Input wajib yang dijaga persis | `order_id + status_code + gross_amount + server_key` | Nilai token utuh (case-sensitive) | Byte HTTP body asli (`req.rawBody`) |
| Konfirmasi tambahan yang disarankan | `GET /v2/{order_id}/status` | `GET /v2/invoices/{id}` bila kritis | Handshake `GET` (`hub.verify_token`) |

Pada Midtrans, rumus `signature_key` menggabungkan empat nilai string secara berurutan tanpa pemisah: `order_id`, `status_code`, `gross_amount`, dan `serverKey` milik tenant yang diambil dari server. Nilai `gross_amount` **harus** dipertahankan sebagai `string` persis seperti yang dikirim di JSON. Banyak developer mengonversi `"56000.00"` menjadi `Number` atau `BigInt` lebih awal di DTO validator; saat diformat ulang menjadi `"56000"`, hasil hash SHA-512 berubah total dan setiap webhook valid di production ditolak sebagai `401 Unauthorized`.

Untuk membandingkan string hasil hash maupun token Xendit, kita menggunakan `timingSafeEqual` dari modul bawaan `node:crypto`. Operator perbandingan string biasa (`===`) berhenti seketika pada karakter pertama yang tidak cocok, sehingga secara teoritis menciptakan perbedaan waktu respons mikroskopis yang dapat dieksploitasi lewat timing attack untuk menebak karakter demi karakter. Ada satu jebakan praktis di Node.js: `timingSafeEqual(a, b)` langsung melempar `RangeError` apabila panjang kedua `Buffer` berbeda. Oleh karena itu, kedua helper di `kode/antrerapi-indo/src/payment-gateway.service.ts` selalu memeriksa kesamaan panjang terlebih dahulu sebelum memanggil `timingSafeEqual`.

```typescript
// File: kode/antrerapi-indo/src/payment-gateway.service.ts
function safeEqualHex(actual: string, expected: string): boolean {
  const a = Buffer.from(actual.toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function safeEqualUtf8(actual: string, expected: string): boolean {
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
```

Perhatikan trade-off ini: pengecekan `a.length !== b.length` membocorkan bila panjang input berbeda dari target. Untuk digest SHA-512 (128 hex) atau HMAC-SHA256 (64 hex), panjangnya sudah publik menurut spesifikasi RFC. Namun untuk `x-callback-token`, hasilkan token acak berentropi tinggi dengan panjang tetap (minimal 32 byte base64url). Bila ingin membandingkan hex sebagai byte biner (`Buffer.from(hex, 'hex')`), validasi regex `/^[0-9a-f]+$/i` terlebih dahulu karena Node.js memotong input non-hex secara diam-diam.

Untuk transaksi bernilai nyata, selalu **konfirmasi ulang status akhir** ke API provider (misalnya `GET /v2/{order_id}/status` di Midtrans) sebelum menandai booking lunas atau melepas slot. Langkah ini menutup selisih status saat ada notifikasi tertahan atau rotasi kunci. Pada kode offline modul ini, parameter opsional `confirmedApiStatus?: PaymentStatus` di `handleMidtransWebhook` memodelkan hasil re-query tersebut sehingga status resmi API selalu mengalahkan status mentah webhook.

### State machine satu arah dan strategi idempotency key

Verifikasi signature hanya membuktikan bahwa pesan benar-benar berasal dari payment gateway. Ia **tidak** membuktikan bahwa pesan itu baru pertama kali tiba atau datang sesuai urutan kronologis kejadian. Di jaringan publik, webhook `PENDING` atau `EXPIRED` sering tertahan di queue internal provider atau di-retry setelah webhook `PAID` berhasil masuk. Bila endpoint Anda langsung menimpa kolom `status = mappedStatus`, satu retry basi dapat mengubah booking yang sudah lunas menjadi kedaluwarsa dan membuka kembali slot staf untuk pelanggan lain (double-booking).

Untuk mencegah korupsi state tersebut, seluruh status dari Midtrans maupun Xendit dipetakan ke enam status internal yang seragam (`PaymentStatus`): `PENDING`, `PAID`, `EXPIRED`, `FAILED`, `PARTIALLY_REFUNDED`, dan `REFUNDED`. Transisinya dikunci dengan state machine satu arah berikut:

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> PAID: settlement / capture(accept) / PAID / SETTLED
    PENDING --> EXPIRED: expire / EXPIRED
    PENDING --> FAILED: deny / cancel / capture(deny)
    PAID --> PARTIALLY_REFUNDED: partial_refund
    PAID --> REFUNDED: refund
    PARTIALLY_REFUNDED --> REFUNDED: refund
    EXPIRED --> [*]
    FAILED --> [*]
    REFUNDED --> [*]
```

Dua detail pada pemetaan status Midtrans di `kode/antrerapi-indo/src/payment-gateway.service.ts` sangat penting untuk diperhatikan:

- **Penanganan `transaction_status === 'capture'` dan `fraud_status`:** Pada pembayaran kartu kredit Midtrans, `capture` tidak selalu berarti dana aman untuk dilunasi. Bila `fraud_status` bernilai `'deny'`, transaksi ditolak Fraud Detection System (FDS) dan wajib dipetakan ke `FAILED`. Bila `fraud_status` bernilai `'challenge'`, transaksi masih ditahan untuk peninjauan manual atau otomatis, sehingga wajib tetap dipetakan ke `PENDING`—bukan `PAID`—sampai ada notifikasi lanjutan atau hasil re-query API status yang mengonfirmasi `accept`/`settlement`. Hanya `capture` di luar `deny` dan `challenge` yang dipetakan ke `PAID`.
- **Idempotent self-transition dan penolakan transisi mundur:** Fungsi `canTransition` mengizinkan `current === next` (aman bila status sama dikirim ulang) dan mengizinkan semua status awal saat `current` belum tercatat (`undefined`). Namun begitu sebuah order berstatus terminal (`EXPIRED`, `FAILED`, atau `REFUNDED`), tidak ada transisi keluar lagi. Begitu pula `PAID` hanya boleh bergerak ke `PARTIALLY_REFUNDED` atau `REFUNDED`, tidak pernah mundur ke `PENDING`, `EXPIRED`, atau `FAILED`. Bila transisi tidak sah diterima, sistem mengembalikan HTTP `200` dengan `applied: false` dan `ignoredOutOfOrder: true`—**bukan** `4xx` atau `5xx`—karena mengembalikan error justru membuat gateway menganggap endpoint bermasalah dan terus me-retry pesan basi tersebut berjam-jam.

Sama halnya dengan desain [idempotency key](../../../05-lampiran/glosarium.md#idempotency-key), memilih kolom pembentuk key menentukan apakah event penting justru ikut tertelan sebagai duplikat:

- **Midtrans:** Key memakai format komposit `midtrans:${payload.order_id}:${payload.transaction_status}:${payload.fraud_status ?? ''}:${payload.transaction_id ?? ''}`. Mengapa tidak cukup `order_id` saja? Karena satu order pasti mengalami beberapa event berbeda sepanjang hidupnya (`pending`, lalu `capture` dengan `challenge`, lalu `capture` dengan `accept`, hingga `partial_refund`). Bahkan dua event dengan `transaction_status` yang sama bisa berbeda pada `fraud_status` (dari `challenge` ke `accept`) atau `transaction_id` (misalnya percobaan bayar ulang setelah percobaan pertama ditolak). Memasukkan keempat komponen itu mencegah deduplikasi palsu sekaligus tetap menolak retry identik.
- **Xendit:** Key memakai `xendit:${payload.id}:${payload.status}`. Menggabungkan `id` invoice dari Xendit dengan `status` memastikan bahwa `PAID` yang dikirim dua kali oleh retry Xendit dideduplikasi, tetapi transisi sah berikutnya (seperti perubahan ke status berbeda dengan `id` invoice yang sama) tidak terblokir.

Perhatikan satu catatan arsitektural penting untuk produksi: di contoh modul ini, `orderStates` dan `processedKeys` disimpan pada `Map` dan `Set` di memori proses Node.js agar pengujian unit dan integrasi berjalan cepat tanpa Docker. Di production dengan lebih dari satu replika container (misalnya di Cloud Run atau Kubernetes), cache memori per instance tidak dibagi lintas pod dan hilang saat restart. Oleh sebab itu, di production keduanya wajib berpindah ke tabel database PostgreSQL dengan unique constraint pada `idempotency_key` serta transaksi atomik (`SELECT ... FOR UPDATE` atau conditional update berbasis versi/state saat ini) agar dua webhook paralel yang mendarat di dua pod berbeda tidak mengalami race condition.

### Webhook WhatsApp Cloud API, template `utility`, dan email transaksional

Integrasi komunikasi di Indonesia hampir selalu berpusat pada WhatsApp Business Platform (Cloud API milik Meta) ditambah email transaksional sebagai cadangan atau arsip invoice. Ada dua titik integrasi yang wajib Anda bedakan secara tegas pada endpoint `/webhooks/whatsapp`:

```mermaid
sequenceDiagram
    participant Meta as Meta WhatsApp Cloud API
    participant App as NestJS App (rawBody: true)
    participant Svc as PaymentGatewayIntegrationService

    Note over Meta,App: 1. Handshake registrasi webhook (sekali saat setup)
    Meta->>App: GET /webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=...&hub.challenge=998877
    App->>Svc: verifyWhatsAppChallenge(mode, verifyToken, challenge, expectedToken)
    Svc-->>App: "998877" (HTTP 200 text/plain)

    Note over Meta,App: 2. Pengiriman event status & pesan masuk
    Meta->>App: POST /webhooks/whatsapp + X-Hub-Signature-256: sha256=...
    App->>Svc: verifyWhatsAppSignature(req.rawBody, signature, appSecret)
    Svc-->>App: true (HMAC-SHA256 constant-time match)
    App-->>Meta: HTTP 200 { accepted: true }
```

1. **Verifikasi `GET /webhooks/whatsapp` (handshake langganan):** Saat Anda mendaftarkan URL webhook di dashboard Meta, Meta mengirim permintaan `GET` dengan query parameter `hub.mode`, `hub.verify_token`, dan `hub.challenge`. Server memeriksa bahwa `hub.mode === 'subscribe'` dan mencocokkan `hub.verify_token` dengan secret server memakai `safeEqualUtf8`, lalu mengembalikan teks polos `hub.challenge` dengan status `200`. Kegagalan salah satu syarat langsung dijawab `401 Unauthorized`.
2. **Verifikasi `POST /webhooks/whatsapp` (keutuhan payload via `rawBody`):** Setiap notifikasi pesan masuk atau update status pengiriman (`sent`, `delivered`, `read`, `failed`) disertai header `X-Hub-Signature-256` berformat `sha256=<hex>`. Hex tersebut adalah hasil HMAC-SHA256 atas **raw byte body** permintaan HTTP menggunakan `appSecret` aplikasi Meta. Di NestJS 12 dengan Express adapter (`@nestjs/platform-express`), `req.rawBody` **tidak** aktif secara default karena middleware body parser langsung mengubah stream menjadi objek JavaScript. Anda wajib meneruskan opsi `{ rawBody: true }` ke `NestFactory.create(AppModule, { rawBody: true })` (dan ke `moduleRef.createNestApplication({ rawBody: true })` saat menulis test). Jika `req.rawBody` tidak tersedia, controller sengaja melempar `400 BadRequestException` secara eksplisit (fail-closed), bukan diam-diam fallback ke `JSON.stringify(body)`.

Pada arah pesan keluar, WhatsApp Cloud API membedakan pesan bebas (free-form) dan pesan template. Balasan bebas hanya diizinkan selama **customer service window 24 jam** sejak pesan terakhir pelanggan masuk. Pengingat booking seperti `booking_reminder_h1`, `booking_reminder_2h`, dan `booking_confirmed` hampir selalu dikirim di luar jendela 24 jam tersebut, sehingga **wajib** memakai template message kategori `utility` yang telah disetujui Meta.

Di sistem multi-tenant **AntreRapi**, pemetaan tenant menentukan nomor pengirim mana yang dipakai:
- Tenant paket **Pro** memakai nomor WhatsApp bersama milik platform (misalnya `pn-platform-shared`).
- Tenant paket **Business** dapat memakai `phone_number_id` miliknya sendiri (misalnya `pn-klinik-senja-01`), yang juga menjadi prasyarat isolasi bila tenant mengaktifkan chatbot AI pada Modul 49.

Dalam service modul ini, `sendWhatsAppUtilityTemplate` mencari `tenantSlug` melalui `phoneTenantMap` dan langsung menolak `phone_number_id` yang belum terdaftar dengan `BadRequestException`. Status pengiriman (`sent`, `delivered`, `read`, `failed`) dicatat untuk keperluan observability, audit kuota pesan plan, dan eskalasi fallback ke email bila nomor pelanggan tidak aktif.

Sementara itu, untuk email transaksional (seperti bukti lunas DP dan tautan kelola booking), prinsip utamanya adalah **pengiriman idempotent**. Pada lingkungan pengembangan lokal, email dikirim melalui SMTP ke Mailpit sehingga developer dapat memeriksa tampilan HTML dan teks polos tanpa mengirim email sungguhan ke luar. Ketika worker queue (misalnya BullMQ di Capstone M2/M3) melakukan retry akibat timeout jaringan sesaat sesudah server SMTP sebenarnya sudah menerima pesan, retry kedua tidak boleh menghasilkan email duplikat di kotak masuk pelanggan. Metode `sendTransactionalEmail(idempotencyKey, to, subject)` memodelkan guard deduplikasi tersebut: panggilan pertama mengembalikan `{ delivered: true, deduplicated: false }`, sedangkan panggilan ulang dengan `idempotencyKey` identik mengembalikan `{ delivered: false, deduplicated: true }`.

## Praktik

Seluruh kode contoh modul ini berada di folder `kode/antrerapi-indo/`. Proyek ini merupakan simulasi lokal **offline**: dependency `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `reflect-metadata`, `rxjs`, dan `zod` berjalan nyata di atas Node.js dan NestJS 12, tetapi tidak ada panggilan HTTP keluar ke server Midtrans, Xendit, Meta Cloud API, maupun SMTP/Mailpit sungguhan. Penyimpanan state menggunakan struktur in-memory `Map`/`Set`, dan secret default menggunakan nilai placeholder sandbox agar aman di-commit.

Struktur proyek yang akan kita telusuri:

```text
kode/
├── uji.ps1
└── antrerapi-indo/
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── app.module.ts
    │   ├── main.ts
    │   ├── payment-gateway.service.ts
    │   └── indo-integration.controller.ts
    └── test/
        └── indo-integration.spec.ts
```

### Langkah 1 · Menyiapkan proyek, konfigurasi TypeScript strict, dan `rawBody`

Pastikan Anda memakai baseline runtime yang sesuai: Node.js 26 LTS dan `pnpm@10.15.0`. File `kode/antrerapi-indo/package.json` mem-pin seluruh versi dependency secara eksplisit tanpa wildcard atau rentang terbuka: `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, dan `@nestjs/testing` pada `12.6.3`, `zod` pada `4.6.7`, `typescript` pada `7.0.2`, `vitest` pada `5.1.2`, `supertest` pada `7.3.2`, serta `@swc/core` dan `unplugin-swc` untuk kompilasi dekorator NestJS di dalam Vitest.

File `tsconfig.json` mengaktifkan `"strict": true`, `"noImplicitOverride": true`, `"experimentalDecorators": true`, `"emitDecoratorMetadata": true`, serta resolusi ESM modern `"module": "nodenext"`. Karena itu seluruh impor relatif antar-file TypeScript wajib memakai ekstensi `.js` (seperti `./app.module.js`).

Hal pertama yang sering terlewat pada proyek NestJS untuk webhook adalah bootstrap di `main.ts`. Kita mengaktifkan `{ rawBody: true }` sejak saat aplikasi dibuat:

```typescript
// File: kode/antrerapi-indo/src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void bootstrap();
}
```

Selanjutnya, `app.module.ts` menyediakan secret integrasi melalui custom injection token `INDO_SECRETS` agar controller tidak pernah membaca `process.env` secara tersebar dan pengujian dapat meng-override konfigurasi dengan bersih:

```typescript
// File: kode/antrerapi-indo/src/app.module.ts
import { Module } from '@nestjs/common';
import { INDO_SECRETS, IndoIntegrationController } from './indo-integration.controller.js';
import { PaymentGatewayIntegrationService } from './payment-gateway.service.js';

@Module({
  controllers: [IndoIntegrationController],
  providers: [
    PaymentGatewayIntegrationService,
    {
      provide: INDO_SECRETS,
      useValue: {
        midtransServerKey: process.env.MIDTRANS_SERVER_KEY ?? 'midtrans-sandbox-secret',
        xenditCallbackToken: process.env.XENDIT_CALLBACK_TOKEN ?? 'xendit-verify-secret',
        whatsappVerifyToken: process.env.WA_VERIFY_TOKEN ?? 'wa-verify-token',
        whatsappAppSecret: process.env.WA_APP_SECRET ?? 'wa-app-secret',
      },
    },
  ],
})
export class AppModule {}
```

Perhatikan bahwa fallback string `'midtrans-sandbox-secret'` dan lainnya di atas hanya dimaksudkan untuk contoh pengujian offline. Di aplikasi production sesungguhnya, gunakan validasi schema env (seperti Zod pada Modul 19) agar proses langsung gagal saat startup jika ada secret yang kosong atau memakai nilai default.

### Langkah 2 · Membangun verifikator signature, state machine, dan layanan notifikasi

Inti logika modul berada di `PaymentGatewayIntegrationService`. Bagian pertama mendefinisikan tipe payload webhook Midtrans dan Xendit (dengan `gross_amount` bertipe `string` agar presisi teksnya terjaga) serta `PaymentStatus` internal. Setelah helper `safeEqualHex` dan `safeEqualUtf8`, metode berikut menangani verifikasi Midtrans, pemetaan status, dan aturan transisi satu arah:

```typescript
// File: kode/antrerapi-indo/src/payment-gateway.service.ts
  verifyMidtransSignature(payload: MidtransWebhookPayload, serverKey: string): boolean {
    const raw = `${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`;
    const expected = createHash('sha512').update(raw, 'utf8').digest('hex');
    return safeEqualHex(payload.signature_key, expected);
  }

  mapMidtransStatus(transactionStatus: string, fraudStatus?: string): PaymentStatus {
    if (transactionStatus === 'settlement') return 'PAID';
    if (transactionStatus === 'capture') {
      if (fraudStatus === 'deny') return 'FAILED';
      if (fraudStatus === 'challenge') return 'PENDING';
      return 'PAID';
    }
    if (transactionStatus === 'pending') return 'PENDING';
    if (transactionStatus === 'expire') return 'EXPIRED';
    if (transactionStatus === 'deny' || transactionStatus === 'cancel') return 'FAILED';
    if (transactionStatus === 'partial_refund') return 'PARTIALLY_REFUNDED';
    if (transactionStatus === 'refund') return 'REFUNDED';
    throw new BadRequestException(`Status Midtrans tidak dikenal: ${transactionStatus}`);
  }
```

Perhatikan cabang `capture` pada `mapMidtransStatus`: bila `fraudStatus === 'challenge'`, metode mengembalikan `'PENDING'`, bukan `'PAID'`. Pada `canTransition`, tabel `allowed` mengunci arah pergerakan status sehingga status terminal (`EXPIRED`, `FAILED`, `REFUNDED`) memiliki daftar transisi kosong:

```typescript
// File: kode/antrerapi-indo/src/payment-gateway.service.ts
  canTransition(current: PaymentStatus | undefined, next: PaymentStatus): boolean {
    if (!current) return true;
    if (current === next) return true;
    const allowed: Record<PaymentStatus, PaymentStatus[]> = {
      PENDING: ['PAID', 'EXPIRED', 'FAILED'],
      PAID: ['PARTIALLY_REFUNDED', 'REFUNDED'],
      PARTIALLY_REFUNDED: ['REFUNDED'],
      EXPIRED: [],
      FAILED: [],
      REFUNDED: [],
    };
    return allowed[current].includes(next);
  }
```

Saat `handleMidtransWebhook` dipanggil, urutan operasinya ketat: verifikasi `signature_key` memakai `serverKey` server, cek deduplikasi dengan idempotency key komposit (`midtrans:${payload.order_id}:${payload.transaction_status}:${payload.fraud_status ?? ''}:${payload.transaction_id ?? ''}`), petakan status dan utamakan `confirmedApiStatus`, lalu validasi `canTransition(current, targetStatus)`. Jika transisi mundur, key tetap dicatat dan respons mengembalikan `ignoredOutOfOrder: true` dengan HTTP `200`.

```typescript
// File: kode/antrerapi-indo/src/payment-gateway.service.ts
  handleMidtransWebhook(
    payload: MidtransWebhookPayload,
    serverKey: string,
    confirmedApiStatus?: PaymentStatus,
  ) {
    if (!this.verifyMidtransSignature(payload, serverKey)) {
      throw new UnauthorizedException('Signature Midtrans tidak valid');
    }
    const idempotencyKey = `midtrans:${payload.order_id}:${payload.transaction_status}:${payload.fraud_status ?? ''}:${payload.transaction_id ?? ''}`;
    if (this.processedKeys.has(idempotencyKey)) {
      return {
        orderId: payload.order_id,
        status: this.orderStates.get(payload.order_id) ?? 'PENDING',
        applied: false,
        duplicate: true,
      };
    }

    const mapped = this.mapMidtransStatus(payload.transaction_status, payload.fraud_status);
    const targetStatus = confirmedApiStatus ?? mapped;
    const current = this.orderStates.get(payload.order_id);

    if (!this.canTransition(current, targetStatus)) {
      this.processedKeys.add(idempotencyKey);
      return {
        orderId: payload.order_id,
        status: current,
        applied: false,
        ignoredOutOfOrder: true,
      };
    }

    this.orderStates.set(payload.order_id, targetStatus);
    this.processedKeys.add(idempotencyKey);
    return {
      orderId: payload.order_id,
      status: targetStatus,
      applied: true,
      duplicate: false,
    };
  }
```

Alur serupa berlaku di `handleXenditWebhook` dengan perbedaan autentikasi pada `callbackToken` (`safeEqualUtf8`) dan key `xendit:${payload.id}:${payload.status}`. Adapun untuk WhatsApp dan email, tiga metode terakhir di service memisahkan verifikasi handshake `GET`, verifikasi HMAC-SHA256 atas `Buffer` mentah, pengiriman template `utility` dengan resolusi `phoneTenantMap`, serta pengiriman email idempotent:

```typescript
// File: kode/antrerapi-indo/src/payment-gateway.service.ts
  verifyWhatsAppChallenge(mode: string, verifyToken: string, challenge: string, expectedToken: string): string {
    if (mode !== 'subscribe' || !safeEqualUtf8(verifyToken, expectedToken)) {
      throw new UnauthorizedException('Verifikasi challenge WhatsApp gagal');
    }
    return challenge;
  }

  verifyWhatsAppSignature(rawBody: Buffer, signatureHeader: string, appSecret: string): boolean {
    if (!signatureHeader.startsWith('sha256=')) return false;
    const providedHex = signatureHeader.slice('sha256='.length);
    const expectedHex = createHmac('sha256', appSecret).update(rawBody).digest('hex');
    return safeEqualHex(providedHex, expectedHex);
  }
```

### Langkah 3 · Memasang endpoint webhook dan validasi Zod di controller

`IndoIntegrationController` menjadi batas HTTP antara jaringan luar dan service. Ada tiga detail penting di file ini:

1. **Tidak ada pembacaan `x-server-key` dari header request:** Endpoint `POST /webhooks/midtrans` hanya meneruskan `this.secrets.midtransServerKey` dari DI token `INDO_SECRETS`. Apabila penyerang mengirimkan header `x-server-key` palsu beserta signature yang cocok dengan secret palsu tersebut, header tersebut sama sekali diabaikan dan request langsung ditolak dengan HTTP `401`.
2. **Status HTTP `200` eksplisit pada semua webhook:** Secara default di NestJS, decorator `@Post()` mengembalikan status `201 Created`. Banyak webhook sender menganggap hanya `200 OK` yang bersih (atau mengharapkan `200`), sehingga kita menambahkan `@HttpCode(200)` pada `onMidtransWebhook`, `onXenditWebhook`, dan `onWhatsAppEvent`.
3. **Fail-closed untuk `req.rawBody`:** `onWhatsAppEvent` memakai tipe `RawBodyRequest<{ rawBody?: Buffer }>` dari `@nestjs/common` dan menolak request dengan `BadRequestException` bila `rawBody` belum aktif. Sedangkan endpoint keluar `POST /notifications/whatsapp/template` memvalidasi payload menggunakan `WhatsAppTemplateSchema` dari `zod` sehingga hanya tiga nama template `utility` resmi yang diizinkan.

```typescript
// File: kode/antrerapi-indo/src/indo-integration.controller.ts
  // Secret Midtrans selalu diambil dari konfigurasi server (INDO_SECRETS), TIDAK pernah dari header client!
  @Post('webhooks/midtrans')
  @HttpCode(200)
  onMidtransWebhook(@Body() body: MidtransWebhookPayload) {
    return this.service.handleMidtransWebhook(body, this.secrets.midtransServerKey);
  }

  // ...
  // Verifikasi HMAC-SHA256 WhatsApp wajib memakai req.rawBody persis (bukan JSON.stringify(body)).
  @Post('webhooks/whatsapp')
  @HttpCode(200)
  onWhatsAppEvent(
    @Req() req: RawBodyRequest<{ rawBody?: Buffer }>,
    @Headers('x-hub-signature-256') signature = '',
  ) {
    if (!req.rawBody) {
      throw new BadRequestException('rawBody tidak tersedia; aktifkan { rawBody: true } di NestFactory.');
    }
    if (!this.service.verifyWhatsAppSignature(req.rawBody, signature, this.secrets.whatsappAppSecret)) {
      throw new UnauthorizedException('Signature WhatsApp tidak valid');
    }
    return { accepted: true };
  }
```

### Langkah 4 · Membuktikan perilaku dengan integration test Vitest dan Supertest

File `test/indo-integration.spec.ts` menguji aplikasi NestJS utuh melalui `Test.createTestingModule({ imports: [AppModule] })` dan memanggil `createNestApplication({ rawBody: true })`. Perhatikan dua kasus uji bernilai tinggi yang membedakan implementasi aman dari implementasi naif:

- Pengujian pertama mengirim header `x-server-key: attacker-forged-secret` dengan signature SHA-512 yang valid untuk secret palsu itu, lalu memastikan responsnya tetap `401`. Di pengujian yang sama, payload `capture` + `fraud_status: 'challenge'` dengan signature server valid harus tetap berstatus `PENDING` (`applied: true`).
- Pengujian keempat mengirim JSON mentah berformat multi-baris dan indentasi dua spasi (`'{\n  "object": "whatsapp_business_account",\n  "entry": []\n}'`) sehingga output `JSON.stringify(req.body)` pasti berbeda dari byte asli. Kelulusan status `200` membuktikan bahwa verifikasi HMAC-SHA256 benar-benar berjalan di atas `req.rawBody`.

```typescript
// File: kode/antrerapi-indo/test/indo-integration.spec.ts
    // Payload berformat spasi berbeda dari JSON.stringify untuk membuktikan verifikasi memakai req.rawBody
    const rawJson = '{\n  "object": "whatsapp_business_account",\n  "entry": []\n}';
    const hmac = createHmac('sha256', 'wa-app-secret')
      .update(Buffer.from(rawJson, 'utf8'))
      .digest('hex');

    const eventRes = await request(app.getHttpServer())
      .post('/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', `sha256=${hmac}`)
      .send(rawJson);
    expect(eventRes.status).toBe(200);
    expect(eventRes.body).toEqual({ accepted: true });
```

### Menjalankan dan menguji

Jalankan skrip pengujian otomatis dari folder root repository (atau relatif dari folder modul ini) memakai PowerShell. Skrip `kode/uji.ps1` menjalankan `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run typecheck`, dan `pnpm test` secara berurutan:

```powershell
pwsh -NoProfile -File .\03-nestjs\bagian-6-integrasi\47-integrasi-layanan-indonesia\kode\uji.ps1
```

Hasil yang diharapkan:

```text
> antrerapi-indo@0.1.0 build ...\kode\antrerapi-indo
> tsc -p tsconfig.build.json

> antrerapi-indo@0.1.0 typecheck ...\kode\antrerapi-indo
> tsc --noEmit

> antrerapi-indo@0.1.0 test ...\kode\antrerapi-indo
> vitest run

 RUN  v5.1.2 .../kode/antrerapi-indo

 ✓ test/indo-integration.spec.ts (4 tests) 489ms

 Test Files  1 passed (1)
      Tests  4 passed (4)
   Start at  04:08:52
   Duration  1.77s (import 61%, tests 32%, transform 7%)

LULUS antrerapi-indo
```

Untuk menguji seluruh file solusi latihan secara terpisah dengan test runner bawaan Node.js 26 LTS:

```powershell
node --test .\03-nestjs\bagian-6-integrasi\47-integrasi-layanan-indonesia\solusi\latihan-1\midtrans-signature.test.ts
node --test .\03-nestjs\bagian-6-integrasi\47-integrasi-layanan-indonesia\solusi\latihan-2\xendit-webhook-guard.test.ts
node --test .\03-nestjs\bagian-6-integrasi\47-integrasi-layanan-indonesia\solusi\latihan-3\payment-state-machine.test.ts
node --test .\03-nestjs\bagian-6-integrasi\47-integrasi-layanan-indonesia\solusi\latihan-4\whatsapp-webhook-verify.test.ts
```

## Konvensi & best practice production

Menerapkan integrasi pihak ketiga di lingkungan production memerlukan disiplin tambahan dibandingkan lulus test lokal in-memory:

- **Jaga handler webhook tetap tipis dan balas `200` cepat.** Jangan menjalankan pemanggilan PDF generator, pengiriman email SMTP, atau beberapa query laporan di dalam thread request webhook. Setelah memverifikasi signature dan mencatat event mentah beserta idempotency key ke tabel outbox/inbox database dalam satu transaksi singkat, segera kembalikan HTTP `200` dan serahkan efek samping ke worker antrean (seperti BullMQ). Gateway seperti Midtrans dan Meta memiliki timeout ketat; respons lambat akan memicu banjir retry otomatis.
- **Pisahkan validasi payload dan kredensial per tenant.** Pada kode latihan ini, `INDO_SECRETS` menyimpan satu set secret global demi kesederhanaan demo. Di SaaS multi-tenant seperti **AntreRapi**, endpoint webhook tenant sebaiknya menyertakan identitas tenant non-rahasia di path (misalnya `/webhooks/midtrans/:tenantSlug`) atau memetakan `order_id` unik ke `tenantId` terlebih dahulu untuk memuat `serverKey` atau `callbackToken` terenkripsi milik tenant tersebut (envelope encryption sesuai aturan BR-40 Capstone).
- **Wajib konfirmasi ulang status akhir ke API provider.** Sebelum menandai booking lunas atau memicu pengembalian slot otomatis, lakukan HTTP `GET` ke endpoint status resmi provider dengan timeout ketat (misalnya 5 detik) dan circuit breaker. Jika API provider sedang gangguan sementara, tahan event di antrean retry alih-alih menebak status dari satu payload webhook.
- **Bedakan logika `applied`, `duplicate`, dan `ignoredOutOfOrder` di observability.** Jangan diam-diam membuang webhook out-of-order tanpa jejak. Catat metric counter dan structured log berisi `provider`, `orderId`, `currentStatus`, `incomingStatus`, dan `correlationId`—tanpa pernah mencetak `serverKey`, `x-callback-token`, `appSecret`, atau nomor telepon pelanggan mentah di log.
- **Validasi schema body webhook sebelum dipakai.** Di contoh modul ini, `onMidtransWebhook` dan `onXenditWebhook` memakai tipe TypeScript murni di decorator `@Body()` (yang hilang di runtime). Di production, validasi seluruh field wajib memakai schema Zod (termasuk memastikan `gross_amount` bertipe `string`) dan biarkan field tambahan yang belum dikenal diabaikan (`strip`) agar penambahan field baru oleh gateway tidak memecahkan parser Anda.

> [!IMPORTANT]
> **Di production:** Aktifkan `{ rawBody: true }` di `NestFactory.create`, simpan `rawBody` buffer sebelum parser JSON mengubah spasi atau urutan field, dan hitung signature HMAC webhook langsung dari buffer mentah tersebut memakai `crypto.timingSafeEqual`. Selain itu, pindahkan penyimpanan `orderStates` dan `processedKeys` dari `Map`/`Set` in-memory ke tabel PostgreSQL dengan unique constraint pada `idempotency_key` dan penguncian baris transaksi agar aman saat aplikasi dijalankan pada banyak replika container.

> [!CAUTION]
> **Keamanan:** Jangan pernah menerima `serverKey`, `callbackToken`, atau flag bypass verifikasi (seperti `x-server-key` atau `skipVerify`) dari header, query string, maupun body request HTTP. Secret autentikasi webhook wajib berasal dari konfigurasi atau Secret Manager di sisi server. Saat terjadi dugaan kebocoran kredensial tenant, rotasi secret di dashboard gateway lalu perbarui catatan envelope encryption tenant secara segera.

## Kesalahan umum (anti-pattern)

### 1. Menerima `x-server-key` dari header caller

```typescript
// File: src/indo-integration.controller.ts (salah)
// Pseudo-code, tidak untuk dijalankan
@Post('webhooks/midtrans')
onMidtransWebhook(
  @Body() body: MidtransWebhookPayload,
  @Headers('x-server-key') callerKey: string,
) {
  return this.service.handleMidtransWebhook(body, callerKey);
}
```

Akibatnya: penyerang dapat menciptakan kunci acak sendiri (misalnya `attacker-forged-secret`), menghitung SHA-512 yang sah menggunakan kunci tersebut, mengirimkannya di header `x-server-key`, dan memalsukan status `settlement` untuk booking mana pun.

```typescript
// File: kode/antrerapi-indo/src/indo-integration.controller.ts (benar)
  @Post('webhooks/midtrans')
  @HttpCode(200)
  onMidtransWebhook(@Body() body: MidtransWebhookPayload) {
    return this.service.handleMidtransWebhook(body, this.secrets.midtransServerKey);
  }
```

### 2. Mem-parse `gross_amount` Midtrans ke `number` sebelum verifikasi SHA-512

```typescript
// File: src/payment-gateway.service.ts (salah)
// Pseudo-code, tidak untuk dijalankan
const amount = Number(payload.gross_amount); // "56000.00" menjadi 56000
const raw = `${payload.order_id}${payload.status_code}${amount}${serverKey}`;
const expected = createHash('sha512').update(raw, 'utf8').digest('hex');
return payload.signature_key === expected;
```

Akibatnya: `"56000.00"` berubah menjadi `"56000"`, sehingga hash SHA-512 tidak pernah cocok dengan `signature_key` kiriman Midtrans dan seluruh notifikasi pembayaran sah ditolak `401`. Selain itu, penggunaan `===` juga tidak constant-time.

```typescript
// File: kode/antrerapi-indo/src/payment-gateway.service.ts (benar)
  verifyMidtransSignature(payload: MidtransWebhookPayload, serverKey: string): boolean {
    const raw = `${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`;
    const expected = createHash('sha512').update(raw, 'utf8').digest('hex');
    return safeEqualHex(payload.signature_key, expected);
  }
```

### 3. Menghitung HMAC WhatsApp dari `JSON.stringify(body)` alih-alih `req.rawBody`

```typescript
// File: src/indo-integration.controller.ts (salah)
// Pseudo-code, tidak untuk dijalankan
@Post('webhooks/whatsapp')
onWhatsAppEvent(@Body() body: unknown, @Headers('x-hub-signature-256') signature = '') {
  const serialized = Buffer.from(JSON.stringify(body), 'utf8');
  if (!this.service.verifyWhatsAppSignature(serialized, signature, this.secrets.whatsappAppSecret)) {
    throw new UnauthorizedException('Signature WhatsApp tidak valid');
  }
  return { accepted: true };
}
```

Akibatnya: perbedaan spasi, newline, urutan properti JSON, atau escape karakter Unicode antara payload asli Meta dan hasil serialisasi ulang `JSON.stringify` membuat signature HMAC-SHA256 gagal diverifikasi meskipun `appSecret` sudah benar.

```typescript
// File: kode/antrerapi-indo/src/indo-integration.controller.ts (benar)
  @Post('webhooks/whatsapp')
  @HttpCode(200)
  onWhatsAppEvent(
    @Req() req: RawBodyRequest<{ rawBody?: Buffer }>,
    @Headers('x-hub-signature-256') signature = '',
  ) {
    if (!req.rawBody) {
      throw new BadRequestException('rawBody tidak tersedia; aktifkan { rawBody: true } di NestFactory.');
    }
    if (!this.service.verifyWhatsAppSignature(req.rawBody, signature, this.secrets.whatsappAppSecret)) {
      throw new UnauthorizedException('Signature WhatsApp tidak valid');
    }
    return { accepted: true };
  }
```

### 4. Memetakan `capture` dengan `fraud_status: 'challenge'` sebagai `PAID` dan memakai idempotency key terlalu sempit

```typescript
// File: src/payment-gateway.service.ts (salah)
// Pseudo-code, tidak untuk dijalankan
if (transactionStatus === 'settlement' || transactionStatus === 'capture') {
  return 'PAID';
}
// Idempotency hanya berbasis order_id:
const idempotencyKey = `midtrans:${payload.order_id}`;
```

Akibatnya: dua bug serius terjadi bersamaan. Pertama, transaksi kartu yang ditandai `challenge` oleh Fraud Detection System langsung melunasi slot booking padahal dana berisiko ditolak. Kedua, jika notifikasi pertama yang masuk adalah `pending` atau `challenge`, seluruh event lanjutan (`settlement`, `partial_refund`, atau percobaan bayar kedua dengan `transaction_id` baru) diabaikan karena `order_id` sudah tercatat di `processedKeys`.

```typescript
// File: kode/antrerapi-indo/src/payment-gateway.service.ts (benar)
    if (transactionStatus === 'capture') {
      if (fraudStatus === 'deny') return 'FAILED';
      if (fraudStatus === 'challenge') return 'PENDING';
      return 'PAID';
    }
    // ...
    const idempotencyKey = `midtrans:${payload.order_id}:${payload.transaction_status}:${payload.fraud_status ?? ''}:${payload.transaction_id ?? ''}`;
```

> [!WARNING]
> **Jebakan:** Jangan mem-parse `gross_amount` Midtrans menjadi angka desimal lalu memformatnya ulang sebelum menghitung SHA-512, dan jangan mengabaikan `fraud_status` saat `transaction_status` bernilai `capture`. `"56000.00"` yang berubah menjadi `"56000"` akan selalu menggagalkan verifikasi `signature_key` di production, sedangkan `capture` dengan `challenge` yang dianggap lunas dapat menyebabkan kerugian finansial nyata bagi tenant.

## Di dunia nyata

Pada SaaS reservasi UMKM seperti **AntreRapi (PT Antre Rapi Nusantara)**, variasi kesiapan teknis dan metode pembayaran antar-tenant menentukan desain operasional sehari-hari. Sebuah salon di Bandung mungkin hanya mengaktifkan QRIS dan virtual account melalui Midtrans Snap untuk memungut DP Rp56.000, sementara klinik kecantikan di Jakarta memilih Xendit Invoice agar terbiasa dengan alur penagihan yang sama seperti invoice vendor mereka. Dengan satu port `PaymentGateway` dan tiga adapter yang lulus contract test seragam, tim engineering cukup menambah satu konfigurasi terenkripsi per tenant tanpa menggandakan logika booking atau refund.

Pada sisi notifikasi, jadwal pengingat H-1 (`booking_reminder_h1`) dan H-2 jam (`booking_reminder_2h`) sangat sensitif terhadap zona waktu Indonesia (WIB, WITA, WIT) serta aturan jendela 24 jam WhatsApp Business Platform. Kesalahan umum startup tahap awal adalah mengirim teks bebas melalui endpoint pesan biasa sehingga gagal di luar jendela layanan, atau menaruh pengiriman email dan WhatsApp langsung di handler webhook pembayaran sehingga satu gangguan jaringan SMTP menyebabkan timeout webhook dari Midtrans. Pola yang umum di tim backend produksi adalah menyimpan event terverifikasi ke database, membalas `200`, lalu menyerahkan pengiriman WhatsApp kategori `utility` dan email idempotent ke antrean worker asinkron dengan pelacakan status `sent`, `delivered`, `read`, dan `failed` per `phone_number_id` tenant.

Ketika meninjau arsitektur dengan tim legal atau kepatuhan, prinsip paling menentukan adalah batas aliran dana: karena **AntreRapi** menggunakan akun gateway milik masing-masing tenant alih-alih menampung dana DP di rekening platform, rekonsiliasi keuangan menjadi tanggung jawab langsung antara tenant dan penyedia payment gateway-nya. Sementara itu, platform tetap bertanggung jawab penuh atas isolasi kredensial tenant, audit log webhook, keakuratan idempotency, dan keamanan endpoint publik.

## Latihan

Kerjakan keempat latihan berikut secara mandiri tanpa membuka folder `solusi/`. Setiap file solusi merupakan modul TypeScript mandiri yang dapat diuji langsung dengan `node --test <file>.test.ts`.

1. **[Dasar] Midtrans Signature Verifier:** Buat fungsi verifikasi `signature_key` SHA-512 yang menjaga nilai string `gross_amount` persis seperti dikirim Midtrans (`"56000.00"` vs `"56000"`) serta memakai perbandingan constant-time `crypto.timingSafeEqual`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* Test `node --test .\midtrans-signature.test.ts` lulus; input `"56000.00"` mengembalikan `true` dan input `"56000"` mengembalikan `false` untuk signature yang sama.
2. **[Dasar] Xendit Callback Guard:** Implementasikan guard webhook Xendit yang memvalidasi header `x-callback-token` secara constant-time dan mendeduplikasi event berdasarkan `eventId` sehingga membedakan hasil `REJECTED`, `APPLIED`, dan `DUPLICATE`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Test `node --test .\xendit-webhook-guard.test.ts` lulus; token salah mengembalikan `REJECTED`, panggilan pertama dengan token benar mengembalikan `APPLIED`, dan retry dengan `eventId` sama mengembalikan `DUPLICATE`.
3. **[Menengah] Payment State Machine:** Bangun fungsi transisi state machine satu arah untuk status `PENDING`, `PAID`, `EXPIRED`, `PARTIALLY_REFUNDED`, dan `REFUNDED` yang menolak transisi mundur (`PAID` ke `EXPIRED`) namun tetap mengizinkan refund bertahap (`PAID` ke `PARTIALLY_REFUNDED` ke `REFUNDED`). Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Test `node --test .\payment-state-machine.test.ts` lulus; percobaan `EXPIRED` sesudah `PAID` mempertahankan status `PAID`, dan `PARTIALLY_REFUNDED` sesudah `PAID` berhasil.
4. **[Tantangan] WhatsApp Webhook Verify:** Tangani dua endpoint logika WhatsApp Cloud API sekaligus: validasi handshake `GET` (`hub.mode === 'subscribe'`, `hub.verify_token`, mengembalikan `hub.challenge` atau `null`) dan verifikasi HMAC-SHA256 header `X-Hub-Signature-256` atas `Buffer` raw body `POST`. Sebagai penguatan tambahan di kode Anda sendiri, ganti perbandingan token pada `verifyChallenge` agar juga memakai `timingSafeEqual` seperti pada `PaymentGatewayIntegrationService`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Test `node --test .\whatsapp-webhook-verify.test.ts` lulus; handshake valid mengembalikan `challenge`, token salah mengembalikan `null`, signature raw body valid mengembalikan `true`, dan signature salah mengembalikan `false`.

## Ringkasan

- Gunakan satu port `PaymentGateway` dengan adapter terpisah (simulator, Midtrans, Xendit) dan akun gateway milik masing-masing tenant agar **AntreRapi** terhindar dari risiko menampung dana pihak ketiga.
- Secret verifikasi Midtrans (`serverKey`), Xendit (`x-callback-token`), dan WhatsApp (`verifyToken`, `appSecret`) wajib bersumber eksklusif dari konfigurasi server—tidak pernah diterima dari header caller seperti `x-server-key`.
- Pertahankan `gross_amount` Midtrans sebagai `string` persis saat menghitung SHA-512, dan aktifkan `{ rawBody: true }` di NestJS agar HMAC-SHA256 `x-hub-signature-256` WhatsApp dihitung atas byte HTTP asli, bukan `JSON.stringify(body)`.
- Bandingkan seluruh signature dan token secara constant-time menggunakan `crypto.timingSafeEqual` dengan pemeriksaan panjang buffer terlebih dahulu untuk mencegah `RangeError` dan timing attack.
- Lindungi status pembayaran memakai state machine satu arah (`PENDING`, `PAID`, `EXPIRED`, `FAILED`, `PARTIALLY_REFUNDED`, `REFUNDED`): petakan `capture` + `fraud_status: 'challenge'` ke `PENDING`, konfirmasi ulang status akhir via API provider, dan balas HTTP `200` dengan flag `ignoredOutOfOrder` untuk event basi.
- Rancang idempotency key komposit (`midtrans:{order_id}:{transaction_status}:{fraud_status}:{transaction_id}` dan `xendit:{id}:{status}`) serta idempotency key untuk email transaksional agar event sah yang berbeda tidak tertelan dan retry duplikat tetap aman.
- Di luar customer service window 24 jam, pengingat WhatsApp wajib memakai template kategori `utility` dengan pemetaan `phone_number_id` ke `tenantSlug`; pada deployment multi-replika, pindahkan state dan deduplikasi dari memori lokal ke PostgreSQL dengan constraint unik.

## Referensi resmi

- [Midtrans Docs — HTTP Notifications & Signature](https://docs.midtrans.com/)
- [Xendit Developers — Invoices & Webhook Verification](https://developers.xendit.co/)
- [Meta WhatsApp Cloud API — Webhooks](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks)
- [RFC 2104 — HMAC: Keyed-Hashing for Message Authentication](https://datatracker.ietf.org/doc/html/rfc2104)
- [NestJS Documentation — Raw Body](https://docs.nestjs.com/faq/raw-body)
- [Node.js Documentation — Crypto (`timingSafeEqual`, `createHash`, `createHmac`)](https://nodejs.org/api/crypto.html)

## Checkpoint capstone

Terapkan konsep dan kontrak modul ini ke [Capstone SaaS Booking — Milestone M5](../../capstone-saas-booking/README.md):

- [ ] Adapter `PaymentGateway` memiliki tiga implementasi (simulator, Midtrans, Xendit) yang lulus contract test seragam dengan pemilihan akun gateway per tenant lewat konfigurasi terenkripsi (BR-40).
- [ ] Endpoint webhook Midtrans memverifikasi `signature_key` SHA-512 (dengan `gross_amount` string persis dan `serverKey` milik server, tanpa bypass `x-server-key`), endpoint Xendit memverifikasi `x-callback-token`, keduanya memakai `crypto.timingSafeEqual`, dan status akhir dikonfirmasi ulang lewat API status provider.
- [ ] State machine satu arah menolak transisi mundur (`PAID -> EXPIRED`), menjaga `capture` + `fraud_status: 'challenge'` tetap `PENDING`, serta menyimpan idempotency key komposit dan status pembayaran secara persisten di PostgreSQL.
- [ ] Pengingat booking WhatsApp memakai template message kategori `utility` dengan pemetaan `phone_number_id` ke tenant, webhook WhatsApp diaktifkan dengan `{ rawBody: true }` dan diverifikasi via HMAC-SHA256 `X-Hub-Signature-256`, serta status `sent`/`delivered`/`read`/`failed` tercatat.
- [ ] Pengiriman email transaksional memakai idempotency key yang tahan terhadap retry queue BullMQ dan teruji di lingkungan lokal menggunakan Mailpit.

---

← [46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) →
