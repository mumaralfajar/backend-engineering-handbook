# Modul 28 · Security hardening & kepatuhan

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 26 & 27 (Authentication & Authorization)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memitigasi risiko OWASP API Security Top 10, terutama BOLA, broken authentication, mass assignment, dan kurangnya pembatasan resource.
2. Menerapkan header keamanan HTTP (helmet), kebijakan [CORS](../../../05-lampiran/glosarium.md#cors) allowlist per API key widget, serta perlindungan terhadap [XSS](../../../05-lampiran/glosarium.md#xss) dan [CSRF](../../../05-lampiran/glosarium.md#csrf).
3. Membangun [Rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per tenant dengan `@nestjs/throttler` / Redis yang mengembalikan `429 Too Many Requests` beserta header `Retry-After`.
4. Menjaga isolasi data tingkat database lewat PostgreSQL Row-Level Security (RLS) dan mencatat perubahan sensitif ke [Audit trail](../../../05-lampiran/glosarium.md#audit-trail) yang bersifat append-only.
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

### 2. Widget API Key, Kebijakan CORS Browser, dan Rate Limit per Tenant

Widget publik AntreRapi ditanam di situs web pemilik usaha (`https://salonmelati.co.id`). Mengizinkan `Access-Control-Allow-Origin: *` membuat situs web sembarangan di browser pengguna dapat membaca respons API widget. Karena itu, setiap `ApiKey` menyimpan daftar `allowedOrigins` untuk menghasilkan header CORS yang tepat. **Penting:** CORS hanyalah kebijakan browser (*Same-Origin Policy* relaxation) — **bukan** autentikasi atau pencegah penyalahgunaan API. Client non-browser (`curl`, bot, skrip) dapat memalsukan header `Origin` sesuka hati, dan API key widget yang tertanam di HTML/JS browser bersifat publik (bukan secret). Perlindungan kuota dan anti-abuse tetap harus ditegakkan lewat rate limiting per tenant/IP, kuota, dan mekanisme anti-bot yang sesuai.

Selain itu, rate limit dihitung **per tenant/API key** (di production memakai Redis via `@nestjs/throttler`), bukan sekadar per IP global, sehingga satu tenant yang kebanjiran trafik tidak membuat tenant lain ikut terblokir (noisy neighbor). Ketika kuota terlewati, server mengembalikan `429` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) lengkap dengan header `Retry-After`.

### 3. PostgreSQL RLS, Audit Trail Append-Only & Skenario Ilustratif UU PDP

- **PostgreSQL RLS:** Aktifkan `ALTER TABLE booking ENABLE ROW LEVEL SECURITY;` dan `FORCE ROW LEVEL SECURITY` dengan policy `tenant_id = current_setting('app.tenant_id', true)`. Pastikan role database aplikasi (`antrerapi_app`) **bukan** pemilik tabel dan memiliki atribut `NOBYPASSRLS`. Pada koneksi ber-pool, set konteks tenant per transaksi memakai `SELECT set_config('app.tenant_id', $1, true)` (`SET LOCAL`) di dalam `BEGIN ... COMMIT` agar tidak bocor ke request berikutnya.
- **Audit trail (`AuditEntry`):** Perubahan layanan, harga, role, dan kebijakan harus dicatat (*siapa*, *kapan*, *nilai sebelum*, *nilai sesudah*) ke tabel khusus yang izinnya hanya `INSERT` dan `SELECT` untuk role aplikasi (tanpa `UPDATE`/`DELETE`).
- **UU PDP (skenario ilustratif):** Data pribadi (nama, nomor WhatsApp, email) perlu dimasking saat tampil di ringkasan non-admin. Sebagai **skenario ilustratif** (bukan keputusan kepatuhan universal), contoh lab menunjukkan anonimisasi nama/kontak sementara catatan transaksi agregat tetap dipertahankan. Di production, pilihan antara penghapusan, retensi, atau anonimisasi bergantung pada dasar pemrosesan, kewajiban retensi pajak/akuntansi, dan evaluasi risiko identifikasi ulang (hash/pseudonimisasi tidak otomatis anonim) sesuai [UU No. 27 Tahun 2022](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022).

> [!IMPORTANT]
> **Di production:** Pasang `helmet()` di `main.ts`, gunakan `@nestjs/throttler` dengan storage Redis (`@nest-lab/throttler-storage-redis`), dan muat seluruh secret (JWT secret, kunci enkripsi kredensial gateway) melalui Secret Manager atau environment variable terenkripsi—jangan pernah menulis secret di repository.

> [!WARNING]
> **Jebakan:** Menggunakan `.parse()` Zod tanpa skema ketat atau langsung menyalin `req.body` ke ORM (`prisma.user.create({ data: req.body })`) membuka celah **mass assignment**—pengguna bisa menyisipkan field seperti `role: "OWNER"` atau `tenantId`. Selalu pilih field secara eksplisit atau gunakan skema `z.strictObject(...)` untuk menolak field tak dikenal.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-security`) dengan dua lapis pengujian:

1. **Unit & HTTP Test Offline (Mock In-Memory):**
   - `SecurityHeadersMiddleware`: menambahkan header keamanan (`nosniff`, `DENY`, `CSP`) serta memvalidasi `Origin` browser terhadap `allowedOrigins` CORS widget.
   - `RateLimiterService` & `RateLimitGuard`: **mock in-memory (`Map`)** untuk pembatas request per tenant (`429` RFC 9457 + `Retry-After`) tanpa Redis eksternal.
   - `AuditTrailService`: **mock in-memory (array `Object.freeze`)** untuk pencatatan perubahan harga layanan yang dilindungi `JwtAuthGuard`.
   - `PrivacyService`: contoh ilustratif masking PII dan anonimisasi.
   - Suite uji Vitest + Supertest (`test/security.spec.ts`) memverifikasi JWT auth, penolakan mass assignment via `z.strictObject`, dan perilaku mock di atas.
2. **Lab Integrasi PostgreSQL RLS Nyata (`sql/rls-setup.sql`, `src/pg-rls.repository.ts`, `test/postgres-rls.integration.spec.ts`):**
   - Menjalankan PostgreSQL RLS nyata dengan role non-owner `antrerapi_app` (`NOBYPASSRLS`), `SET LOCAL` per transaksi pada `pg.Pool`, dan tabel `audit_entry` append-only (`REVOKE UPDATE, DELETE`).

```powershell
cd kode\antrerapi-security
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
# Opsional dengan PostgreSQL lokal (mis. dari infra/docker-compose.yml --profile postgres):
# $env:DATABASE_URL="postgres://postgres:postgres@localhost:5432/belajar"; pnpm run test:rls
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
| Mengizinkan `UPDATE`/`DELETE` pada tabel audit | Jejak forensik bisa dihapus atau dipalsukan | Gunakan tabel append-only tanpa izin `UPDATE`/`DELETE` |
| Menghapus baris `Booking` secara fisik saat permintaan hapus data | Laporan keuangan dan riwayat slot staf menjadi rusak | Lakukan anonimisasi kolom PII pelanggan pada `Customer` |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, seorang pemilik salon melaporkan adanya request widget dari situs pihak ketiga yang tidak dikenal. Dengan `allowedOrigins`, browser pihak ketiga tidak diizinkan membaca respons widget, sementara rate limit per tenant, kuota API, dan validasi payload melindungi backend dari bot maupun script non-browser. Setiap perubahan harga layanan oleh admin ber-JWT tercatat rapi di `AuditEntry`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan validator `isOriginAllowed(apiKey, origin, registry)` untuk widget publik.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `TenantRateLimiter` dengan jendela waktu terukur dan nilai `retryAfterSeconds`.
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang `AuditLogAppendOnly` yang membekukan (`Object.freeze`) setiap catatan sebelum/sesudah dan menolak mutasi.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `anonymizeCustomerPii` serta fungsi masking email dan nomor HP sesuai prinsip UU PDP.

---

## Ringkasan dan Referensi resmi

- **Helmet + CORS allowlist browser + Zod strict** membantu melindungi header, kebijakan origin di browser, dan mencegah mass assignment (tetap kombinasikan dengan autentikasi & rate limit untuk proteksi API).
- **Rate limit per tenant + RLS (`SET LOCAL`)** melindungi ketersediaan dan batas data antar-tenant pada koneksi ber-pool.
- **Audit trail append-only + masking/anonimisasi ilustratif** mendukung prinsip perlindungan data pribadi; kepatuhan UU PDP tetap memerlukan kajian dasar hukum, retensi, dan risiko re-identifikasi.
- Referensi resmi:
  - [MDN Web Docs: Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
  - [NestJS Docs: Security (Helmet, CORS, Rate Limiting)](https://docs.nestjs.com/security/helmet)
  - [OWASP API Security Top 10](https://owasp.org/API-Security/)
  - [PostgreSQL Docs: Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
  - [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)

---

## Checkpoint capstone

- [x] Header keamanan, CORS `allowedOrigins` widget, rate limit per tenant (`429` + `Retry-After`), RLS, `AuditEntry` append-only, serta ekspor/anonimisasi data UU PDP telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [27 · Authorization](../27-authorization/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [29 · Testing lanjutan](../29-testing-lanjutan/README.md) →
