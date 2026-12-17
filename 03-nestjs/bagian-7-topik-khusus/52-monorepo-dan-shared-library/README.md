# Modul 52 — Monorepo & Shared Library di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 51 — Node.js Internals](../51-nodejs-internals/README.md) · **Target:** Memilih strategi [Monorepo](../../../05-lampiran/glosarium.md#monorepo) (Nest monorepo mode, pnpm workspace, Nx/Turborepo), merancang shared library (`contracts`, `domain-kit`, `testing`), menegakkan batas dependency satu arah, dan menjalankan build/deploy selektif per app.

---

## Nest Monorepo Mode vs pnpm Workspace vs Nx/Turborepo

Pada fase M3–M5 AntreRapi memiliki empat aplikasi (`api`, `worker`, `notification-service`, `billing-service`) dan tiga shared library (`contracts`, `domain-kit`, `testing`).

| Pendekatan | Kelebihan | Kapan Dipakai |
|---|---|---|
| **Nest Monorepo Mode (`nest-cli.json`)** | Setup nol untuk beberapa app Nest yang berbagi `tsconfig` | Tim kecil yang semuanya memakai NestJS |
| **pnpm Workspace** | Standar npm/pnpm, hemat disk, dukungan `--filter ...[origin/main]` | Proyek Node/TS campuran (API, worker, simulator, SDK) |
| **Nx / Turborepo** | Remote build cache, task graph paralel, affected target otomatis | Monorepo besar (> 10 package) yang butuh CI cepat |

```mermaid
flowchart LR
    API["apps/api"] --> CON["libs/contracts (DTO & Event Zod)"]
    WRK["apps/worker"] --> CON
    NOTIF["apps/notification-service"] --> CON
    API --> DOM["libs/domain-kit (Money, TimeRange)"]
    BIL["apps/billing-service"] --> DOM
    TEST["libs/testing (FakeClock, Fixture)"] -. "devOnly" .-> API
```

---

## Shared Library, Batas Dependency, & Build Selektif

- **Shared Library Bersih:**
  - `libs/contracts`: skema Zod untuk event NATS (`booking.confirmed`, `billing.invoice.paid`) dan DTO lintas service.
  - `libs/domain-kit`: value object murni tanpa ketergantungan framework (`Money`, `TimeRange`, `Result`).
  - `libs/testing`: helper uji (`FakeClock`, factory seed tenant) yang tidak boleh masuk ke bundle production.
- **Aturan Arah Dependency:** `apps/*` boleh mengimpor `libs/*`, namun `libs/*` **dilarang** mengimpor `apps/*` dan dilarang membentuk circular dependency antar-library.
- **Build & Deploy Per App:** Saat hanya `apps/notification-service` berubah, CI hanya membangun dan men-deploy `notification-service`. Jika `libs/contracts` berubah, barulah seluruh app yang bergantung padanya ikut di-build ulang.

> [!IMPORTANT]
> **Di production:** Jangan menaruh entity ORM atau konfigurasi database di `libs/contracts`. Perubahan schema internal satu service tidak boleh memaksa service lain ikut recompile.

> [!WARNING]
> **Jebakan:** Mengimpor file internal library secara relatif (`../../libs/domain-kit/src/internal`) memotong public entrypoint `package.json` (`exports`) dan mengacaukan deteksi affected package di CI.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-monorepo](kode/antrerapi-monorepo/src/monorepo-graph.service.ts) memodelkan tata kelola monorepo:
- [monorepo-graph.service.ts](kode/antrerapi-monorepo/src/monorepo-graph.service.ts) & [monorepo.controller.ts](kode/antrerapi-monorepo/src/monorepo.controller.ts): Validator arah dependency `apps/* -> libs/*`, deteksi circular dependency antar-package, kalkulator affected apps dari daftar file/package berubah, serta parser event envelope bersama berbasis Zod.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk struktur pnpm workspace dengan shared library (`contracts`, `domain-kit`, `testing`) serta strategi build dan deploy hanya untuk app yang terdampak perubahan.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Affected Apps Resolver:** Hitung daftar `apps/*` yang harus di-build ulang ketika satu atau lebih `libs/*` berubah. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Workspace Cycle Detector:** Deteksi circular dependency pada graph paket workspace. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Shared Layer Boundary:** Tolak aturan impor terlarang ketika `libs/*` mencoba bergantung pada `apps/*`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Shared Contract Envelope:** Validasi envelope event NATS lintas service (`eventId`, `type`, `version`, `tenantId`) memakai skema bersama. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Aturan batas `libs/*`, deteksi cycle, dan resolver affected apps siap diterapkan pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md).

---

← [51 · Node.js internals](../51-nodejs-internals/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [53 · Serverless NestJS](../53-serverless-nestjs/README.md) →
