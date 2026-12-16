# Modul 27 · Authorization

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 26 (Authentication)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan autentikasi dan otorisasi serta menerapkan guard berbasis role ([RBAC](../../../05-lampiran/glosarium.md#rbac)) menggunakan dekorator `@Roles()` dan `Reflector`.
2. Merancang kebijakan berbasis atribut ([ABAC](../../../05-lampiran/glosarium.md#abac)) ala CASL untuk memeriksa kepemilikan resource (misalnya `booking.staffId === user.staffId`).
3. Menegakkan batas otorisasi per tenant agar pengguna dari satu usaha tidak pernah dapat membaca atau mengubah resource milik tenant lain.
4. Memusatkan aturan hak akses ke dalam satu policy factory sehingga tidak tersebar di puluhan controller dan service.

---

## Konsep

### 1. RBAC vs ABAC (CASL) di NestJS

RBAC menjawab *"apa peran pengguna?"* (`OWNER`, `ADMIN`, `STAFF`), sedangkan ABAC menjawab *"apakah pengguna ini boleh melakukan aksi tertentu pada instance data ini?"* Misalnya, `STAFF` boleh mengubah status booking, tetapi **hanya** booking yang ditugaskan kepadanya di tenant tempat ia bekerja.

```mermaid
flowchart TD
    R["Request masuk (sudah lolos AuthGuard)"] --> T{"Tenant cocok?"}
    T -->|"Tidak"| E404["404 / 403 Isolasi Tenant"]
    T -->|"Ya"| RB{"Role memenuhi @Roles()?"}
    RB -->|"Tidak"| E403A["403 Forbidden (RFC 9457)"]
    RB -->|"Ya"| AB{"Ability / Policy (CASL) lolos?"}
    AB -->|"Tidak (mis. bukan staff pemilik)"| E403B["403 Forbidden (RFC 9457)"]
    AB -->|"Ya"| OK["200 / 201 Lanjut ke Controller"]
```

### 2. Policy Terpusat (`AbilityFactory`)

Di production NestJS, package `@casl/ability` menyediakan `AbilityBuilder` untuk mendefinisikan aturan seperti `can('update', 'Booking', { staffId: user.staffId, tenantId: user.tenantId })`. Prinsip intinya adalah **satu sumber kebenaran** (*single source of truth*): seluruh aturan `OWNER`, `ADMIN`, dan `STAFF` hidup di `AbilityFactory`, lalu dipakai oleh Guard maupun Service.

| Aksi | `OWNER` | `ADMIN` | `STAFF` |
|---|---|---|---|
| Lihat/ubah billing & langganan | Ya | Tidak (`403`) | Tidak (`403`) |
| Kelola layanan & harga | Ya | Ya | Tidak (`403`) |
| Ubah semua booking di tenant | Ya | Ya | Hanya milik sendiri (`staffId`) |

> [!IMPORTANT]
> **Di production:** Gunakan `@casl/ability` bersama `CaslAbilityFactory` dan pisahkan pembatasan tenant ke layer database (PostgreSQL Row-Level Security di Modul 28). Jika sebuah resource milik tenant lain, kembalikan `404 Not Found` (bukan `403`) agar attacker tidak bisa menebak keberadaan ID milik usaha lain (*enumeration*).

> [!WARNING]
> **Jebakan:** Menulis logika `if (user.role === 'STAFF' && ...)` secara berulang dan berbeda-beda di setiap controller membuat aturan cepat tidak sinkron. Selalu pusatkan pengecekan kepemilikan di policy factory.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-authz`) yang mengimplementasikan:

- `@Roles(...)` decorator dan `RolesGuard`.
- `AbilityFactory` terpusat untuk aturan `OWNER`, `ADMIN`, dan `STAFF` (kepemilikan `staffId` & batas `tenantId`).
- `BookingController` dengan endpoint `GET /v1/billing/subscription`, `POST /v1/services`, dan `PATCH /v1/bookings/:id`.
- Suite uji Vitest + Supertest (`test/authz.spec.ts`) yang memverifikasi seluruh matriks hak akses dan error [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`403` / `404`).

```powershell
cd kode\antrerapi-authz
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **Fail closed:** apabila role tidak dikenali atau policy tidak memberi izin eksplisit, selalu tolak dengan `403 Forbidden`.
- **RBAC di Guard, ABAC pada resource:** gunakan `RolesGuard` untuk memblokir endpoint level modul (seperti billing khusus `OWNER`), lalu gunakan `AbilityFactory` begitu record booking diambil dari repository.
- **Jangan membocorkan keberadaan resource lintas tenant:** kembalikan `404 Not Found` saat query berfilter `tenantId` tidak menemukan record, meski ID-nya ada di tenant lain.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Hanya mengecek `@Roles('STAFF', 'ADMIN', 'OWNER')` tanpa mengecek `staffId` | Staf A bisa mengubah atau membatalkan booking milik Staf B | Evaluasi kondisi atribut `{ staffId: user.staffId }` di policy factory |
| Mengembalikan `403` untuk ID milik tenant lain | Membocorkan fakta bahwa UUID tersebut ada di sistem | Filter query dengan `tenantId` dan kembalikan `404` bila tidak ditemukan |
| Mengambil `role` dari header request atau body | Pengguna bisa menaikkan hak akses sendiri (*privilege escalation*) | Baca `role` dan `tenantId` hanya dari klaim [JWT](../../../05-lampiran/glosarium.md#jwt) yang sudah terverifikasi |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, seorang kasir/resepsionis (`ADMIN`) di `salon-melati` perlu membuat layanan baru dan menjadwal ulang semua booking pelanggan, tetapi tidak boleh melihat tagihan langganan pemilik (`OWNER`). Sementara itu, kapster (`STAFF`) hanya boleh menandai *check-in* atau *selesai* pada booking miliknya sendiri—mencoba mengubah booking kapster lain ditolak `403 Forbidden`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Bangun evaluator RBAC `hasRequiredRole(userRole, allowedRoles)` dengan perilaku *fail closed*.
2. **Latihan 2 (`solusi/latihan-2/`):** Implementasikan aturan ABAC `canModifyBooking(user, booking)` agar `STAFF` hanya bisa mengubah booking miliknya sendiri.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat penjaga batas tenant `findTenantScopedRecord(records, tenantId, id)` yang melempar error setara `404` bila record milik tenant lain.
4. **Latihan 4 (`solusi/latihan-4/`):** Rancang `PolicyComposer` terpusat untuk mengevaluasi matriks aksi `OWNER`, `ADMIN`, dan `STAFF` pada berbagai subjek domain.

---

## Ringkasan dan Referensi resmi

- **RBAC (`@Roles()`)** memfilter akses berdasarkan peran pengguna pada endpoint.
- **ABAC (CASL / policy factory)** memeriksa atribut instance resource seperti `staffId` dan `tenantId`.
- **Policy terpusat** mencegah inkonsistensi aturan hak akses antar-controller.
- Referensi resmi:
  - [NestJS Docs: Authorization](https://docs.nestjs.com/security/authorization)
  - [CASL Docs: Ability in TypeScript](https://casl.js.org/v6/en/guide/intro)
  - [OWASP Broken Object Level Authorization (BOLA)](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)

---

## Checkpoint capstone

- [x] Guard `@Roles()`, kebijakan RBAC + ABAC (CASL) untuk `OWNER`/`ADMIN`/`STAFF`, serta isolasi otorisasi per tenant telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [26 · Authentication](../26-authentication/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) →
