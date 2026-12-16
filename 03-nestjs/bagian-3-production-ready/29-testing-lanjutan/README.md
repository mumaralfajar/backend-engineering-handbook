# Modul 29 · Testing lanjutan

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±7 jam · **Prasyarat:** Modul 15 & 25 (Unit test dasar, transaksi, concurrency)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menggunakan `Test.createTestingModule(...).overrideProvider(...)` untuk menyuntikkan *fake clock*, simulator payment gateway, atau repository uji tanpa menyentuh layanan nyata.
2. Menulis test E2E HTTP dengan Supertest dan pola *Test Data Builder* agar skenario uji tetap ringkas dan mudah dirawat.
3. Memahami peran [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) (PostgreSQL & Redis) untuk menguji fitur spesifik engine seperti Row-Level Security (RLS) dan exclusion constraint secara nyata di CI.
4. Menerapkan [Contract test](../../../05-lampiran/glosarium.md#contract-test) (seperti Pact atau verifier kontrak webhook) antara AntreRapi API, payment gateway simulator, dan AntreRapi Console.
5. Merancang matriks test isolasi multi-tenant yang memastikan setiap endpoint mengembalikan `404 Not Found` saat mengakses ID milik tenant lain, serta mengenal konsep [Mutation testing](../../../05-lampiran/glosarium.md#mutation-testing).

---

## Konsep

### 1. Piramida Testing di NestJS & Provider Override

Saat menguji aturan bisnis berbasis waktu—seperti batas pembatalan (*cancel cutoff*) 2 jam sebelum jadwal—memakai `new Date()` langsung membuat test rapuh (*flaky*). Solusinya: suntikkan token `CLOCK` ke service, lalu ganti nilainya di test lewat `.overrideProvider(CLOCK).useValue(...)`.

```mermaid
flowchart LR
    T["Vitest + Supertest"] -->|"overrideProvider(CLOCK)"| APP["NestJS Test Module"]
    APP -->|"X-Tenant-Slug / X-Tenant"| SVC["BookingService"]
    SVC -->|"Cek tenant + cutoff"| ST["Store / Testcontainers PG"]
    APP -->|"Verifikasi skema"| CT["Contract Verifier (Gateway & Console)"]
```

### 2. Testcontainers, Contract Test, dan Isolasi Multi-Tenant

- **Testcontainers (PostgreSQL & Redis):** SQLite atau mock in-memory tidak mengeksekusi kebijakan RLS PostgreSQL (`SET LOCAL app.tenant_id = ...`) maupun `EXCLUDE USING gist`. Di pipeline integrasi, package `@testcontainers/postgresql` dan `@testcontainers/redis` memutar container ephemeral bersih per suite uji.
- **Contract test:** Memastikan bentuk payload request/response dan signature webhook (misalnya SHA-512 ala Midtrans atau header `X-Tenant-Slug` sesuai ADR-001 AntreRapi) tetap selaras antara provider dan consumer tanpa harus menjalankan seluruh aplikasi bersamaan.
- **Test isolasi multi-tenant:** Buat daftar seluruh endpoint bertenant, buat record di `salon-melati`, lalu panggil dari `barber-jaya`. Semua endpoint wajib mengembalikan `404` ([Problem Details](../../../05-lampiran/glosarium.md#problem-details)), bukan `200` dan bukan `403`.

> [!IMPORTANT]
> **Di production:** Jalankan unit test dan E2E ringan dengan fake/stub di setiap commit, lalu jalankan suite Testcontainers PostgreSQL + Redis pada job integrasi terpisah di GitHub Actions (runner Linux sudah mendukung Docker daemon bawaan). Gunakan `@stryker-mutator/core` secara berkala pada modul kritis (Booking & Billing) untuk mengukur kualitas assertion lewat mutation testing.

> [!WARNING]
> **Jebakan:** Membagikan satu instance state mutable antar-test tanpa reset atau bergantung pada urutan eksekusi `it(...)` membuat test lulus saat dijalankan tunggal tetapi gagal saat dijalankan paralel. Selalu buat data terisolasi per skenario memakai Test Data Builder.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-testing`) yang mendemonstrasikan pola testing lanjutan secara mandiri dan cepat:

- `CLOCK` token dengan `overrideProvider(CLOCK)` untuk menguji batas pembatalan 2 jam secara deterministik.
- `BookingBuilder` (Test Data Builder) untuk menyusun fixture booking dengan default Indonesia yang realistis.
- `BookingController` & `BookingService` dengan dukungan header `X-Tenant-Slug` dan fallback `X-Tenant` (ADR-001), serta `404` untuk akses lintas tenant.
- `PaymentContractVerifier` yang memverifikasi kontrak signature SHA-512 webhook payment gateway.

```powershell
cd kode\antrerapi-testing
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **Satu Test Data Builder per agregat utama:** hindari menyalin objek JSON panjang berulang-ulang di setiap file `.spec.ts`.
- **Matriks isolasi otomatis:** jalankan loop atas semua endpoint resource bertenant untuk membuktikan tidak ada satu pun yang bocor lintas tenant.
- **Pisahkan port dari adapter saat testing:** injeksikan `PaymentGateway` atau `CLOCK` sebagai provider NestJS sehingga `.overrideProvider(...)` cukup satu baris.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai `setTimeout` atau `Date.now()` langsung dalam test kebijakan waktu | Test lambat dan gagal di tengah malam/zona waktu berbeda | Suntikkan `CLOCK` provider dan override di `Test.createTestingModule` |
| Hanya menguji skenario sukses (*happy path*) untuk multi-tenancy | Celah IDOR lolos ke production | Wajibkan test lintas tenant yang mengasert `404` |
| Mengandalkan mock manual untuk query SQL kompleks / RLS | Bug SQL atau kebijakan RLS baru ketahuan di production | Gunakan Testcontainers PostgreSQL untuk suite integrasi |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, bug paling mahal adalah jika pelanggan `barber-jaya` bisa melihat atau membatalkan booking milik `salon-melati` hanya dengan menebak ID, atau jika webhook simulator Midtrans mengubah format string `gross_amount` tanpa diketahui. Dengan matriks isolasi `404` otomatis dan contract test pada gateway, kedua regresi itu langsung tertangkap di CI sebelum merge.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan aturan pembatalan batas 2 jam (`canCancelBooking`) yang menerima `clock` sehingga dapat diuji deterministik.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `BookingBuilder` (Test Data Builder) yang fluent dengan nilai default realistis AntreRapi.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat fungsi `assertCrossTenantIsolated` untuk memverifikasi daftar ID milik tenant A tidak pernah bocor ke tenant B (`404`).
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `verifyMidtransWebhookContract` yang menghitung signature SHA-512 atas `order_id + status_code + gross_amount + server_key`.

---

## Ringkasan dan Referensi resmi

- **`Test.createTestingModule` + `overrideProvider`** memudahkan penggantian clock, gateway, dan repository tanpa mengubah kode produksi.
- **Testcontainers & Contract test** memvalidasi perilaku nyata database/broker serta kesepakatan skema antar-service.
- **Test isolasi multi-tenant** memastikan akses ID lintas tenant selalu ditolak dengan `404`.
- Referensi resmi:
  - [NestJS Docs: Testing](https://docs.nestjs.com/fundamentals/testing)
  - [Testcontainers for Node.js](https://node.testcontainers.org/)
  - [Pact Docs: Contract Testing](https://docs.pact.io/)

---

## Checkpoint capstone

- [x] Suite E2E Supertest dengan `overrideProvider`, persiapan Testcontainers (PostgreSQL + Redis), contract test simulator gateway, dan test isolasi multi-tenant `404` telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [30 · Caching](../30-caching/README.md) →
