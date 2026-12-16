# Modul 36 · Domain-Driven Design (DDD)

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Estimasi:** ±7 jam · **Prasyarat:** Modul 35 (Arsitektur aplikasi)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memetakan [bounded context](../../../05-lampiran/glosarium.md#bounded-context) dan [context map](../../../05-lampiran/glosarium.md#context-map) dengan [ubiquitous language](../../../05-lampiran/glosarium.md#ubiquitous-language) ([DDD](../../../05-lampiran/glosarium.md#ddd)) untuk domain AntreRapi (`Booking`, `Billing`, `Notification`).
2. Memodelkan [Value Object](../../../05-lampiran/glosarium.md#value-object) immutable (`Money`, `TimeRange`, `TenantId`) yang memvalidasi dirinya sendiri saat dibuat.
3. Merancang [Entity](../../../05-lampiran/glosarium.md#entity) dan [Aggregate](../../../05-lampiran/glosarium.md#aggregate) (`BookingAggregate` dengan `reschedule()`, `cancel(policy, clock)`; `SubscriptionAggregate` dengan `markPastDue()`) yang menjaga [invariant](../../../05-lampiran/glosarium.md#invariant) domain tanpa setter publik.
4. Menghindari anti-pattern [Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model) serta merekam [domain event](../../../05-lampiran/glosarium.md#domain-event) dari dalam aggregate.

---

## Konsep

### 1. Value Object, Aggregate & Invariant

```mermaid
flowchart LR
    CMD["Service / Controller"] -->|"Panggil method perilaku"| AGG["BookingAggregate"]
    AGG -->|"Cek Invariant BR-13"| INV{"Reschedule < 2x & >= 3 Jam?"}
    INV -->|"Tidak"| E409["DomainConflictError (409)"]
    INV -->|"Ya"| EVT["Perbarui State + Catat BookingRescheduled"]
```

- **Value Object (`Money`, `TimeRange`, `TenantId`):** tidak punya identitas unik dan tidak bisa diubah setelah dibuat (*immutable*). Dua `Money(56000n)` dianggap sama nilainya. Validasi seperti `startsAt < endsAt` atau nominal tidak negatif terjadi di factory/constructor `Value Object`.
- **Aggregate (`Booking` & `Subscription`):** perubahan status tidak boleh dilakukan oleh service lain lewat `booking.status = 'CANCELLED'`. Service lain wajib memanggil `booking.reschedule(...)`, `booking.cancel(policy, clock)`, atau `subscription.markPastDue()`, sehingga aturan `BR-13` (maksimal 2 kali reschedule, minimal 3 jam sebelum mulai) dan `BR-26` (dunning `PAST_DUE` -> `SUSPENDED`) selalu terjaga.

### 2. Menghindari Anemic Domain Model

Pada **Anemic Domain Model**, class `Booking` hanyalah kantong data (getter/setter) dan seluruh logika tersebar di berbagai service. Dengan memindahkan aturan ke metode perilaku aggregate, invariant mustahil dilanggar dari mana pun aggregate dipanggil.

> [!IMPORTANT]
> **Di production:** Simpan perubahan aggregate bersama domain events ke database/outbox dalam satu transaksi unit-of-work, dan larang setter publik pada field status atau hitungan reschedule.

> [!WARNING]
> **Jebakan:** Mengekspos mutator bebas seperti `setStatus('CONFIRMED')` membuat developer baru di tim dapat melompati pengecekan kebijakan pembatalan atau batas reschedule (`BR-13`).

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 / TypeScript 7 (`antrerapi-ddd`) yang mengimplementasikan:

- `src/value-objects.ts`: `Money` (rupiah `bigint`, `BR-30`), `TimeRange` (validasi rentang waktu), dan `TenantId` (non-kosong).
- `src/aggregates.ts`: `BookingAggregate` (menjaga invariant `reschedule()` maks 2x & >= 3 jam sebelum mulai, `cancel(policy, clock)`, dan `pullDomainEvents()`) serta `SubscriptionAggregate` (`markPastDue()`, `suspend()` sesuai `BR-26`).
- `src/ddd.controller.ts` & `src/app.module.ts`: endpoint `POST /v1/ddd/bookings/:id/reschedule` dan `POST /v1/ddd/subscriptions/:id/past-due`.
- `test/ddd.spec.ts`: menguji validasi Value Object, penolakan `409` pada reschedule ke-3 atau < 3 jam (`BR-13`), pembatalan, transisi dunning `SubscriptionAggregate`, dan domain event yang tercatat.

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

---

## Konvensi & best practice production

- **Gunakan factory method ekspresif:** seperti `Money.idr(56000n)` atau `TimeRange.create(start, end)`.
- **Jaga ukuran aggregate tetap kecil:** satu aggregate hanya membungkus data yang harus konsisten secara transaksional (mis. `Booking`, bukan seluruh `Tenant` beserta ribuan booking-nya).
- **Kembalikan domain event melalui `pullDomainEvents()`** untuk diterbitkan ke outbox setelah persistensi berhasil.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Membuat setter publik `booking.status = ...` | Invariant `BR-13` mudah terlewati | Enkapsulasi status di dalam method `reschedule()` dan `cancel()` |
| Memasukkan seluruh entitas anak dalam satu aggregate raksasa | Konflik lock tinggi dan memori boros | Referensikan aggregate lain lewat ID (`TenantId`, `ServiceId`) |
| Memakai tipe `number` float untuk uang | Galat presisi saat prorata (`BR-27`) | Bungkus rupiah utuh di Value Object `Money` berbasis `bigint` |

---

## Di dunia nyata

Pada **AntreRapi**, logika penjadwalan ulang (`BR-13`) dan siklus dunning langganan (`BR-26`) hidup langsung di dalam `BookingAggregate` dan `SubscriptionAggregate`. Siapa pun yang memanggil `reschedule()` dari REST, GraphQL, atau worker otomatis mematuhi batas 2 kali reschedule dan jendela 3 jam.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `money-vo.test.ts` untuk Value Object `Money` (`bigint`, penjumlahan, dan penolakan nilai negatif).
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `time-range-vo.test.ts` untuk memvalidasi `startsAt < endsAt` dan deteksi tumpang tindih (`overlaps`).
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `booking-aggregate.test.ts` yang menguji `reschedule()` berhasil 2x lalu ditolak pada kali ke-3 (`BR-13`).
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `subscription-aggregate.test.ts` untuk transisi `ACTIVE -> PAST_DUE -> SUSPENDED` (`BR-26`).

---

## Ringkasan dan Referensi resmi

- **Value Object (`Money`, `TimeRange`, `TenantId`)** menjamin validitas nilai sejak saat konstruksi.
- **Aggregate (`Booking`, `Subscription`)** melindungi invariant bisnis dan menghasilkan domain event tanpa setter publik.
- Referensi resmi:
  - [Martin Fowler: Evans Classification & Domain-Driven Design](https://martinfowler.com/bliki/DomainDrivenDesign.html)
  - [Microsoft: Domain-Driven Design Microservices Architecture](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/)

---

## Checkpoint capstone

- [x] Value Object (`Money`, `TimeRange`, `TenantId`) dan Aggregate (`Booking`, `Subscription` dengan method perilaku tanpa setter status bebas) telah diterapkan pada [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md).

---

← [35 · Arsitektur aplikasi](../35-arsitektur-aplikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [37 · Modular monolith](../37-modular-monolith/README.md) →
