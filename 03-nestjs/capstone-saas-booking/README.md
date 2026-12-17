<!-- status:draft -->
# Capstone · SaaS Booking Multi-tenant

> Track NestJS · Spesifikasi produk dan teknis · Dibangun bertahap dalam 5 milestone (±90 jam) · Kode capstone mulai dibangun di Fase 3

Dokumen ini adalah spesifikasi capstone track NestJS. Setiap modul Bagian II–VII punya bagian **Checkpoint capstone** yang merujuk ke milestone dan aturan bisnis (BR-xx) di sini. Bacalah bagian 1–8 sekali di awal Bagian II, lalu kembali ke bagian 9 setiap kali Anda menyelesaikan satu modul.

| Milestone | Setelah | Modul | Estimasi | Fokus |
|---|---|---|---|---|
| M1 | Bagian II | 17–25 | 15 jam | Domain inti, persistence, transaksi, anti double-booking |
| M2 | Bagian III | 26–34 | 20 jam | Auth per tenant, RLS, testing, cache, job, messaging, billing dan webhook, notifikasi |
| M3 | Bagian IV | 35–41 | 20 jam | Modular monolith + DDD, ekstrak notification-service dan billing-service (NATS), GraphQL, Socket.IO |
| M4 | Bagian V | 42–46 | 15 jam | Container, CI/CD, observability, Kubernetes lokal, deploy ke Cloud Run + Cloud SQL |
| M5 | Bagian VI–VII | 47–53 | 20 jam | Midtrans/Xendit sandbox, WhatsApp, legacy, AI, multi-tenancy lanjutan, hardening |

