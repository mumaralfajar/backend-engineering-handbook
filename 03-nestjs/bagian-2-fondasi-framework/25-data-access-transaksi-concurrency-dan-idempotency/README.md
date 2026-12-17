# Modul 25 · Data access 3: transaksi, concurrency & idempotency

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md), Node.js 26 LTS, container PostgreSQL di [`infra/`](../../../infra/README.md)

Di modul 24, **AntreRapi (PT Antre Rapi Nusantara)** sudah mampu mencari jadwal kosong, memuat relasi staf serta pelanggan tanpa N+1 query, dan menjaga performa pembacaan dengan keyset pagination. Namun, aplikasi SaaS reservasi tidak hanya membaca jadwal—aplikasi harus menulis booking baru di tengah lalu lintas request paralel yang padat. Ketika dua pelanggan menekan tombol konfirmasi pada jam `10:00 WIB` untuk kapster yang sama di `salon-melati`, atau ketika koneksi seluler yang tidak stabil mengirim ulang request `POST /v1/bookings` dua kali berturut-turut, query `INSERT` biasa akan menghasilkan double-booking atau duplikasi data.

Modul ini membahas tiga pilar keandalan penulisan data pada backend NestJS dan PostgreSQL: [transaksi](../../../05-lampiran/glosarium.md#transaksi) [ACID](../../../05-lampiran/glosarium.md#acid), pengendalian concurrency ([optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) dan [pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking)), serta [idempotency](../../../05-lampiran/glosarium.md#idempotency) endpoint HTTP. Anda akan mempelajari mengapa pengecekan "slot kosong lalu insert" di level aplikasi gagal saat terjadi race condition, bagaimana `pg_advisory_xact_lock` di PostgreSQL mengunci slot bahkan sebelum barisnya ada di tabel, serta bagaimana menggabungkan simulasi in-memory yang cepat (`BookingTransactionService`) dengan integration test PostgreSQL nyata (`PgBookingRepository`).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjalankan [transaksi](../../../05-lampiran/glosarium.md#transaksi) database [ACID](../../../05-lampiran/glosarium.md#acid) menggunakan koneksi `PoolClient` eksplisit (`BEGIN`/`COMMIT`/`ROLLBACK`) maupun interactive transaction ORM (`prisma.$transaction`), serta memilih [isolation level](../../../05-lampiran/glosarium.md#isolation-level) PostgreSQL (`Read Committed` atau `Serializable`) sesuai kebutuhan kontensi.
2. Menerapkan [optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) dengan kolom `version` untuk mendeteksi pembaruan yang saling menimpa dan mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) `409 Conflict` saat versi slot sudah usang.
3. Menggunakan [pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking) PostgreSQL (`SELECT ... FOR UPDATE` dan `pg_advisory_xact_lock`) untuk mengunci slot waktu per `(tenantSlug, staffId, slotIso)` secara deterministik sebelum baris booking tercipta.
4. Menjamin [idempotency](../../../05-lampiran/glosarium.md#idempotency) endpoint `POST /v1/bookings` melalui header `Idempotency-Key`, validasi hash SHA-256 payload, dan penolakan `409 Conflict` apabila key yang sama dipakai ulang untuk payload berbeda.
5. Menguji skenario concurrency paralel, rollback atomik, optimistic conflict, dan idempotency replay baik pada simulasi in-memory NestJS maupun integration test PostgreSQL nyata.

## Konsep

### Masalah yang diselesaikan

Bayangkan pagi hari di `salon-melati`, salah satu tenant di platform **AntreRapi (PT Antre Rapi Nusantara)**. Kapster `STF-01` hanya memiliki satu slot kosong pada pukul `10:00 WIB`. Dua pelanggan—Rina dan Budi—membuka halaman widget booking pada saat yang sama dan melihat slot `10:00 WIB` masih tersedia. Keduanya menekan tombol konfirmasi hampir bersamaan, hanya berselisih beberapa milidetik.

Tanpa pengendalian transaksi dan concurrency, kedua request HTTP yang masuk ke server NestJS akan menjalankan pola klasik *check-then-act*:

1. Request Rina menjalankan `SELECT` dan melihat slot `STF-01` pukul `10:00 WIB` masih kosong.
2. Sebelum request Rina sempat menjalankan `INSERT`, request Budi juga menjalankan `SELECT` dan melihat slot yang sama masih kosong.
3. Kedua request lalu menjalankan `INSERT` atau `UPDATE`. Akibatnya, Rina dan Budi sama-sama mendapat konfirmasi booking di jam yang identik—sebuah **double-booking** yang merusak kepercayaan pelanggan dan operasional salon.

Masalah kedua muncul dari jaringan seluler yang tidak stabil. Pelanggan menekan tombol konfirmasi, server AntreRapi sebenarnya sudah berhasil menyimpan booking ke PostgreSQL, tetapi respons `201 Created` terputus di tengah jalan karena sinyal hilang. Aplikasi frontend atau pengguna lalu mengirim ulang request `POST /v1/bookings` yang sama. Tanpa mekanisme `Idempotency-Key`, server bisa menganggapnya sebagai permintaan baru dan menolak dengan error `409 Slot Already Booked` padahal booking tersebut milik pelanggan itu sendiri—atau lebih buruk lagi, memproses pembayaran uang muka dua kali.

Masalah ketiga adalah pembaruan data yang saling menimpa (*lost update*). Resepsionis membuka halaman detail slot versi `1` untuk mengubah catatan pelanggan, sementara di tab lain manajer salon baru saja menaikkan versi slot menjadi `2`. Jika resepsionis menekan simpan tanpa memeriksa versi, perubahan manajer akan tertimpa secara diam-diam.

Untuk menjawab ketiga masalah ini secara terukur, project lab `antrerapi-transaksi` di modul ini menyediakan **dua implementasi sekaligus**: simulasi in-memory (`BookingTransactionService`) untuk pengujian cepat tanpa container database, serta implementasi PostgreSQL nyata (`PgBookingRepository`) yang menggunakan `pg`, `BEGIN`/`COMMIT`/`ROLLBACK`, `pg_advisory_xact_lock`, dan `SELECT ... FOR UPDATE`.

### Transaksi ACID dan isolation level di PostgreSQL

Setiap kali satu aksi bisnis mengubah lebih dari satu tabel atau membutuhkan jaminan bahwa seluruh langkah berhasil atau batal bersama-sama, operasi tersebut wajib dibungkus dalam satu **transaksi** database. Dalam sistem reservasi AntreRapi, menyimpan data ke tabel `booking_slot` dan mencatat kunci ke `idempotency_record` harus bersifat atomik. Apabila penyimpanan ke `idempotency_record` gagal karena pelanggaran constraint atau koneksi terputus, perubahan pada `booking_slot` harus dibatalkan (*rollback*) agar tidak ada booking yatim tanpa catatan idempotency.

Prinsip [ACID](../../../05-lampiran/glosarium.md#acid) merangkum empat jaminan utama transaksi database relasional:

- **Atomicity:** seluruh perintah di dalam blok transaksi diperlakukan sebagai satu unit tak terpisahkan. Semua di-commit, atau semua di-rollback.
- **Consistency:** transaksi membawa database dari satu keadaan valid ke keadaan valid lainnya sesuai constraint (`PRIMARY KEY`, `FOREIGN KEY`, `CHECK`, `UNIQUE`).
- **Isolation:** transaksi yang berjalan bersamaan tidak melihat data setengah jadi dari transaksi lain dan tidak saling merusak hasil akhir sesuai tingkat isolasi yang dipilih.
- **Durability:** setelah `COMMIT` berhasil, data tersimpan permanen di write-ahead log (WAL) dan disk meskipun server mati mendadak.

Pada library `pg` (`node-postgres`) di Node.js, ada jebakan mendasar yang sering dilupakan pemula: memanggil `pool.query('BEGIN')` diikuti `pool.query('INSERT ...')` **tidak** menjalankan transaksi yang valid! Connection pool akan mengambil koneksi acak dari pool pada setiap panggilan `pool.query()`. Akibatnya, `BEGIN` bisa dikirim ke koneksi A, `INSERT` ke koneksi B, dan `COMMIT` ke koneksi C.

Karena itu, di `PgBookingRepository` Anda wajib meminjam satu koneksi khusus dengan `const client = await this.pool.connect()`, menjalankan seluruh query melalui `client.query(...)`, memanggil `ROLLBACK` di blok `catch`, dan mengembalikan koneksi ke pool di blok `finally` lewat `client.release()`. Jika Anda memakai ORM seperti Prisma (`prisma.$transaction(async (tx) => { ... })`), ORM tersebut melakukan mekanisme peminjaman koneksi tunggal yang sama di bawah kap.

Selain atomicity, Anda juga perlu memahami **isolation level**. PostgreSQL menyediakan tiga tingkat isolasi yang relevan di lapangan (mode `Read Uncommitted` di PostgreSQL secara internal berperilaku sama seperti `Read Committed` karena arsitektur MVCC):

| Isolation Level | Perilaku di PostgreSQL | Risiko yang Masih Mungkin Terjadi | Kapan Dipakai |
|---|---|---|---|
| `Read Committed` (default) | Setiap statement melihat data terbaru yang sudah di-commit sebelum statement dimulai | Non-repeatable read dan *check-then-act* race condition bila tidak memakai lock eksplisit | Default untuk hampir semua endpoint CRUD bila dipadukan dengan `FOR UPDATE` atau advisory lock |
| `Repeatable Read` | Seluruh transaksi memakai satu snapshot konsisten sejak query pertama dimulai | Serialization anomaly tertentu antar transaksi berbeda; gagal dengan error `40001` bila dua transaksi mengubah baris yang sama | Laporan keuangan atau agregasi multi-query yang butuh angka konsisten dalam satu snapshot |
| `Serializable` | Menggunakan *Serializable Snapshot Isolation* (SSI) untuk menjamin hasil setara eksekusi berurutan | Performa turun di kontensi tinggi; transaksi bisa ditolak dengan `40001` (`serialization_failure`) | Transaksi kompleks lintas banyak tabel di mana penguncian manual sulit diprediksi |

Perhatikan bahwa memilih `Serializable` bukan berarti kode Anda bebas dari penanganan error. Ketika PostgreSQL mendeteksi konflik serialisasi, database melempar SQLSTATE `40001` dan membatalkan salah satu transaksi. Aplikasi backend harus menyiapkan mekanisme retry terbatas (misalnya maksimal 3 kali dengan exponential backoff singkat) untuk error `40001` dan `40P01` ([deadlock](../../../05-lampiran/glosarium.md#deadlock)). Pada skenario booking slot tunggal yang polanya jelas, kombinasi `Read Committed` + penguncian eksplisit jauh lebih prediktif karena request kedua cukup menunggu sebentar lalu langsung mendapat kepastian sukses atau konflik tanpa perlu mengulang seluruh transaksi dari awal.

### Pessimistic locking: `FOR UPDATE` dan `pg_advisory_xact_lock`

[Pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking) berangkat dari asumsi bahwa konflik antar transaksi kemungkinan besar akan terjadi, sehingga akses terhadap resource dikunci sejak awal sebelum data dimodifikasi.

Di PostgreSQL, bentuk paling umum dari pessimistic locking adalah klausa `SELECT ... FOR UPDATE` di dalam transaksi:

```sql
SELECT version, booked_by
FROM booking_slot
WHERE slot_key = $1
FOR UPDATE;
```

Saat transaksi A menjalankan query tersebut dan menemukan baris yang cocok, PostgreSQL mengunci baris itu secara eksklusif hingga transaksi A selesai (`COMMIT` atau `ROLLBACK`). Jika transaksi B menjalankan `SELECT ... FOR UPDATE` untuk `slot_key` yang sama, transaksi B akan berhenti dan menunggu hingga transaksi A melepas kunci. Sebagai catatan lintas database: berbeda dari SQL Server yang memiliki lock hint seperti `ROWLOCK` (yang sifatnya hanya saran/hint bagi query optimizer, bukan jaminan mutlak), PostgreSQL menggunakan arsitektur Multi-Version Concurrency Control (MVCC) di mana `FOR UPDATE` benar-benar menandai tuple baris yang dipilih agar pembaca tidak saling menghalangi penulis, dan hanya penulis pada baris yang sama yang mengantre.

Namun, **`SELECT ... FOR UPDATE` memiliki satu titik buta fatal**: bagaimana jika baris untuk `slot_key` tersebut **belum ada** di tabel `booking_slot`?

Di AntreRapi, jadwal tidak selalu di-seed sebelumnya untuk 10 tahun ke depan; baris `booking_slot` sering kali baru dibuat saat pelanggan pertama memesan jam tersebut. Jika baris belum ada, `SELECT ... FOR UPDATE` mengembalikan 0 baris untuk transaksi A maupun transaksi B. Karena tidak ada baris yang dikunci, kedua transaksi lolos dari pemeriksaan `FOR UPDATE` secara bersamaan dan beradu melakukan `INSERT`.

Di sinilah **advisory lock** PostgreSQL berperan. [Advisory lock](../../../05-lampiran/glosarium.md#advisory-lock) adalah mekanisme penguncian kooperatif di mana arti kunci ditentukan oleh aplikasi, bukan terikat pada baris fisik di tabel. PostgreSQL menyediakan fungsi `pg_advisory_xact_lock(key)` yang mengunci nilai integer 64-bit (atau dua 32-bit) **selama durasi transaksi berjalan saja** (`xact`), dan otomatis dilepas ketika transaksi melakukan `COMMIT` atau `ROLLBACK`.

Dalam `PgBookingRepository`, kita mengombinasikan `hashtext($1)` dengan `pg_advisory_xact_lock`:

```typescript
// File: src/pg-booking.repository.ts
      await client.query('BEGIN');
      // Advisory lock per transaksi pada slotKey mencegah race condition double-booking bahkan sebelum baris ada.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [slotKey]);
```

Mengapa pendekatan ini sangat efektif?

1. **Mengunci sebelum baris tercipta:** Meskipun tabel `booking_slot` masih kosong, transaksi A dan transaksi B yang membawa `slotKey` identik (`salon-melati:stf-sari:2026-12-20T10:00:00Z`) akan menghasilkan nilai `hashtext(slotKey)` yang sama. PostgreSQL memaksa transaksi B menunggu sampai transaksi A selesai.
2. **Otomatis lepas saat transaksi berakhir:** Karena memakai varian `_xact_` (transaction-level), Anda tidak berisiko lupa memanggil `pg_advisory_unlock` apabila terjadi exception di tengah jalan—sangat krusial saat memakai connection pool di mana satu koneksi dipakai bergantian oleh banyak request.
3. **Tetap didampingi pagar database terakhir:** Fungsi `hashtext()` menghasilkan integer 32-bit. Secara teori, dua string berbeda memiliki peluang sangat kecil mengalami hash collision (yang paling buruk hanya membuat dua slot berbeda mengantre sejenak, tidak merusak data). Sebaliknya, `PRIMARY KEY (slot_key)` atau `UNIQUE INDEX (tenant_slug, staff_id, slot_iso)` di tabel `booking_slot` menjadi jaminan mutlak di level penyimpanan.

> [!NOTE]
> Jika suatu endpoint membutuhkan perilaku *fail-fast* alih-alih menunggu antrean lock, PostgreSQL menyediakan `pg_try_advisory_xact_lock(hashtext($1))` yang langsung mengembalikan `false` jika kunci sedang dipegang transaksi lain, atau `SELECT ... FOR UPDATE NOWAIT` / `SKIP LOCKED` (sering dipakai untuk worker antrean job).

### Optimistic locking dengan kolom `version`

Berbeda dari pessimistic locking yang menahan request lain di level database, [optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) mengasumsikan konflik jarang terjadi dan tidak menahan lock selama pengguna berpikir atau mengisi formulir. Sebagai gantinya, setiap baris atau agregat menyimpan kolom angka `version` (dimulai dari `1`, naik setiap kali data berubah).

Alur kerjanya terdiri atas tiga langkah:

1. Client membaca slot yang ingin dipesan atau diubah, dan menerima `version: 1`.
2. Saat mengirim permintaan `POST /v1/bookings` (atau `PATCH`), client menyertakan `expectedSlotVersion: 1`.
3. Di dalam transaksi, server memeriksa apakah `currentVersion === expectedSlotVersion`. Jika sama, operasi dilanjutkan dan `version` dinaikkan menjadi `2`. Jika berbeda, server membatalkan transaksi dan mengembalikan `409 Conflict` (`Optimistic Locking Conflict`).

Pada implementasi SQL murni tanpa advisory lock, pola optimistic update sering ditulis dengan menyertakan `version` langsung di klausa `WHERE`:

```sql
UPDATE booking_slot
SET booked_by = $1, version = version + 1
WHERE slot_key = $2 AND version = $3;
```

Jika `rowCount === 0`, artinya antara waktu baca dan waktu tulis ada transaksi lain yang sudah menaikkan `version` (atau baris tidak ditemukan), sehingga aplikasi langsung melempar `ConflictException`. Pada `PgBookingRepository`, pemeriksaan `expectedSlotVersion` digabungkan bersama advisory lock agar client yang memegang state layar lama tetap ditolak dengan pesan error yang akurat:

```typescript
// File: src/pg-booking.repository.ts
      const currentVersion = existingSlot.rowCount && existingSlot.rowCount > 0 ? existingSlot.rows[0].version : 1;

      if (input.expectedSlotVersion !== undefined && input.expectedSlotVersion !== currentVersion) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/optimistic-conflict',
          title: 'Optimistic Locking Conflict',
          status: 409,
          detail: 'Versi slot telah berubah oleh transaksi lain.',
        });
      }
```

Kapan sebaiknya memilih optimistic locking dibanding pessimistic locking?

| Aspek | Optimistic Locking (`version`) | Pessimistic Locking (`FOR UPDATE` / Advisory Lock) |
|---|---|---|
| Asumsi kontensi | Rendah sampai sedang | Tinggi pada resource panas yang sama |
| Penahanan koneksi DB | Singkat (hanya saat cek `WHERE` / `UPDATE`) | Menunggu selama transaksi pemegang lock belum `COMMIT` |
| Cocok untuk | Edit profil, ubah jadwal di form UI multi-menit, mencegah *lost update* | Flash-sale slot populer, potong kuota/saldo, pencegahan double-booking |
| Penanganan kegagalan | Client harus mengambil ulang data terbaru dan mencoba lagi | Request otomatis mengantre atau langsung ditolak karena slot terisi |

Dalam praktiknya, sistem production seperti AntreRapi sering memadukan keduanya: advisory lock + `FOR UPDATE` menjaga integritas eksekusi paralel di server dalam hitungan milidetik, sementara `expectedSlotVersion` menjaga agar tab browser yang sudah dibuka 10 menit lalu tidak menimpa perubahan terbaru.

### `Idempotency-Key` dan verifikasi payload SHA-256

Suatu operasi HTTP disebut **idempotent** apabila pemanggilan berulang kali dengan parameter yang sama menghasilkan efek samping yang sama dengan satu kali pemanggilan. Metode `GET`, `PUT`, dan `DELETE` secara semantik dirancang idempotent, sedangkan `POST` (membuat resource baru) secara alami tidak idempotent.

Untuk membuat `POST /v1/bookings` aman terhadap *network retry*, client mengirimkan header `Idempotency-Key` berisi identifier unik per niat transaksi (misalnya UUID v4 yang dibuat sekali saat tombol konfirmasi ditekan, dan dipertahankan selama retry berlangsung).

```mermaid
flowchart LR
    A["POST /v1/bookings dengan X-Tenant-Slug dan Idempotency-Key"] --> B["Akuisisi Advisory Lock slotKey"]
    B --> C{"Cek idempotency_record"}
    C -->|"Ada dan Hash Sama"| D["Commit dan Return Booking Pertama replayed: true"]
    C -->|"Ada dan Hash Beda"| E["Rollback dan 409 Idempotency Conflict"]
    C -->|"Belum Ada"| F["SELECT FOR UPDATE booking_slot"]
    F --> G{"Version Cocok dan Slot Kosong?"}
    G -->|"Tidak"| H["Rollback dan 409 Conflict"]
    G -->|"Ya"| I["Simpan booking_slot dan idempotency_record lalu Commit"]
```

Perhatikan dua detail arsitektur yang sangat penting pada diagram di atas:

1. **Verifikasi hash payload (`SHA-256`):** Apa yang terjadi jika bug di client mengirim ulang `Idempotency-Key` yang sama (`idem-99`), tetapi dengan `customerName` atau `slotIso` yang berbeda? Jika server langsung mengembalikan hasil pertama tanpa memeriksa isi payload, client akan mendapat konfirmasi palsu untuk data yang salah. Karena itu, server menghitung digest SHA-256 dari payload (`${slotKey}:${input.customerName}`) dan menyimpannya di kolom `payload_hash`. Bila key cocok tetapi `payload_hash` berbeda, server wajib menolak dengan `409 Conflict` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) RFC 9457 (`https://antrerapi.test/errors/idempotency-conflict`).
2. **Pengecekan berada di dalam transaksi dan lock:** Di `PgBookingRepository`, pengecekan `idempotency_record` dilakukan *setelah* `BEGIN` dan `pg_advisory_xact_lock`, serta `INSERT INTO idempotency_record` dilakukan di dalam transaksi yang sama dengan `booking_slot`. Ini mencegah dua retry paralel dengan `Idempotency-Key` yang sama sama-sama melihat tabel masih kosong dan beradu membuat booking.

### Kontrak multi-tenant dan validasi input di layer HTTP

Sebelum menyentuh layer transaksi, controller NestJS bertanggung jawab memastikan seluruh prasyarat kontrak HTTP terpenuhi dengan bersih. Sesuai keputusan arsitektur ADR-001 AntreRapi, konsol frontend mengirimkan header `X-Tenant-Slug` sebagai penanda tenant utama, sambil tetap mendukung alias `X-Tenant` untuk kompatibilitas mundur.

Di `BookingController`, validasi header dan body dilakukan menggunakan **Zod** (`CreateBookingSchema.safeParse(body)`), sehingga payload yang tidak lengkap (misalnya `staffId` kosong atau `expectedSlotVersion` bukan integer positif) langsung ditolak dengan `400 Bad Request` sebelum membuka koneksi ke PostgreSQL. Memvalidasi input sedini mungkin di controller menghemat koneksi database dan mencegah lock dipegang oleh request yang tidak valid.

```typescript
// File: src/booking.controller.ts
    const tenantSlug = tenantSlugHeader?.trim() || tenantAliasHeader?.trim();
    if (!tenantSlug) {
      throw new BadRequestException('Header X-Tenant-Slug wajib diisi.');
    }
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('Header Idempotency-Key wajib diisi.');
    }
    const parsed = CreateBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
```

## Praktik

Pada bagian ini kita menelusuri proyek nyata `antrerapi-transaksi` di folder `kode/antrerapi-transaksi/`. Proyek ini dirancang agar Anda bisa langsung menjalankan test concurrency dan idempotency secara lokal (in-memory) tanpa menunggu Docker, lalu memverifikasinya terhadap PostgreSQL nyata menggunakan repository dan skema SQL yang sama.

### Langkah 1 · Menyiapkan project dan skema PostgreSQL

Struktur dependency pada `package.json` menggunakan NestJS `12.6.3`, driver `pg` `8.23.1`, `zod` `4.6.7`, TypeScript `7.0.2`, dan Vitest `5.1.2` dengan `supertest` untuk pengujian HTTP end-to-end. Semua versi dependency di-pin secara eksplisit tanpa wildcard agar build selalu konsisten.

Untuk database PostgreSQL, skema tabel didefinisikan di `sql/transaksi-setup.sql`:

```sql
-- File: sql/transaksi-setup.sql
-- Skema PostgreSQL untuk lab Modul 25 (Transaksi, Optimistic/Pessimistic Locking & Idempotency).
CREATE TABLE IF NOT EXISTS booking_slot (
  slot_key TEXT PRIMARY KEY,
  tenant_slug TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  slot_iso TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  booked_by TEXT
);

CREATE TABLE IF NOT EXISTS idempotency_record (
  idempotency_key TEXT PRIMARY KEY,
  payload_hash TEXT NOT NULL,
  booking_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Perhatikan bagaimana kedua tabel memakai `PRIMARY KEY` yang tegas (`slot_key` untuk slot per tenant-staf-waktu, dan `idempotency_key` untuk catatan idempotency). Pada production capstone yang lebih besar, Anda dapat menambahkan `UNIQUE INDEX` komposit `(tenant_slug, staff_id, slot_iso)` serta menyimpan `tenant_slug` pada `idempotency_record` agar namespace key terisolasi per tenant.

### Langkah 2 · Membangun simulasi transaksi in-memory (`BookingTransactionService`)

Untuk pengujian cepat di CI maupun mesin lokal tanpa database, `src/booking-transaction.service.ts` mensimulasikan perilaku lock per `slotKey`, optimistic version check, penyimpanan idempotency, dan respons `ConflictException` berformat RFC 9457.

```typescript
// File: src/booking-transaction.service.ts
import { createHash } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';

export interface CreateBookingInput {
  readonly tenantSlug: string;
  readonly staffId: string;
  readonly slotIso: string;
  readonly customerName: string;
  readonly expectedSlotVersion?: number;
}

export interface BookingRecord {
  readonly id: string;
  readonly tenantSlug: string;
  readonly staffId: string;
  readonly slotIso: string;
  readonly customerName: string;
  readonly version: number;
}

// Simulasi in-memory untuk pengujian cepat tanpa PostgreSQL; lihat pg-booking.repository.ts untuk transaksi DB nyata.
@Injectable()
export class BookingTransactionService {
  private readonly bookings = new Map<string, BookingRecord>();
  private readonly slotVersions = new Map<string, number>();
  private readonly idempotencyStore = new Map<
    string,
    { readonly hash: string; readonly record: BookingRecord }
  >();
  private readonly lockQueues = new Map<string, Promise<void>>();

  async createBooking(
    idempotencyKey: string,
    input: CreateBookingInput
  ): Promise<{ readonly replayed: boolean; readonly booking: BookingRecord }> {
    const slotKey = `${input.tenantSlug}:${input.staffId}:${input.slotIso}`;
    const payloadHash = createHash('sha256')
      .update(`${slotKey}:${input.customerName}`)
      .digest('hex');

    const cached = this.idempotencyStore.get(idempotencyKey);
    if (cached) {
      if (cached.hash !== payloadHash) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/idempotency-conflict',
          title: 'Idempotency Conflict',
          status: 409,
          detail: 'Idempotency-Key sudah digunakan dengan payload berbeda.',
        });
      }
      return { replayed: true, booking: cached.record };
    }

    return this.withSlotLock(slotKey, async () => {
      // Simulasi operasi async DB di dalam interactive transaction + lock.
      await Promise.resolve();

      const currentVersion = this.slotVersions.get(slotKey) ?? 1;
      if (
        input.expectedSlotVersion !== undefined &&
        input.expectedSlotVersion !== currentVersion
      ) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/optimistic-conflict',
          title: 'Optimistic Locking Conflict',
          status: 409,
          detail: 'Versi slot telah berubah oleh transaksi lain.',
        });
      }

      if (this.bookings.has(slotKey)) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/double-booking',
          title: 'Slot Already Booked',
          status: 409,
          detail: `Slot ${input.slotIso} untuk ${input.staffId} sudah terisi.`,
        });
      }

      const booking: BookingRecord = {
        id: `BK-${this.bookings.size + 1}`,
        tenantSlug: input.tenantSlug,
        staffId: input.staffId,
        slotIso: input.slotIso,
        customerName: input.customerName,
        version: currentVersion + 1,
      };
      this.bookings.set(slotKey, booking);
      this.slotVersions.set(slotKey, booking.version);
      this.idempotencyStore.set(idempotencyKey, {
        hash: payloadHash,
        record: booking,
      });

      return { replayed: false, booking };
    });
  }

  private async withSlotLock<T>(
    key: string,
    work: () => Promise<T>
  ): Promise<T> {
    const prev = this.lockQueues.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.lockQueues.set(key, next);
    await prev;
    try {
      return await work();
    } finally {
      release();
    }
  }
}
```

Cermati metode `withSlotLock` di atas. Di Node.js yang berbasis single-threaded event loop, kode sinkron tidak bisa diinterupsi, tetapi begitu ada `await` (seperti query database), eksekusi berpindah ke microtask lain. `withSlotLock` merangkai `Promise` per `slotKey` sehingga dua request paralel yang melewati `await Promise.resolve()` tetap dieksekusi bergantian—meniru perilaku `pg_advisory_xact_lock` di dalam satu proses Node.js. Tentu saja, simulasi ini hanya berlaku untuk satu proses; di multi-instance production, koordinasi wajib dilakukan oleh PostgreSQL.

### Langkah 3 · Mengimplementasikan repository PostgreSQL nyata (`PgBookingRepository`)

Sekarang lihat padanan nyatanya di `src/pg-booking.repository.ts`. Repository ini memakai `Pool` dari `pg` dan mengeksekusi transaksi database sesungguhnya:

```typescript
// File: src/pg-booking.repository.ts
import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type { Pool } from 'pg';
import type { BookingRecord, CreateBookingInput } from './booking-transaction.service.js';

