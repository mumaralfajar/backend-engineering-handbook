# Modul 39 · Microservices

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Estimasi:** ±7 jam · **Prasyarat:** Modul 37 & 38 (Modular monolith, CQRS)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Mengevaluasi kapan mengekstrak modul ke [microservices](../../../05-lampiran/glosarium.md#microservices) dan menghindari jebakan [distributed monolith](../../../05-lampiran/glosarium.md#distributed-monolith).
2. Membangun layanan NestJS terpisah (`@nestjs/microservices`) memakai transport NATS (request-reply & pub-sub) maupun [gRPC](../../../05-lampiran/glosarium.md#grpc) di balik [API Gateway](../../../05-lampiran/glosarium.md#api-gateway) dan [service discovery](../../../05-lampiran/glosarium.md#service-discovery).
3. Menjaga API inti tetap beroperasi saat `notification-service` mati dengan mengandalkan [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) + retry hingga pesan terkirim saat service kembali hidup.
4. Mengorkestrasi alur lintas service memakai pola [Saga](../../../05-lampiran/glosarium.md#saga) (upgrade plan: `billing-service` konfirmasi bayar -> API update entitlement -> kompensasi & notifikasi owner bila gagal).

---

## Konsep

### 1. Ekstraksi Terukur: `notification-service` & `billing-service` (NATS)

```mermaid
flowchart LR
    API["AntreRapi Core API"] -->|"Outbox + Retry (NATS)"| NTF["notification-service"]
    API -->|"Saga Step 1: Confirm Payment"| BIL["billing-service"]
    BIL -->|"OK"| ENT["Saga Step 2: Update Entitlement"]
    ENT -->|"Gagal"| COMP["Kompensasi Billing + Notif Owner"]
```

- **Kenapa tidak mengekstrak semua modul?** Memecah `booking`, `staff`, dan `service` menjadi service terpisah hanya menciptakan distributed monolith yang lambat dan rentan inkonsistensi. Yang layak diekstrak adalah `notification-service` (beban I/O email/WhatsApp eksternal) dan `billing-service` (isolasi pembayaran & dunning).
- **Ketahanan saat service mati:** jika `notification-service` sedang down untuk deployment, Core API tetap menerima booking dan menulis event ke tabel outbox. Begitu `notification-service` hidup kembali, relay NATS mengirim ulang pesan tertunda.

### 2. Saga Orchestration untuk Upgrade Plan

Karena tidak ada transaksi ACID lintas database Core API dan `billing-service`, alur upgrade plan memakai **Saga**:
1. `billing-service` mengonfirmasi pembayaran prorata (`BR-27`).
2. Core API memperbarui entitlement plan tenant (mis. `PRO` -> `BUSINESS`).
3. Jika langkah 2 gagal, orchestrator menjalankan **kompensasi** (refund/credit note di `billing-service`), mencatat status kompensasi, dan mengirim notifikasi ke owner.

> [!IMPORTANT]
> **Di production:** Gunakan `@nestjs/microservices` dengan transport NATS (`Transport.NATS`) atau gRPC, lengkapi setiap pesan dengan `correlationId` dan `idempotencyKey`, serta simpan state Saga di tabel database agar tahan restart.

> [!WARNING]
> **Jebakan:** Memanggil `notification-service` secara sinkron (`send().toPromise()`) di dalam endpoint `POST /v1/bookings` membuat booking ikut gagal 500 ketika service notifikasi sedang restart. Gunakan outbox asinkron (`emit`).

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 / TypeScript 7 (`antrerapi-micro`) yang mengimplementasikan:

- `src/micro.service.ts`: simulasi `notification-service` terpisah dengan outbox recovery saat service sempat down, serta `UpgradePlanSaga` dengan jalur sukses maupun jalur kompensasi + notifikasi owner.
- `src/micro.controller.ts` & `src/app.module.ts`: `POST /v1/micro/notify`, `POST /v1/micro/notify/service-state`, dan `POST /v1/micro/saga/upgrade`.
- `test/micro.spec.ts`: memverifikasi API tetap merespons `201` saat `notification-service` mati dan event terkirim saat pulih, serta menguji Saga sukses dan Saga gagal + kompensasi tercatat.

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

---

## Konvensi & best practice production

- **Desain setiap aksi & kompensasi Saga agar idempoten:** kompensasi bisa dipicu ulang bila terjadi timeout jaringan.
- **Pisahkan database per service:** `billing-service` punya schema sendiri, tidak berbagi tabel dengan Core API.
- **Sediakan healthcheck & circuit breaker** pada komunikasi antarservice.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memanggil service notifikasi secara sinkron di jalur kritis booking | Booking gagal saat notifikasi down | Gunakan outbox + event broker (NATS) |
| Tidak menyiapkan kompensasi pada transaksi terdistribusi | Pembayaran terpotong padahal plan gagal di-upgrade | Terapkan pola Saga dengan kompensasi + notifikasi owner |
| Satu microservice mengakses langsung DB microservice lain | Distributed monolith yang sulit di-deploy independen | Komunikasi hanya via kontrak NATS/gRPC |

---

## Di dunia nyata

Pada **AntreRapi**, saat owner salon meng-upgrade paket ke Business, `billing-service` mengonfirmasi pembayaran terlebih dahulu lalu Core API menaikkan kuota entitlement. Jika pembaruan entitlement gagal karena konflik versi, Saga otomatis mencatat kompensasi di `billing-service` dan memberi tahu owner.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `nats-outbox-relay.test.ts` yang menahan event saat `notification-service` down dan mengirimkannya saat pulih.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `upgrade-plan-saga.test.ts` untuk jalur sukses dan jalur kompensasi Saga.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `gateway-router.test.ts` yang merutekan request `/v1/billing/*` dan `/v1/bookings/*` ke service targetnya.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `service-boundary-audit.test.ts` untuk memastikan service tidak berbagi koneksi DB langsung.

---

## Ringkasan dan Referensi resmi

- **Microservices selektif (`notification-service`, `billing-service`) + outbox** menjaga keandalan sistem tanpa mengorbankan kesederhanaan inti Booking.
- **Saga orchestration** menjamin konsistensi bisnis lintas service melalui aksi kompensasi.
- Referensi resmi:
  - [NestJS Documentation: Microservices Overview](https://docs.nestjs.com/microservices/basics)
  - [NestJS Documentation: NATS Transporter](https://docs.nestjs.com/microservices/nats)

---

## Checkpoint capstone

- [x] Pemisahan `notification-service` & `billing-service` (NATS/outbox tahan service mati) dan Saga upgrade plan dengan kompensasi telah diterapkan pada [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md).

---

← [38 · CQRS & event sourcing](../38-cqrs-dan-event-sourcing/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [40 · GraphQL & real-time](../40-graphql-dan-real-time/README.md) →
