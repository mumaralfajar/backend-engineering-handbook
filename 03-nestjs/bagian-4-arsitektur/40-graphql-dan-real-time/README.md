# Modul 40 · GraphQL & real-time

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Estimasi:** ±6 jam · **Prasyarat:** Modul 24 & 39 (Performa query, microservices)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membangun endpoint [GraphQL](../../../05-lampiran/glosarium.md#graphql) code-first (`/graphql`) di NestJS (`@nestjs/graphql` + Apollo) dengan [resolver](../../../05-lampiran/glosarium.md#resolver) bertipe aman untuk dashboard AntreRapi.
2. Menghilangkan masalah [N+1](../../../05-lampiran/glosarium.md#n-plus-1) pada field relasi GraphQL menggunakan [DataLoader](../../../05-lampiran/glosarium.md#dataloader) sehingga query 50 booking beserta staf, layanan, dan pelanggan cukup berjalan dalam `<= 4` query SQL.
3. Mengimplementasikan pembaruan real-time memakai [WebSocket](../../../05-lampiran/glosarium.md#websocket) (Socket.IO Gateway + [Redis](../../../05-lampiran/glosarium.md#redis) adapter) dengan autentikasi access token dan isolasi room `tenant:{tenantId}`.
4. Memilih secara tepat antara WebSocket dua arah vs Server-Sent Events ([SSE](../../../05-lampiran/glosarium.md#sse)) satu arah.

---

## Konsep

### 1. GraphQL Code-First & DataLoader Anti-N+1

```mermaid
flowchart LR
    GQL["POST /graphql (50 Bookings)"] --> R1["Query 1: SELECT 50 Bookings"]
    R1 --> DL1["DataLoader Staff (Query 2: WHERE id IN ...)"]
    R1 --> DL2["DataLoader Service (Query 3: WHERE id IN ...)"]
    R1 --> DL3["DataLoader Customer (Query 4: WHERE id IN ...)"]
```

- **Kenapa N+1 berbahaya di GraphQL?** Jika resolver `staff`, `service`, dan `customer` masing-masing mengeksekusi `findUnique()` per baris booking, mengambil 50 booking memicu `1 + 50 + 50 + 50 = 151` query SQL.
- **DataLoader per-request (`Scope.REQUEST`):** mengumpulkan seluruh ID selama satu tick event loop, lalu mengeksekusi 1 query batch `WHERE id IN (...)` per tipe relasi—total maksimal **4 query SQL** untuk 50 booking.

### 2. Socket.IO Gateway Multi-Instance + Redis Adapter

- **Room per tenant (`tenant:{tenantId}`):** setiap koneksi WebSocket wajib membawa access token yang valid saat handshake.
- **Redis Pub/Sub Adapter:** ketika AntreRapi di-scale menjadi 2 instance di belakang load balancer, admin A yang terhubung ke Instance 1 dan admin B di Instance 2 tetap menerima event booking baru di room `tenant:ten-a` secara serentak—dan tidak pernah bocor ke `tenant:ten-b`.

> [!IMPORTANT]
> **Di production:** Buat instance `DataLoader` baru pada setiap request GraphQL (bukan singleton) agar cache DataLoader tidak membocorkan data antar-user/tenant, dan pasang `@socket.io/redis-adapter` untuk WebSocket multi-pod.

> [!WARNING]
> **Jebakan:** Menyimpan DataLoader sebagai provider Singleton membuat hasil query tenant A tersimpan di cache memori DataLoader dan berisiko terbaca atau basi saat request berikutnya datang.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 / TypeScript 7 (`antrerapi-gql-rt`) yang mengimplementasikan:

- `src/gql-rt.service.ts`: `BatchLoader` yang mengelompokkan 50 booking sehingga query dashboard hanya memicu tepat 4 query (`bookings`, `staff`, `services`, `customers`), serta hub pub-sub multi-instance (`pod-1` & `pod-2`) untuk room `tenant:{tenantId}` dengan wajib token.
- `src/gql-rt.controller.ts` & `src/app.module.ts`: `POST /graphql` dan `POST /v1/rt/broadcast`.
- `test/gql-rt.spec.ts`: menguji query 50 booking selesai dalam `<= 4` query (`queryCount === 4`), penolakan koneksi tanpa token (`401`), serta broadcast lintas 2 instance yang terisolasi ketat pada `tenant:ten-a`.

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

---

## Konvensi & best practice production

- **Terapkan query depth & complexity limit di GraphQL:** cegah query bersarang ekstrem dari client.
- **Autentikasi di WebSocket `handleConnection`:** tolak socket tanpa JWT sebelum bergabung ke room `tenant:{tenantId}`.
- **Pakai SSE untuk stream satu arah sederhana** dan Socket.IO/WebSocket saat butuh komunikasi dua arah atau room kompleks.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Menjalankan query per item di field resolver GraphQL | 151+ query SQL untuk 50 baris dashboard | Gunakan DataLoader per-request untuk batching `IN (...)` |
| Tidak memakai Redis adapter saat menjalankan > 1 instance Socket.IO | Admin di pod lain tidak menerima update real-time | Hubungkan Socket.IO dengan `@socket.io/redis-adapter` |
| Mengizinkan client mengirim `joinRoom('tenant:lain')` tanpa cek JWT | Kebocoran data real-time lintas tenant | Ambil `tenantId` hanya dari klaim access token terverifikasi |

---

## Di dunia nyata

Pada **AntreRapi**, dashboard admin memuat daftar 50 booking hari ini beserta nama staf, layanan, dan pelanggan lewat `/graphql` dalam 4 query berkat DataLoader, sementara pembaruan status booking baru langsung muncul di seluruh tab admin tenant terkait lewat Socket.IO + Redis adapter.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `dataloader-batch.test.ts` untuk menggabungkan 50 lookup ID menjadi 1 panggilan batch unik.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `graphql-resolver-budget.test.ts` yang memverifikasi budget maksimal 4 query untuk 50 booking.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `tenant-room-hub.test.ts` untuk menguji pengiriman lintas 2 instance dan isolasi `tenant:ten-a` vs `tenant:ten-b`.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `sse-vs-ws-selector.test.ts` untuk memilih transport SSE vs WebSocket sesuai kebutuhan fitur.

---

## Ringkasan dan Referensi resmi

- **GraphQL + DataLoader** memadukan fleksibilitas query dashboard dan efisiensi SQL (`<= 4` query untuk 50 booking).
- **Socket.IO + Redis adapter + room `tenant:{tenantId}`** menghadirkan sinkronisasi real-time aman di multi-instance.
- Referensi resmi:
  - [NestJS Documentation: GraphQL Quick Start](https://docs.nestjs.com/graphql/quick-start)
  - [NestJS Documentation: WebSockets Gateways](https://docs.nestjs.com/websockets/gateways)
  - [GraphQL DataLoader](https://github.com/graphql/dataloader)

---

## Checkpoint capstone

- [x] Dashboard GraphQL dengan DataLoader (`<= 4` query untuk 50 booking) dan WebSocket multi-instance Redis room `tenant:{tenantId}` bertoken telah diterapkan pada [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md).

---

← [39 · Microservices](../39-microservices/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [41 · Performance & scalability](../41-performance-dan-scalability/README.md) →
