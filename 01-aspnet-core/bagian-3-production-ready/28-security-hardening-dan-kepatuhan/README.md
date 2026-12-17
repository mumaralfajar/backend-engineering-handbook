# Modul 28 · Security hardening & kepatuhan

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 26 & 27 (Authentication, Authorization)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menutup celah OWASP API Security Top 10 dengan konfigurasi [CORS](../../../05-lampiran/glosarium.md#cors), proteksi [CSRF](../../../05-lampiran/glosarium.md#csrf), security header anti-[XSS](../../../05-lampiran/glosarium.md#xss), dan validasi input.
2. Menerapkan [rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) bawaan ASP.NET Core (`AddRateLimiter`) yang mengembalikan `429 Too Many Requests` beserta header `Retry-After`.
3. Melindungi data pribadi kontak PIC customer & supplier (`M2-F05`) memakai Data Protection API (`IDataProtector`) atau [authenticated encryption](../../../05-lampiran/glosarium.md#authenticated-encryption) AES-256-GCM + blind index [HMAC](../../../05-lampiran/glosarium.md#hmac)-SHA256 serta masking di log.
4. Membangun [audit trail](../../../05-lampiran/glosarium.md#audit-trail) before/after (`M2-F04`) untuk perubahan data master dan transaksi sesuai ketentuan UU PDP.

---

## Konsep

### 1. Built-in Rate Limiting, CORS & Data Protection API

```mermaid
flowchart LR
    REQ["Request Tulis ERP"] --> RL{"Rate Limiter (Per User)?"}
    RL -->|"Melebihi kuota"| E429["429 Too Many Requests + Retry-After"]
    RL -->|"Lolos"| ENC["AES-256-GCM (Nonce 12B) + HMAC Blind Index"]
    ENC --> AUD["Catat Audit Trail Before/After"]
    AUD --> RES["200 OK (Kontak Termasking di Log/DTO)"]
```

- **Rate limiting bawaan (`AddRateLimiter`):** ASP.NET Core menyediakan fixed-window, sliding-window, dan token-bucket limiter berbasis `PartitionedRateLimiter` per `User.Identity?.Name` atau IP tanpa paket eksternal. Atur `RejectionStatusCode = 429` dan tulis `Retry-After` pada `OnRejected`.
- **Data Protection API (`IDataProtector`) vs AES-256-GCM:** `IDataProtector` memudahkan enkripsi dengan rotasi kunci otomatis di ASP.NET Core; sementara `AesGcm` memberi kontrol eksplisit pada nonce 12 byte acak dan tag autentikasi 16 byte untuk kolom terenkripsi yang dikombinasikan dengan blind index HMAC-SHA256.

### 2. Audit Trail Before/After (`M2-F04`) & Privasi PIC (`M2-F05`)

- **Masking log:** nomor HP `081234567890` wajib tampil sebagai `0812****7890` di log aplikasi dan DTO respons non-khusus.
- **Audit trail:** setiap perubahan data master (seperti batas kredit customer atau harga item) merekam `ActorSub`, `EntityName`, `BeforeValue`, `AfterValue`, dan `TimestampUtc`.

> [!IMPORTANT]
> **Di production:** Simpan kunci enkripsi & HMAC di Azure Key Vault (atau AWS KMS / HashiCorp Vault) secara terpisah, gunakan Redis backplane untuk rate limiting lintas instance, dan pastikan seluruh penolakan keamanan memakai [Problem Details](../../../05-lampiran/glosarium.md#problem-details).

> [!WARNING]
> **Jebakan:** Menggunakan `AddCors(o => o.AddDefaultPolicy(p => p.AllowAnyOrigin().AllowCredentials()))` ditolak oleh ASP.NET Core saat runtime karena kombinasi wildcard origin dan credentials sangat berbahaya. Selalu daftarkan origin resmi secara eksplisit.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpSecurity.slnx`) untuk ERP **PT Jati Rekaan Furnitama (`JRF`)**:

- `SecurityHardeningService`: [enkripsi](../../../05-lampiran/glosarium.md#encryption) kontak PIC dengan AES-256-GCM (nonce 12 byte unik), blind index HMAC-SHA256 berkunci terpisah yang dimuat dari konfigurasi, `MaskPhone` (`0812****7890`), pencatatan audit trail before/after, dan rate limiter per user (`429` + `Retry-After`).
- `Program.cs`: endpoint terautentikasi JWT (`POST /api/v1/contacts`, `POST /api/v1/contacts/search`, `PUT /api/v1/customers/{id}/credit-limit`, dan `GET /api/v1/audit`) — pencarian memakai body JSON agar PII tidak bocor ke URL/access log, dan `blindIndex` tidak dikembalikan ke client.
- `SecurityIntegrationTests`: memverifikasi keunikan ciphertext per nonce, pencarian via blind index dengan hasil termasking, pencatatan audit diff before/after, serta respons `429` + `Retry-After`.

```powershell
dotnet test kode\ErpSecurity.slnx
```

---

## Konvensi & best practice production

- **Pisahkan kunci enkripsi dan kunci blind index:** rotasi salah satu kunci tidak memengaruhi fungsi kunci lainnya.
- **Jangan log DTO mentah yang berisi kontak PIC:** terapkan masking sebelum menulis ke `ILogger`.
- **Sertakan header keamanan standar:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, dan `Strict-Transport-Security`.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai nonce/IV tetap pada `AesGcm` | Dua data sama menghasilkan ciphertext identik dan membocorkan plaintext | Bangkitkan 12 byte acak lewat `RandomNumberGenerator.Fill` setiap enkripsi |
| Mengembalikan `429` tanpa `Retry-After` | Client langsung mengulang request dan memperparah beban | Set header `Retry-After` dalam detik |
| Menyimpan audit log tanpa nilai `Before` | Auditor tidak tahu nilai sebelum diubah | Rekam pasangan `Before` dan `After` secara atomik |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitama (`JRF`)**, kontak PIC supplier papan jati dan customer toko mebel dienkripsi dengan AES-256-GCM dan diindeks via HMAC-SHA256. Ketika staf Finance menaikkan batas kredit customer, perubahan tercatat di audit trail dengan nilai sebelum dan sesudah, sementara endpoint tulis dibatasi per pengguna agar bebas dari penyalahgunaan.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `PicContactCipher` menggunakan `AesGcm` dengan nonce 12 byte acak dan verifikasi dua enkripsi teks sama menghasilkan hasil berbeda.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `ContactLogMasker` untuk menyensor nomor HP (`0812****7890`) dan email (`bu**@contoh.id`).
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `AuditDiffRecorder` yang mencatat nilai `Before` dan `After` pada perubahan batas kredit.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `UserWriteRateLimiter` berbasis `TimeProvider` yang mengembalikan `429` + `Retry-After` saat kuota habis.

---

## Ringkasan dan Referensi resmi

- **Rate limiting + CORS/CSRF + security headers** melindungi lapisan HTTP API ERP dari penyalahgunaan.
- **AES-256-GCM + HMAC blind index + audit trail before/after** adalah kontrol teknis untuk kerahasiaan, pencarian aman, dan keterlacakan perubahan; kepatuhan penuh UU PDP tetap memerlukan kajian dasar pemrosesan, retensi, dan hak subjek data bersama tim legal.
- Referensi resmi:
  - [ASP.NET Core Rate Limiting Middleware](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit)
  - [ASP.NET Core Data Protection](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/introduction)
  - [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)

---

## Checkpoint capstone

- [x] Rate limiting `429` + `Retry-After`, enkripsi kontak PIC + masking log (`M2-F05`), dan audit trail before/after (`M2-F04`) telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [27 · Authorization](../27-authorization/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [29 · Testing lanjutan](../29-testing-lanjutan/README.md) →
