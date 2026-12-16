# Modul 33 · HTTP client, integrasi pihak ketiga & resilience

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 20 & 25 (REST, idempotency)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membangun HTTP client modern di Spring Boot memakai `RestClient` dan deklaratif `@HttpExchange` dengan pengaturan [timeout](../../../05-lampiran/glosarium.md#timeout) eksplisit.
2. Menerapkan pola [resilience](../../../05-lampiran/glosarium.md#resilience) Resilience4j: [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker), [retry](../../../05-lampiran/glosarium.md#retry) selektif hanya untuk kegagalan transient, dan bulkhead.
3. Menjaga [idempotency](../../../05-lampiran/glosarium.md#idempotency) panggilan eksternal memakai `Idempotency-Key` serta memverifikasi signature [webhook](../../../05-lampiran/glosarium.md#webhook) HMAC-SHA256 secara constant-time.
4. Mengimplementasikan siklus status transfer antarbank BI-FAST (`BR-35`): timeout berujung `UNKNOWN` (dana tetap tertahan di penampungan `2-3000`) dan diselesaikan lewat inquiry hingga maksimal 30 kali sebelum masuk `INVESTIGATION`.

---

## Konsep

### 1. `RestClient`, `@HttpExchange` & Circuit Breaker

```mermaid
flowchart LR
    APP["Core Banking Service"] --> CB{"Circuit Breaker CLOSED?"}
    CB -->|"OPEN (gagal >= 50%)"| FAST["Tolak Cepat 503 ProblemDetail"]
    CB -->|"CLOSED"| HTTP["RestClient / @HttpExchange + Timeout"]
    HTTP -->|"202 ACCEPTED"| SENT["SENT -> Inquiry Status"]
    HTTP -->|"Timeout / Ambigu"| UNK["UNKNOWN (Hold di 2-3000)"]
    UNK -->|"Job Inquiry <= 30x"| RES["SUCCESS / FAILED / INVESTIGATION"]
```

- **`RestClient` & `@HttpExchange`:** Spring Boot 4 merekomendasikan `RestClient` sinkron (menggantikan `RestTemplate`) dan `@HttpExchange` untuk deklarasi client bertipe aman. Selalu pasang `connectTimeout` (mis. 2 detik) dan `readTimeout` (mis. 5 detik) pada `HttpComponentsClientHttpRequestFactory` atau `JdkClientHttpRequestFactory`.
- **Circuit breaker (Resilience4j):** jika 50% dari jendela panggilan ke `bifast-simulator` gagal, circuit terbuka sehingga request baru langsung ditolak cepat tanpa menghabiskan thread pool menunggu timeout.

### 2. Mesin Status BI-FAST (`BR-35`) & Verifikasi Webhook

- **Timeout bukan `FAILED`:** dalam transfer uang antarbank, timeout HTTP berarti kita tidak tahu apakah bank penerima sudah menerima dana atau belum. Status wajib menjadi `UNKNOWN` dan dana tetap di akun penampungan `2-3000`. Pengembalian dana (refund) hanya dilakukan jika inquiry memastikan status final `FAILED`.
- **Investigasi:** bila setelah 30 kali job inquiry status masih belum pasti, transfer berubah menjadi `INVESTIGATION` untuk ditindaklanjuti tim back office.
- **Webhook signature:** setiap callback masuk diverifikasi dengan `HMAC-SHA256` + `MessageDigest.isEqual` agar tidak dapat dipalsukan.

> [!IMPORTANT]
> **Di production:** Gunakan `spring-boot-starter-restclient` + `io.github.resilience4j:resilience4j-spring-boot3`, jangan pernah mengaktifkan retry otomatis pada operasi non-idempoten tanpa `Idempotency-Key`, dan pasang timeout eksplisit di setiap client eksternal.

> [!WARNING]
> **Jebakan:** Mengembalikan saldo nasabah seketika saat request transfer BI-FAST mengalami `SocketTimeoutException` berisiko menimbulkan kerugian ganda: nasabah menerima refund padahal transfer ternyata sukses di sisi switching BI-FAST.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-resilience`) yang mengimplementasikan:

- `KenariBiFastGatewayService`: mesin status transfer BI-FAST `BR-35` (`INITIATED` -> `SENT` -> `SUCCESS`/`FAILED`/`UNKNOWN` -> `INVESTIGATION` pada inquiry ke-30), circuit breaker sliding-window (terbuka saat tingkat gagal >= 50%), dan verifikator signature webhook HMAC-SHA256.
- `KenariResilienceController`: `POST /api/v1/bifast/transfers`, `POST /api/v1/bifast/transfers/{id}/inquire`, dan `POST /api/v1/bifast/webhook` dengan respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`503` saat circuit open, `401` saat signature webhook tidak valid).
- `BankResilienceApplicationTests`: menguji timeout menghasilkan `UNKNOWN` (bukan `FAILED`) lalu diselesaikan via inquiry, pembukaan circuit breaker saat kegagalan >= 50%, serta validasi signature webhook.

```powershell
cd kode\bank-resilience
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Pisahkan timeout koneksi dan baca:** 2 detik untuk koneksi TCP, 5 detik untuk pembacaan respons.
- **Retry hanya untuk error transient + operasi idempoten:** misalnya `503` atau `GET` inquiry, jangan retry `400`/`422`.
- **Simpan raw status eksternal:** catat kode respons asli mitra di audit log untuk memudahkan rekonsiliasi.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Menganggap timeout transfer sebagai `FAILED` dan langsung refund | Risiko kehilangan dana jika transfer sebenarnya sukses di BI-FAST | Tandai `UNKNOWN`, tahan dana di `2-3000`, selesaikan lewat inquiry (`BR-35`) |
| Tidak memasang timeout di HTTP client | Thread pool aplikasi habis saat mitra lambat | Konfigurasikan `connectTimeout` dan `readTimeout` eksplisit |
| Membandingkan signature webhook dengan `String.equals` | Rentan timing attack | Gunakan `MessageDigest.isEqual` pada byte digest HMAC |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, transfer antarbank BI-FAST sebesar Rp1.500.000 dikirim dengan `Idempotency-Key` dan batas waktu 5 detik. Saat simulator mengalami gangguan timeout, transaksi tidak langsung dibatalkan melainkan masuk `UNKNOWN` sementara dana tetap aman di penampungan `2-3000` hingga job inquiry mengonfirmasi status final `SUCCESS` atau `FAILED`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `BiFastStateMachine` yang menegakkan transisi `UNKNOWN -> SUCCESS/FAILED` serta `INVESTIGATION` setelah 30 kali inquiry tanpa kepastian.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `SlidingWindowCircuitBreaker` yang membuka sirkuit ketika >= 50% dari jendela panggilan gagal.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `WebhookHmacVerifier` menggunakan `HmacSHA256` dan `MessageDigest.isEqual`.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `SelectiveRetryPolicy` yang hanya mengizinkan retry pada kode status transient (`502`, `503`, `504`) dan menolak retry pada `400`/`422`.

---

## Ringkasan dan Referensi resmi

- **`RestClient` + Resilience4j** melindungi aplikasi dari kegagalan berantai saat layanan pihak ketiga lambat atau mati.
- **Mesin status `BR-35` (`UNKNOWN` -> inquiry -> `INVESTIGATION`)** mencegah refund prematur pada transaksi uang yang statusnya ambigu.
- Referensi resmi:
  - [Spring Framework Reference: RestClient & HTTP Interface](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html)
  - [Resilience4j Documentation](https://resilience4j.readme.io/docs)

---

## Checkpoint capstone

- [x] Mesin status BI-FAST `BR-35` (`UNKNOWN` pada timeout, akun penampungan `2-3000`, inquiry hingga 30x -> `INVESTIGATION`), circuit breaker >= 50% gagal, dan verifikasi webhook HMAC telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [34 · File, dokumen & notifikasi](../34-file-dokumen-dan-notifikasi/README.md) →