export class PgBookingRepository {
  constructor(private readonly pool: Pool) {}

  async createBooking(
    idempotencyKey: string,
    input: CreateBookingInput,
  ): Promise<{ readonly replayed: boolean; readonly booking: BookingRecord }> {
    const slotKey = `${input.tenantSlug}:${input.staffId}:${input.slotIso}`;
    const payloadHash = createHash('sha256')
      .update(`${slotKey}:${input.customerName}`)
      .digest('hex');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Advisory lock per transaksi pada slotKey mencegah race condition double-booking bahkan sebelum baris ada.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [slotKey]);

      const idemRes = await client.query<{ payload_hash: string; booking_id: string }>(
        'SELECT payload_hash, booking_id FROM idempotency_record WHERE idempotency_key = $1',
        [idempotencyKey],
      );
      if (idemRes.rowCount && idemRes.rowCount > 0) {
        const existingIdem = idemRes.rows[0];
        if (existingIdem.payload_hash !== payloadHash) {
          throw new ConflictException({
            type: 'https://antrerapi.test/errors/idempotency-conflict',
            title: 'Idempotency Conflict',
            status: 409,
            detail: 'Idempotency-Key sudah digunakan dengan payload berbeda.',
          });
        }
        const slotRow = await client.query<{ version: number; booked_by: string }>(
          'SELECT version, booked_by FROM booking_slot WHERE slot_key = $1',
          [slotKey],
        );
        await client.query('COMMIT');
        return {
          replayed: true,
          booking: {
            id: existingIdem.booking_id,
            tenantSlug: input.tenantSlug,
            staffId: input.staffId,
            slotIso: input.slotIso,
            customerName: slotRow.rows[0]?.booked_by ?? input.customerName,
            version: slotRow.rows[0]?.version ?? 2,
          },
        };
      }

