# Modul 34 · File, dokumen & notifikasi

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 31 & 32 (Jobs, messaging)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menangani upload dan download file berukuran besar memakai [stream](../../../05-lampiran/glosarium.md#stream) I/O (`StreamingResponseBody`) serta memvalidasi batas ukuran dan magic-byte file.
2. Menyimpan dokumen ke [object storage](../../../05-lampiran/glosarium.md#object-storage) S3-compatible (SeaweedFS) dan menerbitkan [signed URL](../../../05-lampiran/glosarium.md#signed-url) berumur 15 menit.
3. Menghasilkan dokumen e-statement PDF bulanan (`statements/{yyyy}/{MM}/{accountNumber}.pdf`) tanpa membocorkan NIK mentah.
4. Mengirim notifikasi email via `JavaMailSender` (Mailpit di lokal) secara [idempoten](../../../05-lampiran/glosarium.md#idempotency) agar tidak terjadi pengiriman ganda.

---

## Konsep

### 1. Validasi Upload, SeaweedFS S3 & Presigned URL

```mermaid
flowchart LR
    GEN["Generate E-Statement PDF (Tanpa NIK)"] --> S3["Simpan ke SeaweedFS: statements/yyyy/MM/acc.pdf"]
    S3 --> URL["Terbitkan Presigned URL (TTL 15 Menit)"]
    URL -->|"Sebelum 15 Menit + Signature Valid"| DL["Stream PDF ke Nasabah"]
    URL -->|"Lewat 15 Menit / Signature Palsu"| E403["403 Forbidden (ProblemDetail)"]
```

- **Validasi magic-byte, bukan ekstensi:** memeriksa header byte (`%PDF-` untuk PDF, `\x89PNG` untuk PNG) mencegah file berbahaya yang hanya diganti ekstensinya menjadi `.pdf`.
- **SeaweedFS & presigned URL:** menyimpan file di object storage terpisah dari pod aplikasi menjaga kontainer tetap stateless. Presigned URL berumur 15 menit memungkinkan client mengunduh langsung tanpa membuka bucket publik.

### 2. Generasi E-Statement PDF & Notifikasi Email Idempoten

- **Privasi pada e-statement:** e-statement bulanan Bank Kenari menampilkan nama, nomor rekening, dan ringkasan mutasi, namun **tidak pernah mencetak 16 digit NIK** agar dokumen aman bila diteruskan lewat email.
- **Notifikasi email idempoten:** gunakan `notificationKey` (mis. `ESTMT:2026-06:9010000017`) sehingga retry job atau consumer Kafka tidak mengirim email berulang ke nasabah yang sama.

> [!IMPORTANT]
> **Di production:** Gunakan AWS SDK v2 `S3Client` + `S3Presigner` yang diarahkan ke endpoint SeaweedFS (`s3.endpoint`), OpenPDF atau iText/PDFBox untuk rendering PDF, serta `spring-boot-starter-mail` ke Mailpit (dev) atau SMTP relay terenkripsi (production).

> [!WARNING]
> **Jebakan:** Membaca seluruh isi file PDF ke `byte[]` di memori untuk ratusan unduhan serentak dapat memicu `OutOfMemoryError`. Gunakan `StreamingResponseBody` atau arahkan unduhan ke presigned URL object storage.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-files-notif`) yang mengimplementasikan:

- `KenariStatementNotifService`: validasi magic-byte PDF/PNG, pembuatan e-statement PDF minimal di path `statements/{yyyy}/{MM}/{accountNumber}.pdf` (memastikan NIK tidak tercetak), penerbitan + verifikasi presigned URL HMAC bertipe `Clock` (TTL 15 menit), serta pengiriman notifikasi email idempoten.
- `KenariFilesNotifController`: `POST /api/v1/statements/generate`, `GET /api/v1/statements/download`, dan `POST /api/v1/notifications/send` dengan respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`403` saat URL kedaluwarsa atau signature tidak valid).
- `BankFilesNotifApplicationTests`: menguji e-statement PDF bebas NIK, validitas presigned URL sebelum 15 menit dan penolakan `403` setelah 15 menit via `Clock`, validasi magic-byte, serta deduplikasi notifikasi.

```powershell
cd kode\bank-files-notif
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Gunakan key terstruktur:** `statements/{yyyy}/{MM}/{accountNumber}.pdf` memudahkan lifecycle policy dan audit.
- **Batasi TTL presigned URL:** 15 menit untuk unduhan sensitif seperti rekening koran.
- **Sertakan header `Content-Disposition: attachment` dan `X-Content-Type-Options: nosniff`** saat menyajikan file langsung dari backend.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memercayai ekstensi `.pdf` atau header `Content-Type` dari client | Upload script berbahaya lolos ke storage | Periksa magic-byte asli di awal stream |
| Mencetak NIK lengkap di PDF e-statement | Kebocoran data pribadi jika file PDF tersebar | Tampilkan hanya nomor rekening atau NIK termasking (`3171********0001`) |
| Tidak menyertakan TTL pendek pada presigned URL | Tautan unduhan tetap aktif selamanya bila bocor di log/chat | Batasi kedaluwarsa presigned URL (mis. 15 menit) |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, setelah EOD akhir bulan selesai, generator membuat file PDF e-statement untuk setiap rekening aktif ke SeaweedFS di path `statements/2026/06/9010000017.pdf` tanpa mencantumkan NIK nasabah, lalu mengirim tautan unduh bertanda tangan (berlaku 15 menit) melalui email notifikasi yang tercatat di Mailpit.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `MagicByteValidator` untuk membedakan header PDF (`%PDF-`) dan PNG dari payload palsu.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `PresignedUrlSigner` dengan masa berlaku 15 menit memakai `Clock`.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `StatementPdfSanitizer` yang memastikan teks dokumen e-statement tidak mengandung pola 16 digit NIK.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `NotificationDeduplicator` agar `notificationKey` yang sama hanya mengirim satu email.

---

## Ringkasan dan Referensi resmi

- **Stream I/O + validasi magic-byte + SeaweedFS presigned URL** menjaga penyimpanan dokumen tetap aman dan ringan di memori.
- **E-statement bebas NIK + notifikasi idempoten** memenuhi kebutuhan privasi dan keandalan komunikasi nasabah.
- Referensi resmi:
  - [Spring Framework Reference: StreamingResponseBody](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-async/mvc-ann-async-http-streaming.html)
  - [AWS SDK for Java 2.x: S3 Presigner](https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/examples-s3-presign.html)

---

## Checkpoint capstone

- [x] Generasi e-statement PDF (`statements/{yyyy}/{MM}/{accountNumber}.pdf`) tanpa NIK, presigned URL 15 menit, validasi magic-byte, dan notifikasi email idempoten telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) →
