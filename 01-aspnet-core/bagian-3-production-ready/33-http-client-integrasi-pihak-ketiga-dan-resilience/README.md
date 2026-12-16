# Modul 33 · HTTP client, integrasi pihak ketiga & resilience

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 20 & 25 (REST, idempotency)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Mengonfigurasi `IHttpClientFactory` dan Typed Client dengan pengaturan [timeout](../../../05-lampiran/glosarium.md#timeout) eksplisit serta menghindari socket exhaustion akibat `new HttpClient()`.
2. Menerapkan pipeline [resilience](../../../05-lampiran/glosarium.md#resilience) resmi `Microsoft.Extensions.Http.Resilience` (Polly v8): [retry](../../../05-lampiran/glosarium.md#retry) 3 kali dengan backoff, [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker), dan total timeout.
3. Menjaga [idempotency](../../../05-lampiran/glosarium.md#idempotency) panggilan keluar dan memverifikasi [webhook](../../../05-lampiran/glosarium.md#webhook) masuk secara constant-time (`HMACSHA256` + `CryptographicOperations.FixedTimeEquals`).
4. Mengimplementasikan integrasi simulator ekspedisi Delivery Order (DO) (`M2-F08`): signature salah ditolak `401`, dan webhook duplikat hanya diproses satu kali.

---

## Konsep

### 1. `IHttpClientFactory` & `Microsoft.Extensions.Http.Resilience` (Polly v8)

```mermaid
flowchart LR
    ERP["Sales / Logistics Service"] --> CB{"Circuit Breaker CLOSED?"}
    CB -->|"OPEN (gagal beruntun)"| E503["503 Service Unavailable (ProblemDetails)"]
    CB -->|"CLOSED"| RET["Retry 3x Backoff + Timeout 5s"]
    RET -->|"200 OK"| DO["Update Resi Pengiriman DO"]
    WH["Webhook Ekspedisi"] --> SIG{"HMAC-SHA256 Valid & EventId Baru?"}
    SIG -->|"Signature Salah"| E401["401 Unauthorized"]
    SIG -->|"Valid & Baru"| UPD["Update Status DO 1x"]
```

- **Mengapa `IHttpClientFactory`?** Membuat `new HttpClient()` per request menghabiskan socket `TIME_WAIT` di sistem operasi. `IHttpClientFactory` mengelola pool `HttpMessageHandler` dengan rotasi DNS otomatis.
- **Standard Resilience Handler:** `builder.Services.AddHttpClient<CourierClient>(...).AddStandardResilienceHandler(...)` mengaktifkan timeout 5 detik, retry 3 kali dengan jitter backoff, dan circuit breaker secara terpadu.

### 2. Keamanan & Idempotency Webhook Ekspedisi (`M2-F08`)

- **Verifikasi HMAC-SHA256:** simulator ekspedisi menandatangani body JSON dengan shared secret. Endpoint webhook wajib membandingkan signature dengan `CryptographicOperations.FixedTimeEquals` dan mengembalikan `401` bila tidak cocok.
- **Deduplikasi webhook:** penyedia eksternal dapat mengirim ulang webhook yang sama bila respons `200 OK` terlambat diterima. Simpan `EventId` di `ProcessedWebhooks` agar status DO tidak diproses berulang.

> [!IMPORTANT]
> **Di production:** Pasang `AddStandardResilienceHandler` dengan `AttemptTimeout = 5s`, `MaxRetryAttempts = 3`, `CircuitBreaker.FailureRatio = 0.5`, dan selalu wajibkan `Idempotency-Key` pada endpoint eksternal yang bermutasi.

> [!WARNING]
> **Jebakan:** Mengaktifkan retry otomatis pada operasi `POST` ke mitra yang tidak mendukung `Idempotency-Key` dapat menciptakan dua pengiriman barang atau dua tagihan faktur saat terjadi timeout baca.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpResilience.slnx`) untuk ERP **PT Jati Rekaan Furnitur (`JRF`)**:

- `CourierIntegrationService`: simulasi pipeline resilience outbound (retry hingga 3x + sliding-window circuit breaker terbuka saat rasio gagal >= 50%), verifikasi signature webhook HMAC-SHA256 (`401` bila tidak valid), dan deduplikasi webhook berdasarkan `EventId`.
- `Program.cs`: `POST /api/v1/courier/dispatch`, `POST /api/v1/courier/webhook`, dan `GET /api/v1/courier/do/{doNo}` dengan respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details).
- `ResilienceIntegrationTests`: memverifikasi retry 3x + pembukaan circuit breaker (`503`), penolakan signature webhook salah (`401`), serta pemrosesan webhook duplikat hanya 1 kali.

```powershell
dotnet test kode\ErpResilience.slnx
```

---

## Konvensi & best practice production

- **Gunakan Typed Client + `IHttpClientFactory`:** jangan pernah instansiasi `HttpClient` di dalam loop atau per request.
- **Pisahkan timeout per percobaan dan timeout total:** mis. 5 detik per percobaan, 15 detik total termasuk retry.
- **Kembalikan `200 OK` cepat pada webhook:** lakukan verifikasi signature & deduplikasi, lalu proses mutasi berat secara cepat/terjadwal.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai `new HttpClient()` di dalam controller/service per request | `SocketException` (port exhaustion) di beban tinggi | Gunakan `IHttpClientFactory` / Typed Client |
| Menerima webhook tanpa memverifikasi signature HMAC | Pihak luar bisa memalsukan status pengiriman `DELIVERED` | Verifikasi `X-Signature` dengan `FixedTimeEquals` -> `401` |
| Tidak melakukan deduplikasi `EventId` webhook | Event duplikat memicu notifikasi dan update berulang | Catat `EventId` yang sudah diproses |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitur (`JRF`)**, pengiriman 10 meja makan `MM-160` ke toko mebel Jakarta tercatat pada `DO/JRF/2026/06/00001`. Ketika simulator ekspedisi mengirim webhook `DELIVERED`, backend memvalidasi signature HMAC (`401` jika salah) dan memastikan pengiriman ulang webhook yang sama tidak memproses ulang status DO.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `CourierWebhookSigner` untuk menghasilkan dan memverifikasi signature HMAC-SHA256 secara constant-time.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `WebhookDeduplicator` agar `EventId` yang sama hanya diproses satu kali.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `ResilienceRetryPipeline` yang melakukan maksimal 3 kali percobaan pada kegagalan transient.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `CircuitBreakerGuard` yang membuka sirkuit saat kegagalan >= 50% pada jendela panggilan.

---

## Ringkasan dan Referensi resmi

- **`IHttpClientFactory` + `Microsoft.Extensions.Http.Resilience`** memberi timeout, retry backoff, dan circuit breaker standar industri di .NET 10.
- **Verifikasi HMAC + deduplikasi `EventId`** mengamankan webhook ekspedisi DO (`M2-F08`).
- Referensi resmi:
  - [Build resilient HTTP apps in .NET](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
  - [Use IHttpClientFactory to implement resilient HTTP requests](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/implement-resilient-applications/use-httpclientfactory-to-implement-resilient-http-requests)

---

## Checkpoint capstone

- [x] Pipeline resilience outbound (timeout, retry 3x, circuit breaker) dan webhook ekspedisi DO (`401` signature salah, deduplikasi duplikat, `M2-F08`) telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [34 · File, dokumen & notifikasi](../34-file-dokumen-dan-notifikasi/README.md) →
