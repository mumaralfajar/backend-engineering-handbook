# Modul 50 — Multi-tenancy Lanjutan di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 49 — AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · **Target:** Membandingkan model isolasi [Multi-tenancy](../../../05-lampiran/glosarium.md#multi-tenancy), menerapkan resolusi tenant anti-spoofing, menyimpan konteks per request memakai [AsyncLocalStorage](../../../05-lampiran/glosarium.md#asynclocalstorage) (`nestjs-cls`), menegakkan [Row-Level Security](../../../05-lampiran/glosarium.md#row-level-security) PostgreSQL lewat Prisma client extension, dan memitigasi noisy neighbor.

---

## Perbandingan Model Isolasi & Resolusi Tenant

| Model | Isolasi | Biaya Operasional | Kapan Dipakai |
|---|---|---|---|
| **Shared + RLS** | Baris dipisahkan `tenant_id` + policy PostgreSQL | Paling hemat, satu schema & satu migration | SaaS UMKM (AntreRapi, ribuan tenant) |
| **Schema-per-tenant** | Tiap tenant punya schema PostgreSQL sendiri | Migration & connection pool membengkak saat > 500 tenant | B2B menengah dengan kebutuhan custom schema terbatas |
| **Database-per-tenant** | Fisik database terpisah per tenant | Biaya & kompleksitas koneksi tertinggi | Kepatuhan ketat / enterprise besar |

Untuk resolusi tenant di AntreRapi:
- **Subdomain & Header:** Widget publik mengirim `X-Tenant-Slug` atau memakai subdomain (`salon-melati.antrerapi.test`).
- **JWT Anti-Spoofing:** Untuk user terautentikasi, `tenantId` pada token JWT wajib dicocokkan dengan header/subdomain. Jika tidak cocok, request langsung ditolak (`403 Forbidden`).

```mermaid
flowchart LR
    REQ["HTTP Request"] --> RES["Tenant Resolver (Subdomain/Header vs JWT)"]
    RES --> CLS["AsyncLocalStorage (nestjs-cls)"]
    CLS --> EXT["Prisma Client Extension"]
    EXT --> TX["BEGIN; set_config('app.tenant_id', ..., true)"]
    TX --> RLS["PostgreSQL FORCE ROW LEVEL SECURITY"]
```

---

## AsyncLocalStorage, PostgreSQL RLS, & Noisy Neighbor

- **Context per Request (`nestjs-cls`):** Membungkus `AsyncLocalStorage` Node.js agar `tenantId` tersedia di seluruh layer tanpa meneruskan parameter `tenantId` secara manual ke setiap method.
- **Prisma Client Extension & RLS:** Di dalam transaksi, jalankan `SELECT set_config('app.tenant_id', $1, true)` (parameter ketiga `true` berarti scope lokal transaksi, sehingga aman di connection pool). Pastikan aplikasi memakai role PostgreSQL non-owner tanpa `BYPASSRLS`, dan aktifkan `FORCE ROW LEVEL SECURITY` pada setiap tabel bertenant.
- **Noisy Neighbor:** Satu tenant yang menjalankan kampanye besar tidak boleh menghabiskan connection pool atau kuota API bersama. Terapkan rate limit per tenant, batas concurrency queue per tenant, dan kuota connection pool.

> [!IMPORTANT]
> **Di production:** Selalu jalankan `set_config('app.tenant_id', tenantId, true)` di dalam transaksi (`isLocal = true`). Memakai `SET app.tenant_id` tanpa scope transaksi dapat membocorkan konteks tenant ke request berikutnya yang memakai ulang koneksi dari pool.

> [!WARNING]
> **Jebakan:** Jika aplikasi terhubung ke PostgreSQL memakai role pemilik tabel atau superuser dengan hak `BYPASSRLS`, semua policy RLS akan dilewati secara diam-diam dan test isolasi tampak lulus padahal tidak terlindungi.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-multitenancy](kode/antrerapi-multitenancy/src/tenant-context.service.ts) memodelkan pola multi-tenancy aman:
- [tenant-context.service.ts](kode/antrerapi-multitenancy/src/tenant-context.service.ts) & [tenant-ops.controller.ts](kode/antrerapi-multitenancy/src/tenant-ops.controller.ts): `AsyncLocalStorage` tenant context, validasi silang header vs JWT anti-spoofing, simulator transaksi RLS (`isLocal: true`, menolak `BYPASSRLS`), serta kuota rate limit noisy neighbor per tenant.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk tenant context berbasis `nestjs-cls` (`AsyncLocalStorage`), Prisma client extension dengan `set_config('app.tenant_id', ..., true)` dalam transaksi, serta ADR perbandingan shared + RLS terhadap schema-per-tenant.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Tenant Resolution Anti-Spoofing:** Cocokkan header `X-Tenant-Slug` dengan klaim JWT dan tolak bila berbeda. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — CLS Tenant Context:** Simpan dan baca `tenantId` secara terisolasi antar-request paralel memakai `AsyncLocalStorage`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — RLS Transaction Guard:** Wajibkan `isLocal = true` pada `set_config` serta tolak koneksi berhak `BYPASSRLS`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Noisy Neighbor Limiter:** Batasi burst request per tenant agar tenant lain tetap mendapatkan slot kuota. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Tenant context `AsyncLocalStorage`, guard transaksi RLS `set_config(..., true)`, dan mitigasi noisy neighbor siap diterapkan pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md).

---

← [49 · AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [51 · Node.js internals](../51-nodejs-internals/README.md) →
