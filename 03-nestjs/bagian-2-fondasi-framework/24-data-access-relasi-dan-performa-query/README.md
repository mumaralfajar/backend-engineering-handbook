<!-- status:draft -->
# Modul 24 · Data access 2: relasi & performa query

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md), Node.js 26 LTS, container PostgreSQL di [`infra/`](../../../infra/README.md)

Di modul 23, AntreRapi hanya punya katalog layanan. Modul ini menambahkan staf, pelanggan, dan booking, lalu menjawab pertanyaan yang menentukan apakah SaaS ini tetap cepat saat datanya membesar: "jam berapa saja Ayu kosong besok?". Anda akan memodelkan [relasi](../../../05-lampiran/glosarium.md#foreign-key) antartabel dengan isolasi tenant yang dijaga database, memilih antara `include` dan `select`, menghitung query yang dikirim Prisma, membuat [pagination](../../../05-lampiran/glosarium.md#keyset-pagination) yang tidak melambat di halaman dalam, menulis SQL mentah tanpa membuka celah [SQL injection](../../../05-lampiran/glosarium.md#sql-injection), dan membaca [query plan](../../../05-lampiran/glosarium.md#query-plan) PostgreSQL untuk membuktikan bahwa sebuah index memang bekerja.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memodelkan relasi one-to-many dan many-to-many di `schema.prisma`, membedakan relasi implicit dan explicit, serta memakai composite foreign key `(tenant_id, id)` agar database menolak baris lintas tenant.
2. Memilih `include` atau `select`, membaca SQL yang dikirim Prisma lewat event query, dan menjelaskan strategi `query` dibanding `join` pada `relationLoadStrategy`.
3. Mendeteksi dan memperbaiki N+1 query dengan `select` bersarang, filter `in`, dan perilaku dataloader `findUnique`, dibuktikan dengan test yang menghitung query.
4. Membuat keyset pagination dengan tie-breaker unik, `limit + 1`, dan validasi cursor yang menjawab `400` untuk cursor rusak, lalu membandingkan biayanya dengan offset pagination.
5. Menulis `$queryRaw`, `Prisma.sql`, dan TypedSQL dengan aman, termasuk menangani tipe `bigint`, `Decimal`, dan `Date` dari hasil raw query.
6. Membaca `EXPLAIN (ANALYZE, BUFFERS)`, menambahkan index lewat migration Anda sendiri, dan membuktikan perubahannya dengan angka.

## Konsep

### Masalah yang diselesaikan

Pemilik salon di AntreRapi membuka halaman jadwal. Di baliknya ada empat pekerjaan data: mencari staf yang mampu mengerjakan layanan, mengambil booking mereka pada satu hari, menampilkan daftar booking beserta nama staf dan pelanggan, dan menjumlahkan pendapatan per hari. Setiap pekerjaan punya cara salah yang tampak benar saat datanya sepuluh baris dan runtuh saat seratus ribu baris.

Cara salah itu ada empat. Mengambil relasi di dalam loop menghasilkan [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1). Pagination dengan `skip` membaca ulang semua baris yang dilewati. Query tanpa index membaca seluruh tabel. SQL mentah yang disusun dengan menggabungkan string membuka pintu bagi penyerang. Modul ini membahas keempatnya satu per satu, dan setiap klaim di sini punya test atau keluaran `EXPLAIN` yang bisa Anda jalankan ulang.

AntreRapi juga multi-tenant. Di modul 23, isolasi cukup dengan kolom `tenant_id` dan filter di setiap query. Begitu ada relasi, celahnya bertambah: booking tenant A bisa menunjuk staf tenant B bila hanya `staff_id` yang diperiksa. Karena itu, relasi di modul ini selalu membawa `tenant_id`.

### Relasi di Prisma

Tabel `tenants`, `outlets`, dan `service_items` tetap seperti modul 23. Staf, pelanggan, booking, dan penghubung staf-layanan ditambahkan oleh migration ketiga.

```mermaid
erDiagram
    Tenant ||--o{ ServiceItem : memiliki
    Tenant ||--o{ Staff : memiliki
    Tenant ||--o{ Customer : memiliki
    Staff ||--o{ StaffService : mampu
    ServiceItem ||--o{ StaffService : dikerjakan
    Staff ||--o{ Booking : melayani
    ServiceItem ||--o{ Booking : dipesan
    Customer ||--o{ Booking : membuat
    Booking {
        uuid id PK
        uuid tenant_id FK
        uuid staff_id FK
        uuid service_id FK
        uuid customer_id FK
        timestamptz starts_at
        timestamptz blocked_until
        bigint price_idr
    }
    StaffService {
        uuid tenant_id PK
        uuid staff_id PK
        uuid service_id PK
    }
```

Relasi di Prisma ditulis di dua sisi. Sisi yang menyimpan foreign key memakai `@relation(fields, references)`. Sisi lawannya berupa array atau nilai opsional tanpa kolom di database: `Staff` memuat `bookings Booking[]`, `Booking` memuat `staff` beserta kolom `staffId`.

**Many-to-many** adalah relasi di mana satu staf bisa mengerjakan banyak layanan dan satu layanan bisa dikerjakan banyak staf. Database relasional tidak menyimpannya langsung. Yang disimpan adalah [tabel penghubung](../../../05-lampiran/glosarium.md#many-to-many) yang berisi pasangan id. Prisma menawarkan dua cara.

Cara pertama adalah relasi **implicit**: Anda menulis `services ServiceItem[]` di `Staff` dan `staff Staff[]` di `ServiceItem`, lalu Prisma membuat tabel `_ServiceItemToStaff` dengan dua kolom. Ringkas, tetapi tabelnya tidak bisa diberi kolom tambahan, namanya bukan pilihan Anda, dan yang terpenting di sini, tidak punya `tenant_id`.

```prisma
// File: antrerapi-data/prisma/compare/implicit.prisma
model Staff {
  id       String        @id @default(uuid(7)) @db.Uuid
  tenantId String        @map("tenant_id") @db.Uuid
  name     String        @db.VarChar(80)
  services ServiceItem[]

  @@map("staff")
}

model ServiceItem {
  id       String  @id @default(uuid(7)) @db.Uuid
  tenantId String  @map("tenant_id") @db.Uuid
  code     String  @db.VarChar(32)
  staff    Staff[]

  @@map("service_items")
}
```

Test `implicit many-to-many tidak punya tenant_id` membuktikan akibatnya: ia membuat DDL dari schema di atas dengan `prisma migrate diff`, memeriksa bahwa `_ServiceItemToStaff` tidak punya kolom `tenant_id`, lalu menghubungkan staf tenant A dengan layanan tenant B. Hasilnya diterima tanpa error, karena tidak ada yang bisa menolaknya.

Cara kedua adalah relasi **explicit**: tabel penghubung ditulis sebagai model biasa. Di AntreRapi namanya `StaffService`, dengan `tenantId` di primary key.

```prisma
// File: antrerapi-data/prisma/schema.prisma
// Explicit many-to-many: tabel penghubung adalah model biasa yang punya tenant_id.
model StaffService {
  tenantId   String      @map("tenant_id") @db.Uuid
  staffId    String      @map("staff_id") @db.Uuid
  serviceId  String      @map("service_id") @db.Uuid
  assignedAt DateTime    @default(now()) @map("assigned_at") @db.Timestamptz(6)
  staff      Staff       @relation(fields: [tenantId, staffId], references: [tenantId, id], onDelete: Cascade)
  service    ServiceItem @relation(fields: [tenantId, serviceId], references: [tenantId, id], onDelete: Cascade)

  @@id([tenantId, staffId, serviceId])
  @@index([tenantId, serviceId])
  @@map("staff_services")
}
```

Perhatikan `fields: [tenantId, staffId]` dan `references: [tenantId, id]`. Itulah **composite foreign key**: foreign key yang terdiri dari dua kolom. Agar PostgreSQL mau membuatnya, tabel yang dituju wajib punya unique constraint pada pasangan kolom yang sama, sehingga `Staff` dan `ServiceItem` mendeklarasikan `@@unique([tenantId, id])`. Pasangan itu redundan karena `id` sudah unik, tetapi tanpanya foreign key komposit tidak bisa dibuat.

```prisma
// File: antrerapi-data/prisma/schema.prisma
  @@unique([tenantId, code])
  // Target composite foreign key: baris anak wajib berasal dari tenant yang sama.
  @@unique([tenantId, id])
```

Migration menerjemahkannya menjadi constraint yang bisa Anda baca sendiri. Contohnya, booking hanya boleh menunjuk pelanggan dari tenant yang sama:

```sql
-- File: antrerapi-data/prisma/migrations/20261209000003_add_booking_relations/migration.sql
-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_customer_id_fkey" FOREIGN KEY ("tenant_id", "customer_id") REFERENCES "customers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
```

`relations.spec.ts` mengujinya dari tiga arah. Membuat booking dengan `staffId`, `serviceId`, atau `customerId` milik tenant lain ditolak dengan `P2003` (foreign key violation). `INSERT` lewat SQL biasa, melewati Prisma, ditolak PostgreSQL dengan error constraint `staff_services_tenant_id_service_id_fkey`. Nested write yang menyisipkan layanan tenant lain ke pembuatan staf gagal seluruhnya dan staf tidak tersimpan, karena satu nested write berjalan dalam satu transaksi.

Ada satu perilaku Prisma yang mengejutkan dan harus Anda ketahui. Pada relasi komposit, `connect` dengan `id` saja mengambil `tenantId` dari baris yang di-connect. Test berikut mengirim tiga id milik tenant `klinik-sehat` dan tidak menyebut tenant sama sekali.

```typescript
// File: antrerapi-data/test/relations.spec.ts
  it('connect berdasarkan id saja menulis booking ke tenant pemilik id, tanpa error', async () => {
    // Skenario: request untuk salon-melati, tetapi ketiga id di body milik klinik-sehat.
    const foreign = await foreignIds(klinik.id);
    const created = await t.prisma.booking.create({
      data: {
        code: 'NYASAR',
        ...bookingTimes,
        staff: { connect: { id: foreign.staffId } },
        service: { connect: { id: foreign.serviceId } },
        customer: { connect: { id: foreign.customerId } },
      },
      select: { tenantId: true },
    });
    expect(created.tenantId).toBe(klinik.id);
    // ...
  });
```

Booking berhasil dibuat, tetapi di tenant yang salah. Composite foreign key tidak menolaknya karena datanya konsisten: seluruh baris memang milik `klinik-sehat`. Pertahanannya ada di lapisan aplikasi: `connect` memakai kunci komposit `tenantId_id` dengan `tenantId` dari path URL, sehingga id milik tenant lain menghasilkan `P2025` (record tidak ditemukan). Test `connect yang menyertakan tenantId menolak id tenant lain` membuktikannya. Composite foreign key adalah jaring kedua, bukan pengganti filter tenant di kode.

### `include` vs `select`

Setelah relasi ada, Anda perlu cara mengambilnya. Prisma menyediakan dua opsi yang tidak bisa dipakai bersamaan di tingkat yang sama.

`include` mengambil semua kolom model itu, ditambah relasi yang Anda sebut. `select` mengambil hanya kolom yang Anda sebut, termasuk relasi bersarang. Perbedaannya terlihat di SQL. Test `include membawa semua kolom` merekam query kedua dari pengambilan booking beserta pelanggan.

Dengan `include: { customer: true }`:

```text
SELECT "customers"."id", "customers"."tenant_id", "customers"."name", "customers"."phone_e164", "customers"."created_at"
FROM "customers" WHERE ("customers"."id" IN ($1,$2,...) AND "customers"."tenant_id" IN ($7,$8,...)) OFFSET $13
```

Dengan `select: { code: true, customer: { select: { name: true } } }`:

```text
SELECT "customers"."id", "customers"."name", "customers"."tenant_id"
FROM "customers" WHERE ("customers"."id" IN ($1,$2,...) AND "customers"."tenant_id" IN ($7,$8,...)) OFFSET $13
```

Nomor telepon pelanggan tidak ikut dibaca pada versi kedua. Data yang tidak pernah dibaca tidak bisa bocor lewat response yang lupa disaring, dan itulah alasan daftar booking AntreRapi memakai `select` bersarang. Perhatikan juga bahwa Prisma menambahkan `tenant_id` ke kondisi `IN` karena relasinya komposit, dan mengirim `OFFSET` walau Anda tidak memakai `skip`.

Pakai `include` bila Anda memang butuh hampir semua kolom, misalnya di test atau skrip internal. Untuk response API, `select` lebih aman karena kontrak response ditulis eksplisit.

Selanjutnya, bagaimana Prisma menggabungkan relasi dengan induknya? Perintahnya diatur oleh `relationLoadStrategy`. Strategi `query` mengirim satu query per tingkat relasi lalu menggabungkan hasilnya di aplikasi. Strategi `join` meminta PostgreSQL menggabungkannya dalam satu query dengan `LATERAL JOIN` dan agregasi JSON. Dokumentasi Prisma 7 menyebut `relationLoadStrategy` masih berstatus preview dan memerlukan `previewFeatures = ["relationJoins"]`. Status itu diverifikasi langsung di project ini:

- Tanpa flag, `include` dengan dua tingkat relasi (`staff` → `serviceLinks` → `service`) menjalankan tiga query terpisah tanpa satu pun `JOIN`.
- Tanpa flag, memberi opsi `relationLoadStrategy: 'join'` membuat client menolak query dengan error yang menyebut `relationLoadStrategy`.
- Dengan flag aktif, query yang sama menjadi satu statement berisi `LEFT JOIN LATERAL`, dan `relationLoadStrategy: 'query'` mengembalikannya menjadi tiga query.

Project ini tidak mengaktifkan flag itu di client utama. Test membuat client kedua dari salinan schema (`prisma/compare/generate.mjs`) khusus untuk perbandingan. Alasannya tercatat di komentar skrip: di Prisma 7.10.1, preview feature dari blok generator kedua ikut berlaku di client utama.

Mana yang lebih baik? Tidak ada jawaban umum. Strategi `join` menghemat round trip, tetapi satu query besar dengan agregasi JSON bisa lebih berat bagi database daripada tiga query ringan yang masing-masing memakai index. Karena fiturnya preview, modul ini memakai strategi bawaan `query`, dan keputusan beralih ke `join` sebaiknya didasarkan pada pengukuran `EXPLAIN` atas query Anda sendiri.

> [!NOTE]
> **Yang baru di versi berikutnya:** dokumentasi utama Prisma kini mengacu ke Prisma ORM 8, dan versi 7 dipindahkan ke jalur `/orm/v7/`. Modul ini memakai Prisma 7.10.1 yang di-pin, jadi semua tautan referensi mengarah ke jalur v7. Cek catatan migrasi sebelum menaikkan versi mayor.

### N+1 dan solusinya

N+1 terjadi ketika Anda mengambil daftar dengan satu query, lalu menjalankan satu query tambahan untuk setiap baris. Sepuluh staf berarti sebelas query. Masalahnya tidak tampak pada tiga baris data seed, tetapi terasa di production, tempat setiap query membawa biaya round trip ke database.

```mermaid
flowchart TB
    subgraph Salah["N+1: 1 + N query"]
        A1["SELECT staf (10 baris)"] --> B1["SELECT booking staf 1"]
        A1 --> B2["SELECT booking staf 2"]
        A1 --> B3["... staf 10"]
    end
    subgraph Benar["include / select / in: 2 query"]
        A2["SELECT staf (10 baris)"] --> C1["SELECT booking WHERE staff_id IN (10 id)"]
    end
```

Test `n-plus-one.spec.ts` merekam setiap SQL lewat event `query` Prisma. Perekamnya adalah `PrismaService.onQuery()` yang meneruskan event ke pendengar, dan helper `recordQueries` mengembalikan daftar SQL selama sebuah pekerjaan berjalan. Dengan alat itu, klaim "jumlah query" menjadi angka, bukan perasaan.

```typescript
// File: antrerapi-data/test/n-plus-one.spec.ts
  it('query di dalam loop menjalankan 1 + N query', async () => {
    const queries = await recordQueries(t.prisma, async () => {
      for (const staff of await takeStaff()) {
        await t.prisma.booking.findMany({ where: { tenantId, staffId: staff.id }, take: 3 });
      }
    });
    expect(queries).toHaveLength(11);
  });
```

Ada tiga cara menghilangkan N+1, dan ketiganya diuji.

**Pertama, relasi lewat `include` atau `select`.** Prisma mengumpulkan semua id induk lalu mengirim satu query `WHERE staff_id IN (...)`. Jumlah query ditentukan oleh jumlah tingkat relasi, bukan jumlah baris: dua query untuk satu tingkat, tiga untuk dua tingkat. Daftar staf AntreRapi memakai pola ini.

```typescript
// File: antrerapi-data/src/staff/staff.service.ts
      this.prisma.staff.findMany({
        where,
        orderBy: { displayName: 'asc' },
        skip: (page - 1) * size,
        take: size,
        // Satu query tambahan per tingkat relasi, berapa pun jumlah stafnya.
        select: {
          id: true,
          displayName: true,
          serviceLinks: {
            select: { service: { select: { code: true } } },
            orderBy: { service: { code: 'asc' } },
          },
        },
      }),
```

**Kedua, filter `in`.** Bila Anda sudah punya daftar id, satu `findMany` dengan `{ in: ids }` sama efektifnya. Test membandingkan keduanya: `include` dan `in` sama-sama menghasilkan dua query, untuk sepuluh induk maupun lebih.

**Ketiga, dataloader bawaan `findUnique`.** Prisma menggabungkan beberapa `findUnique` yang dipicu dalam tick event loop yang sama menjadi satu query `IN`. Inilah yang membuat resolver GraphQL, yang memanggil `findUnique` per node, tetap murah. Syaratnya sempit dan test mengujinya dari tiga sisi:

```typescript
// File: antrerapi-data/test/n-plus-one.spec.ts
    const batched = await recordQueries(t.prisma, () =>
      Promise.all(ids.map((id) => t.prisma.staff.findUnique({ where: { id } }))),
    );
    expect(batched).toHaveLength(1);
    expect(batched[0]?.sql).toMatch(/"id" IN \(\$/);

    const findFirst = await recordQueries(t.prisma, () =>
      Promise.all(ids.map((id) => t.prisma.staff.findFirst({ where: { id } }))),
    );
    expect(findFirst).toHaveLength(10);
```

Sepuluh `findUnique` paralel menjadi satu query. Sepuluh `findFirst` paralel tetap sepuluh query, dan sepuluh `findUnique` yang di-`await` satu per satu dalam loop juga tetap sepuluh. Penggabungan hanya terjadi untuk `findUnique` yang berjalan bersamaan. Fluent API di atas `findUnique`, misalnya `findUnique({ where }).serviceLinks()`, ikut digabung. Library [DataLoader](../../../05-lampiran/glosarium.md#dataloader) terpisah baru diperlukan bila data tidak datang dari Prisma.

Hasil akhirnya diperiksa pada tingkat HTTP. Daftar booking, yang menampilkan nama staf, kode layanan, dan nama pelanggan, memakai lima query: satu untuk tenant, satu untuk booking, dan satu untuk setiap relasi. Angkanya tetap lima untuk sepuluh maupun seratus baris. Endpoint availability, yang mengambil staf berikut booking mereka, memakai empat query untuk satu staf maupun dua puluh staf.

### Pagination yang efisien

Daftar booking tidak boleh dikirim sekaligus. Cara paling dikenal adalah **offset pagination**: `?page=3&size=20` menjadi `skip: 40, take: 20`. Cara ini punya dua kelemahan.

Kelemahan pertama adalah biaya. Untuk melewati 90.000 baris, PostgreSQL tetap membaca 90.000 baris lalu membuangnya. Data di bawah adalah keluaran `EXPLAIN (ANALYZE, BUFFERS)` atas tabel dengan 100.000 booking milik satu tenant, dihasilkan oleh `sql/explain-pagination.sql`.

```text
--- OFFSET 90000
 Limit  (actual time=17.276..17.292 rows=20.00 loops=1)
   Buffers: shared hit=3516
   ->  Index Scan Backward using bookings_tenant_id_starts_at_id_idx on bookings
         (actual time=0.008..15.012 rows=90020.00 loops=1)
--- keyset
 Limit  (actual time=0.012..0.020 rows=20.00 loops=1)
   Buffers: shared hit=5
   ->  Index Scan Backward using bookings_tenant_id_starts_at_id_idx on bookings
         (actual time=0.012..0.018 rows=20.00 loops=1)
```

Offset dalam menyentuh 3.516 halaman buffer dan membaca 90.020 baris untuk menghasilkan 20. Keyset pada posisi yang sama menyentuh 5 halaman buffer dan membaca 20 baris. Angka waktu bergantung pada mesin Anda, tetapi jumlah buffer dan baris stabil.

Kelemahan kedua adalah ketepatan. Bila ada booking baru masuk saat pembaca berpindah dari halaman satu ke halaman dua, semua baris bergeser satu posisi dan baris terakhir halaman satu muncul lagi di halaman dua. Test `booking baru menggeser offset` membuktikannya: setelah sebuah booking ditambahkan, halaman kedua offset dimulai dengan baris yang sama dengan baris terakhir halaman pertama, sedangkan halaman kedua keyset tidak mengulang satu pun baris.

**Keyset pagination** (juga disebut cursor pagination) tidak menghitung posisi. Ia mengingat baris terakhir yang sudah dibaca dan meminta "baris sesudah ini". Ada tiga syarat agar benar.

**Syarat 1: urutan harus unik.** Kolom `starts_at` tidak unik, sebab banyak booking dimulai pukul 09.00. Bila cursor hanya menyimpan `starts_at`, baris kembar di batas halaman akan terlewat atau terulang. Solusinya adalah **tie-breaker**: kolom unik tambahan di urutan, yaitu `id`. Urutannya menjadi `starts_at DESC, id DESC`, dan cursor menyimpan keduanya. Test menelusuri 200 booking yang hanya punya 10 nilai `starts_at` dengan halaman berukuran 7, sehingga batas halaman jatuh di tengah nilai kembar, lalu memastikan daftar yang terkumpul sama persis dengan urutan penuh dari database.

**Syarat 2: kondisi harus bisa dipakai index.** Menulis "sesudah cursor" sebagai `starts_at < X OR (starts_at = X AND id < Y)` benar secara logika, tetapi planner tidak menjadikannya batas pencarian index. Hasilnya `Filter`, bukan `Index Cond`: PostgreSQL membaca semua baris dari awal, menyaringnya, lalu berhenti setelah dua puluh baris yang lolos. Pengukuran pada posisi baris ke-40.000 menunjukkan perbedaannya:

```text
--- OR saja
   ->  Index Only Scan Backward using bookings_tenant_id_starts_at_id_idx on bookings
         Index Cond: (tenant_id = '...'::uuid)
         Filter: ((starts_at < '...') OR ((starts_at = '...') AND (id < '...')))
         Rows Removed by Filter: 40001
         Buffers: shared hit=504
--- lte + OR
         Index Cond: ((tenant_id = '...'::uuid) AND (starts_at <= '...'))
         Filter: ((starts_at < '...') OR (id < '...'))
         Rows Removed by Filter: 1
         Buffers: shared hit=3 read=1
```

Menambahkan syarat `starts_at <= X` di samping `OR` memberi planner batas bawah untuk index. Itulah yang dilakukan `BookingService`. Syarat `lte` tampak berlebihan karena sudah tercakup oleh `OR`, tetapi fungsinya memang sebagai pagar, bukan filter.

```typescript
// File: antrerapi-data/src/booking/booking.service.ts
    if (query.cursor !== undefined) {
      const cursor = decodeBookingCursor(query.cursor);
      // Syarat lte terlihat berlebihan, tetapi inilah yang menjadi batas pencarian index.
      // OR sendirian hanya menjadi Filter: semua baris sebelum cursor tetap dibaca.
      conditions.push(
        { startsAt: { lte: cursor.startsAt } },
        { OR: [{ startsAt: { lt: cursor.startsAt } }, { id: { lt: cursor.id } }] },
      );
    }
```

Opsi `cursor` bawaan Prisma (`cursor: { id }, skip: 1`) tidak menolong di sini. Test mengukur bahwa ia juga membaca sedikitnya 40.000 baris sebelum cursor pada urutan ini. Untuk raw SQL tersedia bentuk yang lebih ringkas, yaitu perbandingan row value `(starts_at, id) < ($1, $2)`, yang oleh PostgreSQL dijadikan `Index Cond` langsung tanpa `Filter`. Itu yang dipakai `sql/explain-pagination.sql` di atas.

**Syarat 3: cursor adalah input dari client.** Cursor di AntreRapi adalah JSON `{"s": waktu, "i": id}` yang dikodekan Base64URL. Isinya bukan rahasia dan tidak mengandung `tenantId`, yang selalu diambil dari path. Namun cursor tetap harus diperiksa seketat parameter lain. Cursor yang rusak adalah kesalahan client, jadi jawabannya `400`, bukan `500`, dan bukan diam-diam kembali ke halaman pertama.

```typescript
// File: antrerapi-data/src/booking/booking-cursor.ts
export function decodeBookingCursor(raw: string): BookingCursor {
  // Cursor datang dari client, jadi diperiksa seketat input lain. Isinya bukan rahasia:
  // tenantId tidak ada di dalamnya dan selalu diambil dari path.
  if (/^[A-Za-z0-9_-]{1,200}$/.test(raw)) {
    try {
      const json: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
      const payload = payloadSchema.parse(json);
      return { startsAt: new Date(payload.s), id: payload.i };
    } catch {
      // Jatuh ke 400 di bawah.
    }
  }
  throw new BadRequestException('cursor tidak valid.');
}
```

Test mengirim empat belas cursor rusak: string kosong, `abc`, `%00`, JSON `{}`, `null`, tanggal tidak ada (`2026-02-30`), tahun `0000`, id berisi `1 OR 1=1`, field tambahan, dan panjang di atas 200 karakter. Semuanya dijawab `400`, begitu pula `limit=0`, `status=confirmed` (huruf kecil), `from=2026-02-30`, atau `from` sesudah `to`.

Server mengambil `limit + 1` baris untuk tahu apakah masih ada halaman berikutnya tanpa `COUNT(*)` yang mahal, sehingga halaman terakhir yang pas penuh tidak menghasilkan cursor palsu. Kolom `starts_at` dideklarasikan `Timestamptz(3)`, presisi milidetik seperti `Date` JavaScript. Test `kolom mikrodetik` membuktikan alasannya: kolom berpresisi mikrodetik yang dibaca sebagai `Date` kehilangan tiga digit terakhir, sehingga cursor menunjuk baris yang sama dan halaman berikutnya mengulangnya.

Keyset punya harga: Anda tidak bisa melompat ke halaman ke-37 dan tidak mendapat total baris yang murah. Untuk daftar yang digulir terus, itu wajar. Untuk tabel admin yang butuh nomor halaman, [offset pagination](../../../05-lampiran/glosarium.md#offset-pagination) pada data kecil tetap masuk akal, dan itulah yang dipakai endpoint daftar staf dan pelanggan.

### TypedSQL dan `$queryRaw` (dan bahaya SQL injection)

Prisma Client tidak bisa mengekspresikan semuanya. Rekap pendapatan per hari lokal per staf memerlukan `GROUP BY`, `to_char`, dan konversi zona waktu. Untuk itu Prisma menyediakan SQL mentah. Ada tiga bentuk dengan tingkat keamanan berbeda.

**`$queryRaw` sebagai tagged template.** Bentuk ini aman karena nilai yang disisipkan lewat `${...}` dikirim sebagai parameter terpisah, bukan digabung ke teks SQL. Test merekam SQL yang sampai ke database:

```typescript
// File: antrerapi-data/test/raw-sql.spec.ts
  it('tagged template mengirim nilai sebagai parameter, bukan bagian teks SQL', async () => {
    const queries = await recordQueries(t.prisma, () =>
      t.prisma.$queryRaw`SELECT id FROM customers WHERE name = ${PAYLOAD}`,
    );
    expect(queries[0]?.sql).toBe('SELECT id FROM customers WHERE name = $1');
    expect(queries[0]?.params).toEqual([PAYLOAD]);
  });
```

Teks SQL tetap `name = $1`, dan payload serangan `' OR '1'='1` hanya menjadi isi parameter. Tidak ada jalan bagi payload itu untuk mengubah struktur query.

**`$queryRawUnsafe` dengan string yang digabung.** Namanya sudah memberi peringatan. Test yang sama membuktikan kerusakannya. Dengan payload yang sama, gabungan string menjalankan `... AND name = '' OR '1'='1'`, kondisi yang selalu benar dan yang melewati filter `tenant_id`, sehingga empat pelanggan dari dua tenant ikut terbaca. Versi tagged template dengan payload yang sama mengembalikan nol baris. `$queryRawUnsafe` aman hanya bila SQL berupa konstanta dan nilai dikirim sebagai argumen terpisah (`$1`, `$2`), dan test juga memeriksa bentuk itu.

Bahayanya lebih dari membaca data. Test lain membuat tabel `victim`, lalu mengirim input `x'; DELETE FROM victim; --` ke `$queryRawUnsafe` tanpa parameter. Query itu gagal dengan error, tetapi tabelnya sudah kosong. Tanpa parameter, driver mengirim seluruh teks sebagai satu pesan sehingga statement kedua ikut dieksekusi. Penyerang tidak butuh hasil yang rapi, cukup efek samping.

**`Prisma.sql` dan `Prisma.join`.** Query dinamis, yang kondisinya bergantung pada input, tetap bisa aman bila disusun dari potongan `Prisma.Sql`. Potongan itu bisa disisipkan ke template lain, dan nilai di dalamnya tetap menjadi parameter. Pencarian pelanggan AntreRapi memakai pola ini:

```typescript
// File: antrerapi-data/src/customer/customer-search.query.ts
// Nama kolom dan arah urut tidak bisa menjadi parameter. Pilih dari daftar tetap.
const ORDER_BY: Record<CustomerSort, Prisma.Sql> = {
  name: Prisma.sql`c.name ASC, c.id ASC`,
  visits: Prisma.sql`visit_count DESC, c.name ASC, c.id ASC`,
};

/** % dan _ dari pengguna harus dicari sebagai teks biasa, bukan wildcard. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function customerFilter({ tenantId, search }: CustomerSearchParams): Prisma.Sql {
  // Raw query tidak mewarisi filter apa pun: tenant_id wajib ditulis sendiri.
  const tenant = Prisma.sql`c.tenant_id = ${tenantId}::uuid`;
  return search ? Prisma.sql`${tenant} AND c.name ILIKE ${`%${escapeLike(search)}%`}` : tenant;
}
```

Tiga pelajaran ada di sini. Pertama, nama kolom dan arah urut tidak bisa menjadi parameter: `ORDER BY ${'name'}` menghasilkan `ORDER BY $1`, yang mengurutkan berdasarkan konstanta, yaitu tidak mengurutkan apa pun. Karena itu urutan dipilih dari daftar tetap, dan `sort` di luar daftar ditolak controller dengan `400`. Kedua, `%` dan `_` dalam pola `ILIKE` adalah wildcard. Pengguna yang mengetik `%` tidak boleh mendapat semua pelanggan, jadi `escapeLike` menetralkannya. Ketiga, raw query tidak mewarisi isolasi tenant apa pun dari Prisma Client. Filter `tenant_id` harus ditulis sendiri di setiap query, dan test memeriksa bahwa pelanggan `klinik-sehat` tidak muncul di daftar `salon-melati`.

`Prisma.join` menolak array kosong dengan error, jadi kasus itu harus ditangani sebelum memanggilnya (Latihan 3).

**Tipe hasil raw query.** Hasil raw query tidak memakai tipe model Prisma. Test `tipe hasil` memeriksa apa yang benar-benar terjadi:

| Ekspresi SQL | Tipe di JavaScript | Catatan |
|---|---|---|
| `count(*)` | `bigint` | `JSON.stringify` melempar error, konversi eksplisit wajib |
| `count(*)::int` | `number` | cast di SQL menghindari `bigint` |
| `sum(price_idr)` (kolom `bigint`) | `Prisma.Decimal` | PostgreSQL mengubah `sum(bigint)` menjadi `numeric` |
| `sum(price_idr)::bigint` | `bigint` | uang tetap bilangan bulat |
| `timestamptz` | `Date` | |
| `tstzrange` | error | tipe yang tidak dikenal Prisma harus di-cast, misalnya `::text` |

Daftar pelanggan memetakan `visit_count` dari `bigint` ke `number` dengan `Number(...)`, dan semua uang dikirim sebagai string dari `bigint` agar tidak kehilangan presisi.

**TypedSQL** mengganti pengetikan manual itu dengan tipe yang dihasilkan dari SQL. Anda menulis file `.sql` di `prisma/sql/`, dan `prisma generate --sql` memeriksanya terhadap database lalu menghasilkan fungsi bertipe. Fiturnya berstatus preview dan memerlukan `previewFeatures = ["typedSql"]` di generator.

```sql
-- File: antrerapi-data/prisma/sql/dailyBookingReport.sql
-- Rekap booking per hari lokal dan per staf. Dipanggil lewat TypedSQL.
-- @param {String} $1:tenantId
-- @param {String} $2:timeZone
-- @param {DateTime} $3:from
-- @param {DateTime} $4:until
SELECT
  to_char(b.starts_at AT TIME ZONE $2, 'YYYY-MM-DD') AS day,
  s.id AS staff_id,
  s.display_name AS staff_name,
  count(*) AS total_bookings,
  sum(b.price_idr)::bigint AS revenue_idr
FROM bookings b
JOIN staff s ON s.tenant_id = b.tenant_id AND s.id = b.staff_id
WHERE b.tenant_id = $1::uuid
  AND b.starts_at >= $3
  AND b.starts_at < $4
  AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
GROUP BY 1, s.id, s.display_name
ORDER BY 1, s.display_name, s.id
```

Komentar `@param` memberi nama dan tipe pada parameter posisi. Hasil generate (`src/generated/prisma/sql/dailyBookingReport.ts`) menyebut tipe baris: `staff_id: string`, `total_bookings: bigint | null`, `revenue_idr: bigint | null`. Perhatikan `| null` pada hasil ekspresi dan agregat: Prisma tidak bisa memastikan bahwa ekspresi itu tidak pernah menghasilkan `NULL`, sehingga controller menanganinya.

```typescript
// File: antrerapi-data/src/report/report.controller.ts
    const rows = await this.prisma.$queryRawTyped(
      dailyBookingReport(
        tenant.id,
        tenant.timezone,
        startOfLocalDay(from, tenant.timezone),
        startOfLocalDay(to, tenant.timezone, 1),
      ),
    );
    // TypedSQL menandai hasil ekspresi dan agregat sebagai boleh null.
    return rows.map((row) => ({
      day: row.day ?? '',
      staffId: row.staff_id,
      staffName: row.staff_name,
      totalBookings: Number(row.total_bookings ?? 0n),
      revenueIdr: (row.revenue_idr ?? 0n).toString(),
    }));
```

Dua catatan operasional. `prisma generate --sql` butuh database yang migration-nya sudah diterapkan, karena Prisma menanyakan tipe kolom ke PostgreSQL; urutannya `migrate deploy` lebih dulu, baru `generate`. Lalu, TypedSQL mencegah salah ketik nama kolom tetapi tidak mengisi filter tenant: `tenant_id` tetap parameter pertama, dan controller mengambilnya dari path.

Dua jebakan sesi koneksi juga terbukti lewat test. Raw query dan TypedSQL tidak diberi nama schema oleh adapter, sehingga `SELECT count(*) FROM tenants` gagal dengan "relation does not exist" bila hanya opsi `{ schema }` adapter yang di-set; solusinya `search_path` pada koneksi. Zona waktu sesi juga harus UTC: client bersesi `Asia/Jakarta` membaca `startsAt` bergeser tujuh jam. `createPrismaPgConnection` mengunci keduanya.

### Index dan EXPLAIN ANALYZE

Index adalah struktur terpisah yang membantu PostgreSQL menemukan baris tanpa membaca seluruh tabel, seperti daftar isi buku. Tanpa index yang cocok, PostgreSQL membaca semua baris (Seq Scan) atau menelusuri index yang urutannya tidak cocok dan menyaring baris satu per satu.

**`EXPLAIN`** menampilkan rencana yang dipilih planner. **`EXPLAIN (ANALYZE, BUFFERS)`** menjalankan query dan menambahkan angka nyata: waktu, jumlah baris, dan jumlah halaman 8 kB yang disentuh (`Buffers`). Untuk membandingkan sebelum dan sesudah, `Buffers` lebih bisa dipercaya daripada milidetik karena tidak terpengaruh beban mesin.

Bagian yang dibaca dari rencana:

- **Jenis node**: `Seq Scan` membaca seluruh tabel, `Index Scan` menelusuri index lalu mengambil baris dari tabel, dan `Index Only Scan` cukup dari index.
- **`Index Cond`**: syarat yang dipakai untuk menentukan rentang di index. Ini yang Anda inginkan.
- **`Filter`** dan **`Rows Removed by Filter`**: syarat yang dicek baris demi baris sesudah baris dibaca. Angka besar di sini adalah tanda pekerjaan sia-sia.
- **`Buffers: shared hit/read`**: halaman dari cache (`hit`) atau dari disk (`read`).

Query riwayat satu pelanggan adalah contoh yang bagus, karena foreign key `customer_id` sengaja belum di-index. Berikut rencananya pada tabel dengan 100.000 booking per tenant:

```text
 Limit  (actual time=0.035..2.075 rows=10.00 loops=1)
   Buffers: shared hit=704
   ->  Index Scan Backward using bookings_tenant_id_starts_at_id_idx on bookings
         Index Cond: (tenant_id = '...'::uuid)
         Filter: (customer_id = '...'::uuid)
         Rows Removed by Filter: 17990
```

PostgreSQL memakai index daftar booking (`tenant_id, starts_at, id`) karena urutannya sudah sesuai `ORDER BY`, lalu menyaring `customer_id` baris demi baris. Untuk menemukan sepuluh booking milik satu pelanggan, ia membuang 17.990 baris orang lain dan menyentuh 704 halaman. Pelanggan yang jarang datang membuat angka ini lebih buruk.

Solusinya adalah index `(tenant_id, customer_id, starts_at)`. Urutan kolom penting: kolom yang dibandingkan dengan `=` di depan, kolom urutan di belakang. Index multikolom bisa dipakai bila syarat mencakup kolom terdepan, dan berhenti berguna pada kolom pertama yang tidak dipakai. Setelah Anda menambahkannya di Praktik, rencananya menjadi:

```text
 Limit  (actual time=0.142..0.143 rows=10.00 loops=1)
   Buffers: shared hit=20 read=3
   ->  Incremental Sort
         Sort Key: starts_at DESC, id DESC
         Presorted Key: starts_at
         ->  Index Scan Backward using bookings_tenant_id_customer_id_starts_at_idx on bookings
               Index Cond: ((tenant_id = '...'::uuid) AND (customer_id = '...'::uuid))
```

Nilai `Rows Removed by Filter` hilang, `Buffers` turun dari 704 menjadi 23, dan syarat `customer_id` berpindah ke `Index Cond`. Node `Incremental Sort` muncul karena urutan akhir memakai `id` sebagai tie-breaker yang tidak ada di index, tetapi ia hanya mengurutkan kelompok kecil dan murah.

**Foreign key tidak otomatis ter-index di PostgreSQL.** Primary key dan unique constraint selalu punya index, tetapi sisi yang menunjuk (kolom foreign key di tabel anak) tidak. Akibatnya, mencari semua booking milik satu pelanggan atau layanan, dan menghapus pelanggan (PostgreSQL harus memeriksa tabel anak), lambat pada tabel besar. Test `foreign key customer dan service belum punya index pendukung` menanyakan katalog PostgreSQL dan menemukan dua constraint tanpa index, `bookings_tenant_id_customer_id_fkey` dan `bookings_tenant_id_service_id_fkey`. Foreign key staf sudah tercakup index availability.

Index punya biaya. Index baru tadi berukuran 11 MB pada 200.000 booking, dan setiap `INSERT` dan `UPDATE` harus memperbarui semua index tabel itu. Tambahkan index untuk query yang nyata dan sering, bukan untuk semua kolom.

Query availability, yang paling penting di AntreRapi, menunjukkan sisi lain. Ia mengambil booking per staf pada satu hari. Index `(tenant_id, staff_id, starts_at)` sudah ada, tetapi hanya berguna bila query-nya punya batas atas **dan** bawah pada `starts_at`. Karena sebuah booking bisa dimulai sebelum tengah malam dan memblokir staf sampai sesudahnya, kondisi alaminya hanya `blocked_until > awal hari`, yang tidak membatasi index sama sekali. Solusinya adalah batas bawah buatan: sebuah CHECK constraint di migration menjamin `blocked_until <= starts_at + 10 jam`, sehingga booking yang relevan pasti mulai sesudah `awal hari - 10 jam`.

```typescript
// File: antrerapi-data/src/availability/availability.service.ts
        bookings: {
          where: {
            status: { in: BLOCKING_STATUSES },
            // Batas bawah startsAt membuat index hanya membaca booking di sekitar hari itu.
            // Tanpanya, seluruh riwayat staf dibaca lalu disaring.
            startsAt: {
              gte: new Date(dayStart.getTime() - MAX_BLOCK_MINUTES * 60_000),
              // Jeda sebuah slot boleh melewati tengah malam.
              lt: new Date(dayEnd.getTime() + MAX_BUFFER_MINUTES * 60_000),
            },
            blockedUntil: { gt: dayStart },
          },
          select: { startsAt: true, blockedUntil: true },
        },
```

Test `availability hanya menyentuh booking di sekitar hari yang diminta` menjalankan SQL asli endpoint di bawah `EXPLAIN`, lalu SQL yang sama dengan batas bawah dimundurkan ke tahun 2000. Versi terbatas menyaring kurang dari 500 baris dan menyentuh kurang dari 100 buffer untuk dua puluh staf; versi tanpa batas bawah menyaring lebih dari 20.000 baris dan menyentuh lebih dari dua puluh kali lipat buffer. Konstanta `MAX_BLOCK_MINUTES = 600` sengaja sama dengan CHECK di database: bila salah satu berubah tanpa yang lain, hasil availability bisa salah.

## Praktik

Project contoh ada di [`kode/antrerapi-data`](kode/README.md). Semua perintah memakai PowerShell 7 dan dijalankan dari folder `kode\antrerapi-data` kecuali disebut lain.

### Langkah 1 · Nyalakan PostgreSQL 19

Dari folder `infra/`:

```powershell
docker compose --profile postgres up -d
docker compose --profile postgres ps
```

Hasil yang diharapkan: service `postgres` berstatus `healthy`. Modul ini memakai database `belajar` dengan schema berawalan `m24_`.

### Langkah 2 · Pasang dependency, terapkan migration, dan generate client

Salin `.env.example` menjadi `.env`, lalu ganti placeholder password dengan password PostgreSQL Anda (default `infra/`: `postgres`).

```powershell
Copy-Item .env.example .env
pnpm install
pnpm run prisma:migrate:deploy
pnpm run prisma:generate
pnpm run build
```

Urutannya penting: `prisma generate --sql` menanyakan tipe kolom ke database, sehingga migration harus sudah diterapkan. `migrate deploy` membuat schema `m24_demo` bila belum ada dan menerapkan tiga migration. `prisma:generate` menghasilkan client utama dengan TypedSQL di `src/generated/prisma` serta dua client pembanding (`joins` dan `implicit`). Hasil yang diharapkan: tiga pesan `Generated Prisma Client (7.10.1)`.

### Langkah 3 · Seed data dan jalankan aplikasi

```powershell
pnpm run prisma:seed
pnpm run prisma:seed:bulk
pnpm start
```

`prisma:seed` mengisi dua tenant kecil (`salon-melati` dan `klinik-sehat`). `prisma:seed:bulk` menambahkan dua tenant uji beban dengan masing-masing 100.000 booking agar `EXPLAIN` punya data cukup. Keduanya aman diulang karena memakai `upsert` atau `ON CONFLICT DO NOTHING`. Hasil yang diharapkan: `Seed AntreRapi selesai.` dan `Seed volume selesai. Total baris bookings: 200007`.

Dari terminal lain:

```powershell
curl.exe "http://localhost:3000/api/v1/tenants/salon-melati/bookings?limit=2"
curl.exe "http://localhost:3000/api/v1/tenants/salon-melati/staff"
curl.exe "http://localhost:3000/api/v1/tenants/salon-melati/reports/daily?from=2026-12-09&to=2026-12-10"
curl.exe -i "http://localhost:3000/api/v1/tenants/salon-melati/bookings?cursor=abc"
```

Permintaan pertama mengembalikan dua booking terbaru berikut `nextCursor` (dipersingkat):

```text
{"data":[{"code":"SM-0003","status":"PENDING_PAYMENT","startsAt":"2026-12-10T06:00:00.000Z","priceIdr":"120000","staffName":"Ayu Lestari","serviceCode":"CREAMBATH","customerName":"Fitri Contoh",...},{"code":"SM-0002",...}],"nextCursor":"eyJzIjoiMjAyNi0xMi0xMFQwMzow..."}
```

Permintaan kedua mengembalikan tiga staf dengan `serviceCodes` masing-masing. Permintaan ketiga mengembalikan empat baris rekap (`revenueIdr` bertipe string). Permintaan keempat dijawab:

```text
HTTP/1.1 400 Bad Request
...
{"message":"cursor tidak valid.","error":"Bad Request","statusCode":400}
```

Endpoint `availability` hanya menjawab tanggal dari hari ini sampai 60 hari ke depan. Bila Anda membaca setelah 10 Desember 2026, jawabannya `"staff":[]` untuk tanggal seed; test availability membekukan jamnya lewat `Clock` palsu. Hentikan server dengan `Ctrl+C`.

### Langkah 4 · Lihat query yang dikirim Prisma

Test `n-plus-one.spec.ts` dan `relations.spec.ts` adalah cara tercepat melihat jumlah dan bentuk query. Jalankan keduanya:

```powershell
pnpm exec vitest run test/n-plus-one.spec.ts test/relations.spec.ts
```

Hasil yang diharapkan: seluruh test di dua file itu lulus. Buka `n-plus-one.spec.ts`, ubah `toHaveLength(11)` pada test loop menjadi `toHaveLength(2)`, jalankan ulang, dan lihat test itu gagal dengan angka 11 yang sebenarnya. Kembalikan angkanya. Test yang tidak bisa dibuat gagal tidak membuktikan apa-apa.

### Langkah 5 · Ukur query yang lambat dengan EXPLAIN

Skrip `sql/explain-customer-history.sql` mengambil satu pelanggan dari tenant uji beban lalu menjalankan `EXPLAIN (ANALYZE, BUFFERS)` atas riwayat booking-nya. Di PowerShell, operator `<` tidak tersedia, jadi isi file dialirkan lewat pipeline:

```powershell
Get-Content sql\explain-customer-history.sql | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar
```

Hasil yang diharapkan: rencana seperti di bagian Konsep, dengan `Filter: (customer_id = ...)` dan `Rows Removed by Filter` di kisaran belasan ribu. Catat angka `Buffers` Anda.

Skrip `sql/explain-pagination.sql` membandingkan offset 90.000 dengan keyset pada posisi yang sama dan dijalankan dengan cara yang sama.

### Langkah 6 · Tulis migration index Anda sendiri

Sekarang perbaiki query yang lambat tadi. Buka `prisma/schema.prisma`, cari model `Booking`, dan tambahkan satu baris `@@index` di antara index yang sudah ada dan `@@map`:

```prisma
// File: antrerapi-data/prisma/schema.prisma
  @@index([tenantId, staffId, startsAt])
  // Riwayat booking satu pelanggan, terbaru dulu.
  @@index([tenantId, customerId, startsAt])
  @@map("bookings")
```

Minta Prisma menulis SQL-nya tanpa langsung menerapkannya:

```powershell
pnpm exec prisma migrate dev --create-only --name add_booking_customer_index
```

Prisma membuat folder `prisma/migrations/<timestamp>_add_booking_customer_index/`. Buka `migration.sql` di dalamnya. Isinya satu statement:

```sql
-- File: antrerapi-data/prisma/migrations/<timestamp>_add_booking_customer_index/migration.sql
CREATE INDEX "bookings_tenant_id_customer_id_starts_at_idx" ON "bookings"("tenant_id", "customer_id", "starts_at");
```

Terapkan, perbarui statistik, dan ukur ulang:

```powershell
pnpm exec prisma migrate dev
docker exec belajar-backend-postgres-1 psql -U postgres -d belajar -c "ANALYZE m24_demo.bookings"
Get-Content sql\explain-customer-history.sql | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar
```

Hasil yang diharapkan: `migrate dev` menerapkan satu migration dan menjawab `Your database is now in sync with your schema`. Menjalankannya sekali lagi menjawab `Already in sync`. Rencana baru memakai `bookings_tenant_id_customer_id_starts_at_idx`, tanpa `Rows Removed by Filter`, dan `Buffers` turun dari ratusan menjadi puluhan. Bandingkan dengan angka yang Anda catat di langkah 5.

Test `explain.spec.ts` menghapus index dengan nama default ini di schema sementaranya agar kondisi "sebelum index" tetap bisa diukur, sehingga migration Anda tidak merusak test. Kembalikan folder migration dan `schema.prisma` bila Anda ingin project seperti semula, atau simpan sebagai bagian dari capstone.

### Langkah 7 · Jalankan seluruh verifikasi

Dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Skrip menjalankan `migrate deploy` dan `generate` ke schema sementara, typecheck, build, audit gaya ESM, smoke test HTTP (termasuk `prisma db seed` dan TypedSQL), 82 test `antrerapi-data`, 16 test solusi, lalu memastikan tidak ada schema `m24_nest_*` tersisa. Hasil yang diharapkan:

```text
SEMUA LULUS (10/10 pemeriksaan Modul 24 NestJS).
```

Bersihkan data demo bila sudah selesai:

```powershell
docker exec belajar-backend-postgres-1 psql -U postgres -d belajar -c "DROP SCHEMA m24_demo CASCADE"
```

## Konvensi & best practice production

- **Ukur dulu, optimalkan kemudian.** Aktifkan log query (di project ini lewat event `query` pada `PrismaService`), cari query paling sering atau paling lama, lalu periksa dengan `EXPLAIN (ANALYZE, BUFFERS)` atas data seukuran production.
- **Satu relasi, satu tenant.** Setiap tabel anak membawa `tenant_id` dan foreign key komposit ke induknya, sehingga isolasi tenant dijamin database, bukan hanya disiplin kode.
- **`select` untuk response, `include` untuk internal.** Kolom baru tidak ikut terkirim tanpa disadari.
- **Test yang menghitung query.** Satu test dengan `recordQueries` per endpoint daftar mencegah N+1 kembali lewat refactor. Pastikan test itu bisa gagal: ubah angka ekspektasinya sekali untuk melihatnya merah.
- **Pagination dengan batas.** Setiap daftar punya `limit` maksimum, dan parameter di luar batas dijawab `400`.
- **Raw SQL sebagai kasus khusus yang terdokumentasi.** Pakai tagged template atau `Prisma.sql`, selalu dengan filter `tenant_id` eksplisit dan test lintas tenant.
- **Index lewat migration.** Index ditambahkan sebagai file migration yang di-review. Di tabel besar, `CREATE INDEX` biasa mengunci penulisan selama pembuatan; `CREATE INDEX CONCURRENTLY` menghindarinya tetapi tidak boleh dijalankan di dalam blok transaksi, jadi periksa cara migration Anda dieksekusi sebelum tabel menjadi besar.

> [!IMPORTANT]
> **Di production:** jalankan `EXPLAIN (ANALYZE, BUFFERS)` pada data seukuran production, bukan database lokal berisi seratus baris: pada tabel kecil, Seq Scan memang pilihan terbaik. Ingat bahwa `EXPLAIN ANALYZE` benar-benar mengeksekusi query. Untuk `INSERT`, `UPDATE`, atau `DELETE`, bungkus dalam transaksi yang di-rollback, atau jalankan di replika.

> [!CAUTION]
> **Keamanan:** raw query adalah satu-satunya tempat Prisma tidak membantu isolasi tenant maupun pencegahan SQL injection otomatis. Tinjau setiap pemakaian `$queryRawUnsafe` dan `$executeRawUnsafe` di code review seperti Anda meninjau perubahan hak akses.

## Kesalahan umum (anti-pattern)

### 1. Mengambil relasi di dalam loop

```typescript
// File: antrerapi-data/src/staff/staff.service.ts (salah)
// Pseudo-code, tidak untuk dijalankan
const staff = await this.prisma.staff.findMany({ where: { tenantId } });
const result = [];
for (const member of staff) {
  const links = await this.prisma.staffService.findMany({
    where: { tenantId, staffId: member.id },
  });
  result.push({ ...member, serviceCount: links.length });
}
```

Akibatnya: satu query untuk daftar ditambah satu per staf, dan waktunya naik linear mengikuti data. Test di `n-plus-one.spec.ts` mengukur pola ini: 11 query untuk 10 induk. Perbaikannya ada di `StaffDirectoryService.list`, yang meminta relasi lewat `select` bersarang sehingga jumlah query hanya mengikuti kedalaman relasi.

```typescript
// File: antrerapi-data/src/staff/staff.service.ts
        select: {
          id: true,
          displayName: true,
          serviceLinks: {
            select: { service: { select: { code: true } } },
            orderBy: { service: { code: 'asc' } },
          },
        },
```

### 2. Menggabungkan string ke `$queryRawUnsafe`

```typescript
// File: antrerapi-data/src/customer/customer-search.query.ts (salah)
// Pseudo-code, tidak untuk dijalankan
const rows = await prisma.$queryRawUnsafe(
  `SELECT id, name FROM customers WHERE tenant_id = '${tenantId}' AND name ILIKE '%${search}%'`,
);
```

Akibatnya: input `' OR '1'='1` mengubah kondisi menjadi selalu benar dan melewati filter tenant, sehingga pelanggan semua tenant terbaca. Test `$queryRawUnsafe dengan string yang digabung membocorkan pelanggan semua tenant` mereproduksinya. Perbaikannya adalah template tag dengan `Prisma.sql`, ditambah pelolosan karakter wildcard.

```typescript
// File: antrerapi-data/src/customer/customer-search.query.ts
function customerFilter({ tenantId, search }: CustomerSearchParams): Prisma.Sql {
  // Raw query tidak mewarisi filter apa pun: tenant_id wajib ditulis sendiri.
  const tenant = Prisma.sql`c.tenant_id = ${tenantId}::uuid`;
  return search ? Prisma.sql`${tenant} AND c.name ILIKE ${`%${escapeLike(search)}%`}` : tenant;
}
```

> [!WARNING]
> **Jebakan:** validasi input dengan regex bukan pengganti parameter. Daftar karakter terlarang selalu punya celah, sedangkan parameter memisahkan data dari struktur SQL secara mutlak.

### 3. Keyset tanpa tie-breaker, atau dengan `OR` saja

```typescript
// File: antrerapi-data/src/booking/booking.service.ts (salah)
// Pseudo-code, tidak untuk dijalankan
const rows = await this.prisma.booking.findMany({
  where: { tenantId, startsAt: { lt: cursor.startsAt } },
  orderBy: { startsAt: 'desc' },
  take: query.limit,
});
```

Akibatnya: semua booking yang berbagi `startsAt` dengan baris terakhir halaman ikut terlewat, karena `lt` membuang seluruh nilai kembar, padahal sebagian belum terbaca. Menambahkan `OR` dengan `id` memperbaiki ketepatannya tetapi menjadikan kondisi itu `Filter`: pada posisi ke-40.000, 40.001 baris dibaca dan dibuang, seperti terukur di bagian Konsep. Versi yang benar memakai `id` sebagai tie-breaker dan menambah syarat `lte` sebagai batas index.

```typescript
// File: antrerapi-data/src/booking/booking.service.ts
      conditions.push(
        { startsAt: { lte: cursor.startsAt } },
        { OR: [{ startsAt: { lt: cursor.startsAt } }, { id: { lt: cursor.id } }] },
      );
```

### 4. Menganggap `connect` dengan id saja aman lintas tenant

```typescript
// File: antrerapi-data/src/booking/booking.service.ts (salah)
// Pseudo-code, tidak untuk dijalankan
await this.prisma.booking.create({
  data: {
    code,
    startsAt,
    endsAt,
    blockedUntil,
    priceIdr,
    staff: { connect: { id: body.staffId } },
    service: { connect: { id: body.serviceId } },
    customer: { connect: { id: body.customerId } },
  },
});
```

Akibatnya: bila ketiga ID di body (`staffId`, `serviceId`, dan `customerId`) sama-sama milik tenant lain sementara `tenantId` tidak ikut dikunci pada `connect`, Prisma menulis booking ke tenant pemilik ketiga ID tersebut tanpa error, dan booking "menghilang" dari tenant yang meminta (bila hanya sebagian ID milik tenant lain, composite foreign key di database menolaknya). Perbaikannya, yang diuji di test `connect yang menyertakan tenantId menolak id tenant lain (P2025)`, adalah `connect` dengan kunci komposit yang membawa `tenantId` dari path, sehingga id tenant lain menghasilkan `P2025`.

```typescript
// File: antrerapi-data/test/relations.spec.ts
        staff: { connect: { tenantId_id: { tenantId, id: foreign.staffId } } },
        service: { connect: { tenantId_id: { tenantId, id: foreign.serviceId } } },
        customer: { connect: { tenantId_id: { tenantId, id: foreign.customerId } } },
```

### 5. Menganggap foreign key otomatis ter-index

```prisma
// File: solusi/latihan-4/prisma/schema.prisma (salah)
// Pseudo-code, tidak untuk dijalankan
model Visit {
  id         String   @id @default(uuid(7)) @db.Uuid
  tenantId   String   @map("tenant_id") @db.Uuid
  customerId String   @map("customer_id") @db.Uuid
  visitedAt  DateTime @map("visited_at") @db.Timestamptz(3)
  customer   Customer @relation(fields: [tenantId, customerId], references: [tenantId, id], onDelete: Cascade)

  @@map("visits")
}
```

Akibatnya: riwayat satu pelanggan membaca ribuan baris orang lain, dan menghapus pelanggan memaksa PostgreSQL memindai seluruh tabel `visits`. Latihan 4 mengukurnya. Perbaikannya adalah index pada kolom foreign key, dengan kolom urutan di belakang:

```prisma
// File: solusi/latihan-4/prisma/schema.prisma
  // Ditambahkan Latihan 4: riwayat kunjungan satu pelanggan, terbaru dulu.
  @@index([tenantId, customerId, visitedAt])
  @@map("visits")
```

## Di dunia nyata

Pada SaaS booking multi-tenant, kebocoran data lintas tenant hampir selalu berasal dari satu tempat: query atau relasi yang lupa menyertakan `tenant_id`. Tim yang serius menambahkan jaring kedua di database, lewat foreign key komposit seperti di modul ini atau lewat row-level security, supaya satu baris kode yang lupa tidak langsung menjadi kebocoran.

Masalah performanya juga berpola. Halaman daftar yang lancar saat peluncuran melambat enam bulan kemudian ketika tabel booking melewati jutaan baris. Penyebabnya biasanya offset pagination yang makin dalam, filter tanpa index pendukung, atau N+1 yang terselip di serializer. Kebiasaan yang membantu adalah memasukkan jumlah query dan satu rencana `EXPLAIN` ke review setiap endpoint daftar baru, serta menyalakan pencatatan query lambat di database (`log_min_duration_statement` di PostgreSQL).

Untuk raw SQL, banyak tim memakai aturan sederhana: boleh untuk laporan dan agregasi, wajib lewat template tag atau TypedSQL, dan ditinjau lebih ketat. Pemindai keamanan statis lazim dikonfigurasi untuk menandai setiap `$queryRawUnsafe`. Perubahan index pada tabel besar di production umumnya dijadwalkan dan memakai `CREATE INDEX CONCURRENTLY`.

## Latihan

Solusi lengkap tersedia per latihan ([`solusi/latihan-1`](solusi/latihan-1/README.md), [`latihan-2`](solusi/latihan-2/README.md), [`latihan-3`](solusi/latihan-3/README.md), [`latihan-4`](solusi/latihan-4/README.md)), lengkap dengan test. Kerjakan sendiri sebelum membukanya.

1. **[Dasar]** Tambahkan relasi many-to-many explicit antara paket layanan dan layanan: model `ServicePackage` dan tabel penghubung `PackageItem` yang membawa `tenantId` dengan foreign key komposit ke keduanya, lalu tulis `create` (nested write) dan `list` (dengan `select` bersarang).
   - *Kriteria selesai:* paket berisi layanan tenant lain ditolak tanpa meninggalkan baris paket; `list` memakai tiga query untuk dua maupun dua belas paket (dibuktikan test yang merekam query); total harga dijumlahkan sebagai `bigint` dan dikirim sebagai string; kode paket ganda menjadi `ConflictException`. Lihat [solusi Latihan 1](solusi/latihan-1/README.md).
2. **[Menengah]** Buat keyset pagination untuk daftar pelanggan yang diurutkan menurut `(name, id)`. Cursor dikodekan, divalidasi ketat, dan tenant dibaca dari argumen, bukan dari cursor.
   - *Kriteria selesai:* menelusuri 11 pelanggan yang hanya punya 3 nama berbeda tidak menghasilkan duplikat maupun baris terlewat; cursor rusak (string acak, JSON salah bentuk, id bukan UUID, karakter NUL) menghasilkan `BadRequestException`; `limit` di luar 1 sampai 100 ditolak; halaman terakhir yang pas penuh tidak memberi cursor. Lihat [solusi Latihan 2](solusi/latihan-2/README.md).
3. **[Menengah]** Tulis laporan "pelanggan dengan pengeluaran terbesar" dengan `$queryRaw`. Daftar status kunjungan datang dari pemanggil dan disisipkan dengan `Prisma.join`.
   - *Kriteria selesai:* semua nilai dari luar menjadi parameter; `count` dan `sum` kembali sebagai `bigint` dan dikonversi tanpa kehilangan presisi di atas 2^53; data tenant lain tidak ikut terjumlah; status kosong menghasilkan daftar kosong; payload injeksi menghasilkan `BadRequestException` sebelum menyentuh database. Lihat [solusi Latihan 3](solusi/latihan-3/README.md).
4. **[Tantangan]** Buktikan manfaat index. Dengan tabel `visits` berisi 50.000 baris, buat dua migration: pertama tanpa index, kedua menambahkan index untuk "10 kunjungan terbaru satu pelanggan", lalu jalankan `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` sebelum dan sesudahnya.
   - *Kriteria selesai:* test memeriksa bahwa nama index muncul di rencana, `Rows Removed by Filter` menjadi 0, jumlah buffer di bawah ambang yang Anda tetapkan, dan `prisma migrate diff` antara database dan `schema.prisma` tidak menghasilkan perbedaan; id bukan UUID ditolak sebelum menjadi error database. Lihat [solusi Latihan 4](solusi/latihan-4/README.md).

## Ringkasan

- Relasi many-to-many implicit tidak bisa membawa `tenant_id`. Di aplikasi multi-tenant, tabel penghubung dibuat explicit dengan foreign key komposit `(tenant_id, id)`, dan `connect` memakai kunci komposit agar id tenant lain ditolak.
- `select` hanya membaca kolom yang diminta; `include` membawa semua kolom. Strategi bawaan Prisma 7.10.1 adalah `query` (satu query per tingkat relasi); `join` memerlukan preview `relationJoins`.
- N+1 diukur dengan test yang merekam event query. Obatnya `select` bersarang, filter `in`, atau `findUnique` paralel yang digabung dataloader Prisma; `findFirst` dan `findUnique` berurutan tidak digabung.
- Keyset pagination butuh tie-breaker, kondisi yang menjadi batas index (`lte` di samping `OR`, atau row value di raw SQL), `limit + 1`, dan cursor yang divalidasi dengan jawaban `400`. Pada posisi 90.000 dari 100.000 baris, offset menyentuh 3.516 buffer dan keyset 5.
- Nilai ke SQL mentah selalu lewat parameter. `$queryRawUnsafe` dengan string gabungan membocorkan data lintas tenant; nama kolom dipilih dari daftar tetap. Hasil raw query bukan tipe model: `count` menjadi `bigint`, `sum(bigint)` menjadi `Decimal`.
- Baca `EXPLAIN (ANALYZE, BUFFERS)` lewat `Index Cond`, `Filter`, `Rows Removed by Filter`, dan `Buffers`. Foreign key tidak otomatis ter-index; index `(tenant_id, customer_id, starts_at)` menurunkan buffer dari 704 menjadi 23.

## Referensi resmi

- [Prisma ORM 7: Relation queries](https://www.prisma.io/docs/orm/v7/prisma-client/queries/relation-queries) (`include`, `select`, `relationLoadStrategy`, status preview)
- [Prisma ORM 7: Many-to-many relations](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations/many-to-many-relations)
- [Prisma ORM 7: Relations](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations)
- [Prisma ORM 7: Select fields](https://www.prisma.io/docs/orm/v7/prisma-client/queries/select-fields)
- [Prisma ORM 7: Pagination](https://www.prisma.io/docs/orm/v7/prisma-client/queries/pagination)
- [Prisma ORM 7: Query optimization](https://www.prisma.io/docs/orm/v7/prisma-client/queries/advanced/query-optimization-performance)
- [Prisma ORM 7: Raw queries](https://www.prisma.io/docs/orm/v7/prisma-client/using-raw-sql/raw-queries)
- [Prisma ORM 7: TypedSQL](https://www.prisma.io/docs/orm/v7/prisma-client/using-raw-sql/typedsql)
- [Prisma ORM 7: Indexes](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/indexes)
- [PostgreSQL: Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)
- [PostgreSQL: Perintah EXPLAIN](https://www.postgresql.org/docs/current/sql-explain.html)
- [PostgreSQL: Multicolumn indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html)
- [PostgreSQL: CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html)
- [PostgreSQL: Row and array comparisons](https://www.postgresql.org/docs/current/functions-comparisons.html)
- [PostgreSQL: Constraints (foreign key)](https://www.postgresql.org/docs/current/ddl-constraints.html)
- [OWASP: SQL Injection](https://owasp.org/www-community/attacks/SQL_Injection)

## Checkpoint capstone

Terapkan modul ini ke [capstone](../../capstone-saas-booking/README.md), mengikuti baris modul 24 di peta checkpoint (bagian 9.6): query availability yang efisien, index, dan `EXPLAIN ANALYZE`.

- [ ] Schema capstone memuat `Staff`, `StaffService` (explicit, ber-`tenantId`), `Customer`, dan `Booking` dengan foreign key komposit; test membuktikan nilai skalar lintas tenant ditolak `P2003` dan `connect` berkunci komposit ditolak `P2025`.
- [ ] `GET /v1/availability` mengambil staf yang mampu beserta booking mereka dengan jumlah query tetap, memakai batas bawah dan atas pada `starts_at` yang selaras dengan constraint database.
- [ ] Daftar booking memakai cursor pagination dengan tie-breaker `id`; cursor rusak dijawab `400`; test merekam query dan membuktikan jumlahnya konstan untuk 10 maupun 100 booking.
- [ ] Index untuk foreign key `customer_id` dan `service_id` (atau alasan tertulis mengapa belum perlu) ditambahkan lewat migration, dan satu keluaran `EXPLAIN (ANALYZE, BUFFERS)` sebelum dan sesudah disimpan di dokumentasi capstone.
- [ ] Raw query (bila ada) memakai tagged template, `Prisma.sql`, atau TypedSQL dengan filter `tenant_id` eksplisit dan test lintas tenant.

---

← [23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [25 · Data access 3: transaksi, concurrency & idempotency](../25-data-access-transaksi-concurrency-dan-idempotency/README.md) →