> [!NOTE]
> Spesifikasi ini berstatus draft. Detail teknis (nama package, versi, struktur folder) akan dikunci saat kode M1 ditulis di Fase 3. Aturan bisnis dan acceptance criteria di sini sudah dianggap stabil.
>
> **UI pendamping:** Pasangan frontend untuk capstone ini adalah **AntreRapi Console** (React 19) di [frontend-engineering-handbook](https://github.com/mumaralfajar/frontend-engineering-handbook/tree/main/01-react/capstone-saas-booking-console). Kontrak header `X-Tenant-Slug` dan endpoint SSE diselaraskan dalam [ADR-001 Sinkronisasi Kontrak AntreRapi](docs/adr/ADR-001-sinkronisasi-kontrak-antrerapi.md).

---

## 1. Ringkasan dan latar belakang bisnis

**PT Antre Rapi Nusantara** (perusahaan fiktif) adalah startup kecil di Bandung yang membangun **AntreRapi**, aplikasi SaaS reservasi untuk UMKM jasa: salon, barbershop, klinik kecantikan, dan studio (foto, musik, yoga). Semua nama perusahaan, tenant, dan orang di dokumen ini fiktif. Domain yang dipakai adalah `antrerapi.test`.

Masalah yang diselesaikan AntreRapi akrab bagi pemilik usaha jasa kecil di Indonesia:

- Reservasi masuk lewat chat WhatsApp pribadi pemilik, dicatat di buku atau spreadsheet, dan sering bentrok karena dua staf menerima janji di jam yang sama.
- Pelanggan tidak datang (no-show) tanpa kabar. Pemilik rugi slot yang sebenarnya bisa dijual ke pelanggan lain.
- Pemilik tidak punya gambaran berapa booking per minggu, layanan apa yang paling laku, dan staf mana yang paling sibuk.

AntreRapi menawarkan halaman booking per usaha (`salon-melati.antrerapi.test`), widget yang bisa ditanam di website atau Instagram link-in-bio, pengingat otomatis via WhatsApp, uang muka (DP) untuk menekan no-show, dan dashboard real-time. Model bisnisnya **langganan bulanan atau tahunan** dengan tiga plan: Free, Pro, dan Business.

Domain ini cocok untuk track NestJS karena menuntut hal yang khas pada SaaS dan startup: **isolasi data antar-tenant**, **concurrency** pada slot waktu yang terbatas, **integrasi pihak ketiga yang tidak selalu andal**, beban I/O-bound yang cocok untuk Node.js, **real-time**, dan biaya operasional hemat yang membuat Cloud Run masuk akal.

## 2. Tujuan belajar capstone

Setelah menyelesaikan kelima milestone, Anda mampu:

1. Membangun REST API NestJS yang konsisten: DTO, validasi Standard Schema (Zod), error RFC 9457, pagination, versioning, dan OpenAPI.
2. Memodelkan data multi-tenant di PostgreSQL dengan Prisma 7, termasuk fitur di luar jangkauan `schema.prisma` (exclusion constraint, `tstzrange`, RLS) lewat migration SQL kustom.
3. Mencegah race condition di level database dan membuktikannya dengan test concurrency.
4. Menerapkan autentikasi, RBAC + ABAC (CASL) per tenant, rate limiting per tenant, dan audit trail.
5. Menangani uang rupiah tanpa floating-point dan waktu lintas WIB/WITA/WIT dengan clock yang bisa dikendalikan saat test.
6. Menerima webhook dengan aman (signature, idempotency, pemrosesan asinkron) dan memakai BullMQ serta outbox pattern.
7. Berevolusi dari monolith ke modular monolith, lalu mengekstrak dua service via NATS sambil menjelaskan trade-off-nya.
8. Menyajikan GraphQL untuk dashboard dan Socket.IO real-time yang ter-scale dengan Redis adapter.
9. Men-deploy ke GCP Cloud Run + Cloud SQL lewat GitHub Actions dan Terraform, lengkap dengan OpenTelemetry.
10. Membangun chatbot dengan tool calling dan FAQ berbasis RAG (pgvector) yang aman per tenant, serta menerapkan prinsip UU PDP pada desain SaaS.

## 3. Ruang lingkup dan di luar ruang lingkup

### 3.1 Dalam ruang lingkup

- Onboarding tenant (self-service), subdomain per tenant, profil usaha, zona waktu, dan jam operasional.
- User dan role per tenant (owner, admin, staff), undangan via email.
- Katalog layanan (durasi, harga, waktu jeda (buffer time), persentase DP), staf dan layanan yang bisa dikerjakannya.
- Jadwal kerja mingguan staf, istirahat, cuti staf, hari libur nasional, dan penutupan khusus tenant.
- Perhitungan ketersediaan slot, booking, reschedule, cancel, check-in, no-show.
- DP booking dan refund melalui akun payment gateway milik tenant (sandbox).
- Plan langganan, trial, upgrade/downgrade, invoice, pembayaran via gateway (sandbox), dunning, grace period, suspend.
- Limit fitur dan kuota per plan (entitlement).
- Pengingat booking via WhatsApp dan email.
- Widget booking publik (REST + API key), dashboard admin (GraphQL), update real-time (Socket.IO).
- Activity log dan analitik di MongoDB.
- Ekspor dan penghapusan data pelanggan (UU PDP).
- Chatbot booking WhatsApp dan FAQ per tenant berbasis RAG.
- Deploy ke GCP Cloud Run + Cloud SQL.

### 3.2 Di luar ruang lingkup

- Aplikasi frontend lengkap. Capstone hanya menyediakan halaman widget minimal (HTML statis) dan GraphQL playground untuk mencoba API. Fokus track ini adalah backend.
- Multi-cabang (satu tenant dengan beberapa lokasi). Dibahas sebagai latihan tantangan.
- Penagihan pajak (PPN) atas langganan. Harga plan diperlakukan sebagai harga final agar fokus pada mekanik billing. Perhitungan pajak jasa digital memerlukan kajian aturan pajak yang berlaku.
- Platform memegang dana pelanggan atas nama tenant (model marketplace/payment facilitator). DP selalu masuk ke akun gateway milik tenant. Lihat bagian 15.
- Penjualan produk fisik, membership/paket sesi, gift card, dan POS kasir.
- Integrasi kalender eksternal (Google Calendar, Outlook).
- Transaksi uang sungguhan. Semua pembayaran memakai simulator lokal atau sandbox resmi.

## 4. Aktor, role, dan hak akses

| Aktor | Deskripsi | Cara masuk |
|---|---|---|
| Platform admin | Tim operasional AntreRapi | Login khusus platform (Keycloak realm terpisah di M2) |
| Owner | Pemilik usaha, penanggung jawab akun dan billing tenant | Email + password, opsional login Google |
| Admin | Resepsionis/manajer yang mengelola operasional harian | Email + password (diundang owner) |
| Staff | Penyedia jasa (stylist, terapis, fotografer) | Email + password (diundang), opsional |
| Customer | Pelanggan akhir tenant | Tanpa password: tautan bertanda tangan (signed link) via WhatsApp/email |
| Pengunjung anonim | Membuka halaman booking publik | Widget dengan API key publik tenant |
| Sistem eksternal | Payment gateway, WhatsApp, scheduler | Webhook bertanda tangan / job internal |

Hak akses ringkas (✔ = boleh, ◐ = terbatas, – = tidak boleh):

| Aksi | Platform admin | Owner | Admin | Staff | Customer |
|---|---|---|---|---|---|
| Kelola plan, billing, metode pembayaran tenant | ◐ lihat saja | ✔ | – | – | – |
| Undang/nonaktifkan user tenant | – | ✔ | ◐ hanya staff | – | – |
| Kelola layanan, harga, kebijakan DP/cancel | – | ✔ | ✔ | – | – |
| Kelola jadwal kerja dan cuti staf | – | ✔ | ✔ | ◐ cuti diri sendiri (perlu persetujuan) | – |
| Lihat semua booking tenant | ◐ hanya saat tiket support, dicatat audit | ✔ | ✔ | ◐ booking miliknya | ◐ booking miliknya |
| Buat/reschedule/cancel booking | – | ✔ | ✔ | ◐ booking miliknya | ◐ miliknya, sesuai kebijakan |
| Tandai check-in / no-show | – | ✔ | ✔ | ◐ booking miliknya | – |
| Ekspor data pelanggan | – | ✔ | – | – | ◐ data dirinya |
| Hapus data pelanggan (UU PDP) | – | ✔ | – | – | ◐ ajukan permintaan |
| Kelola API key widget, FAQ, chatbot | – | ✔ | ✔ | – | – |
| Lihat audit trail tenant | ✔ | ✔ | – | – | – |
| Suspend tenant / impersonate | ✔ dengan alasan tertulis, dicatat audit | – | – | – | – |

## 5. Bounded context dan modul

Setiap bounded context menjadi satu Nest module (M1–M2), lalu menjadi modul dengan public API yang ditegakkan oleh dependency-cruiser (M3). Dua di antaranya diekstrak menjadi service terpisah di M3.

| Bounded context | Tanggung jawab | Nest module / service |
|---|---|---|
| Tenancy | Tenant, subdomain, profil, zona waktu, kebijakan tenant, tenant context | `TenancyModule` |
| Identity & Access | User, membership dan role per tenant, token, API key | `IdentityModule` |
| Catalog | Layanan, staf, relasi staf–layanan | `CatalogModule` |
| Scheduling | Jam kerja, cuti, hari libur, perhitungan slot | `SchedulingModule` |
| Booking | Siklus hidup booking, kebijakan reschedule/cancel | `BookingModule` |
| Customer & Privacy | Data pelanggan per tenant, consent, ekspor/hapus data | `CustomerModule` |
| Booking Payment | DP dan refund via akun gateway tenant | `BookingPaymentModule` |
| Subscription & Billing | Plan, langganan, invoice, dunning, entitlement dan kuota | `BillingModule` → `billing-service` (M3) |
| Notification | Pengingat dan pesan WhatsApp/email, template, kuota pesan | `NotificationModule` → `notification-service` (M3) |
| Activity & Analytics | Activity log, read model analitik (MongoDB) | `AnalyticsModule` |
| Assistant | Chatbot WhatsApp dan FAQ RAG | `AssistantModule` (M5) |

```mermaid
flowchart LR
    TEN["Tenancy"]
    IAM["Identity & Access"]
    CAT["Catalog"]
    SCH["Scheduling"]
    BKG["Booking"]
    CUS["Customer & Privacy"]
    BPY["Booking Payment"]
    BIL["Subscription & Billing"]
    NOT["Notification"]
    ANA["Activity & Analytics"]
    AST["Assistant"]
    GW[("Payment gateway")]

    TEN -->|tenant context, shared kernel| IAM
    CAT -->|customer-supplier| SCH
    SCH -->|open host: availability API| BKG
    BIL -->|open host: entitlement API| BKG
    BKG -->|customer-supplier| CUS
    BKG -->|domain event| BPY
    BPY -->|anti-corruption layer| GW
    BIL -->|anti-corruption layer| GW
    BKG -->|published language: event| NOT
    BKG -->|published language: event| ANA
    AST -->|conformist: pakai API publik| BKG
```

Hubungan penting yang harus Anda pahami:

- **Scheduling** hanya menjawab "slot mana yang tersedia". Ia tidak tahu soal harga atau pembayaran.
- **Booking** adalah pemilik invariant "tidak ada dua booking aktif yang tumpang tindih untuk staf yang sama". Invariant ini ditegakkan oleh database (BR-10), bukan hanya oleh kode.
- **Billing** adalah sumber kebenaran entitlement. Modul lain bertanya "apakah tenant ini boleh membuat booking ke-501 bulan ini?" lewat API publik, bukan membaca tabel billing langsung.
- **Notification** dan **Analytics** hanya mendengarkan event, sehingga paling mudah diekstrak.

## 6. Glosarium domain

Nama di kode mengikuti PANDUAN 5.2: identifier bahasa Inggris, camelCase untuk field TypeScript, PascalCase untuk type.

| Istilah bisnis | Nama di kode | Definisi |
|---|---|---|
| Tenant / usaha | `Tenant` | Satu usaha pelanggan AntreRapi beserta seluruh datanya |
| Subdomain | `Tenant.slug` | Bagian unik URL tenant, mis. `salon-melati` |
| Pemilik | `Role.OWNER` | User dengan hak penuh atas tenant dan billing |
| Keanggotaan | `Membership` | Relasi user ke tenant beserta role-nya; satu user bisa menjadi anggota beberapa tenant |
| Pelanggan | `Customer` | Pelanggan akhir sebuah tenant; tidak dibagi antar-tenant |
| Layanan | `Service` | Jasa yang dijual, mis. "Potong + Cuci" |
| Durasi | `Service.durationMinutes` | Lama layanan yang dilihat pelanggan |
| Waktu jeda (buffer time) | `Service.bufferMinutes` | Waktu bersih-bersih/persiapan setelah layanan; memblokir jadwal staf tetapi tidak ditampilkan ke pelanggan |
| Staf | `Staff` | Penyedia jasa; boleh tanpa akun login |
| Jam kerja | `WorkingHours` | Jadwal mingguan staf dalam waktu lokal tenant |
| Cuti / izin staf | `TimeOff` | Rentang waktu staf tidak tersedia |
| Hari libur nasional | `PublicHoliday` | Tanggal merah resmi nasional |
| Cuti bersama | `CollectiveLeave` | Hari cuti bersama yang ditetapkan pemerintah; bukan hari libur nasional |
| Penutupan khusus | `TenantClosure` | Hari tutup yang ditetapkan tenant |
| Slot | `Slot` (value object, tidak disimpan) | Kandidat waktu mulai yang bisa dipesan |
| Rentang blokir | `Booking.blockedRange` | `[startsAt, blockedUntil)` dalam `tstzrange`; `blockedUntil` = `startsAt + durasi + jeda`, dihitung aplikasi |
| Booking / reservasi | `Booking` | Janji layanan pelanggan dengan staf pada waktu tertentu |
| Kode booking | `Booking.code` | Kode pendek untuk pelanggan, mis. `MLT-7K2Q9` |
| Jadwal ulang | `reschedule` | Memindahkan booking ke waktu/staf lain |
| Tidak datang | `BookingStatus.NO_SHOW` | Pelanggan tidak hadir tanpa membatalkan |
| Uang muka (DP) | `DepositPayment` | Pembayaran sebagian di muka untuk mengunci slot |
| Pengembalian dana | `Refund` | Pengembalian sebagian/seluruh DP |
| Plan | `Plan` | Paket langganan: `FREE`, `PRO`, `BUSINESS` |
| Langganan | `Subscription` | Plan yang sedang aktif untuk tenant beserta periodenya |
| Tagihan | `Invoice` | Tagihan langganan untuk satu periode |
| Penagihan ulang | `dunning` | Rangkaian pengingat dan percobaan penagihan setelah tagihan jatuh tempo |
| Masa tenggang | `gracePeriod` | Rentang hari setelah jatuh tempo saat fitur masih aktif penuh |
| Hak fitur | `Entitlement` | Fitur dan batas yang dimiliki tenant berdasarkan plan |
| Kuota | `UsageCounter` | Pemakaian terhitung per periode (booking, pesan WhatsApp, percakapan AI) |
| Kunci API widget | `ApiKey` | Kunci publik tenant untuk widget booking |
| Pengingat | `Reminder` | Pesan otomatis sebelum booking |
| Log aktivitas | `ActivityLog` | Jejak aktivitas bisnis untuk ditampilkan ke tenant (MongoDB) |
| Audit trail (jejak audit) | `AuditEntry` | Catatan perubahan sensitif yang tidak boleh diubah (PostgreSQL, append-only) |
| Permintaan hak subjek data | `DataSubjectRequest` | Permintaan akses/ekspor/hapus data dari pelanggan |
| Dokumen FAQ | `FaqDocument`, `FaqChunk` | Sumber jawaban chatbot per tenant beserta potongan dan embedding-nya |

## 7. Model domain awal

Model dibagi dua diagram agar mudah dibaca. Semua tabel bisnis memiliki `tenantId` (kolom yang dipakai RLS) kecuali data global `Plan`, `User`, `PublicHoliday`, dan `CollectiveLeave`. Agar diagram ringkas, `tenantId` hanya digambar pada entitas utama, tetapi tabel anak seperti `WorkingHours`, `TimeOff`, `Invoice`, `PaymentAttempt`, `ApiKey`, `DepositPayment`, dan `Refund` juga menyimpannya. Semua waktu bertipe `timestamptz` dan disimpan dalam UTC.

**Penamaan database:** model Prisma memakai PascalCase/camelCase, sedangkan tabel dan kolom di database memakai snake_case lewat `@@map("booking")` dan `@map("tenant_id")` di `schema.prisma`. SQL kustom di dokumen ini memakai nama snake_case tersebut.

**Uang** disimpan sebagai `bigint` dalam satuan **rupiah utuh** dengan nama field berakhiran `Idr` (mis. `priceIdr`). Di TypeScript, nilainya bertipe `bigint`, bukan `number`. Alasan memakai rupiah utuh (bukan sen) dijelaskan di BR-30.

### 7.1 Tenancy, akses, dan billing

```mermaid
erDiagram
    Tenant ||--o{ Membership : memiliki
    User ||--o{ Membership : tergabung
    Tenant ||--|| Subscription : berlangganan
    Plan ||--o{ Subscription : dipakai
    Subscription ||--o{ Invoice : menagih
    Invoice ||--o{ PaymentAttempt : dibayar
    Tenant ||--o{ ApiKey : menerbitkan
    Tenant ||--o{ UsageCounter : menghitung

    Tenant {
        uuid id PK
        string slug UK "subdomain"
        string name
        string timeZone "Asia/Jakarta, Asia/Makassar, Asia/Jayapura"
        string status "ACTIVE, SUSPENDED, CLOSED"
        jsonb policy "lead time, DP, cancel, reminder"
        bytea gatewayCredentialEnc "kunci gateway tenant, terenkripsi"
    }
    User {
        uuid id PK
        string email UK
        string passwordHash
    }
    Membership {
        uuid tenantId FK
        uuid userId FK
        string role "OWNER, ADMIN, STAFF"
    }
    Plan {
        string code PK "FREE, PRO, BUSINESS"
        bigint monthlyPriceIdr
        bigint yearlyPriceIdr
        jsonb limits
    }
    Subscription {
        uuid id PK
        uuid tenantId FK
        string planCode FK
        string status "TRIALING, ACTIVE, PAST_DUE, SUSPENDED, CANCELED"
        string interval "MONTH, YEAR"
        timestamptz currentPeriodStart
        timestamptz currentPeriodEnd
        int version
    }
    Invoice {
        uuid id PK
        string number UK "INV-202612-000123"
        bigint amountIdr
        string status "OPEN, PAID, VOID, UNCOLLECTIBLE"
        timestamptz dueAt
    }
    PaymentAttempt {
        uuid id PK
        string provider "MIDTRANS, XENDIT, SIMULATOR"
        string externalOrderId UK
        string status
    }
    ApiKey {
        uuid id PK
        string prefix UK
        string keyHash
        jsonb allowedOrigins "daftar origin yang diizinkan"
    }
    UsageCounter {
        uuid tenantId FK
        string metric "BOOKING, WA_MESSAGE, AI_CONVERSATION"
        string period "2026-12"
        int used
    }
```

### 7.2 Katalog, jadwal, dan booking

```mermaid
erDiagram
    Tenant ||--o{ Service : menjual
    Tenant ||--o{ Staff : mempekerjakan
    Staff }o--o{ Service : mampu
    Staff ||--o{ WorkingHours : bekerja
    Staff ||--o{ TimeOff : cuti
    Customer ||--o{ Booking : memesan
    Staff ||--o{ Booking : melayani
    Service ||--o{ Booking : dipesan
    Booking ||--o{ DepositPayment : DP
    DepositPayment ||--o{ Refund : dikembalikan

    Service {
        uuid id PK
        uuid tenantId FK
        string name
        int durationMinutes
        int bufferMinutes
        bigint priceIdr
        int depositPercent "0 sampai 100"
        boolean active
    }
    Staff {
        uuid id PK
        uuid tenantId FK
        uuid userId FK "opsional"
        string displayName
        boolean active
    }
    WorkingHours {
        uuid staffId FK
        int weekday "1 Senin sampai 7 Minggu"
        time startLocal
        time endLocal
    }
    TimeOff {
        uuid staffId FK
        timestamptz startsAt
        timestamptz endsAt
        string reason
    }
    Customer {
        uuid id PK
        uuid tenantId FK
        string name
        string phoneE164 "unik per tenant"
        string email
        timestamptz consentAt
        timestamptz anonymizedAt
    }
    Booking {
        uuid id PK
        uuid tenantId FK
        uuid staffId FK
        uuid serviceId FK
        uuid customerId FK
        string code UK
        timestamptz startsAt
        timestamptz endsAt
        int durationMinutes "snapshot"
        int bufferMinutes "snapshot"
        timestamptz blockedUntil "startsAt + durasi + jeda"
        tstzrange blockedRange "generated dari startsAt dan blockedUntil"
        string status
        bigint priceIdr "snapshot harga"
        int rescheduleCount
        int version
    }
    DepositPayment {
        uuid id PK
        bigint amountIdr
        string externalOrderId UK
        string status "PENDING, PAID, FAILED, EXPIRED, REFUNDED, PARTIALLY_REFUNDED"
    }
    Refund {
        uuid id PK
        bigint amountIdr
        string method "GATEWAY, MANUAL"
        string status
    }
```

Tabel pendukung yang tidak digambar: `PublicHoliday`, `CollectiveLeave`, `TenantClosure`, `AuditEntry`, `OutboxEvent`, `WebhookInbox`, `IdempotencyKey`, `DataSubjectRequest`, `FaqDocument`, `FaqChunk` (dengan kolom `embedding vector`).

> [!WARNING]
> **Jebakan:** Prisma tidak bisa mendeklarasikan exclusion constraint, kolom generated `tstzrange`, maupun policy RLS di `schema.prisma`. Ketiganya ditulis sebagai SQL di file migration (`prisma migrate dev --create-only`, lalu edit). Kolom `blockedRange` dideklarasikan sebagai `Unsupported("tstzrange")` agar Prisma tidak mencoba menghapusnya saat migration berikutnya.
>
> Ekspresi kolom generated di PostgreSQL wajib memakai fungsi IMMUTABLE. `timestamptz + interval` bersifat STABLE karena bergantung pada setting `TimeZone` sesi, sehingga `GENERATED ALWAYS AS (tstzrange(starts_at, starts_at + make_interval(...)))` ditolak dengan error *generation expression is not immutable*. Karena itu `blocked_until` dihitung di aplikasi, dan kolom generated cukup `tstzrange(starts_at, blocked_until, '[)')`.

## 8. Aturan bisnis kunci

Angka di bawah adalah **nilai default**. Kolom `Tenant.policy` boleh mengubahnya dalam batas yang disebutkan. Setiap aturan harus punya minimal satu test otomatis yang namanya menyebut ID aturan, mis. `it('BR-10: menolak booking yang tumpang tindih')`.

### 8.1 Waktu dan zona waktu

- **BR-01 · Penyimpanan waktu.** Semua timestamp disimpan dalam UTC. Jam kerja (`WorkingHours`) disimpan sebagai jam lokal tanpa tanggal dan dikonversi memakai zona waktu IANA tenant: `Asia/Jakarta` (WIB, UTC+7), `Asia/Makassar` (WITA, UTC+8), atau `Asia/Jayapura` (WIT, UTC+9). Respons API menyertakan offset, mis. `2026-12-10T09:00:00+08:00`.
- **BR-02 · Clock yang bisa diganti.** Semua kode yang membaca "sekarang" memakai provider `Clock` yang di-inject. `Date.now()` langsung dilarang di luar provider tersebut (ditegakkan lint rule di M2).
- **BR-03 · Batas hari.** "Hari ini", "bulan ini", dan "H-1" selalu dihitung di zona waktu tenant, bukan zona waktu server.

### 8.2 Ketersediaan slot

- **BR-04 · Granularitas slot.** Kandidat waktu mulai dibuat setiap **15 menit** (boleh 10, 15, 20, 30, atau 60) mulai dari jam mulai kerja staf, waktu lokal.
- **BR-05 · Slot valid.** Kandidat `s` valid untuk layanan dengan durasi `d` dan jeda `b` bila:
  1. `s + d ≤ akhir jam kerja` (jeda boleh melewati jam tutup, karena hanya memblokir staf);
  2. rentang `[s, s + d + b)` tidak tumpang tindih dengan booking aktif, `TimeOff`, atau istirahat staf;
  3. `s ≥ sekarang + leadTime`, default **60 menit** (rentang 0–1.440 menit);
  4. tanggal lokal `s ≤ hari ini + bookingWindow`, default **60 hari** (rentang 1–180 hari).
- **BR-06 · Hari libur.** Pada `PublicHoliday`, tenant default **tutup**, kecuali tenant mengaktifkan `openOnPublicHolidays`. `CollectiveLeave` (cuti bersama) default **buka**, karena cuti bersama bukan hari libur nasional. `TenantClosure` selalu tutup. Data hari libur diimpor dari CSV yang disusun dari SKB menteri terkait yang berlaku untuk tahun tersebut.
- **BR-07 · Pilihan "staf mana saja".** Bila pelanggan tidak memilih staf, sistem memilih staf yang mampu dan tersedia dengan jumlah booking aktif paling sedikit pada tanggal lokal tersebut. Bila seri, pilih `staffId` terkecil secara leksikografis agar hasilnya deterministik dan bisa dites.

### 8.3 Booking dan anti double-booking

- **BR-08 · Status booking.** Transisi yang sah digambarkan di diagram di bawah, termasuk pemulihan `EXPIRED` → `CONFIRMED` dari BR-19. Transisi lain ditolak dengan `409 Conflict`.
- **BR-09 · Snapshot harga.** `Booking.priceIdr`, durasi, dan jeda disalin dari `Service` saat booking dibuat. Perubahan harga layanan tidak mengubah booking yang sudah ada.
- **BR-10 · Anti double-booking.** Database menegakkan constraint berikut. Insert/update yang melanggar menghasilkan error PostgreSQL `23P01` (`exclusion_violation`) yang dipetakan menjadi `409 Conflict` dengan `type` `.../slot-not-available`.

  ```sql
  -- File: prisma/migrations/<timestamp>_booking_no_overlap/migration.sql
  CREATE EXTENSION IF NOT EXISTS btree_gist;

  ALTER TABLE booking
    ADD CONSTRAINT booking_no_overlap
    EXCLUDE USING gist (tenant_id WITH =, staff_id WITH =, blocked_range WITH &&)
    WHERE (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'));
  ```

  Rentang memakai batas `[)`, sehingga booking 09:00–10:00 dan 10:00–11:00 **tidak** bentrok.
- **BR-11 · Hold DP.** Booking untuk layanan dengan `depositPercent > 0` dibuat berstatus `PENDING_PAYMENT` dan menahan slot selama **15 menit** (rentang 5–60). Bila DP belum lunas saat batas habis, booking menjadi `EXPIRED` dan slot terbuka kembali.
- **BR-12 · Idempotency.** `POST /bookings` wajib menerima header `Idempotency-Key`. Kunci yang sama dengan payload sama dalam **24 jam** mengembalikan respons pertama. Kunci sama dengan payload berbeda menghasilkan `422`.
- **BR-13 · Reschedule.** Diizinkan maksimal **2 kali** per booking dan paling lambat **3 jam** sebelum `startsAt`. Reschedule dilakukan dalam satu transaksi (update rentang, constraint BR-10 berlaku). DP yang sudah dibayar terbawa ke waktu baru.
- **BR-14 · Cancel oleh pelanggan.** Refund DP berdasarkan selisih waktu cancel terhadap `startsAt`:

  | Waktu cancel | Refund DP |
  |---|---|
  | ≥ 24 jam sebelum | 100% |
  | 3 jam sampai < 24 jam sebelum | `partialRefundPercent` (default 50%, rentang 0–100), dibulatkan **ke bawah** ke kelipatan Rp100 |
  | < 3 jam sebelum, atau no-show | 0% |

  Contoh: DP Rp56.000, cancel 10 jam sebelum, persentase default 50% → Rp28.000. Tenant yang mengatur 33% → Rp18.480 → **Rp18.400**. Dengan `bigint`: `dp * pct / 100n / 100n * 100n` (pembagian `bigint` selalu membulatkan ke bawah untuk bilangan positif).
- **BR-15 · Cancel oleh tenant.** Selalu refund DP 100%, dan pelanggan diberi tahu via WhatsApp/email.
- **BR-16 · No-show.** Booking `CONFIRMED` yang tidak di-check-in sampai **30 menit** setelah `startsAt` boleh ditandai `NO_SHOW` oleh admin/staff. Sistem tidak menandai otomatis (keputusan bisnis ada di tenant), tetapi job harian menandai booking yang dibiarkan `CONFIRMED` lewat 24 jam sebagai `COMPLETED` agar statistik tidak menggantung.

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT: layanan dengan DP
    [*] --> CONFIRMED: layanan tanpa DP
    PENDING_PAYMENT --> CONFIRMED: DP lunas
    PENDING_PAYMENT --> EXPIRED: hold 15 menit habis
    PENDING_PAYMENT --> CANCELLED: dibatalkan
    CONFIRMED --> CHECKED_IN: pelanggan datang
    CONFIRMED --> CANCELLED: dibatalkan
    CONFIRMED --> NO_SHOW: tidak datang
    CHECKED_IN --> COMPLETED: layanan selesai
    CONFIRMED --> COMPLETED: auto-complete H+1
    EXPIRED --> CONFIRMED: DP terlambat, slot masih kosong (BR-19)
    CANCELLED --> [*]
    NO_SHOW --> [*]
    COMPLETED --> [*]
```

### 8.4 DP dan refund

- **BR-17 · Rumus DP.** `dp = ceil(priceIdr × depositPercent / 100 / 1.000) × 1.000`, lalu `dp = min(dp, priceIdr)`. Pembulatan **ke atas** ke kelipatan Rp1.000 agar nominal mudah dibayar. Contoh: harga Rp185.000, DP 30% → Rp55.500 → **Rp56.000**. Harga Rp40.000, DP 100% → Rp40.000. Dihitung dengan aritmetika `bigint`: `(price * pct + 99_999n) / 100_000n * 1_000n`.
- **BR-18 · DP masuk ke akun tenant.** DP dibuat memakai kredensial gateway milik tenant (disimpan terenkripsi). Tenant Free tidak bisa mengaktifkan DP.
- **BR-19 · Pembayaran terlambat.** Bila notifikasi DP lunas tiba setelah booking `EXPIRED`: bila slot masih kosong, booking dihidupkan kembali menjadi `CONFIRMED` (tetap tunduk pada constraint BR-10); bila slot sudah terisi atau pemulihan gagal dengan `23P01`, sistem membuat refund 100% otomatis dan memberi tahu pelanggan.
- **BR-20 · Metode refund.** Refund dicoba lewat API gateway. Bila metode pembayaran tidak mendukung refund via API, refund dicatat sebagai `MANUAL` dengan status `PENDING_MANUAL`, dan admin wajib mengunggah bukti transfer sebelum status menjadi `DONE`.

### 8.5 Plan, kuota, dan billing

- **BR-21 · Plan default.** Harga dalam rupiah, diperlakukan sebagai harga final (lihat 3.2). Harga tahunan = 10 × bulanan.

  | | Free | Pro | Business |
  |---|---|---|---|
  | Harga per bulan | Rp0 | Rp149.000 | Rp399.000 |
  | Harga per tahun | Rp0 | Rp1.490.000 | Rp3.990.000 |
  | Staf aktif | 1 | 5 | 20 |
  | Booking per bulan | 50 | 500 | 5.000 (fair use) |
  | Pengingat | Email saja | Email + WhatsApp | Email + WhatsApp |
  | Pesan WhatsApp per bulan | 0 | 300 | 2.000 |
  | DP booking | – | ✔ | ✔ |
  | GraphQL dashboard dan real-time | ✔ | ✔ | ✔ |
  | API key widget | 1 | 3 | 10 |
  | Rate limit widget per tenant | 30 req/menit | 120 req/menit | 600 req/menit |
  | Chatbot AI dan FAQ RAG | – | – | ✔ (500 percakapan/bulan) |
  | Retensi activity log | 30 hari | 180 hari | 365 hari |

- **BR-22 · Trial.** Tenant baru otomatis mendapat trial **Pro selama 14 hari** tanpa metode pembayaran. Setelah trial habis tanpa pembayaran, tenant turun ke Free (bukan suspend).
- **BR-23 · Kuota.** Kuota dihitung per bulan kalender di zona waktu tenant. Booking dihitung saat dibuat dan tidak dikembalikan saat dibatalkan, kecuali booking `EXPIRED` karena DP tidak dibayar. Peringatan dikirim ke owner pada pemakaian **80%** dan **100%**. Saat kuota booking habis, widget menolak booking baru dengan `402` dan `type` `.../quota-exceeded`; admin masih bisa membuat booking manual sampai **110%** (toleransi agar operasional di toko tidak macet).
- **BR-24 · Kuota WhatsApp habis.** Pengingat otomatis beralih ke email. Pesan yang gagal karena kuota tidak dihitung.
- **BR-25 · Siklus tagihan.** Invoice perpanjangan dibuat **3 hari** sebelum `currentPeriodEnd` dan jatuh tempo pada `currentPeriodEnd`. Periode baru selalu dimulai dari `currentPeriodEnd` lama (tanggal jangkar tetap), meskipun pembayaran terlambat.
- **BR-26 · Dunning dan grace period.** Bila invoice belum lunas saat jatuh tempo:

  | Hari setelah jatuh tempo | Status | Tindakan |
  |---|---|---|
  | H+0 | `PAST_DUE` | Fitur tetap penuh; email + WhatsApp ke owner |
  | H+1, H+3, H+6 | `PAST_DUE` | Pengingat ulang dengan tautan bayar baru |
  | H+7 (grace period habis) | `SUSPENDED` | Dashboard read-only, widget berhenti menerima booking baru; booking yang sudah ada dan pengingatnya **tetap berjalan** |
  | H+30 | `ACTIVE` di plan Free | Invoice ditandai `UNCOLLECTIBLE`; staf melebihi limit dinonaktifkan mulai dari yang terakhir dibuat |

  Pembayaran yang masuk pada status `PAST_DUE` atau `SUSPENDED` langsung mengembalikan status `ACTIVE`.
- **BR-27 · Upgrade dengan prorata.** Upgrade berlaku segera setelah selisih dibayar. Dengan `r` = sisa detik periode berjalan dan `p` = total detik periode:
  `selisih = round(hargaBaru × r / p) − round(hargaLama × r / p)`, pembulatan **half-up** ke rupiah utuh. Dengan `bigint`: `round(x × r / p) = (2 × x × r + p) / (2 × p)`.
  Contoh: Pro → Business, periode 30 hari, sisa 12 hari: `round(399.000 × 12/30) − round(149.000 × 12/30) = 159.600 − 59.600 = Rp100.000`. Bila selisih < Rp1.000, upgrade digratiskan.
- **BR-28 · Downgrade.** Berlaku di akhir periode berjalan. Tidak ada refund untuk sisa periode.
- **BR-29 · Order ID gateway.** Setiap percobaan pembayaran memakai `externalOrderId` baru yang unik, mis. `INV-202612-000123-A2` untuk percobaan kedua, karena gateway umumnya menolak order ID yang sudah pernah dipakai.
- **BR-30 · Satuan uang.** Kode mata uang ISO 4217 untuk rupiah (IDR) memiliki 2 digit desimal, tetapi payment gateway Indonesia menerima nominal rupiah utuh, dan harga di domain ini tidak pernah memakai sen. Karena itu satuan internal adalah rupiah utuh (`bigint`). Konversi ke format string gateway (mis. `"56000.00"`) hanya terjadi di adapter.

### 8.6 Pengingat

- **BR-31 · Jadwal pengingat.** Dua pengingat per booking `CONFIRMED`: (a) **H-1 pukul 18:00** waktu lokal tenant, dan (b) **2 jam** sebelum `startsAt`. Pengingat yang waktunya sudah lewat saat booking dibuat tidak dijadwalkan.
- **BR-32 · Jam tenang.** Tidak ada pesan otomatis antara **21:00–07:00** waktu lokal. Pengingat (b) yang jatuh di jam tenang dipindah ke 07:00 bila masih ≥ 30 menit sebelum `startsAt`; bila tidak, dilewati.
- **BR-33 · Pengingat dan perubahan booking.** Job BullMQ memakai `jobId` deterministik `reminder:{bookingId}:{jenis}:{bookingVersion}`. Saat reschedule atau cancel, job lama dihapus. Sebagai pengaman, worker memeriksa ulang status dan `version` booking sebelum mengirim, dan membatalkan pengiriman bila tidak cocok.

### 8.7 Keamanan, privasi, dan UU PDP

> [!NOTE]
> Angka regulasi di bagian ini adalah **angka edukasi** berdasarkan UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi. Cek teks dan peraturan pelaksana terbaru sebelum dipakai di produk sungguhan. Materi ini bukan nasihat hukum.

- **BR-34 · Peran.** Tenant adalah **pengendali data pribadi** atas data pelanggannya. AntreRapi adalah **prosesor data pribadi** yang memproses sesuai instruksi tenant (UU PDP Pasal 1 angka 4–5 dan Pasal 51). Konsekuensinya: platform admin tidak membuka data pelanggan tanpa tiket support yang disetujui owner, dan setiap akses dicatat di `AuditEntry`.
- **BR-35 · Isolasi tenant.** Tidak ada query bisnis yang boleh berjalan tanpa tenant context. Mulai M2, RLS PostgreSQL menolak baris tenant lain meskipun kode aplikasi lupa memfilter.
- **BR-36 · Hak akses dan ekspor.** Pelanggan dapat meminta salinan datanya. Target layanan **3 × 24 jam**, selaras dengan batas waktu pemberian akses di UU PDP Pasal 32 ayat (2). Hasil ekspor berupa JSON di object storage dengan signed URL yang berlaku 24 jam.
- **BR-37 · Hak hapus.** UU PDP (Pasal 8, 43, 44) memberi hak penghapusan tanpa menetapkan tenggat tetap. AntreRapi menetapkan target internal **3 × 24 jam**. Penghapusan dilakukan dengan **anonimisasi**: nama, nomor telepon, email, dan catatan bebas dihapus; booking dan nominal pembayaran tetap disimpan tanpa identitas karena catatan keuangan tenant wajib disimpan bertahun-tahun (mis. 10 tahun menurut ketentuan pembukuan di UU KUP; cek ketentuan terbaru). Pelanggan diberi tahu setelah penghapusan selesai (Pasal 45).
- **BR-38 · Notifikasi insiden.** Runbook M4 mewajibkan pemberitahuan tertulis kepada tenant terdampak sesegera mungkin, agar tenant sebagai pengendali dapat memenuhi kewajiban pemberitahuan **3 × 24 jam** kepada subjek data dan lembaga (Pasal 46 ayat 1).
- **BR-39 · Retensi.** Data pelanggan yang tidak memiliki booking selama **24 bulan** ditandai untuk ditinjau owner (bukan dihapus otomatis). Activity log dihapus sesuai retensi plan (BR-21). `AuditEntry` disimpan minimal **1 tahun**.
- **BR-40 · Secret tenant.** Kredensial gateway tenant dienkripsi dengan envelope encryption (data key per tenant, master key dari Secret Manager di M4 atau variabel environment di lokal). Kredensial tidak pernah dikembalikan oleh API, hanya 4 karakter terakhir.

### 8.8 Sumber regulasi

- [UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (JDIH BPK)](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)
- [UU No. 28 Tahun 2007, perubahan ketiga UU KUP, termasuk Pasal 28 tentang pembukuan (JDIH BPK)](https://peraturan.bpk.go.id/Details/39916/uu-no-28-tahun-2007)

## 9. Fitur per milestone

Setiap milestone diakhiri dengan tag Git (`capstone-m1`, dst.) dan seluruh test harus lulus. Acceptance criteria ditulis agar bisa langsung diubah menjadi test e2e (Supertest) atau test integrasi (Testcontainers).

> [!NOTE]
> Milestone **M1**, **M2**, **M3**, dan **M4** sudah terimplementasi dan terverifikasi di [`kode/`](kode/README.md) (NestJS 12 / TypeScript 7). Milestone M5 masih berstatus draft bertahap.

### 9.1 M1 · Domain inti, persistence, dan transaksi (setelah modul 17–25, ±15 jam)

Arsitektur: satu aplikasi NestJS (layered per feature module), PostgreSQL di Docker Compose, Prisma 7. Multi-tenancy masih di level aplikasi: kolom `tenantId` + tenant context dari header `X-Tenant` atau subdomain.

**User story**

1. Sebagai calon owner, saya mendaftarkan usaha dengan nama, slug, dan zona waktu agar mendapat halaman booking.
2. Sebagai admin, saya mengelola layanan, staf, jam kerja, dan cuti staf.
3. Sebagai pengunjung, saya melihat slot tersedia untuk layanan dan tanggal tertentu.
4. Sebagai pengunjung, saya membuat booking tanpa takut bentrok dengan orang lain.
5. Sebagai admin, saya melihat daftar booking dengan filter tanggal, staf, dan status, ber-pagination.
6. Sebagai admin, saya reschedule atau cancel booking sesuai kebijakan.

**Acceptance criteria**

- [ ] `POST /v1/tenants` dengan slug yang sudah dipakai → `409`. Slug hanya `[a-z0-9-]`, 3–40 karakter, dan tidak termasuk daftar terlarang (`www`, `api`, `admin`, `app`).
- [ ] Konfigurasi divalidasi saat startup dengan Zod; `DATABASE_URL` kosong membuat aplikasi gagal start dengan pesan jelas (modul 19).
- [ ] Semua error mengikuti RFC 9457 (`type`, `title`, `status`, `detail`, `instance`) dan validasi gagal → `400` dengan daftar field (modul 21).
- [ ] OpenAPI tersedia di `/docs` dan mencakup semua endpoint (modul 21).
- [ ] Setiap request memiliki correlation ID (`X-Request-Id`) yang muncul di log Pino (modul 22).
- [ ] Given clock di `2026-12-08T10:00:00+08:00`, tenant `Asia/Makassar`, staf bekerja 09:00–17:00, layanan 45 menit + jeda 15 menit, When `GET /v1/availability?serviceId=..&date=2026-12-10`, Then slot pertama `2026-12-10T09:00:00+08:00` dan slot terakhir `16:15+08:00` (BR-04, BR-05).
- [ ] Given 1 Januari tercatat sebagai `PublicHoliday` dan tenant tidak buka saat libur, When meminta slot 1 Januari, Then hasilnya kosong (BR-06).
- [ ] Given 50 request paralel membuat booking pada slot dan staf yang sama, Then tepat 1 respons `201` dan 49 respons `409` (BR-10, test di modul 25).
- [ ] Mengirim ulang `POST /v1/bookings` dengan `Idempotency-Key` sama → respons identik dan hanya satu baris booking (BR-12).
- [ ] Daftar booking memakai cursor pagination dan tidak memicu N+1 (dibuktikan dengan log query Prisma: jumlah query konstan untuk 10 vs 100 booking) (modul 24).
- [ ] Reschedule ketiga atau reschedule < 3 jam sebelum mulai → `409` (BR-13).
- [ ] Unit test untuk BR-05, BR-07, BR-14, BR-17 memakai clock palsu.

**Modul terkait:** 17, 18, 19, 20, 21, 22, 23, 24, 25.

### 9.2 M2 · Production-ready (setelah modul 26–34, ±20 jam)

**User story**

1. Sebagai owner, saya login, mengundang admin/staff, dan setiap orang hanya melihat yang menjadi haknya.
2. Sebagai owner, saya yakin data tenant saya tidak pernah terlihat oleh tenant lain, bahkan bila ada bug di kode.
3. Sebagai owner, saya memasang widget di website dengan API key yang tidak bisa disalahgunakan dari domain lain.
4. Sebagai owner, saya berlangganan Pro dan membayar invoice lewat payment gateway (simulator lokal yang meniru kontrak Midtrans).
5. Sebagai pelanggan, saya membayar DP dan menerima pengingat via email dan WhatsApp (simulator).
6. Sebagai pelanggan, saya meminta ekspor atau penghapusan data saya.

**Acceptance criteria**

- [ ] Password di-hash dengan Argon2id; access token berlaku 15 menit, refresh token 14 hari dengan rotation, dan pemakaian ulang refresh token lama mencabut seluruh keluarga token (modul 26).
- [ ] Token memuat `tenantId` aktif; user yang menjadi anggota beberapa tenant harus memilih tenant dan mendapat token baru (modul 26–27).
- [ ] Staff yang mengubah booking milik staf lain → `403`; aturan ditulis dengan CASL dan dites per role sesuai tabel bagian 4 (modul 27).
- [ ] RLS aktif di semua tabel bertenant. Test: koneksi dengan `app.tenant_id` tenant A menjalankan `SELECT * FROM booking` tanpa `WHERE` → hanya baris tenant A. Role database aplikasi bukan owner tabel dan tidak punya `BYPASSRLS` (modul 28–29).
- [ ] Widget: API key publik hanya diterima dari `allowedOrigins`; melebihi limit BR-21 → `429` dengan header `Retry-After`; counter rate limit disimpan di Redis (modul 28).
- [ ] Perubahan layanan, harga, role, dan kebijakan tercatat di `AuditEntry` (siapa, kapan, sebelum, sesudah) dan tabel itu tidak bisa di-`UPDATE`/`DELETE` oleh role aplikasi (modul 28).
- [ ] Test e2e berjalan dengan Testcontainers (PostgreSQL, Redis); ada test isolasi yang mencoba mengakses ID milik tenant lain di setiap endpoint dan mengharapkan `404` (modul 29).
- [ ] `GET /v1/availability` di-cache di Redis dengan key berawalan `t:{tenantId}:`; membuat atau membatalkan booking menginvalidasi cache tanggal terkait; tidak ada key cache tanpa tenant (modul 30).
- [ ] Hold DP kedaluwarsa via delayed job BullMQ dan dunning (BR-26) berjalan via job terjadwal; keduanya lulus test dengan clock palsu (modul 31).
- [ ] Event `booking.confirmed`, `booking.rescheduled`, `booking.cancelled` ditulis ke tabel outbox dalam transaksi yang sama dengan perubahan booking, lalu di-relay ke queue; consumer idempotent berdasarkan `eventId` (modul 32).
- [ ] Activity log ditulis ke MongoDB oleh consumer, bukan oleh request handler (modul 32).
- [ ] Webhook simulator gateway: signature salah → `401` dan tidak ada perubahan data; webhook yang sama dikirim 3 kali → hanya satu perubahan status; respons webhook < 2 detik karena pemrosesan dilanjutkan di queue (modul 33).
- [ ] Panggilan keluar ke gateway memakai timeout 5 detik, retry dengan backoff eksponensial untuk error 5xx/timeout (maksimal 3 kali), dan circuit breaker (cockatiel) (modul 33).
- [ ] Pengingat BR-31–BR-33 terkirim ke Mailpit dan ke simulator WhatsApp; reschedule menghapus job lama (modul 31, 34).
- [ ] Ekspor data pelanggan menghasilkan file di object storage S3-compatible lokal (SeaweedFS dari `infra/`) dengan signed URL 24 jam; penghapusan menganonimkan data sesuai BR-37 (modul 28, 34).

> [!NOTE]
> **Status Milestone M1, M2 & M3 (NestJS 12):** Implementasi referensi **Milestone M1**, **M2**, dan **M3** kini tersedia di folder [`kode/`](kode/README.md) (`kode/test/saas-booking-m1.spec.ts`, `saas-booking-m2.spec.ts`, dan `saas-booking-m3.spec.ts`) serta terverifikasi otomatis oleh CI (`vitest run`).

**Modul terkait:** 26, 27, 28, 29, 30, 31, 32, 33, 34.

### 9.3 M3 · Arsitektur (setelah modul 35–41, ±20 jam)

**User story**

1. Sebagai developer, saya bisa mengubah modul Billing tanpa takut memecahkan Booking, karena batas modul ditegakkan otomatis.
2. Sebagai admin, dashboard saya memperbarui daftar booking secara real-time saat ada booking baru dari widget.
3. Sebagai admin, saya mengambil data dashboard (booking hari ini, utilisasi staf, pendapatan) dalam satu query GraphQL.
4. Sebagai operator platform, pengiriman notifikasi dan billing bisa di-deploy dan di-scale terpisah dari API.

**Acceptance criteria**

- [ ] Struktur kode mengikuti satu gaya arsitektur yang didokumentasikan di ADR (mis. hexagonal untuk Booking dan Billing, vertical slice untuk modul CRUD sederhana) (modul 35).
- [ ] Aggregate `Booking` dan `Subscription` menjaga invariant-nya sendiri (method `reschedule()`, `cancel(policy, clock)`, `markPastDue()`); tidak ada perubahan status langsung dari service lain. Value object: `Money`, `TimeRange`, `TenantId` (modul 36).
- [ ] dependency-cruiser gagal di CI bila modul mengimpor file internal modul lain selain `index.ts` publiknya (modul 37).
- [ ] Query dashboard memakai read model analitik di MongoDB yang diperbarui dari event (CQRS ringan); dokumen menjelaskan kenapa event sourcing **tidak** dipakai untuk Booking (modul 38).
- [ ] `notification-service` dan `billing-service` berjalan sebagai aplikasi Nest microservices terpisah dengan transport NATS. API tetap berfungsi (dengan pengiriman tertunda) saat `notification-service` mati, dan pesan terkirim setelah service hidup kembali berkat outbox + retry (modul 39).
- [ ] Alur upgrade plan memakai saga sederhana: `billing-service` mengonfirmasi pembayaran → API memperbarui entitlement → bila gagal, kompensasi tercatat dan owner diberi tahu (modul 39).
- [ ] GraphQL code-first di `/graphql` untuk dashboard, memakai DataLoader; query daftar 50 booking beserta staf, layanan, dan pelanggan menjalankan ≤ 4 query SQL (modul 40).
- [ ] Socket.IO gateway dengan room `tenant:{tenantId}`; koneksi wajib membawa access token; dua instance API di belakang Redis adapter tetap mengirim event ke semua admin tenant tersebut, dan tidak pernah ke tenant lain (modul 40).
- [ ] Load test k6 untuk `GET /v1/availability` dan `POST /v1/bookings` memenuhi target bagian 10; hasil profiling (Clinic.js atau `--cpu-prof`) dan satu perbaikan terukur didokumentasikan (modul 41).

**Modul terkait:** 35, 36, 37, 38, 39, 40, 41.

### 9.4 M4 · DevOps dan operasi (setelah modul 42–46, ±15 jam)

**User story**

1. Sebagai developer, saya menjalankan seluruh sistem di laptop dengan satu perintah Docker Compose.
2. Sebagai tim, setiap pull request otomatis di-build, dites, dan dipindai keamanannya.
3. Sebagai operator, saya bisa melacak satu booking dari request widget sampai pesan WhatsApp terkirim.
4. Sebagai operator, aplikasi berjalan di GCP Cloud Run + Cloud SQL dengan biaya minimum dan deployment tanpa downtime.

**Acceptance criteria**

- [ ] Dockerfile multi-stage per app (api, worker, notification-service, billing-service) memakai pnpm, berjalan sebagai user non-root, dan ukuran image API < 250 MB (modul 42).
- [ ] `docker compose up` menjalankan semua app + PostgreSQL, Redis, MongoDB, NATS, Mailpit, SeaweedFS (S3 API, lihat [infra/README.md](../../infra/README.md)), dan simulator dengan health check (modul 42).
- [ ] GitHub Actions: lint, typecheck, unit test, test integrasi (Testcontainers), coverage ≥ 70% untuk modul Booking dan Billing, CodeQL, `pnpm audit`, SBOM, build dan push image ke GHCR dengan signature cosign (modul 43).
- [ ] OpenTelemetry: trace dari HTTP → Prisma → BullMQ → NATS → `notification-service` tersambung dalam satu trace ID; log Pino memuat `trace_id`; metrik RED per endpoint di Prometheus/Grafana; `/health/live` dan `/health/ready` via `@nestjs/terminus` (modul 44).
- [ ] SLO tertulis (lihat bagian 10) dengan dashboard dan satu alert burn rate (modul 44).
- [ ] Helm chart yang memisahkan Deployment API dan worker BullMQ, dengan probe, resource request/limit, dan HPA; diuji di cluster Kubernetes lokal (kind atau Kubernetes bawaan Docker Desktop) (modul 45).
- [ ] Terraform membuat Cloud Run service (API) dan Cloud Run worker pool (worker, `notification-service`, `billing-service`; alternatifnya dicatat di ADR, lihat jebakan di 11.3), Cloud SQL PostgreSQL, Memorystore Redis, Secret Manager, dan Artifact Registry. Secret tidak pernah ada di repository atau state yang di-commit (modul 46).
- [ ] Migration database memakai pola expand/contract dan dijalankan sebagai job terpisah sebelum revisi baru menerima trafik; rollback revisi Cloud Run didemokan (modul 46).
- [ ] Runbook: restore Cloud SQL dari backup, rotasi secret, dan prosedur insiden kebocoran data (BR-38) (modul 46).

**Modul terkait:** 42, 43, 44, 45, 46.

> [!IMPORTANT]
> **Di production:** Cloud Run mendukung WebSocket, tetapi koneksi tetap terikat pada batas request timeout dan instance bisa berganti. Aktifkan session affinity, pastikan client Socket.IO melakukan reconnect, dan jangan menyimpan state koneksi di memori instance (pakai Redis adapter).

### 9.5 M5 · Integrasi, AI, dan hardening (setelah modul 47–53, ±20 jam)

**User story**

1. Sebagai owner, saya membayar langganan lewat Midtrans atau Xendit sandbox, dan pelanggan saya membayar DP lewat akun sandbox milik saya.
2. Sebagai pelanggan, saya menerima pengingat WhatsApp (dari nomor bersama platform, atau nomor uji milik tenant Business) dan bisa membalas ke chatbot tenant Business.
3. Sebagai tenant lama, widget versi lama saya (API Express/JavaScript peninggalan prototipe) tetap berjalan selama migrasi.
4. Sebagai pelanggan, saya bisa bertanya dan memesan lewat chatbot WhatsApp tenant.
5. Sebagai owner Business, saya mengunggah FAQ dan chatbot menjawab berdasarkan FAQ tersebut.

**Acceptance criteria**

- [ ] Adapter `PaymentGateway` memiliki tiga implementasi (simulator, Midtrans, Xendit) yang lulus contract test yang sama; pilihan per tenant lewat konfigurasi (modul 47).
- [ ] Verifikasi notifikasi Midtrans memakai `signature_key` (SHA-512) dan Xendit memakai header `x-callback-token`, keduanya dibandingkan dengan constant-time compare; status akhir selalu dikonfirmasi ulang lewat API status sebelum mengubah data (modul 47).
- [ ] Pengingat WhatsApp memakai template message yang disetujui (kategori utility) karena dikirim di luar customer service window 24 jam; webhook WhatsApp diverifikasi lewat `X-Hub-Signature-256`; status `delivered`/`read` tercatat (modul 47).
- [ ] Endpoint legacy `/api/legacy/*` dari prototipe Express dibungkus anti-corruption layer; trafik dialihkan bertahap (strangler fig) dengan feature flag per tenant; contract test memastikan respons lama tidak berubah (modul 48).
- [ ] Chatbot: tool `checkAvailability`, `createBooking`, `getMyBookings`, `cancelBooking`; tenant ditentukan dari nomor WhatsApp tujuan, **tidak pernah** dari output model; `createBooking` hanya dieksekusi setelah pelanggan membalas konfirmasi eksplisit ("YA") (modul 49).
- [ ] Guardrail: maksimal 6 tool call per giliran, kuota percakapan per plan, penolakan topik di luar layanan tenant, eskalasi ke admin saat pelanggan mengetik "admin" atau model tidak yakin; teks FAQ diperlakukan sebagai data, bukan instruksi (uji dengan dokumen FAQ yang berisi prompt injection) (modul 49).
- [ ] FAQ RAG: dokumen dipotong ±500–800 token dengan overlap ±80 token, embedding disimpan di pgvector dalam tabel ber-RLS, top-k 4, dan jawaban menyebut sumber; bila tidak ada potongan di atas ambang kemiripan, bot menjawab tidak tahu dan menawarkan admin. Ada set evaluasi minimal 20 pertanyaan per tenant seed (modul 49).
- [ ] Tenant context memakai `nestjs-cls` (AsyncLocalStorage) dan Prisma client extension yang menjalankan `set_config('app.tenant_id', ..., true)` di dalam transaksi; spike schema-per-tenant dibandingkan dalam ADR (biaya migration, connection pool, noisy neighbor) (modul 50).
- [ ] Ekspor booking CSV untuk 100.000 baris memakai stream dengan backpressure, memori proses tetap < 256 MB; satu memory leak yang sengaja ditanam ditemukan lewat heap snapshot (modul 51).
- [ ] Repository memakai pnpm workspace dengan shared library (`contracts`, `domain-kit`, `testing`) dan build/deploy per app hanya untuk app yang berubah (modul 52).
- [ ] Penerima webhook gateway di-deploy sebagai Cloud Run functions (opsional), dengan pengukuran cold start (modul 53).
- [ ] Hardening akhir: checklist OWASP API Top 10 diisi, semua BR memiliki test, dan dokumen DPIA ringkas untuk fitur chatbot.

**Modul terkait:** 47, 48, 49, 50, 51, 52, 53.

### 9.6 Peta checkpoint per modul

Tabel ini menjadi rujukan bagian **Checkpoint capstone** di setiap modul.

| Modul | Yang ditambahkan ke capstone |
|---|---|
| 17 | Project `saas-booking` dengan Nest CLI (ESM), module `Tenancy`, `Catalog`, `Booking` kosong |
| 18 | Provider `Clock`, `IdGenerator`, custom provider untuk konfigurasi |
| 19 | Validasi env dengan Zod, config namespace `db`, `app`, `booking` |
| 20 | Endpoint CRUD tenant, layanan, staf; cursor pagination booking; versioning URI `/v1` |
| 21 | Skema Zod untuk semua DTO, exception filter RFC 9457, OpenAPI |
| 22 | Middleware tenant resolution, correlation ID, Pino |
| 23 | `schema.prisma` awal, migration, seed (bagian 14) |
| 24 | Query availability yang efisien, index, `EXPLAIN ANALYZE` |
| 25 | Exclusion constraint, idempotency key, test 50 request paralel |
| 26 | Login, refresh token rotation, pemilihan tenant |
| 27 | RBAC + CASL sesuai tabel bagian 4 |
| 28 | RLS, rate limit per tenant, API key widget, audit trail, ekspor/hapus data |
| 29 | Testcontainers, test isolasi tenant, contract test simulator gateway |
| 30 | Cache availability per tenant + invalidasi |
| 31 | BullMQ: hold DP, pengingat, dunning |
| 32 | Outbox, consumer idempotent, activity log ke MongoDB |
| 33 | Simulator gateway, webhook bertanda tangan, cockatiel |
| 34 | Email (Mailpit), simulator WhatsApp, ekspor ke SeaweedFS |
| 35 | ADR gaya arsitektur, restrukturisasi folder |
| 36 | Aggregate `Booking`, `Subscription`, value object |
| 37 | Public API modul + dependency-cruiser |
| 38 | Read model analitik |
| 39 | `notification-service`, `billing-service`, NATS, saga upgrade |
| 40 | GraphQL dashboard, Socket.IO + Redis adapter |
| 41 | Load test k6, profiling, satu optimasi |
| 42 | Dockerfile, Compose lengkap |
| 43 | GitHub Actions + supply chain |
| 44 | OpenTelemetry, dashboard, SLO |
| 45 | Helm chart, cluster lokal |
| 46 | Terraform GCP, Cloud Run, Cloud SQL, runbook |
| 47 | Midtrans/Xendit sandbox, WhatsApp Cloud API |
| 48 | Strangler fig untuk API legacy |
| 49 | Chatbot + FAQ RAG |
| 50 | `nestjs-cls`, Prisma extension RLS, ADR schema-per-tenant |
| 51 | Ekspor CSV streaming, investigasi memory leak |
| 52 | pnpm workspace dan shared library |
| 53 | Webhook receiver serverless (opsional) |

## 10. Kebutuhan non-fungsional

Target performa diukur di laptop developer (mis. 8 core, 16 GB RAM) dengan Docker Compose, data seed bagian 14 ditambah generator data 50 tenant × 2.000 booking.

| Kategori | Target | Cara mengukur |
|---|---|---|
| Performa baca | `GET /v1/availability` p95 ≤ 150 ms (cache miss ≤ 300 ms) pada 50 request/detik selama 2 menit | k6 (M3) |
| Performa tulis | `POST /v1/bookings` p95 ≤ 300 ms pada 20 request/detik; error rate selain `409` < 0,5% | k6 (M3) |
| Konsistensi | 0 double-booking pada 1.000 percobaan paralel ke slot yang sama | Test concurrency (M1, diulang di CI) |
| Real-time | Event booking baru sampai ke dashboard ≤ 1 detik p95 | Test e2e Socket.IO (M3) |
| Job | Pengingat terkirim ≤ 60 detik dari jadwal (p99); retry maksimal 5 kali dengan backoff eksponensial, lalu masuk dead-letter | Metrik BullMQ (M2/M4) |
| Webhook | Respons ≤ 2 detik; pemrosesan selesai ≤ 30 detik p95 | Metrik (M2/M4) |
| Keamanan | Semua endpoint selain widget publik, webhook, dan health wajib autentikasi; header keamanan via helmet; CORS eksplisit; tidak ada secret di repo (dicek secret scanning) | Test + CI (M2/M4) |
| Isolasi tenant | 100% endpoint tercakup test isolasi; RLS aktif di semua tabel bertenant | Test (M2) |
| Audit | Perubahan sensitif dan akses platform admin tercatat dengan actor, tenant, waktu, nilai sebelum/sesudah | Test (M2) |
| Observability | 100% request punya trace ID di log; metrik tidak memakai `tenantId` sebagai label (cardinality); tenant dicatat sebagai atribut trace/log | Review + dashboard (M4) |
| Ketersediaan | SLO API 99,5% per bulan (request non-5xx) di Cloud Run; min instance 0 untuk lingkungan staging, 1 untuk API di production demo | Dashboard SLO (M4) |
| Backup | Cloud SQL backup harian + point-in-time recovery; target RPO ≤ 15 menit, RTO ≤ 4 jam (dilatih sekali) | Runbook (M4) |
| Startup | Container API siap menerima trafik ≤ 5 detik (relevan untuk cold start Cloud Run) | Pengukuran (M4/M5) |
| Footprint | API idle < 200 MB RSS | Pengukuran (M3) |

## 11. Arsitektur target per milestone

### 11.1 M1–M2: monolith dengan worker

Di M1 hanya ada API dan PostgreSQL. M2 menambahkan worker BullMQ (proses terpisah dari codebase yang sama, dengan entry point berbeda), Redis, MongoDB, dan simulator.

```mermaid
flowchart LR
    W["Widget publik"] -->|REST + API key| API["api: NestJS"]
    D["Dashboard admin"] -->|REST + JWT| API
    API --> PG[("PostgreSQL + RLS")]
    API --> R[("Redis: cache, rate limit, queue")]
    R --> WK["worker: BullMQ"]
    WK --> PG
    WK --> MG[("MongoDB: activity log")]
    WK --> MAIL["Mailpit"]
    WK --> WAS["Simulator WhatsApp"]
    PAY["Simulator gateway"] -->|webhook| API
    API -->|buat transaksi| PAY
```

### 11.2 M3: modular monolith + dua service

```mermaid
flowchart LR
    W["Widget"] -->|REST| API
    D["Dashboard"] -->|GraphQL + Socket.IO| API
    subgraph API["api: modular monolith"]
        direction TB
        M1["Tenancy, Identity, Catalog"]
        M2["Scheduling, Booking, Customer"]
        M3["Analytics read model"]
    end
    API --> PG[("PostgreSQL")]
    API -->|outbox relay| NATS{{"NATS"}}
    NATS --> NS["notification-service"]
    NATS <--> BS["billing-service"]
    BS --> PG2[("schema billing")]
    NS --> R[("Redis: BullMQ")]
    API --> RA[("Redis adapter Socket.IO")]
    API --> MG[("MongoDB")]
```

`billing-service` memiliki schema PostgreSQL sendiri (`billing`) di server yang sama. Pemisahan database fisik dibahas sebagai trade-off, bukan diwajibkan.

### 11.3 M4–M5: GCP

```mermaid
flowchart LR
    U["Pelanggan & admin"] --> LB["Cloud Run: api"]
    GWX["Midtrans / Xendit sandbox"] -->|webhook| LB
    WA["WhatsApp Cloud API"] -->|webhook| LB
    LB --> SQL[("Cloud SQL PostgreSQL + pgvector")]
    LB --> MEM[("Memorystore Redis")]
    LB --> NATS{{"NATS"}}
    NATS --> NS["Cloud Run worker pool: notification-service"]
    NATS --> BS["Cloud Run worker pool: billing-service"]
    WK["Cloud Run worker pool: worker"] --> MEM
    NS --> WA
    BS --> GWX
    LB --> SM["Secret Manager"]
    LB --> MDB[("MongoDB terkelola")]
```

> [!NOTE]
> NATS bukan layanan terkelola GCP. Di M4 Anda memilih dan mendokumentasikan salah satu: menjalankan NATS di VM/GKE kecil, atau mengganti transport ke Pub/Sub dengan custom transporter. Keduanya sah. Yang dinilai adalah alasan di ADR. Hal yang sama berlaku untuk MongoDB (layanan terkelola pihak ketiga vs self-hosted).

> [!WARNING]
> **Jebakan:** worker BullMQ, `notification-service`, dan `billing-service` adalah consumer pull-based (Redis/NATS) yang tidak melayani HTTP dan butuh proses yang hidup terus. Cloud Run *service* bisa scale-to-zero, secara default hanya mengalokasikan CPU selama request, dan mewajibkan container listen di `$PORT`. Pilihan utamanya adalah **Cloud Run worker pools** (GA sejak April 2026), yang dirancang untuk workload non-request seperti consumer queue. Alternatifnya: Cloud Run service dengan instance minimum ≥ 1, CPU selalu dialokasikan, dan endpoint health HTTP. Bila tidak, delayed job dan pesan NATS tidak diproses saat tidak ada trafik.

## 12. Integrasi eksternal

Tidak ada transaksi uang atau pesan sungguhan. Setiap integrasi memiliki **simulator lokal** (dipakai di test dan CI) dan, di M5, **sandbox resmi** (opsional, butuh akun developer milik Anda sendiri).

| Integrasi | Simulator lokal | Sandbox resmi (M5) | Kontrak ringkas |
|---|---|---|---|
| Pembayaran langganan dan DP | `payment-sim` (meniru bentuk API Midtrans) | Midtrans Sandbox, Xendit test mode | Lihat 12.1 |
| WhatsApp | `whatsapp-sim` | WhatsApp Cloud API dengan nomor uji | Lihat 12.2 |
| Email | Mailpit | – | SMTP; template HTML + teks |
| Object storage | SeaweedFS (S3 API, dari `infra/`) | Cloud Storage | S3-compatible API, signed URL |
| LLM dan embedding | Model stub deterministik untuk test | Provider LLM pilihan Anda via Vercel AI SDK | `generateText`/`streamText` dengan tool calling; `embed` |
| Hari libur | CSV di `seed/holidays/` | – | `date,name,type` dengan `type` = `PUBLIC_HOLIDAY` atau `COLLECTIVE_LEAVE` |

### 12.1 Payment gateway

Port `PaymentGateway` di domain:

```typescript
// Pseudo-code, tidak untuk dijalankan
interface PaymentGateway {
  createCharge(input: { orderId: string; amountIdr: bigint; customer: PayerInfo; expiresAt: Date }): Promise<{ redirectUrl: string; providerRef: string }>;
  getStatus(orderId: string): Promise<PaymentStatus>;
  refund(input: { orderId: string; amountIdr: bigint; reason: string; refundKey: string }): Promise<RefundResult>;
  verifyNotification(rawBody: Buffer, headers: Record<string, string>): VerifiedNotification;
}
```

- **Midtrans:** charge via Snap (`POST /snap/v1/transactions`) mengembalikan token dan `redirect_url`. Notifikasi HTTP berisi `order_id`, `status_code`, `gross_amount`, `transaction_status`, dan `signature_key` = SHA-512 dari `order_id + status_code + gross_amount + server_key`. Hitung signature dari string `gross_amount` **persis seperti yang diterima** (mis. `"56000.00"`). Status dikonfirmasi ulang via `GET /v2/{order_id}/status`. Refund via `POST /v2/{order_id}/refund` untuk metode yang mendukung.
- **Xendit:** charge via Invoice (`POST /v2/invoices`) yang mengembalikan `invoice_url`. Callback membawa header `x-callback-token` yang dicocokkan dengan verification token dari dashboard. Status callback `PAID` atau `EXPIRED`; API status juga bisa mengembalikan `PENDING` dan `SETTLED`.
- **Simulator:** endpoint `POST /sim/charges`, halaman bayar palsu dengan tombol "Lunas", "Gagal", "Kedaluwarsa", serta mode chaos: delay acak, webhook duplikat, webhook tidak berurutan, dan error 503. Signature memakai skema Midtrans dengan server key dari `.env`.

Mapping status internal: `settlement`/`capture` (fraud accept)/`PAID`/`SETTLED` → `PAID`; `pending`/`PENDING` → `PENDING`; `expire`/`EXPIRED` → `EXPIRED`; `deny`/`cancel` → `FAILED`; `refund`/`partial_refund` → `REFUNDED`/`PARTIALLY_REFUNDED`.

### 12.2 WhatsApp

- **Kirim:** `POST /{api-version}/{phone-number-id}/messages` dengan `type: "template"`, nama template (`booking_reminder_h1`, `booking_reminder_2h`, `booking_confirmed`), bahasa `id`, dan parameter (nama, layanan, waktu lokal, tautan kelola booking).
- **Webhook:** verifikasi awal `GET` dengan `hub.mode`, `hub.verify_token`, `hub.challenge`; event `POST` diverifikasi HMAC-SHA256 atas raw body dengan app secret (`X-Hub-Signature-256`). Event yang diproses: pesan masuk (untuk chatbot) dan status pesan (`sent`, `delivered`, `read`, `failed`).
- **Pemetaan tenant:** tenant Pro (dan Business yang belum punya nomor sendiri) mengirim pesan template dari satu nomor WhatsApp bersama milik platform (satu `phone-number-id` platform). Tenant Business boleh memetakan `phone-number-id` sendiri, dan itu wajib untuk chatbot karena tenant ditentukan dari nomor tujuan. Simulator mendukung banyak `phone-number-id`.
- Harga dan kebijakan kategori template WhatsApp berubah dari waktu ke waktu. Capstone hanya menghitung jumlah pesan untuk kuota (BR-21), bukan biaya.

### 12.3 Event antar-service (M3)

Semua event memakai envelope yang sama dan subject NATS `{context}.{event}`:

```json
{
  "eventId": "01JF8Z6Q4M9W2C7T5R3N1K0BXA",
  "type": "booking.confirmed",
  "version": 1,
  "tenantId": "8c1d2f9e-0000-4000-8000-000000000001",
  "occurredAt": "2026-12-10T02:15:00Z",
  "payload": { "bookingId": "…", "startsAt": "2026-12-11T01:00:00Z", "customerId": "…" }
}
```

Subject utama: `booking.confirmed`, `booking.rescheduled`, `booking.cancelled`, `billing.invoice.paid`, `billing.subscription.status-changed`, `notification.requested`, `notification.delivered`. Consumer wajib idempotent berdasarkan `eventId`, dan perubahan skema payload menaikkan `version`.

### 12.4 Referensi kontrak

- [Midtrans: Snap integration guide](https://docs.midtrans.com/docs/snap-snap-integration-guide)
- [Midtrans: Handle notifications (signature key)](https://docs.midtrans.com/reference/handle-notifications)
- [Midtrans: Get transaction status](https://docs.midtrans.com/reference/get-transaction-status) dan [Refund transaction](https://docs.midtrans.com/reference/refund-transaction)
- [Xendit API reference: Invoice](https://developers.xendit.co/api-reference/#create-invoice) dan [Handling webhooks (`x-callback-token`)](https://docs.xendit.co/docs/handling-webhooks)
- [WhatsApp Cloud API: Messages](https://developers.facebook.com/docs/whatsapp/cloud-api/reference/messages) dan [Webhooks](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks)
- [PostgreSQL: Generated Columns](https://www.postgresql.org/docs/current/ddl-generated-columns.html)
- [Prisma: Database mapping (`@map`, `@@map`)](https://www.prisma.io/docs/orm/prisma-schema/data-model/database-mapping)
- [Cloud Run: Deploy worker pools](https://cloud.google.com/run/docs/deploy-worker-pools)

## 13. Struktur repository capstone yang direncanakan

Setiap milestone disimpan sebagai snapshot yang bisa di-run sendiri, sehingga Anda bisa membandingkan pekerjaan Anda dengan solusi referensi di milestone mana pun. Anda dianjurkan membangun capstone di repository Anda sendiri dan memakai folder ini sebagai pembanding.

```text
capstone-saas-booking/
├── README.md                       # spesifikasi ini
├── docs/
│   ├── adr/                        # 0001-multi-tenancy-rls.md, 0002-satuan-uang.md, ...
│   └── runbook/                    # restore-db.md, insiden-data.md, rotasi-secret.md
├── milestone-1/
├── milestone-2/
├── milestone-3/
├── milestone-4/
└── milestone-5/                    # struktur final, contoh di bawah
    ├── package.json                # pnpm workspace root, nama package: saas-booking
    ├── pnpm-workspace.yaml
    ├── compose.yaml                # memakai service dari ../../../infra bila memungkinkan
    ├── .env.example
    ├── apps/
    │   ├── api/                    # REST + GraphQL + Socket.IO
    │   │   ├── src/
    │   │   │   ├── modules/        # tenancy, identity, catalog, scheduling, booking, ...
    │   │   │   ├── shared/         # clock, prisma, cls, errors
    │   │   │   └── main.ts
    │   │   ├── prisma/             # schema.prisma, migrations/, seed.ts
    │   │   ├── prisma.config.ts
    │   │   └── test/               # e2e (Supertest), integration (Testcontainers)
    │   ├── worker/                 # BullMQ processors
    │   ├── notification-service/
    │   └── billing-service/
    ├── libs/
    │   ├── contracts/              # skema event dan DTO bersama (Zod)
    │   ├── domain-kit/             # Money, TimeRange, Result
    │   └── testing/                # fixture, fake clock, factory data
    ├── simulators/
    │   ├── payment-sim/
    │   └── whatsapp-sim/
    ├── legacy/
    │   └── booking-lama-express/   # prototipe JavaScript untuk latihan strangler fig
    ├── seed/                       # tenants.json, holidays/2026.csv, faq/
    ├── load-test/                  # skrip k6
    ├── deploy/
    │   ├── helm/
    │   └── terraform/
    └── .github/workflows/          # disalin ke root repository saat dipakai
```

Konvensi test: unit test di samping file (`booking.policy.spec.ts`), test integrasi di `apps/*/test/integration`, test e2e di `apps/*/test/e2e`. Vitest dipakai untuk semua jenis test.

## 14. Data seed fiktif

Semua data di bawah fiktif. Nomor telepon memakai pola `+62812000000xx` dan email memakai domain `.test`.

| Tenant | Slug | Kota, zona waktu | Plan | Catatan |
|---|---|---|---|---|
| Salon Melati Ayu | `salon-melati` | Jakarta, `Asia/Jakarta` | Pro (aktif) | DP 30%, buka saat libur nasional |
| Barbershop Kumis Rapi | `kumis-rapi` | Makassar, `Asia/Makassar` | Free | 1 staf, tanpa DP, kuota booking hampir habis (48/50) |
| Klinik Kecantikan Senja | `klinik-senja` | Jayapura, `Asia/Jayapura` | Business | DP 50% untuk perawatan > Rp300.000, chatbot aktif, FAQ terisi |
| Studio Lensa Pagi | `lensa-pagi` | Bandung, `Asia/Jakarta` | Trial Pro (hari ke-12) | Layanan 120 menit + jeda 30 menit |
| Spa Teratai | `spa-teratai` | Denpasar, `Asia/Makassar` | Pro, `PAST_DUE` H+5 | Untuk menguji dunning dan suspend |

Data per tenant:

- **User:** 1 owner (`pemilik@salon-melati.test`), 1 admin, 2–6 staff. Password seed sama untuk semua dan hanya tercantum di `.env.example` sebagai placeholder.
- **Layanan:** 4–8 layanan per tenant, contoh Salon Melati Ayu:

  | Layanan | Durasi | Jeda | Harga | DP |
  |---|---|---|---|---|
  | Potong + Cuci | 45 menit | 15 menit | Rp85.000 | 0% |
  | Creambath | 60 menit | 10 menit | Rp120.000 | 30% |
  | Smoothing | 180 menit | 15 menit | Rp450.000 | 30% |
  | Hair Coloring | 120 menit | 15 menit | Rp185.000 | 30% |

- **Jam kerja:** Senin–Sabtu 09:00–18:00 dengan istirahat 12:00–13:00; satu staf libur Selasa; satu staf cuti tiga hari di minggu depan.
- **Pelanggan:** 30 per tenant dengan nama Indonesia generik (mis. Budi Santoso, Siti Rahmawati, Andi Pratama, Dewi Lestari), sebagian tanpa email, satu sudah dianonimkan.
- **Booking:** 200 per tenant dalam rentang −30 sampai +30 hari relatif terhadap tanggal seed, mencakup semua status; minimal satu pasangan booking berurutan (10:00–11:00 dan 11:00–12:00) untuk menguji batas `[)`; satu booking `PENDING_PAYMENT` yang akan kedaluwarsa.
- **Hari libur:** hanya libur nasional bertanggal tetap untuk 2026 dan 2027 (1 Januari, 1 Mei, 1 Juni, 17 Agustus, 25 Desember). Libur berbasis kalender lunar dan cuti bersama diisi Anda sendiri dari SKB yang berlaku, sebagai latihan impor CSV.
- **Billing:** invoice historis 3 bulan untuk tenant berbayar, termasuk satu invoice dengan dua percobaan pembayaran (BR-29).
- **FAQ (Klinik Kecantikan Senja):** 3 dokumen Markdown (jam buka dan lokasi, kebijakan DP dan pembatalan, persiapan sebelum perawatan) dan satu dokumen berisi kalimat prompt injection untuk test guardrail.
- **Data besar (opsional):** generator `pnpm seed:load` membuat 50 tenant × 2.000 booking untuk load test.

## 15. Risiko dan jebakan desain yang sengaja diangkat

Bagian ini adalah inti pembelajaran capstone. Setiap jebakan sengaja dimunculkan di milestone tertentu. Sebaiknya Anda mengalami jebakan itu dulu, baru memperbaikinya.

1. **Cek-lalu-insert (M1).** Versi pertama mencari booking yang bentrok lalu insert, dan test 50 request paralel menunjukkan double-booking. Perbaikannya BR-10, bukan mutex di memori yang tidak berlaku saat ada dua instance.
2. **Lupa filter tenant (M1 → M2).** Di M1 filter `tenantId` ditulis manual di setiap query. Satu endpoint sengaja "lupa", dan test isolasi M2 menemukannya. RLS menjadi pertahanan berlapis, bukan pengganti filter di aplikasi.
3. **RLS yang diam-diam tidak aktif (M2).** Policy RLS tidak berlaku untuk owner tabel dan role dengan `BYPASSRLS`. Bila aplikasi terhubung dengan user yang sama dengan user migration, semua test "lulus" padahal RLS tidak bekerja. Pakai role terpisah dan `FORCE ROW LEVEL SECURITY`.
4. **`set_config` dan connection pool (M2, M5).** `SET app.tenant_id` tanpa scope transaksi bisa terbawa ke request lain yang memakai koneksi yang sama dari pool. Pakai `set_config(..., true)` (berlaku lokal di transaksi) dan bungkus query dalam transaksi.
5. **Zona waktu server (M1).** Menghitung "besok" dengan `new Date()` di server yang berjalan dalam UTC menghasilkan pengingat H-1 yang salah hari untuk tenant WIT. Test dengan clock palsu pada pukul 05:00 WIT (`Asia/Jayapura`), yang di UTC masih pukul 20:00 tanggal sebelumnya (untuk WIB, setiap jam sebelum 07:00 juga berlaku).
6. **Uang sebagai `number` (M1).** `0.1 + 0.2`, serialisasi `bigint` ke JSON yang melempar error, dan pembulatan yang tidak konsisten antara DP dan refund. Ditetapkan sekali di ADR 0002 dan value object `Money`.
7. **Cache bocor antar-tenant (M2).** Key `availability:{serviceId}:{date}` tanpa tenant terlihat aman karena UUID, sampai ada fitur impor/duplikasi layanan. Lihat AC cache M2.
8. **Webhook tidak berurutan dan duplikat (M2).** Notifikasi `expire` bisa datang setelah `settlement`. Status pembayaran hanya boleh bergerak maju sesuai state machine, dan status akhir dikonfirmasi ulang ke API gateway.
9. **Event hilang saat crash (M2).** Menerbitkan event setelah commit tanpa outbox menyebabkan pengingat tidak pernah dijadwalkan bila proses mati di antara keduanya.
10. **Pengingat basi (M2).** Job dari waktu booking lama tetap terkirim setelah reschedule (BR-33).
11. **Platform memegang uang tenant (M2, M5).** Menerima DP ke akun gateway platform lalu "meneruskan" ke tenant menjadikan platform sebagai pihak yang menampung dana pihak lain, yang di Indonesia bersinggungan dengan perizinan penyelenggaraan sistem pembayaran. Capstone memakai akun gateway milik tenant; fitur sub-account/split payment dari gateway dibahas sebagai alternatif yang perlu kajian bisnis dan hukum.
12. **Distributed monolith (M3).** Memecah service yang saling memanggil secara sinkron untuk setiap request hanya menambah latensi dan titik gagal. `notification-service` dipilih karena hanya mendengarkan event; `billing-service` menunjukkan kerumitan saga. Bandingkan dengan tetap di modular monolith.
13. **NATS core tidak menyimpan pesan (M3).** Transport NATS bawaan Nest bersifat at-most-once: pesan yang dikirim saat consumer mati akan hilang. Keandalan datang dari outbox + retry di sisi pengirim, atau JetStream bila Anda memilih menulis transport sendiri.
14. **Metrik dengan label `tenantId` (M4).** Ribuan tenant × puluhan endpoint × histogram bucket membuat Prometheus kewalahan. Tenant dicatat di trace dan log, bukan di label metrik.
15. **Kuota dan noisy neighbor (M2, M5).** Satu tenant dengan kampanye promosi bisa menghabiskan connection pool dan rate limit bersama. Rate limit per tenant, connection pool terbatas, dan antrean per tenant dibahas di modul 50.
16. **Prompt injection dan kebocoran lintas tenant pada AI (M5).** Model tidak boleh menentukan tenant, tool hanya menerima ID yang divalidasi ulang di server, dan isi FAQ diperlakukan sebagai data. Embedding juga data pribadi bila berasal dari teks yang memuat identitas, sehingga ikut RLS dan ikut terhapus saat permintaan hapus data.
17. **Anonimisasi yang tidak tuntas (M2).** Data pelanggan yang dihapus masih tersisa di activity log MongoDB, cache Redis, payload job BullMQ, file ekspor lama, dan log aplikasi. Daftar lokasi data pribadi (data map) wajib dibuat dan dites.
18. **Migration yang mengunci tabel (M4).** Menambah constraint atau index pada tabel `booking` yang besar tanpa `CONCURRENTLY` atau tanpa pola expand/contract bisa menghentikan booking selama migration berjalan.

---

← [Track NestJS](../README.md) · [Silabus](../../SILABUS.md)