      const existingSlot = await client.query<{ version: number; booked_by: string | null }>(
        'SELECT version, booked_by FROM booking_slot WHERE slot_key = $1 FOR UPDATE',
        [slotKey],
      );
      const currentVersion = existingSlot.rowCount && existingSlot.rowCount > 0 ? existingSlot.rows[0].version : 1;

      if (input.expectedSlotVersion !== undefined && input.expectedSlotVersion !== currentVersion) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/optimistic-conflict',
          title: 'Optimistic Locking Conflict',
          status: 409,
          detail: 'Versi slot telah berubah oleh transaksi lain.',
        });
      }

      if (existingSlot.rowCount && existingSlot.rowCount > 0 && existingSlot.rows[0].booked_by !== null) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/double-booking',
          title: 'Slot Already Booked',
          status: 409,
          detail: `Slot ${input.slotIso} untuk ${input.staffId} sudah terisi.`,
        });
      }

      const nextVersion = currentVersion + 1;
      await client.query(
        `INSERT INTO booking_slot (slot_key, tenant_slug, staff_id, slot_iso, version, booked_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slot_key) DO UPDATE SET version = $5, booked_by = $6`,
        [slotKey, input.tenantSlug, input.staffId, input.slotIso, nextVersion, input.customerName],
      );

      const bookingId = `BK-${slotKey}`;
      await client.query(
        'INSERT INTO idempotency_record (idempotency_key, payload_hash, booking_id) VALUES ($1, $2, $3)',
        [idempotencyKey, payloadHash, bookingId],
      );

      await client.query('COMMIT');
      return {
        replayed: false,
        booking: {
          id: bookingId,
          tenantSlug: input.tenantSlug,
          staffId: input.staffId,
          slotIso: input.slotIso,
          customerName: input.customerName,
          version: nextVersion,
        },
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
```

Perhatikan urutan yang terjaga rapi di dalam `try ... catch ... finally`:

1. `BEGIN` membuka transaksi pada satu `client`.
2. `SELECT pg_advisory_xact_lock(hashtext($1))` mengunci seluruh akses ke `slotKey`.
3. Pemeriksaan `idempotency_record` mengembalikan replay jika hash sama, atau melempar `ConflictException` (yang langsung memicu `ROLLBACK` di blok `catch`) jika hash berbeda.
4. `SELECT ... FOR UPDATE` memeriksa status dan `version` baris slot.
5. `INSERT ... ON CONFLICT (slot_key) DO UPDATE` menyimpan booking dan menaikkan `version` secara atomik, diikuti `INSERT INTO idempotency_record`.
6. `COMMIT` mengesahkan kedua tabel sekaligus, dan `client.release()` selalu dijalankan di `finally`.

### Langkah 4 · Mengekspos endpoint HTTP dan wiring modul

`BookingController` dan `AppModule` menghubungkan endpoint `POST /v1/bookings` ke `BookingTransactionService`.

```typescript
// File: src/booking.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { BookingTransactionService } from './booking-transaction.service.js';

const CreateBookingSchema = z.object({
  staffId: z.string().min(1),
  slotIso: z.string().min(1),
  customerName: z.string().min(1),
  expectedSlotVersion: z.number().int().positive().optional(),
});

@Controller('v1/bookings')
export class BookingController {
  constructor(private readonly service: BookingTransactionService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Headers('x-tenant-slug') tenantSlugHeader: string | undefined,
    @Headers('x-tenant') tenantAliasHeader: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() body: unknown
  ) {
    const tenantSlug = tenantSlugHeader?.trim() || tenantAliasHeader?.trim();
    if (!tenantSlug) {
      throw new BadRequestException('Header X-Tenant-Slug wajib diisi.');
    }
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('Header Idempotency-Key wajib diisi.');
    }
    const parsed = CreateBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.service.createBooking(idempotencyKey.trim(), {
      tenantSlug,
      ...parsed.data,
    });
  }
}
```

### Langkah 5 · Menguji concurrency, optimistic locking, dan idempotency

Suite uji `test/booking-concurrency.spec.ts` memakai `@nestjs/testing` dan `supertest` untuk menembakkan dua request paralel dengan `Promise.all`, menguji replay dan mismatch pada `Idempotency-Key`, serta memverifikasi `409 Conflict` saat `expectedSlotVersion` tidak cocok.

```typescript
// File: test/booking-concurrency.spec.ts
  it('mencegah double-booking saat dua request paralel datang bersamaan (201 vs 409)', async () => {
    const server = app.getHttpServer();
    const [resA, resB] = await Promise.all([
      request(server)
        .post('/v1/bookings')
        .set('X-Tenant-Slug', 'salon-melati')
        .set('Idempotency-Key', 'bk-key-1')
        .send({ staffId: 'STF-01', slotIso: '2026-09-01T10:00:00+07:00', customerName: 'Rina' }),
      request(server)
        .post('/v1/bookings')
        .set('X-Tenant-Slug', 'salon-melati')
        .set('Idempotency-Key', 'bk-key-2')
        .send({ staffId: 'STF-01', slotIso: '2026-09-01T10:00:00+07:00', customerName: 'Budi' }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
  });
```

Sementara itu, `test/postgres-transaksi.integration.spec.ts` menggunakan `describe.runIf(Boolean(databaseUrl))` untuk menguji `PgBookingRepository` langsung terhadap PostgreSQL nyata—termasuk menembakkan **20 request paralel** menggunakan `Promise.allSettled` dan memastikan tepat 1 yang berhasil serta 19 sisanya ditolak dengan `ConflictException`.

### Menjalankan dan menguji

Jalankan build, typecheck, dan suite uji offline dari folder `kode/antrerapi-transaksi/`:

```powershell
cd 03-nestjs\bagian-2-fondasi-framework\25-data-access-transaksi-concurrency-dan-idempotency\kode\antrerapi-transaksi
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Hasil yang diharapkan:

```text
> antrerapi-transaksi@0.1.0 test
> vitest run test/booking-concurrency.spec.ts

 ✓ test/booking-concurrency.spec.ts (3 tests) 538ms
   ✓ Modul 25 · Transaksi, Anti Double-Booking & Idempotency (NestJS) (3)
     ✓ mencegah double-booking saat dua request paralel datang bersamaan (201 vs 409)

 Test Files  1 passed (1)
      Tests  3 passed (3)
```

Jika Anda sudah menyalakan container PostgreSQL dari [`infra/`](../../../infra/README.md), Anda juga dapat menjalankan integration test PostgreSQL nyata:

```powershell
$env:DATABASE_URL="postgres://postgres:postgres@localhost:5432/antrerapi_test"
pnpm run test:pg
```

## Konvensi & best practice production

> [!IMPORTANT]
> **Di production:** Sesuai ADR-001 AntreRapi, API NestJS membaca header tenant primer **`X-Tenant-Slug`** (dengan fallback alias `X-Tenant`), dan selalu menyandingkan `pg_advisory_xact_lock` dengan `UNIQUE INDEX (tenant_slug, staff_id, slot_iso)` di PostgreSQL sebagai pagar pengaman terakhir.

1. **Tetapkan batas waktu tunggu lock (`lock_timeout` dan `statement_timeout`):** Secara default, `pg_advisory_xact_lock` dan `SELECT ... FOR UPDATE` akan menunggu tanpa batas waktu jika ada transaksi lain yang macet. Di production, set `SET LOCAL lock_timeout = '3000ms'` dan `SET LOCAL statement_timeout = '10000ms'` di awal transaksi agar antrean lock yang macet gagal cepat (*fail-fast*) dan tidak menghabiskan seluruh koneksi di pool.
2. **Jaga durasi transaksi sesingkat mungkin:** Hanya jalankan operasi baca-tulis database di dalam blok transaksi. Pekerjaan lambat seperti mengirim pesan WhatsApp, memanggil payment gateway, atau menghasilkan PDF invoice harus dijalankan *setelah* `COMMIT` (atau melalui transactional outbox / BullMQ).
3. **Sertakan `tenant_slug` dan TTL pada tabel `idempotency_record`:** Di aplikasi multi-tenant production, jadikan `(tenant_slug, idempotency_key)` sebagai composite primary key agar tenant A dan tenant B tidak saling berbenturan jika kebetulan memakai key yang sama, lalu jadwalkan job pembersihan berkala (misalnya hapus record lebih tua dari 24–72 jam).
4. **Canonicalize payload sebelum hashing:** Di JavaScript/TypeScript, `{ a: 1, b: 2 }` dan `{ b: 2, a: 1 }` menghasilkan string `JSON.stringify` yang berbeda. Untuk endpoint dengan payload kompleks, susun field secara eksplisit (seperti `${slotKey}:${input.customerName}`) atau gunakan canonical JSON serializer sebelum menghitung SHA-256.
5. **Siapkan retry terukur untuk error transient database:** Saat memakai isolation level `Repeatable Read` atau `Serializable`, transaksi bisa gagal dengan kode error PostgreSQL `40001` (`serialization_failure`) atau `40P01` (`deadlock_detected`). Bungkus eksekusi transaksi dengan retry loop maksimal 3 percobaan hanya untuk kedua kode error tersebut—jangan pernah me-retry error bisnis seperti `409 Conflict` atau `23505` (`unique_violation`).

## Kesalahan umum (anti-pattern)

### 1. Menjalankan query transaksi langsung lewat `pool.query()` tanpa dedicated client

```typescript
// File: src/anti-pattern-pool.ts (salah)
await this.pool.query('BEGIN');
await this.pool.query('INSERT INTO booking_slot (...) VALUES (...)', [/* ... */]);
await this.pool.query('COMMIT');
```

Akibatnya: setiap panggilan `pool.query()` dapat mengambil koneksi yang berbeda dari connection pool. Perintah `INSERT` berjalan di luar blok transaksi (auto-commit), dan `ROLLBACK` bila terjadi error tidak akan membatalkan `INSERT` tersebut.

```typescript
// File: src/pg-booking.repository.ts (benar)
const client = await this.pool.connect();
try {
  await client.query('BEGIN');
  // Seluruh query dijalankan melalui `client` yang sama.
  await client.query('COMMIT');
} catch (err) {
  await client.query('ROLLBACK');
  throw err;
} finally {
  client.release();
}
```

### 2. Melakukan panggilan HTTP eksternal di dalam blok transaksi database

```typescript
// File: src/anti-pattern-http-in-tx.ts (salah)
await client.query('BEGIN');
await client.query('INSERT INTO booking_slot (...) VALUES (...)', [/* ... */]);
// Berbahaya: menunggu API pihak ketiga sambil menahan koneksi & lock DB!
await fetch('https://whatsapp-gateway.test/send', { method: 'POST', body: '...' });
await client.query('COMMIT');
```

Akibatnya: jika layanan WhatsApp atau payment gateway melambat selama 10 detik, koneksi PostgreSQL dan advisory lock ikut tertahan selama 10 detik. Saat traffic naik, seluruh connection pool habis (*pool exhaustion*) dan endpoint lain ikut lumpuh.

> [!WARNING]
> **Jebakan:** Membuka transaksi interaktif lalu melakukan panggilan HTTP keluar (misalnya kirim pesan WhatsApp atau charge kartu) di dalam blok transaksi akan menahan koneksi database terlalu lama dan memicu kehabisan pool saat traffic tinggi.

```typescript
// File: src/booking-outbox-flow.ts (benar)
await client.query('BEGIN');
await client.query('INSERT INTO booking_slot (...) VALUES (...)', [/* ... */]);
await client.query('INSERT INTO outbox_event (event_type, payload) VALUES ($1, $2)', ['booking.created', payload]);
await client.query('COMMIT');
// Worker terpisah membaca outbox_event dan memanggil WhatsApp gateway di luar transaksi.
```

### 3. Menggunakan `SELECT ... FOR UPDATE` saja untuk mencegah double-booking pada baris yang belum ada

```typescript
// File: src/anti-pattern-for-update-only.ts (salah)
await client.query('BEGIN');
const existing = await client.query('SELECT * FROM booking_slot WHERE slot_key = $1 FOR UPDATE', [slotKey]);
if (existing.rowCount === 0) {
  // Dua transaksi paralel sama-sama masuk ke cabang ini karena belum ada baris yang dikunci!
  await client.query('INSERT INTO booking_slot (...) VALUES (...)', [/* ... */]);
}
await client.query('COMMIT');
```

Akibatnya: ketika slot belum pernah dibuat sebelumnya, `SELECT ... FOR UPDATE` tidak mengunci apa pun. Dua request paralel lolos bersamaan dan beradu melakukan `INSERT` hingga salah satunya meledak dengan error `23505 unique_violation` (HTTP `500` jika tidak ditangani) atau menimpa data bila memakai `ON CONFLICT` tanpa pengecekan `booked_by`.

```typescript
// File: src/pg-booking.repository.ts (benar)
await client.query('BEGIN');
await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [slotKey]);
const existingSlot = await client.query(
  'SELECT version, booked_by FROM booking_slot WHERE slot_key = $1 FOR UPDATE',
  [slotKey],
);
```

### 4. Mengabaikan perbandingan payload hash pada `Idempotency-Key`

```typescript
// File: src/anti-pattern-idem.ts (salah)
const cached = await client.query('SELECT booking_id FROM idempotency_record WHERE idempotency_key = $1', [key]);
if (cached.rowCount && cached.rowCount > 0) {
  // Langsung kembalikan hasil lama tanpa memeriksa apakah payload-nya sama!
  return cached.rows[0];
}
```

Akibatnya: jika client secara tidak sengaja memakai ulang `Idempotency-Key` yang sama untuk memesan kapster atau jam yang berbeda, server diam-diam mengembalikan booking lama yang salah. Pelanggan mengira booking baru berhasil dibuat padahal tidak ada transaksi baru yang tersimpan.

```typescript
// File: src/pg-booking.repository.ts (benar)
if (existingIdem.payload_hash !== payloadHash) {
  throw new ConflictException({
    type: 'https://antrerapi.test/errors/idempotency-conflict',
    title: 'Idempotency Conflict',
    status: 409,
    detail: 'Idempotency-Key sudah digunakan dengan payload berbeda.',
  });
}
```

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, pola concurrency ini langsung terasa saat jam sibuk akhir pekan. Di `salon-melati`, dua pelanggan sering menekan tombol konfirmasi pada jam `10:00 WIB` untuk kapster `STF-01` secara bersamaan. Dengan penguncian per `(tenantSlug, staffId, slotIso)` melalui `pg_advisory_xact_lock` dan `SELECT ... FOR UPDATE`, server mengantrekan kedua request hanya selama beberapa milidetik: request pertama sukses (`201 Created`) dengan `version: 2`, dan request kedua langsung ditolak dengan `409 Conflict` berformat RFC 9457 sehingga widget booking bisa langsung menyegarkan daftar jam tersedia.

Di saat yang sama, pelanggan yang memesan dari jaringan seluler yang tidak stabil tidak perlu khawatir tombol "Konfirmasi" tertekan dua kali atau aplikasi melakukan retry otomatis. Karena widget mengirimkan `Idempotency-Key` yang sama untuk percobaan ulang tersebut, `PgBookingRepository` mengenali `payload_hash` yang identik dan mengembalikan data booking pertama (`replayed: true`) tanpa membuat entri ganda atau menolak pelanggan sendiri.

Dengan memisahkan pengujian ke dua lapis—test in-memory `BookingTransactionService` yang selesai dalam setengah detik untuk feedback cepat saat coding, dan integration test `PgBookingRepository` terhadap PostgreSQL nyata untuk memverifikasi perilaku `pg_advisory_xact_lock` serta `FOR UPDATE`—tim backend AntreRapi dapat menjaga kecepatan pengembangan sekaligus kepastian perilaku di production.

## Latihan

Setiap latihan di bawah ini memiliki proyek uji mandiri di folder [`solusi/`](solusi/) yang dapat dijalankan langsung dengan `node --test`.

1. **[Dasar]** Implementasikan fungsi `buildAdvisoryLockKey(tenantSlug, staffId, slotIso)` di [`solusi/latihan-1/`](solusi/latihan-1/README.md) untuk membentuk kunci advisory lock PostgreSQL yang deterministik dan menormalisasi `tenantSlug` ke huruf kecil tanpa spasi berlebih.
   - *Kriteria selesai:* `node --test .\latihan-1\advisory-lock-key.test.ts` lulus dan menghasilkan `'salon-melati:STF-01:2026-09-01T10:00:00Z'` untuk input `'Salon-Melati'`, `'STF-01'`, `'2026-09-01T10:00:00Z'`.
2. **[Dasar]** Bangun fungsi `updateWithVersion(currentVersion, expectedVersion)` di [`solusi/latihan-2/`](solusi/latihan-2/README.md) yang menaikkan versi sebesar `1` bila cocok dan melempar error `CONFLICT_VERSION` bila versi usang.
   - *Kriteria selesai:* `node --test .\latihan-2\optimistic-version.test.ts` lulus untuk kasus versi cocok (`1 === 1` menghasilkan `2`) maupun versi usang (`2 !== 1` melempar error).
3. **[Menengah]** Rancang helper `resolveTenantHeader(headers)` di [`solusi/latihan-3/`](solusi/latihan-3/README.md) yang memprioritaskan `x-tenant-slug`, memakai `x-tenant` sebagai fallback kompatibilitas, dan melempar error `MISSING_TENANT_HEADER` jika keduanya kosong.
   - *Kriteria selesai:* `node --test .\latihan-3\tenant-header.test.ts` lulus untuk skenario prioritas header, fallback alias, dan penolakan header kosong.
4. **[Tantangan]** Implementasikan `hashPayload(payload)` di [`solusi/latihan-4/`](solusi/latihan-4/README.md) menggunakan `node:crypto` (`createHash('sha256')`) untuk menghasilkan digest heksadesimal yang deterministik bagi verifikasi `Idempotency-Key`.
   - *Kriteria selesai:* `node --test .\latihan-4\idempotency-sha256.test.ts` lulus, menghasilkan hash identik untuk payload yang sama dan hash berbeda bila salah satu nilai properti berubah.

## Ringkasan

- Gunakan satu `PoolClient` khusus (`BEGIN` / `COMMIT` / `ROLLBACK` / `release`) atau `prisma.$transaction` untuk menjaga sifat atomik ACID; jangan pernah memanggil `pool.query('BEGIN')` langsung di connection pool.
- `SELECT ... FOR UPDATE` efektif mengunci baris yang sudah ada, tetapi memiliki titik buta ketika baris slot belum tercipta; kombinasikan dengan `SELECT pg_advisory_xact_lock(hashtext($1))` dan `UNIQUE INDEX` sebagai pengaman akhir.
- Terapkan optimistic locking dengan kolom `version` untuk mendeteksi pembaruan usang dari tab browser atau proses lain dan kembalikan `409 Conflict` berformat RFC 9457.
- Lindungi endpoint `POST` dari retry jaringan dengan `Idempotency-Key` yang diperiksa di dalam transaksi beserta validasi SHA-256 `payload_hash` agar pemakaian ulang key dengan payload berbeda ditolak.
- Jaga transaksi database tetap singkat tanpa panggilan HTTP eksternal di dalamnya, dan atur `lock_timeout` di production untuk mencegah kehabisan koneksi pool.
- Manfaatkan simulasi in-memory (`BookingTransactionService`) untuk pengujian cepat dan integration test PostgreSQL (`PgBookingRepository`) untuk memverifikasi perilaku locking yang sesungguhnya.

## Referensi resmi

- [PostgreSQL Documentation: Explicit Locking & Advisory Locks](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL Documentation: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [node-postgres (`pg`): Transactions](https://node-postgres.com/features/transactions)
- [Prisma Docs: Transactions and Batch Queries](https://www.prisma.io/docs/orm/prisma-client/queries/transactions)
- [NestJS Docs: Exception Filters & Built-in HTTP Exceptions](https://docs.nestjs.com/exception-filters)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant Milestone M1](../../capstone-saas-booking/README.md):

- [ ] Seluruh mutasi booking multi-tabel (slot booking, kuota/catatan idempotency) berjalan di dalam transaksi database atomik dengan `PoolClient` atau `prisma.$transaction`.
- [ ] Pencegahan double-booking per `(tenantSlug, staffId, slotIso)` menerapkan `pg_advisory_xact_lock`, `FOR UPDATE`, serta constraint unik PostgreSQL.
- [ ] Endpoint `POST /v1/bookings` membaca header `X-Tenant-Slug` (fallback `X-Tenant`), menegakkan `Idempotency-Key` dengan verifikasi SHA-256, dan mengembalikan `409 Conflict` berformat RFC 9457 saat terjadi konflik.
- [ ] Suite uji concurrency paralel dan idempotency lulus pada skenario in-memory maupun PostgreSQL integration test.

---

**Navigasi:** [← 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [26 · Authentication →](../../bagian-3-production-ready/26-authentication/README.md)
