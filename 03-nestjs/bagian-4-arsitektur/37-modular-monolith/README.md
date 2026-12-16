# Modul 37 · Modular monolith

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Estimasi:** ±6 jam · **Prasyarat:** Modul 35 & 36 (Arsitektur, DDD)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan [monolith](../../../05-lampiran/glosarium.md#monolith) terstruktur ([modular monolith](../../../05-lampiran/glosarium.md#modular-monolith)) dari bola lumpur (*big ball of mud*) maupun microservices prematur.
2. Menyusun modul dengan [package by feature](../../../05-lampiran/glosarium.md#package-by-feature) yang memiliki kontrak publik eksplisit (`index.ts`) dan folder `internal/` tertutup.
3. Mencegah [circular dependency](../../../05-lampiran/glosarium.md#circular-dependency) (`forwardRef` sebagai gejala desain buruk) dan menegakkan batas impor antarmodul secara otomatis di CI memakai `dependency-cruiser`.
4. Mengomunikasikan modul secara aman lewat public facade atau event internal (`EventEmitter2`), serta memisahkan kepemilikan schema/tabel database per modul.

---

## Konsep

### 1. Public API Barrel (`index.ts`) & Penegakan Batas `dependency-cruiser`

```mermaid
flowchart LR
    BK["Module Booking"] -->|"Boleh: import ../billing/index.js"| PUB["Billing Public API (index.ts)"]
    BK -.->|"DILARANG CI (dependency-cruiser)"| INT["billing/internal/billing.store.ts"]
    PUB --> INT
```

- **Kenapa bukan langsung microservices?** Microservices menambah biaya jaringan, distributed tracing, dan deployment kompleks. Modular monolith memberi isolasi batas modul yang sama di dalam satu proses NestJS—dan kelak modul `billing` dapat diekstrak ke microservice terpisah (Modul 39) tanpa menulis ulang kontraknya.
- **Aturan emas batas modul:** modul `booking` hanya boleh mengimpor `../billing/index.js` (barrel publik), tidak boleh pernah menyentuh `../billing/internal/*` atau tabel database milik `billing`.
- **`dependency-cruiser` di CI:** memeriksa graf impor TypeScript pada setiap commit; bila ada impor ke folder `internal/` modul lain atau siklus impor, build CI langsung gagal.

### 2. Menghindari Circular Dependency & Komunikasi via Event

Jika `BookingService` memanggil `BillingService` dan `BillingService` balik memanggil `BookingService`, muncul circular dependency (`Nest cannot resolve dependencies`). Solusinya: ubah panggilan balik menjadi event asinkron melalui `EventEmitter2` atau ekstrak kontrak bersama.

> [!IMPORTANT]
> **Di production:** Pasang `npx dependency-cruiser src --config .dependency-cruiser.cjs` di pipeline CI, larang penggunaan `forwardRef()` di NestJS module, dan pisahkan kepemilikan tabel Prisma/schema per bounded context.

> [!WARNING]
> **Jebakan:** Mengimpor langsung `../billing/internal/billing.repository` karena "butuh cepat satu field" meruntuhkan seluruh batas modular monolith; saat `billing` nanti diekstrak menjadi service terpisah, refactor menjadi sangat mahal.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 / TypeScript 7 (`antrerapi-modmon`) yang mengimplementasikan:

- `src/modules/billing/index.ts` & `src/modules/billing/internal/billing.store.ts`: barrel publik `BillingPublicApi` menyembunyikan penyimpanan internal kuota tenant.
- `src/modules/booking/booking.facade.ts`: modul `booking` memanggil `BillingPublicApi` hanya lewat `../billing/index.js`.
- `src/boundary-checker.ts`: pemindai impor statis (simulasi aturan `dependency-cruiser`) yang memverifikasi tidak ada modul mengimpor folder `internal/` milik modul lain.
- `test/modmon.spec.ts`: menguji pengecekan kuota lintas modul melalui public API serta menjalankan `boundary-checker` pada seluruh `src/` dan membuktikan aturan gagal saat disodori string impor terlarang.

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

---

## Konvensi & best practice production

- **Satu `index.ts` per modul:** ekspor hanya facade/service publik, DTO, dan event contract—jangan pernah ekspor entity internal atau store.
- **Satu arah dependensi atau event:** komunikasi balik gunakan event, bukan saling inject antarmodul.
- **Jalankan `dependency-cruiser` sebelum merge PR.**

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Mengimpor file di dalam `internal/` modul lain | Batas modul bocor dan mustahil diekstrak ke microservice | Ekspor kontrak resmi lewat `index.ts` modul |
| Memakai `forwardRef(() => BillingModule)` untuk menambal siklus | Ketergantungan melingkar sulit diuji dan rentan bug startup | Putus siklus dengan domain event atau pemisahan facade |
| Satu modul melakukan `JOIN` langsung ke tabel internal modul lain | Skema database terikat erat | Baca data modul lain lewat public API atau proyeksi event |

---

## Di dunia nyata

Pada **AntreRapi**, modul `booking` perlu memeriksa kuota bulanan tenant (`BR-23`) sebelum membuat booking baru. Alih-alih membaca tabel langganan milik `billing` secara langsung, `booking` memanggil `BillingPublicApi.canCreateBooking(tenantId)` yang diekspor dari `billing/index.ts`, sementara `dependency-cruiser` menjaga agar tidak ada impor liar ke `billing/internal/*`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `public-barrel-guard.test.ts` untuk mendeteksi impor terlarang ke path `../other-module/internal/*`.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `cycle-detector.test.ts` untuk mendeteksi circular dependency pada graf modul.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `module-event-bus.test.ts` untuk memutus ketergantungan dua arah antara `booking` dan `notification` via event.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `schema-ownership-check.test.ts` yang memverifikasi setiap modul hanya mengakses tabel miliknya sendiri.

---

## Ringkasan dan Referensi resmi

- **Modular monolith (`index.ts` + `internal/`)** memberi isolasi arsitektur tanpa kompleksitas jaringan microservices.
- **`dependency-cruiser` + event internal** memastikan batas modul tetap bersih dan bebas circular dependency.
- Referensi resmi:
  - [NestJS Documentation: Circular Dependency](https://docs.nestjs.com/fundamentals/circular-dependency)
  - [dependency-cruiser Documentation](https://github.com/sverweij/dependency-cruiser)

---

## Checkpoint capstone

- [x] Struktur modular monolith (`index.ts` publik vs `internal/`), komunikasi antarmodul bebas siklus, dan aturan batas impor ala `dependency-cruiser` telah diterapkan pada [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md).

---

← [36 · Domain-Driven Design (DDD)](../36-domain-driven-design/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [38 · CQRS & event sourcing](../38-cqrs-dan-event-sourcing/README.md) →
