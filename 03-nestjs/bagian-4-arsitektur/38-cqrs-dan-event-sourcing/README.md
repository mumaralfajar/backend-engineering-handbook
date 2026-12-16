# Modul 38 · CQRS & event sourcing

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Estimasi:** ±6 jam · **Prasyarat:** Modul 32 & 36 (Event-driven, DDD)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memisahkan jalur penulisan (*command*) dan jalur pembacaan (*query*) menggunakan pola [CQRS](../../../05-lampiran/glosarium.md#cqrs) (`@nestjs/cqrs` `CommandBus` & `QueryBus`).
2. Membangun [Read Model](../../../05-lampiran/glosarium.md#read-model) analitik dashboard di MongoDB yang diperbarui asinkron dari domain event dengan sifat [eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency).
3. Memahami konsep [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing) dan [Snapshot](../../../05-lampiran/glosarium.md#snapshot) untuk merekonstruksi state dari urutan event.
4. Menjelaskan keputusan arsitektur AntreRapi: memakai CQRS ringan (read model analitik) dan menolak event sourcing penuh untuk Booking karena PostgreSQL + exclusion constraint adalah [Source of Truth](../../../05-lampiran/glosarium.md#source-of-truth) terbaik untuk anti-double-booking.

---

## Konsep

### 1. CQRS Ringan: Write Model (PostgreSQL) + Read Model (MongoDB)

```mermaid
flowchart LR
    CMD["Command: CreateBooking / CompleteBooking"] --> PG["Write Model (PostgreSQL + Exclusion Constraint)"]
    PG -->|"Domain Event"| PROJ["Projection Handler"]
    PROJ -->|"Eventual Consistency"| MONGO["Read Model Dashboard (MongoDB per Tenant)"]
    QRY["Query: GET /v1/queries/dashboard/:tenantId"] --> MONGO
```

- **CQRS ringan (yang dipakai AntreRapi):** endpoint `POST /v1/bookings` menulis ke tabel relasional PostgreSQL agar constraint unik dan exclusion constraint anti-bentrok slot (`BR-10`) bekerja sinkron dan kuat. Setelah commit, event `booking.confirmed` memperbarui koleksi `dashboard_summary` di MongoDB sehingga query analitik (total booking hari ini, utilisasi staf, pendapatan) terbaca dalam satu lookup cepat tanpa `GROUP BY` berat.
- **Kapan CQRS penuh?** Hanya saat pola baca dan pola tulis memiliki skala atau struktur yang sangat berbeda.

### 2. Event Sourcing, Snapshot & Kenapa Tidak Dipakai untuk Booking

- **Event Sourcing:** menyimpan seluruh perubahan sebagai deretan event append-only (`BookingCreated`, `BookingCompleted`) alih-alih baris state terkini, lalu memakai **Snapshot** agar replay ribuan event tidak lambat.
- **Mengapa tidak untuk Booking AntreRapi?** Di AntreRapi, pengecekan jadwal bentrok (`BR-10`) memerlukan query rentang waktu instan dengan PostgreSQL `EXCLUDE USING gist`. Pada event sourcing murni, validasi bentrok lintas slot tanpa read-state sinkron jauh lebih rumit dan butuh skema migrasi event yang mahal.

> [!IMPORTANT]
> **Di production:** Gunakan `@nestjs/cqrs` untuk memisahkan `CommandHandler` dan `QueryHandler`, isolasikan read model per `tenantId`, dan pastikan projection handler bersifat idempoten terhadap `eventId`.

> [!WARNING]
> **Jebakan:** Menggunakan event sourcing untuk seluruh entitas CRUD hanya karena tren arsitektur akan memperlambat tim saat mengubah skema event dan menyulitkan query ad-hoc.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 / TypeScript 7 (`antrerapi-cqrs`) yang mengimplementasikan:

- `src/cqrs.service.ts`: pemisahan Command side (`createBooking`, `completeBooking`) dari Read Model projection (`DashboardSummaryView` per `tenantId`: `bookingsToday`, `completedCount`, `revenueIdr`), ditambah demo snapshot replay event-sourced untuk jejak audit.
- `src/cqrs.controller.ts` & `src/app.module.ts`: `POST /v1/commands/bookings`, `POST /v1/commands/bookings/:id/complete`, dan `GET /v1/queries/dashboard/:tenantId`.
- `test/cqrs.spec.ts`: menguji alur command -> event -> proyeksi read model terisolasi per tenant serta ekuivalensi state dari replay + snapshot.

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

---

## Konvensi & best practice production

- **Jadikan projection handler idempoten:** simpan `lastEventId` agar replay event tidak menggandakan angka pendapatan di dashboard.
- **Selalu filter Read Model berdasarkan `tenantId`:** jangan pernah menggabungkan ringkasan lintas tenant.
- **Simpan dokumen ADR tentang penolakan event sourcing penuh untuk Booking.**

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Menjalankan `COUNT(*)` dan `SUM()` berat langsung ke tabel transaksi saat dashboard dibuka | Beban CPU DB meningkat dan mengganggu latency booking | Proyeksi asinkron ke Read Model analitik |
| Mengembalikan hasil projection yang sama bila event dikirim 2x | Angka pendapatan dashboard membengkak dua kali lipat | Terapkan idempotency per `eventId` di projection handler |
| Memaksakan event sourcing untuk validasi jadwal bentrok | Kompleksitas tinggi tanpa keuntungan nyata | Pertahankan PostgreSQL + exclusion constraint sebagai Source of Truth |

---

## Di dunia nyata

Pada **AntreRapi**, ketika owner salon membuka halaman analitik dashboard, aplikasi tidak meng-query tabel `Booking` dengan `JOIN` dan agregasi berat. Sebagai gantinya, API membaca Read Model di MongoDB yang terus diperbarui dari event `booking.confirmed` dan `booking.completed`, sementara aturan anti-bentrok slot tetap dijamin PostgreSQL.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `command-query-split.test.ts` yang memisahkan handler tulis dan query baca.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `dashboard-projection.test.ts` yang memproyeksikan event booking ke ringkasan per `tenantId` secara idempoten.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `event-store-replay.test.ts` untuk merekonstruksi saldo/hitungan dari urutan event append-only.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `snapshot-rehydrator.test.ts` untuk memulihkan state dari snapshot + event ekor setelah snapshot.

---

## Ringkasan dan Referensi resmi

- **CQRS ringan** memisahkan write model relasional (PostgreSQL) dari read model analitik (MongoDB) dengan eventual consistency.
- **Event sourcing + snapshot** berguna untuk jejak audit penuh, namun tidak dipilih untuk state Booking AntreRapi.
- Referensi resmi:
  - [NestJS Documentation: CQRS Recipe](https://docs.nestjs.com/recipes/cqrs)
  - [Martin Fowler: CQRS](https://martinfowler.com/bliki/CQRS.html)

---

## Checkpoint capstone

- [x] Pemisahan Command/Query, Read Model analitik per tenant dari event, dan dokumentasi trade-off tanpa event sourcing penuh telah diterapkan pada [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md).

---

← [37 · Modular monolith](../37-modular-monolith/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [39 · Microservices](../39-microservices/README.md) →
