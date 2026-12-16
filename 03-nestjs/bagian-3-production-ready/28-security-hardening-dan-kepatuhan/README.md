# Modul 28 · Security hardening & kepatuhan

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 26 & 27 (Authentication & Authorization)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memitigasi risiko OWASP API Security Top 10, terutama BOLA, broken authentication, mass assignment, dan kurangnya pembatasan resource.
2. Menerapkan header keamanan HTTP (helmet), kebijakan [CORS](../../../05-lampiran/glosarium.md#cors) allowlist per API key widget, serta perlindungan terhadap [XSS](../../../05-lampiran/glosarium.md#xss) dan [CSRF](../../../05-lampiran/glosarium.md#csrf).
3. Membangun [Rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per tenant dengan `@nestjs/throttler` / Redis yang mengembalikan `429 Too Many Requests` beserta header `Retry-After`.
4. Menjaga isolasi data tingkat database lewat PostgreSQL Row-Level Security (RLS) dan mencatat perubahan sensitif ke [Audit trail](../../../05-lampiran/glosarium.md#audit-trail) yang bersifat *append-only*.
5. Menerapkan prinsip pelindungan data pribadi (UU PDP): masking PII di log/respons, ekspor data subjek, dan anonimisasi saat penghapusan data.

---

## Konsep

### 1. Lapisan Pertahanan Berlapis (Defense in Depth)

Keamanan backend SaaS tidak boleh bergantung pada satu pemeriksaan saja. Setiap request melalui beberapa gerbang berurutan:

```mermaid
flowchart LR
    REQ["Request + Origin + ApiKey"] --> HDR["Security Headers & Origin Allowlist"]
    HDR --> RL["Rate Limiter per Tenant (429 + Retry-After)"]
    RL --> VAL["Zod Strict Schema (Anti Mass Assignment)"]
    VAL --> RLS["Aplikasi + PostgreSQL RLS (app.tenant_id)"]
    RLS --> AUD["Append-Only AuditEntry"]
```

### 2. Widget API Key, CORS `allowedOrigins`, dan Rate Limit per Tenant

Widget publik AntreRapi ditanam di situs web pemilik usaha (`https://salonmelati.co.id`). Mengizinkan `Access-Control-Allow-Origin: *` untuk semua API key berisiko disalahgunakan pihak ketiga untuk membanjiri kuota tenant. Karena itu, setiap `ApiKey` menyimpan daftar `allowedOrigins`; bila header `Origin` tidak masuk daftar, server menolak dengan `403 Forbidden`.

Selain itu, rate limit dihitung **per tenant/API key** (di production memakai Redis via `@nestjs/throttler`), bukan sekadar per IP global, sehingga satu tenant yang kebanjiran trafik tidak membuat tenant lain ikut terblokir (*noisy neighbor*). Ketika kuota terlewati, server mengembalikan `429` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) lengkap dengan header `Retry-After`.

### 3. PostgreSQL RLS, Audit Trail Append-Only & UU PDP

- **PostgreSQL RLS:** Aktifkan `ALTER TABLE booking ENABLE ROW LEVEL SECURITY;` dengan policy `tenant_id = current_setting('app.tenant_id', true)::uuid`. Pastikan role database aplikasi **bukan** pemilik tabel dan tidak memiliki atribut `BYPASSRLS`.
- **Audit trail (`AuditEntry`):** Perubahan layanan, harga, role, dan kebijakan harus dicatat (*siapa*, *kapan*, *nilai sebelum*, *nilai sesudah*) ke tabel khusus yang izinnya hanya `INSERT` dan `SELECT` untuk role aplikasi (tanpa `UPDATE`/`DELETE`).
- **UU PDP:** Data pribadi (nama, nomor WhatsApp, email) perlu dimasking saat tampil di ringkasan non-admin. Ketika pelanggan meminta penghapusan data, nama dan kontak dianonimkan (`"Pelanggan Terhapus"`, hash acak) sementara catatan transaksi agregat tetap utuh untuk akuntansi.

> [!IMPORTANT]
> **Di production:** Pasang `helmet()` di `main.ts`, gunakan `@nestjs/throttler` dengan storage Redis (`@nest-lab/throttler-storage-redis`), dan muat seluruh secret (JWT secret, kunci enkripsi kredensial gateway) melalui Secret Manager atau environment variable terenkripsi—jangan pernah menulis secret di repository.

> [!WARNING]
> **Jebakan:** Menggunakan `.parse()` Zod tanpa skema ketat atau langsung menyalin `req.body` ke ORM (`prisma.user.create({ data: req.body })`) membuka celah **mass assignment**—pengguna bisa menyisipkan field seperti `role: "OWNER"` atau `tenantId`. Selalu pilih field secara eksplisit atau gunakan skema `z.strictObject(...)` untuk menolak field tak dikenal.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-security`) yang mengimplementasikan:

- `SecurityHeadersMiddleware`: menambahkan header keamanan (`nosniff`, `DENY`, `CSP`) serta memvalidasi `Origin` terhadap `allowedOrigins` milik widget API key.
- `RateLimiterService` & `RateLimitGuard`: pembatas request per tenant yang mengembalikan `429` RFC 9457 dan `Retry-After`.
- `AuditTrailService`: penyimpanan `AuditEntry` *append-only* (`Object.freeze`) yang mencatat perubahan harga layanan.
- `PrivacyService`: masking PII, ekspor data subjek, dan anonimisasi sesuai BR-37.
- Suite uji Vitest + Supertest (`test/security.spec.ts`) memverifikasi semua skenario di atas, termasuk penolakan mass assignment via `z.strictObject`.

```powershell
cd kode\antrerapi-security
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **Skema input ketat (`z.strictObject`):** pastikan payload yang membawa properti tak terduga (seperti `role` atau `isAdmin`) langsung ditolak `400 Bad Request`.
- **Pisahkan izin database untuk `AuditEntry`:** buat role PostgreSQL aplikasi hanya memiliki hak `INSERT, SELECT` pada `audit_entry` sehingga tidak bisa dimanipulasi bahkan jika ada bug aplikasi.
- **Jangan simpan secret di log maupun error:** pastikan error formatter tidak mencetak header `Authorization`, `x-api-key`, atau payload sensitif.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Meneruskan `req.body` langsung ke ORM | Mass assignment (`role`, `tenantId`, `priceIdr` dimanipulasi) | Validasi dengan `z.strictObject` dan mapping DTO eksplisit |
| Rate limit hanya berbasis IP global | Satu pengguna di balik NAT atau satu tenant memblokir seluruh sistem | Hitung counter per `tenantId` / `apiKey` |
| Mengizinkan `UPDATE`/`DELETE` pada tabel audit | Jejak forensik bisa dihapus atau dipalsukan | Gunakan tabel *append-only* tanpa izin `UPDATE`/`DELETE` |
| Menghapus baris `Booking` secara fisik saat permintaan hapus data | Laporan keuangan dan riwayat slot staf menjadi rusak | Lakukan anonimisasi kolom PII pelanggan pada `Customer` |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, seorang pemilik salon memprotes kenapa ada request booking misterius yang memakai API key widget-nya dari domain tak dikenal. Dengan `allowedOrigins` yang hanya mengizinkan `https://salonmelati.co.id` dan rate limit per tenant, serangan spam langsung tertahan sebelum menyentuh database, sementara setiap perubahan harga layanan oleh admin tercatat rapi di `AuditEntry`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan validator `isOriginAllowed(apiKey, origin, registry)` untuk widget publik.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `TenantRateLimiter` dengan jendela waktu terukur dan nilai `retryAfterSeconds`.
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang `AuditLogAppendOnly` yang membekukan (`Object.freeze`) setiap catatan sebelum/sesudah dan menolak mutasi.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `anonymizeCustomerPii` serta fungsi masking email dan nomor HP sesuai prinsip UU PDP.

---

## Ringkasan dan Referensi resmi

- **Helmet + CORS allowlist + Zod strict** menutup celah header, origin widget, dan mass assignment.
- **Rate limit per tenant + RLS** melindungi ketersediaan dan batas data antar-tenant.
- **Audit trail *append-only* + anonimisasi UU PDP** memenuhi kebutuhan kepatuhan dan pelacakan perubahan sensitif.
- Referensi resmi:
  - [NestJS Docs: Security (Helmet, CORS, Rate Limiting)](https://docs.nestjs.com/security/helmet)
  - [OWASP API Security Top 10](https://owasp.org/API-Security/)
  - [PostgreSQL Docs: Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

---

## Checkpoint capstone

- [x] Header keamanan, CORS `allowedOrigins` widget, rate limit per tenant (`429` + `Retry-After`), RLS, `AuditEntry` *append-only*, serta ekspor/anonimisasi data UU PDP telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [27 · Authorization](../27-authorization/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [29 · Testing lanjutan](../29-testing-lanjutan/README.md) →
