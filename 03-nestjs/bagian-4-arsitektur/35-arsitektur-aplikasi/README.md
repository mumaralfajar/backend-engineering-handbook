# Modul 35 · Arsitektur aplikasi

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Estimasi:** ±6 jam · **Prasyarat:** Modul 17–25 (Fondasi NestJS)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membandingkan Layered Architecture, [Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture), [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture) (Ports & Adapters), dan [Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice) serta memilih gaya yang tepat untuk tiap modul AntreRapi.
2. Menerapkan prinsip [SOLID](../../../05-lampiran/glosarium.md#solid) (khususnya Dependency Inversion) menggunakan token provider NestJS agar use case bisnis bebas dari ketergantungan Prisma, Express, atau HTTP.
3. Membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) untuk mengisolasi model domain AntreRapi dari format eksternal Midtrans (`"56000.00"` vs rupiah `bigint` `BR-30`) dan WhatsApp.
4. Mendokumentasikan keputusan arsitektur secara ringkas melalui Architecture Decision Record ([ADR](../../../05-lampiran/glosarium.md#adr)).

---

## Konsep

### 1. Hexagonal Architecture (Ports & Adapters) vs Vertical Slice

```mermaid
flowchart LR
    CTRL["HTTP Controller (Inbound Adapter)"] --> UC["CreateBookingUseCase (Application Core)"]
    UC --> PORT1["BookingRepositoryPort (Outbound Port)"]
    UC --> PORT2["PaymentGatewayPort (Outbound Port)"]
    PORT1 -.->|"di-inject NestJS"| PRISMA["PrismaBookingAdapter"]
    PORT2 -.->|"ACL konversi BR-30"| MID["MidtransAclAdapter"]
```

- **Hexagonal Architecture (Booking & Billing):** inti domain & use case hanya mengenal **Port** (kontrak abstrak). Controller HTTP, Prisma repository, dan adapter Midtrans berada di luar sebagai **Adapter**. Jika payment gateway diganti dari Midtrans ke Xendit, use case tidak berubah sebaris pun.
- **Vertical Slice (modul CRUD sederhana seperti Layanan/Cuti):** mengelompokkan validator Zod, handler, dan query per fitur agar pengembangan CRUD cepat tanpa lapisan berlebih.
- **Anti-Corruption Layer (ACL):** sesuai `BR-30`, AntreRapi menyimpan nominal uang internal dalam rupiah utuh (`bigint` / `number` integer), sedangkan simulator Midtrans mengirim/menerima string dua desimal `"56000.00"`. Konversi wajib terjadi di dalam `MidtransAclAdapter`, tidak pernah di use case domain.

### 2. Architecture Decision Record (ADR)

Setiap pilihan gaya arsitektur dicatat dalam ADR (konteks, keputusan, konsekuensi, dan fitness check) agar tim memahami alasan mengapa modul Booking memakai Hexagonal sementara modul master data memakai Vertical Slice.

> [!IMPORTANT]
> **Di production:** Gunakan token provider simbol/string di NestJS (`{ provide: PAYMENT_GATEWAY_PORT, useClass: MidtransAclAdapter }`) karena TypeScript type/kontrak hilang setelah kompilasi JavaScript.

> [!WARNING]
> **Jebakan:** Memaksa seluruh modul CRUD kecil memakai 5 lapisan Clean Architecture menciptakan boilerplate berlebihan; sebaliknya, menaruh logika bisnis inti di Controller membuat aturan `BR-30` sulit diuji tanpa server HTTP.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 / TypeScript 7 (`antrerapi-arch`) yang mengimplementasikan:

- `src/booking.ports.ts`: port `BookingRepositoryPort`, `PaymentGatewayPort`, `InMemoryBookingRepository`, dan `MidtransAclAdapter` yang mengonversi nominal rupiah utuh (`56000n` / `56000`) ke format string `"56000.00"` sesuai `BR-30`.
- `src/booking.usecase.ts`: pure use case `CreateBookingUseCase` dan `ConfirmBookingUseCase` tanpa import `@nestjs/common` atau HTTP.
- `src/arch.controller.ts` & `src/app.module.ts`: wiring NestJS DI antara port token dan adapter.
- `test/arch.spec.ts`: menguji use case murni tanpa HTTP, konversi ACL Midtrans `BR-30`, dan endpoint `POST /v1/arch/bookings` via Supertest.

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

---

## Konvensi & best practice production

- **Dokumentasikan gaya arsitektur di `docs/adr/`:** jelaskan kapan memakai Hexagonal vs Vertical Slice.
- **Keep domain & use case framework-agnostic:** minimalisir dekorator NestJS di inti use case jika tidak diperlukan.
- **Isolasi seluruh DTO pihak ketiga di adapter ACL:** jangan biarkan field `gross_amount` milik Midtrans menyebar ke domain.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Mengimpor `PrismaClient` langsung di dalam use case bisnis | Sulit diuji tanpa database nyata dan melanggar Dependency Inversion | Suntikkan `BookingRepositoryPort` melalui token DI |
| Membocorkan format string `"56000.00"` milik gateway ke domain | Perhitungan pajak/prorata rentan galat floating-point | Konversi rupiah utuh <-> string gateway hanya di ACL adapter (`BR-30`) |
| Membuat abstraksi lapisan berlebihan untuk CRUD sederhana | Kecepatan tim turun tanpa manfaat pemeliharaan | Terapkan Vertical Slice untuk CRUD sederhana, Hexagonal untuk domain kompleks |

---

## Di dunia nyata

Pada **AntreRapi**, modul Booking dan Billing memakai Hexagonal Architecture karena berinteraksi dengan gateway pembayaran eksternal (simulator Midtrans) dan aturan bisnis padat (`BR-30`), sedangkan modul katalog layanan memakai Vertical Slice yang ringkas.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `hexagonal-port.test.ts` untuk membuktikan `CreateBookingUseCase` berjalan memakai fake port tanpa HTTP/database.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `midtrans-acl.test.ts` untuk menguji konversi dua arah `bigint` `56000n` <-> `"56000.00"` (`BR-30`).
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `vertical-slice-handler.test.ts` yang menggabungkan validasi Zod, handler, dan penyimpanan ringkas dalam satu slice fitur.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `adr-fitness-check.test.ts` untuk memverifikasi daftar gaya arsitektur per modul sesuai ADR.

---

## Ringkasan dan Referensi resmi

- **Hexagonal Architecture (Ports & Adapters)** memisahkan aturan bisnis inti dari detail infrastruktur dan HTTP.
- **ACL + ADR** melindungi model domain dari format pihak ketiga (`BR-30`) sekaligus mendokumentasikan pilihan arsitektur tim.
- Referensi resmi:
  - [NestJS Documentation: Custom Providers](https://docs.nestjs.com/fundamentals/custom-providers)
  - [Alistair Cockburn: Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/)

---

## Checkpoint capstone

- [x] Gaya arsitektur terdokumentasi di ADR, pemisahan port/adapter pada Booking & Billing, serta ACL konversi `BR-30` telah diterapkan pada [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md).

---

← [34 · File, dokumen & notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [36 · Domain-Driven Design (DDD)](../36-domain-driven-design/README.md) →
