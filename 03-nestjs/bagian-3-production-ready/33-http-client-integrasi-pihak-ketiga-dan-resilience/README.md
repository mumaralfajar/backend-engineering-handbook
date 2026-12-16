# Modul 33 · HTTP client, integrasi pihak ketiga & resilience

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 25 & 32 (Idempotency, outbox & event-driven)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memilih antara `fetch` bawaan Node.js 26 (`AbortSignal.timeout`) dan `@nestjs/axios` untuk panggilan HTTP keluar.
2. Menerapkan pola [Resilience](../../../05-lampiran/glosarium.md#resilience): [Timeout](../../../05-lampiran/glosarium.md#timeout) eksplisit (5 detik), [Retry](../../../05-lampiran/glosarium.md#retry) dengan exponential [Backoff](../../../05-lampiran/glosarium.md#backoff) hanya pada error transien (`5xx`/timeout), serta [Circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker) (Cockatiel).
3. Menerima [Webhook](../../../05-lampiran/glosarium.md#webhook) secara aman: membaca *raw body*, memverifikasi signature [HMAC](../../../05-lampiran/glosarium.md#hmac)/SHA-512 secara constant-time (`401` bila salah), menjaga [Idempotency](../../../05-lampiran/glosarium.md#idempotency) pengiriman ulang, dan merespons cepat (< 2 detik).

---

## Konsep

### 1. Timeout, Retry Selektif & Circuit Breaker (Cockatiel)

Layanan pihak ketiga seperti payment gateway atau WhatsApp Cloud API suatu saat pasti melambat atau mengembalikan `503 Service Unavailable`. Tanpa batas waktu (*timeout*), koneksi HTTP keluar akan menggantung hingga worker kehabisan memory atau thread pool.

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: Kegagalan beruntun >= threshold
    OPEN --> HALF_OPEN: Cooldown selesai
    HALF_OPEN --> CLOSED: Request percobaan sukses
    HALF_OPEN --> OPEN: Request percobaan gagal
```

Aturan penting saat memanggil API eksternal:

1. **Timeout wajib ada:** misalnya `AbortSignal.timeout(5000)` pada `fetch`.
2. **Retry hanya untuk error transien:** ulangi maksimal 3 kali untuk `5xx` atau timeout, **jangan pernah** retry `400`/`401`/`422` karena request yang salah akan tetap gagal.
3. **Circuit breaker:** di production NestJS, package `cockatiel` membungkus `retry` dan `circuitBreaker` agar begitu gateway down, aplikasi langsung melakukan *fail-fast* (`503` [Problem Details](../../../05-lampiran/glosarium.md#problem-details)) selama masa cooldown alih-alih memperparah antrean.

### 2. Menerima Webhook dengan Aman & Idempotent

- **Raw body & verifikasi signature constant-time:** aktifkan `rawBody: true` di `NestFactory.create(AppModule, { rawBody: true })` untuk menghitung HMAC atas byte asli payload. Untuk notifikasi Midtrans, hitung `SHA-512(order_id + status_code + gross_amount + server_key)` persis dari string `gross_amount` yang diterima, lalu bandingkan memakai `crypto.timingSafeEqual`. Jika tidak cocok, balas `401 Unauthorized` tanpa mengubah data apa pun.
- **Idempotency & respons cepat:** payment gateway bisa mengirim webhook yang sama 3 kali bila sempat timeout. Catat kunci idempotency per notifikasi/status agar perubahan status hanya terjadi 1 kali, dan lempar pemrosesan berat (seperti kirim email/WhatsApp lanjutan) ke queue asinkron agar respons HTTP webhook selesai di bawah 2 detik.

> [!IMPORTANT]
> **Di production:** Gunakan `cockatiel` (`handleWhen(...)`, `retry(...)`, `circuitBreaker(...)`, `wrap(...)`) untuk panggilan keluar ke payment gateway dan WhatsApp Cloud API, serta konfirmasi ulang status akhir lewat endpoint status gateway sebelum mengubah saldo atau status langganan.

> [!WARNING]
> **Jebakan:** Mengurai JSON terlebih dahulu lalu memanggil `JSON.stringify(req.body)` saat verifikasi HMAC webhook akan mengubah spasi/urutan field dan membuat signature gagal verifikasi di production. Selalu gunakan `req.rawBody` asli untuk signature berbasis payload mentah.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-resilience`) yang mempraktikkan pola HTTP resilience dan webhook receiver:

- `ResilientClientService`: klien HTTP dengan timeout, retry selektif (hanya `5xx`/timeout, bukan `4xx`), dan circuit breaker 3-status (`CLOSED`, `OPEN`, `HALF_OPEN`) dengan `HTTP_TRANSPORT` + `RESILIENCE_CLOCK` yang bisa di-override di test.
- `WebhookService`: memverifikasi `signature_key` SHA-512 dengan `timingSafeEqual` (`401` RFC 9457 jika salah), menegakkan idempotency ketika webhook yang sama dikirim 3 kali, dan mengantrekan proses lanjutan agar respons cepat.
- `ResilienceController`: `POST /v1/payments/charge`, `POST /v1/webhooks/payment`, `GET /v1/payments/circuit-state`, dan `GET /v1/payments/orders/:orderId`.

```powershell
cd kode\antrerapi-resilience
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **Pisahkan policy per downstream:** circuit breaker untuk payment gateway tidak boleh memblokir panggilan ke WhatsApp API.
- **Sertakan `Idempotency-Key` pada panggilan mutasi keluar:** misalnya saat melakukan refund ke gateway agar retry tidak memicu refund ganda.
- **Log tanpa kredensial:** jangan pernah mencetak `serverKey` atau header otorisasi ke log.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memanggil `fetch(url)` tanpa timeout | Koneksi menggantung dan menghabiskan resource API | Selalu pasang `AbortSignal.timeout(5000)` |
| Melakukan retry pada status `400`/`401` | Membuang waktu dan kuota API untuk error permanen | Retry hanya pada `5xx` atau timeout jaringan |
| Tidak melakukan deduplikasi webhook | Status berubah berkali-kali atau email terkirim ganda | Terapkan kunci idempotency per `order_id:transaction_status` |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, saat webhook dari simulator gateway Midtrans datang, server langsung memvalidasi `signature_key` dengan `timingSafeEqual`, membuang request yang signature-nya palsu (`401`), memastikan notifikasi duplikat tidak memicu konfirmasi ganda, dan segera mengembalikan `200 OK` kurang dari 2 detik.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `fetchWithTimeout` memakai `AbortController` dan uji pembatalan saat melebihi batas milidetik.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun fungsi `isRetryableStatus(statusCode)` yang hanya mengembalikan `true` untuk error transien (`408`, `429`, `5xx`).
3. **Latihan 3 (`solusi/latihan-3/`):** Implementasikan `SimpleCircuitBreaker` dengan transisi `CLOSED` → `OPEN` → `HALF_OPEN` → `CLOSED`.
4. **Latihan 4 (`solusi/latihan-4/`):** Buat `verifyAndDedupeWebhook` yang menolak signature invalid (`401`) dan mendeteksi webhook duplikat.

---

## Ringkasan dan Referensi resmi

- **Timeout + retry selektif + circuit breaker** mencegah kegagalan satu vendor meruntuhkan seluruh API.
- **Webhook aman** menuntut verifikasi signature constant-time, idempotency, dan respons cepat di bawah 2 detik.
- Referensi resmi:
  - [NestJS Docs: HTTP Module](https://docs.nestjs.com/techniques/http-module)
  - [Cockatiel: Resilience & Transient-Fault-Handling](https://github.com/connor4312/cockatiel)
  - [Midtrans Docs: Handle Notifications](https://docs.midtrans.com/reference/handle-notifications)

---

## Checkpoint capstone

- [x] Klien gateway dengan timeout 5 detik, retry backoff 5xx/timeout, circuit breaker, serta penerima webhook bertanda tangan (`401`) dan idempotent telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [34 · File, dokumen & notifikasi](../34-file-dokumen-dan-notifikasi/README.md) →
