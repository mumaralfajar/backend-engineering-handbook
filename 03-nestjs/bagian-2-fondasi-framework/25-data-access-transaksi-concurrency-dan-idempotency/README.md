# Modul 25 · Data access 3: transaksi, concurrency & idempotency

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Estimasi:** ±6 jam · **Prasyarat:** Modul 23 & 24 (Prisma/ORM, relasi, dan performa query)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menjalankan transaksi interaktif (`prisma.$transaction`) dan mengatur [Isolation level](../../../05-lampiran/glosarium.md#isolation-level) PostgreSQL (`Serializable` / `ReadCommitted`) sesuai kebutuhan kontensi.
2. Menerapkan [Optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) dengan kolom `version` untuk mencegah pembaruan saling menimpa.
3. Menggunakan [Pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking) PostgreSQL (`SELECT ... FOR UPDATE` dan `pg_advisory_xact_lock`) untuk mengunci slot waktu secara deterministik.
4. Menjamin [Idempotency](../../../05-lampiran/glosarium.md#idempotency) endpoint `POST /v1/bookings` dengan header `Idempotency-Key` dan mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`409 Conflict`) bila slot sudah terisi atau payload berbeda.

---

## Konsep

### 1. Interactive Transaction (`$transaction`) & Concurrency di PostgreSQL

Saat membuat booking baru sekaligus mengurangi kuota voucher atau mencatat audit log, bungkus seluruh langkah di dalam `await prisma.$transaction(async (tx) => { ... })`. Bila salah satu langkah melempar error, PostgreSQL otomatis melakukan rollback penuh sehingga prinsip [ACID](../../../05-lampiran/glosarium.md#acid) terjaga.

### 2. Mencegah Double-Booking (Advisory Lock, `version` & `Idempotency-Key`)

```mermaid
flowchart LR
    A["POST /v1/bookings (X-Tenant-Slug + Idempotency-Key)"] --> B{"Cek IdempotencyStore"}
    B -->|"Replay + Hash Sama"| C["201 / 200 Hasil Pertama"]
    B -->|"Key Sama + Hash Beda"| D["409 Conflict (Problem Details)"]
    B -->|"Baru"| E["Kunci Slot (tenantSlug, staffId, slotIso)"]
    E --> F{"Slot Kosong & Version Cocok?"}
    F -->|"Ya"| G["Simpan Booking + Naikkan Version -> Commit"]
    F -->|"Tidak"| H["Rollback + 409 Double-Booking Conflict"]
```

- **Optimistic locking:** Sertakan kondisi `where: { id, version: expectedVersion }` saat update; jika `count === 0`, lempar `409 Conflict`.
- **Advisory lock PostgreSQL:** Memanggil `SELECT pg_advisory_xact_lock(hashtext($1))` pada kunci `tenant:staff:slotIso` memastikan dua request paralel untuk slot yang sama dieksekusi berurutan hingga transaksi pertama selesai.

> [!IMPORTANT]
> **Di production:** Sesuai ADR-001 AntreRapi, API NestJS membaca header tenant primer **`X-Tenant-Slug`** (dengan fallback alias `X-Tenant`), dan selalu menyandingkan advisory lock dengan `UNIQUE INDEX (tenant_slug, staff_id, slot_iso)` di PostgreSQL sebagai pagar pengaman terakhir.

> [!WARNING]
> **Jebakan:** Membuka transaksi interaktif lalu melakukan panggilan HTTP keluar (misalnya kirim pesan WhatsApp atau charge kartu) di dalam blok `$transaction` akan menahan koneksi database terlalu lama dan memicu kehabisan pool saat traffic tinggi.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-transaksi`) dengan `BookingTransactionService` dan `BookingController`, plus suite uji Vitest + Supertest untuk rollback atomik, optimistic version conflict, request paralel anti double-booking, serta `Idempotency-Key`.

```powershell
cd kode\antrerapi-transaksi
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, dua pelanggan sering menekan tombol konfirmasi pada jam `10:00 WIB` untuk kapster yang sama di `salon-melati` secara bersamaan. Dengan penguncian per `(tenantSlug, staffId, slotIso)` serta `Idempotency-Key`, sistem hanya mengizinkan satu booking berhasil (`201`) dan menolak yang kedua dengan `409 Conflict` berformat RFC 9457.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan generator kunci advisory lock PostgreSQL deterministik per `(tenantSlug, staffId, slotIso)`.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun pengecek optimistic version (`updateWithVersion`) yang menolak versi usang.
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang helper `resolveTenantHeader` yang memprioritaskan `X-Tenant-Slug` dengan fallback `X-Tenant`.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan evaluator `Idempotency-Key` dengan verifikasi SHA-256 payload.

---

## Ringkasan dan Referensi resmi

- [Prisma Docs: Transactions and Batch Queries](https://www.prisma.io/docs/orm/prisma-client/queries/transactions)
- [PostgreSQL Docs: Explicit Locking & Advisory Locks](https://www.postgresql.org/docs/current/explicit-locking.html)

---

## Checkpoint capstone

- [ ] Transaksi atomik, penguncian anti double-booking, header `X-Tenant-Slug`, dan `Idempotency-Key` siap diterapkan pada [Capstone SaaS Booking Multi-tenant Milestone M1](../../capstone-saas-booking/README.md).

---

**Navigasi:** [← 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [26 · Authentication →](../../bagian-3-production-ready/26-authentication/README.md)
