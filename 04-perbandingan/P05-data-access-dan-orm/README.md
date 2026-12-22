# P05 · Data access: EF Core vs JPA vs Prisma

> **Bagian:** 04 · Perbandingan · **Level:** Lanjut · **Estimasi:** ±3 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Sebagian besar bottleneck performa dan bug integritas data backend berasal dari lapisan akses data, bukan routing HTTP. Cara Anda memetakan object ke tabel, membatasi transaksi, mengendalikan konkurensi, dan mengelola koneksi database menentukan apakah sistem tetap konsisten di bawah beban paralel.

Modul ini membandingkan tiga mazhab akses data pada baseline repositori ini: **EF Core 10** di ASP.NET Core 10 (C# 14, .NET 10) untuk **PT Jati Rekaan Furnitama** (`MiniErp.*`), **Spring Data JPA / Hibernate 7** di Spring Boot 4.2 (Java 25) untuk **Bank Kenari (PT Bank Kenari Nusantara)** (`com.example.corebanking.*`), dan **Prisma 7** (plus TypeORM sebagai pembanding) di NestJS 12 (TypeScript 7, Node.js 26) untuk **AntreRapi (PT Antre Rapi Nusantara)** (`saas-booking`).

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan mekanisme `ChangeTracker` EF Core 10, `Persistence Context` Hibernate 7, dan arsitektur tanpa Identity Map di Prisma 7 untuk memilih pola akses data yang tepat.
2. Merancang strategi evolusi skema deterministik memakai EF Core Migrations, Flyway, atau Prisma Migrate beserta SQL kustom.
3. Mendiagnosis N+1 query, Cartesian explosion, dan in-memory pagination, lalu menerapkan mitigasi termasuk jalur SQL mentah (`Dapper`, `JdbcClient`, dan `$queryRaw`).
4. Menerapkan atomic conditional update, pengurutan lock pencegah [deadlock](../../05-lampiran/glosarium.md#deadlock), dan [idempotency](../../05-lampiran/glosarium.md#idempotency) lintas ekosistem tanpa terkena jebakan proxy AOP atau timeout transaksi.
5. Mengevaluasi desain [multi-tenancy](../../05-lampiran/glosarium.md#multi-tenancy) (Global Query Filter, Hibernate `@Filter`, PostgreSQL RLS) serta kapasitas [connection pooling](../../05-lampiran/glosarium.md#connection-pooling) production.

---

## 1. Filosofi tiga mazhab akses data dan arsitektur runtime

Setiap [ORM](../../05-lampiran/glosarium.md#orm) menyeimbangkan produktivitas developer, transparansi SQL, dan fitur object-oriented dengan cara berbeda. Perbedaan utamanya terletak pada bagaimana status object dikelola di memori selama satu request.

1. **EF Core 10 (ASP.NET Core 10, C# 14, .NET 10) — Data Mapper + LINQ + Change Tracker eksplisit:**
   Pada **PT Jati Rekaan Furnitama**, entity C# dipetakan lewat Fluent API (`IEntityTypeConfiguration<T>`) di dalam [`DbContext`](../../05-lampiran/glosarium.md#dbcontext). LINQ diterjemahkan ke SQL Server 2025 (atau PostgreSQL via `Npgsql`). EF Core menganut pola [Unit of Work](../../05-lampiran/glosarium.md#unit-of-work): entity yang dimuat masuk ke [change tracking](../../05-lampiran/glosarium.md#change-tracking), tetapi perubahan baru ditulis saat `SaveChangesAsync()` dipanggil. Untuk query baca murni, `.AsNoTracking()` mematikan pelacakan agar CPU dan RAM lebih hemat.

2. **Spring Data JPA / Hibernate 7 (Spring Boot 4.2, Java 25) — Persistence Context & Dirty Checking:**
   Di **Bank Kenari**, akses data tersusun berlapis: JDBC → [HikariCP](../../05-lampiran/glosarium.md#hikaricp) → Hibernate 7 → JPA (`EntityManager`) → Spring Data JPA (`JpaRepository`). Di dalam `@Transactional`, `EntityManager` berperan sebagai [persistence context](../../05-lampiran/glosarium.md#persistence-context) sekaligus Level-1 cache. Saat flush atau commit, [dirty checking](../../05-lampiran/glosarium.md#dirty-checking) otomatis mendeteksi field yang berubah dan mengirim SQL `UPDATE` tanpa memanggil `save()`. Trade-off-nya adalah perilaku implisit: query tak terduga akibat relasi `EAGER`, `LazyInitializationException`, serta pagination koleksi yang lari ke memori JVM.

3. **Prisma 7 (NestJS 12, TypeScript 7, Node.js 26) — Schema-first tanpa Identity Map:**
   **AntreRapi** mendeklarasikan tabel dan relasi di `schema.prisma`, lalu men-generate client ESM bertipe ketat ke source tree (`output = "../src/generated/prisma"`). Prisma 7 tidak lagi memakai binary query engine Rust: query dikompilasi oleh modul WebAssembly dan dieksekusi lewat [driver adapter](../../05-lampiran/glosarium.md#driver-adapter) `@prisma/adapter-pg` di atas `pg.Pool`. URL database berpindah ke `prisma.config.ts`, dan `.env` tidak lagi dimuat otomatis sehingga setiap entry point wajib memanggil `import 'dotenv/config'`. Prisma tidak punya dirty checking, L1 cache, atau [lazy loading](../../05-lampiran/glosarium.md#lazy-loading)—tiap method langsung mengirim SQL. Model ini serasi dengan event loop Node.js 26 karena bebas state tersembunyi lintas `await`.

   Di NestJS, tim yang memilih pola [data mapper](../../05-lampiran/glosarium.md#data-mapper) klasik berbasis decorator kerap memakai [TypeORM](../../05-lampiran/glosarium.md#typeorm) (`@Entity`, `Repository<T>`, `synchronize: false`). Namun, seperti ditunjukkan di [Modul 23 NestJS](../../03-nestjs/bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md), Prisma 7 memberi keamanan tipe projection bersarang lebih ketat tanpa refleksi metadata runtime.

```mermaid
flowchart TD
    REQ["Kebutuhan Mutasi Data Transaksional"] --> EF["EF Core 10: DbContext dan ChangeTracker"]
    REQ --> JPA["JPA / Hibernate 7: EntityManager dan Persistence Context"]
    REQ --> PR["Prisma 7: Client ESM dan Driver Adapter pg.Pool"]

    EF --> EF2["Track di memori sampai SaveChangesAsync"]
    EF --> EF3["Baca cepat: AsNoTracking dan Select projection"]

    JPA --> JPA2["Dirty checking otomatis saat flush atau commit"]
    JPA --> JPA3["Baca cepat: readOnly dan DTO projection"]

    PR --> PR2["Tanpa Identity Map: langsung kirim SQL"]
    PR --> PR3["Atomik: interactive transaction dan SQL kustom"]
```

Perbedaan ini juga membentuk abstraksi repository. Di EF Core, membungkus `DbContext` dengan `GenericRepository<T>` justru menyembunyikan `.Select()`, `.AsSplitQuery()`, dan `ExecuteUpdateAsync`. Di Spring Boot, `JpaRepository` cocok untuk CRUD standar, sementara laporan kompleks lebih sehat memakai `JdbcClient`. Di NestJS, interface repository sering berguna untuk menukar implementasi `InMemory*` saat unit test dengan adapter production nyata (`pg`, `ioredis`, `@nats-io/jetstream`).

---

## 2. Matriks perbandingan teknis dan disiplin evolusi skema

| Dimensi Teknis | EF Core 10 (.NET 10 / C# 14) | Spring Data JPA / Hibernate 7 (Java 25) | Prisma 7 (Node.js 26 / TypeScript 7) |
|---|---|---|---|
| **Sumber skema** | Entity C# + Fluent API (`IEntityTypeConfiguration<T>`) | DDL SQL ([Flyway](../../05-lampiran/glosarium.md#flyway)) + validasi `@Entity` | `schema.prisma` + SQL migration kustom |
| **Migration tooling** | `dotnet ef migrations` (skrip idempotent) | Flyway (`V*__*.sql`, `R__*.sql`) / Liquibase | `prisma migrate deploy` (`--create-only`) |
| **Tracking** | Eksplisit (`ChangeTracker`, opt-out `AsNoTracking`) | Implisit (`Persistence Context` + dirty checking) | Tidak ada; eksekusi SQL langsung |
| **Anti N+1** | `.Include()`, `.AsSplitQuery()`, `.Select()` DTO | `@EntityGraph`, `JOIN FETCH`, `@BatchSize`, DTO | `select` / `include`, `relationLoadStrategy` |
| **Bulk update/delete** | `ExecuteUpdateAsync` / `ExecuteDeleteAsync` | `@Modifying(clearAutomatically = true)` | `updateMany` / `deleteMany` |
| **Optimistic lock** | `rowversion` / `[ConcurrencyCheck]` | `@Version` | `where: { id, version }` + cek `count` |
| **Pessimistic lock** | Raw SQL `UPDLOCK` / `FOR UPDATE` | `@Lock(LockModeType.PESSIMISTIC_WRITE)` | `$queryRaw` `FOR UPDATE` / `pg_advisory_xact_lock` |
| **Multi-tenancy** | Global & Named Query Filters | Hibernate `@Filter` (per session) | PostgreSQL RLS + `set_config(..., true)` |
| **Tipe uang** | `decimal` (`DECIMAL(18, 2)`) | `BigDecimal` (`NUMERIC(19, 2)`) | `bigint` rupiah utuh |
| **SQL mentah** | `FromSql`, `SqlQuery<T>`, [Dapper](../../05-lampiran/glosarium.md#dapper) | [`JdbcClient`](../../05-lampiran/glosarium.md#jdbcclient), native `@Query`, jOOQ | `$queryRaw`, `Prisma.sql`, TypedSQL, `pg` |
| **Pooling** | ADO.NET (`SqlClient` / `Npgsql`) | HikariCP | `pg.Pool` lewat `@prisma/adapter-pg` |
| **Default rawan** | `Cascade` pada FK non-nullable | `@ManyToOne` `EAGER`; OSIV `true` | Timeout `$transaction` 5s; `.env` manual |

### Evolusi skema dan keterbatasan DSL

Di production, skema database wajib dikelola lewat [migration](../../05-lampiran/glosarium.md#migration) terversi, bukan auto-alter saat startup.

- **PT Jati Rekaan Furnitama:** `dotnet ef migrations script --idempotent` menghasilkan skrip SQL yang aman ditinjau DBA dan diulang, dipadukan dengan `UseSeeding`/`UseAsyncSeeding`. Tinjau constraint `DeleteBehavior` agar default `Cascade` pada FK wajib tidak memicu *multiple cascade paths* atau menghapus riwayat PO saat supplier dihapus (lihat [Modul 24 ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md)).
- **Bank Kenari:** `spring.jpa.hibernate.ddl-auto` dikunci ke `validate` (jangan pernah `update`). Tabel, index, `CHECK`, dan `CREATE INDEX CONCURRENTLY` ditulis di Flyway `V*__*.sql`, sementara data referensi memakai `R__*.sql`. Hibernate hanya memvalidasi kecocokan `@Entity` saat startup.
- **AntreRapi:** `schema.prisma` unggul untuk tabel dan composite FK `(tenant_id, id)`, tetapi tidak mendukung `EXCLUDE USING gist`, kolom generated `tstzrange`, atau policy [Row-Level Security](../../05-lampiran/glosarium.md#row-level-security). Gunakan `prisma migrate dev --create-only`, edit `migration.sql` manual, dan tandai kolom rentang sebagai `Unsupported("tstzrange")`. Ingat aturan `IMMUTABLE` PostgreSQL: `timestamptz + interval` bersifat `STABLE`, jadi hitung `blocked_until` di aplikasi lalu definisikan generated column `tstzrange(starts_at, blocked_until, '[)')`.

### Disiplin uang, waktu UTC, dan adapter nyata

Ketiga track melarang floating-point untuk uang: gunakan `decimal` (C#), `BigDecimal` skala 2 (Java), dan `bigint` rupiah utuh (TypeScript). Semua timestamp disimpan dalam UTC (`DateTimeOffset`, `Instant`, `TIMESTAMPTZ`) dan baru dikonversi ke WIB/WITA/WIT saat presentasi, memakai abstraksi jam (`TimeProvider`, `Clock`, atau injected clock provider).

Di NestJS, bedakan repository `InMemory*` untuk test cepat tanpa Docker dari adapter production (`@prisma/adapter-pg`/`pg.Pool`, `ioredis`, `@nats-io/jetstream`). Integration test tetap wajib menyentuh PostgreSQL nyata agar perilaku `23P01` (`exclusion_violation`) dan policy RLS terverifikasi sebelum rilis.

---

## 3. Strategi query, pencegahan N+1, pagination, dan jalur SQL mentah

Mayoritas keluhan performa ORM muncul karena SQL yang dikirim jauh lebih banyak atau lebih berat daripada perkiraan developer.

### Pemicu N+1 dan obatnya

- **EF Core 10:** Lazy loading mati secara default kecuali Anda memasang `Proxies`. Risiko utamanya adalah query di dalam loop dan *Cartesian explosion* saat satu query memakai `.Include()` untuk banyak koleksi anak (kontak, item, dan PO supplier). Gunakan `.AsSplitQuery()` atau [projection](../../05-lampiran/glosarium.md#projection) DTO lewat `.Select(...)`. Untuk lookup SKU berfrekuensi tinggi, `EF.CompileAsyncQuery` memangkas biaya translasi LINQ ke SQL.
- **Spring Data JPA / Hibernate 7:** Default `@ManyToOne` dan `@OneToOne` adalah **`EAGER`**. Query JPQL `SELECT a FROM Account a` tetap menembakkan [N+1 query](../../05-lampiran/glosarium.md#n-plus-1) untuk memuat tiap `customer` meski field-nya tidak dipakai. Ubah ke `FetchType.LAZY`, lalu muat eksplisit via [fetch join](../../05-lampiran/glosarium.md#fetch-join) (`JOIN FETCH`), [`@EntityGraph`](../../05-lampiran/glosarium.md#entity-graph), atau `@BatchSize`. Hindari `JOIN FETCH` pada dua koleksi `List` (`MultipleBagFetchException`) dan hindari menggabungkannya dengan `Pageable` karena pagination lari ke memori JVM—aktifkan `hibernate.query.fail_on_pagination_over_collection_fetch=true`.
- **Prisma 7:** Tidak ada lazy loading proxy, tetapi N+1 tetap terjadi lewat `findUnique` di dalam loop. Pakai `select`/`include` bersarang dan pertimbangkan `relationLoadStrategy: 'join'` (`LATERAL JOIN` satu round-trip) dibanding default `'query'` (`IN (...)`).

### Keyset pagination dan jalur SQL mentah

Offset pagination (`OFFSET 50000`) memaksa database memindai lalu membuang puluhan ribu baris. Ketiga capstone memakai [keyset pagination](../../05-lampiran/glosarium.md#keyset-pagination) dengan [composite index](../../05-lampiran/glosarium.md#composite-index), tie-breaker unik (`(created_at DESC, id DESC)`), dan `limit + 1` untuk mengetahui `hasNextPage` tanpa `COUNT(*)`.

Untuk agregasi kompleks, window function, atau CTE rekursif, gunakan jalur SQL mentah yang aman dari SQL injection:

- **ASP.NET Core 10:** `FromSql` / `SqlQuery<T>` terinterpolasi atau **Dapper** yang meminjam koneksi/transaksi `DbContext` (ingat: Dapper melewati `ChangeTracker` dan interceptor).
- **Spring Boot 4.2:** **`JdbcClient`** (sangat bersih untuk mapping ke Java `record`) atau jOOQ. Karena `ORDER BY` tidak bisa memakai bind parameter JDBC, validasi kolom urutan lewat *allowlist* ketat agar tidak membuka blind SQL injection.
- **NestJS 12:** `` prisma.$queryRaw(Prisma.sql`...`) `` (bukan `$queryRawUnsafe`), TypedSQL, atau driver `pg`. Konversi nilai `bigint` ke string sebelum serialisasi JSON agar `JSON.stringify` tidak gagal.

Verifikasi setiap query panas dengan [query plan](../../05-lampiran/glosarium.md#query-plan): `SET STATISTICS IO` dan Showplan XML di SQL Server 2025 (gunakan [covering index](../../05-lampiran/glosarium.md#covering-index) `INCLUDE`), serta [`EXPLAIN (ANALYZE, BUFFERS)`](../../05-lampiran/glosarium.md#explain-analyze) di PostgreSQL 19 (PostgreSQL tidak otomatis meng-index kolom foreign key).

```mermaid
sequenceDiagram
    participant C as HTTP Client
    participant A as Aplikasi (ORM)
    participant P as Connection Pool
    participant DB as Database

    Note over C,DB: Anti-pattern: OSIV aktif atau HTTP call dalam transaksi
    C->>A: GET /accounts atau POST /checkout
    A->>P: Pinjam koneksi DB
    P-->>A: Connection aktif
    A->>DB: Query utama
    DB-->>A: Result rows
    A->>A: Serialisasi JSON atau HTTP eksternal lambat
    A->>P: Kembalikan koneksi (pool terancam habis)

    Note over C,DB: Pola sehat: Projection ketat dan transaksi pendek
    C->>A: GET /accounts atau POST /checkout
    A->>P: Pinjam koneksi DB
    A->>DB: Satu query DTO projection atau UPDATE atomik
    DB-->>A: Hasil ringkas
    A->>P: Kembalikan koneksi segera
    A->>C: Serialisasi JSON tanpa menahan koneksi
```

> [!IMPORTANT]
> **Di production:** Gunakan mode baca hemat resource di seluruh endpoint listing: `.AsNoTracking()` + `.Select(...)` di EF Core 10, `spring.jpa.open-in-view=false` + `@Transactional(readOnly = true)` atau DTO projection di Spring Boot 4.2, dan `select` eksplisit di Prisma 7. Jaga transaksi tetap pendek, pasang `statement_timeout`, dan kunci DDL production pada skrip idempotent EF Core, Flyway (`ddl-auto: validate`), atau `prisma migrate deploy`.

---

## 4. Transaksi, concurrency control, dan atomisitas lintas tiga capstone

Saat dua operator memotong stok `KAYU-JATI` bersamaan di PT Jati Rekaan Furnitama, dua teller Bank Kenari mentransfer `REK-01 <-> REK-02`, atau dua pelanggan AntreRapi mengonfirmasi slot `10:00 WIB`, kesalahan [transaksi](../../05-lampiran/glosarium.md#acid) langsung memicu *lost update*, *write skew*, atau *double-booking*.

### Contoh sejajar: Atomic conditional update dengan optimistic concurrency

Pola paling efisien untuk mencegah [lost update](../../05-lampiran/glosarium.md#lost-update) adalah memindahkan syarat (`version == expected && qty >= requested`) langsung ke klausa `WHERE` perintah `UPDATE`.

```csharp
// File: src/MiniErp.Inventory/Application/StockReservationHandler.cs
// EF Core 10 (ASP.NET Core 10, C# 14)
var updatedRows = await db.StockBalances
    .Where(s => s.WarehouseId == warehouseId
             && s.ItemId == itemId
             && s.Version == expectedVersion
             && s.AvailableQty >= qty)
    .ExecuteUpdateAsync(setters => setters
        .SetProperty(s => s.AvailableQty, s => s.AvailableQty - qty)
        .SetProperty(s => s.Version, s => s.Version + 1)
        .SetProperty(s => s.UpdatedAtUtc, timeProvider.GetUtcNow()), ct);

if (updatedRows == 0)
    throw new ConcurrencyConflictException("Stok tidak cukup atau data berubah.");
```

```java
// File: src/main/java/com/example/corebanking/inventory/StockRepository.java
// Spring Data JPA / Hibernate 7 (Spring Boot 4.2, Java 25)
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("""
    UPDATE StockBalance s
    SET s.availableQty = s.availableQty - :qty,
        s.version = s.version + 1,
        s.updatedAt = :now
    WHERE s.warehouseId = :warehouseId
      AND s.itemId = :itemId
      AND s.version = :expectedVersion
      AND s.availableQty >= :qty
    """)
int decrementStock(UUID warehouseId, UUID itemId, int expectedVersion, BigDecimal qty, Instant now);
```

```typescript
// File: src/modules/quota/prisma-quota.repository.ts
// Prisma 7 (NestJS 12, TypeScript 7, Node.js 26)
const result = await tx.slotQuota.updateMany({
  where: { tenantId, id: quotaId, version: expectedVersion, remaining: { gte: qty } },
  data: { remaining: { decrement: qty }, version: { increment: 1 }, updatedAt: clock.now() },
});

if (result.count === 0) {
  throw new ConflictException('Kuota tidak cukup atau data berubah.');
}
```

Perhatikan efek sampingnya pada tiap ORM:
- **EF Core 10:** `ExecuteUpdateAsync` mem-bypass `ChangeTracker` dan `SaveChangesInterceptor`, jadi `UpdatedAtUtc`, `Version`, dan catatan `AuditLog` wajib ditulis eksplisit.
- **Spring Data JPA:** `@Modifying` melewati L1 cache. Opsi `clearAutomatically = true` mencegah entity basi, tetapi pasangkan dengan `flushAutomatically = true` agar perubahan lain di `EntityManager` tidak hilang.
- **Prisma 7:** Tidak ada state tersembunyi—cukup pastikan pemanggilan memakai `tx` dari `$transaction` bila harus atomik bersama log audit/idempotency.

### Batas transaksi, proxy AOP, dan strategi retry

1. **Spring Boot `@Transactional` (CGLIB AOP proxy):** Memanggil `this.b()` dari class yang sama (*self-invocation*) melewati proxy sehingga `@Transactional` diabaikan diam-diam. Method `private`/`final` pun tidak ter-proxy. Secara default, Spring hanya rollback pada `RuntimeException`/`Error`; tambahkan `rollbackFor = Exception.class` untuk checked exception. Bila method dalam bertipe `REQUIRED` melempar exception lalu ditangkap `try-catch` di method luar, transaksi sudah ditandai `rollback-only` sehingga commit memicu `UnexpectedRollbackException`. Hati-hati juga memakai `REQUIRES_NEW` karena menahan dua koneksi HikariCP sekaligus.
2. **EF Core 10:** `SaveChangesAsync()` otomatis memakai transaksi implisit. Untuk transaksi eksplisit saat `EnableRetryOnFailure()` aktif, bungkus `BeginTransactionAsync()` di dalam `db.Database.CreateExecutionStrategy().ExecuteAsync(...)`.
3. **Prisma 7:** Interactive transaction `prisma.$transaction(async (tx) => ...)` tidak menyebarkan konteks transaksi secara ambient—kirim parameter `tx` secara eksplisit. Batas timeout default-nya hanya 5 detik (`maxWait` 2 detik).

### Locking deterministik, advisory lock, dan idempotency

Pada kontensi tinggi seperti rekening panas Bank Kenari, [pessimistic locking](../../05-lampiran/glosarium.md#pessimistic-locking) (`FOR UPDATE` di PostgreSQL, `WITH (UPDLOCK, ROWLOCK)` di SQL Server) lebih stabil dibanding retry [optimistic locking](../../05-lampiran/glosarium.md#optimistic-locking). Untuk mutasi dua baris (transfer saldo `REK-A <-> REK-B` atau stok antargudang `SBY-01 <-> JPR-01`), selalu kunci berdasarkan **urutan deterministik `minId -> maxId`** agar siklus tunggu deadlock mustahil terbentuk.

Di AntreRapi, baris booking untuk slot kosong **belum ada** sehingga `FOR UPDATE` tidak bisa menguncinya. Kombinasikan [advisory lock](../../05-lampiran/glosarium.md#advisory-lock) transaksi (`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`) dengan constraint `EXCLUDE USING gist (staff_id WITH =, blocked_range WITH &&) WHERE (status IN ('CONFIRMED', 'PENDING'))`, lalu petakan error `23P01` ke `409 Conflict` RFC 9457. Untuk mencegah eksekusi ganda akibat timeout jaringan, ketiga track menyimpan `Idempotency-Key` dan hash SHA-256 payload di dalam transaksi ACID yang sama dengan mutasi bisnis.

> [!WARNING]
> **Jebakan:** Tiga kesalahan fatal lintas framework:
> - **EF Core 10:** Memanggil `.ToListAsync()` sebelum `.Where()`, atau lupa meng-override `SavingChangesAsync` di `SaveChangesInterceptor` sehingga interceptor tidak pernah terpicu pada jalur async.
> - **Spring Data JPA:** Membiarkan `spring.jpa.open-in-view=true` aktif (menahan koneksi HikariCP saat serialisasi JSON) atau *self-invocation* method `@Transactional`.
> - **Prisma 7:** Melakukan panggilan HTTP eksternal (payment gateway, LLM, WhatsApp) di dalam `prisma.$transaction(...)` hingga menabrak timeout 5 detik, atau memakai `SET app.tenant_id` tanpa `LOCAL`.

---

## 5. Multi-tenancy, audit trail, connection pooling, dan mode kegagalan production

Pada skala production, lapisan akses data memikul dua risiko sistemik: kebocoran data lintas tenant dan *connection pool exhaustion*.

### Tiga model isolasi multi-tenancy

1. **PT Jati Rekaan Furnitama (EF Core 10) — Global & Named Query Filters:**
   Isolasi `CompanyId` (`JATI`, `ROTAN`) dan [soft delete](../../05-lampiran/glosarium.md#soft-delete) dipasang lewat `HasQueryFilter`. Fitur **Named Query Filters** EF Core 10 memisahkan filter `"SoftDelete"` dan `"CompanyFilter"` sehingga job rekonsiliasi bisa menonaktifkan soft delete tanpa mematikan filter perusahaan. `SaveChangesInterceptor` menangani konversi `Deleted -> Modified` dan [audit trail](../../05-lampiran/glosarium.md#audit-trail). Kelemahannya: Dapper dan `ExecuteUpdateAsync` melewati filter/interceptor ini (*fail-open* bila developer lupa).
2. **Bank Kenari (Hibernate 7) — `@Filter` dan `readOnly = true`:**
   Hibernate `@Filter` harus diaktifkan manual per sesi via `session.enableFilter(...)`, sehingga rawan terlewat di native query atau batch job. Sementara itu, `@Transactional(readOnly = true)` mematikan dirty checking (`FlushMode.MANUAL`) untuk menghemat snapshot memori pada query baca besar.
3. **AntreRapi (NestJS 12 + Prisma 7) — PostgreSQL `FORCE ROW LEVEL SECURITY`:**
   `tenantId` yang sudah diverifikasi silang (header/subdomain vs JWT) disimpan di [`AsyncLocalStorage`](../../05-lampiran/glosarium.md#asynclocalstorage) (`nestjs-cls`) tanpa overhead `Scope.REQUEST`. Di awal transaksi, aplikasi menjalankan `SELECT set_config('app.tenant_id', $1, true)` (parameter `true` membatasi scope ke transaksi aktif). Dengan `FORCE ROW LEVEL SECURITY` dan role non-owner tanpa `BYPASSRLS`, query yang lupa memfilter `tenant_id` gagal secara **fail-closed** (mengembalikan nol baris). Untuk background worker lintas tenant, proses wajib mengiterasi tiap tenant aktif dalam transaksi terpisah.

### Connection pooling, Virtual Threads, dan Cloud SQL Auth Proxy

Luruskan satu miskonsepsi umum: **Cloud SQL Auth Proxy BUKAN connection pooler**. Ia hanya menyediakan terowongan terenkripsi mTLS dan autentikasi IAM. Pooling tetap ditangani driver aplikasi (ADO.NET pooling, HikariCP, `pg.Pool`) atau pooler terdedikasi seperti **PgBouncer**. Di mode *transaction pooling* PgBouncer, hindari state sesi seperti prepared statement bernama, `SET` tanpa `LOCAL`, dan `pg_advisory_lock` tingkat sesi.

Di **Spring Boot 4.2 + Java 25**, [Virtual Threads](../../05-lampiran/glosarium.md#virtual-threads) (dengan perbaikan pinning `synchronized` pada JEP 491) memang membuat kode JDBC sinkron sangat ringan, tetapi **tidak** menambah slot PostgreSQL. Jika 5.000 virtual thread berebut 20 koneksi HikariCP, sisanya langsung mengantre hingga timeout. Pantau metrik `hikaricp.connections.pending` melalui `spring-boot-starter-opentelemetry` untuk mendeteksi bottleneck sebelum terjadi 504.

> [!CAUTION]
> **Keamanan:** Jangan menjalankan aplikasi SaaS multi-tenant PostgreSQL dengan user `postgres` atau pemilik tabel tanpa `FORCE ROW LEVEL SECURITY`, karena keduanya melewati seluruh policy RLS tanpa peringatan. Jangan pula menyusun klausa SQL mentah—termasuk `ORDER BY` dinamis—dari konkatenasi input pengguna.

---

## Latihan analisis

1. **Dasar — Audit konfigurasi default berbahaya:**
   Buka [Modul 23 ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md), [Modul 23 Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md), dan [Modul 23 NestJS](../../03-nestjs/bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md). Susun tabel tiga default berbahaya per framework beserta satu baris mitigasi kode/konfigurasi.
   - *Kriteria selesai:* Tabel memuat 3 risiko per framework dengan nama API/properti akurat dan dampak nyata di production.

2. **Menengah — Perbandingan isolasi fail-open vs fail-closed:**
   Bandingkan [Modul 50 EF Core Lanjutan](../../01-aspnet-core/bagian-7-topik-khusus/50-ef-core-lanjutan/README.md) dengan [Modul 50 Multi-tenancy Lanjutan NestJS](../../03-nestjs/bagian-7-topik-khusus/50-multi-tenancy-lanjutan/README.md). Jelaskan dampak jika developer lupa menulis filter `company_id`/`tenant_id` pada query SQL mentah (`Dapper` vs `$queryRaw`).
   - *Kriteria selesai:* Menunjukkan mana yang fail-closed di database, syarat role PostgreSQL tanpa `BYPASSRLS`, dan alur aman bagi background worker lintas tenant.

3. **Menengah — Desain locking dan deadlock lintas domain:**
   Rujuk [Modul 25 ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [Modul 25 Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), dan [Modul 25 NestJS](../../03-nestjs/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md). Tentukan strategi locking terbaik untuk: mutasi antargudang PT Jati Rekaan Furnitama, transfer `REK-01 <-> REK-02` Bank Kenari, dan reservasi slot kosong baru AntreRapi.
   - *Kriteria selesai:* Menjelaskan pilihan tiap skenario, alasan kegagalan `FOR UPDATE` pada baris yang belum ada, serta pemetaan error database ke `409 Conflict` RFC 9457.

4. **Tantangan — Kalkulasi connection pool Kubernetes & Virtual Threads:**
   12 pod Spring Boot 4.2 (Java 25, Virtual Threads) dan 12 pod NestJS 12 (`@prisma/adapter-pg`) berbagi PostgreSQL 19 (`max_connections = 150`) via Cloud SQL Auth Proxy dengan pool size `20` per pod. Hitung total potensi koneksi, jelaskan mengapa Cloud SQL Auth Proxy tidak menyelamatkan pool, lalu rancang arsitektur PgBouncer transaction pooling.
   - *Kriteria selesai:* Perhitungan tepat (`24 × 20 = 480 > 150`, dan per layanan `12 × 20 = 240 > 150`), menjelaskan peran asli proxy TLS vs pooler, dan menyebut minimal 2 fitur SQL tingkat sesi yang wajib dihindari di transaction pooling.

---

## Ringkasan

- **EF Core 10** (ASP.NET Core 10, C# 14) memadukan LINQ, `ChangeTracker` eksplisit, `.AsNoTracking()`, Named Query Filters, dan `ExecuteUpdateAsync` (yang mem-bypass tracking serta interceptor).
- **Spring Data JPA / Hibernate 7** (Spring Boot 4.2, Java 25) kuat untuk domain kompleks lewat Persistence Context dan dirty checking, tetapi menuntut `open-in-view=false`, `FetchType.LAZY`, Flyway (`ddl-auto: validate`), dan kewaspadaan terhadap proxy AOP `@Transactional`.
- **Prisma 7** (NestJS 12, TypeScript 7, Node.js 26) mengganti engine Rust dengan WebAssembly dan `@prisma/adapter-pg` tanpa Identity Map; SQL transparan, sementara fitur PostgreSQL lanjutan ditulis via migration SQL kustom.
- **Atomic conditional update** mencegah *lost update* di ketiga stack; gunakan lock terurut `minId -> maxId` untuk mencegah deadlock dan `pg_advisory_xact_lock` / `EXCLUDE USING gist` untuk slot baru.
- **Isolasi tenant fail-closed** paling tangguh ditegakkan di database dengan PostgreSQL `FORCE ROW LEVEL SECURITY` dan `set_config(..., true)`.
- **Cloud SQL Auth Proxy bukan pooler.** Jaga transaksi tetap pendek tanpa HTTP eksternal di dalamnya dan sesuaikan ukuran pool terhadap kapasitas nyata database.

---

## Referensi resmi

- [Microsoft Learn · What's New in EF Core 10](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/whatsnew)
- [Microsoft Learn · Global Query Filters di EF Core](https://learn.microsoft.com/en-us/ef/core/querying/filters)
- [Microsoft Learn · Interceptors di EF Core](https://learn.microsoft.com/en-us/ef/core/logging-events-diagnostics/interceptors)
- [Microsoft Learn · ExecuteUpdate dan ExecuteDelete](https://learn.microsoft.com/en-us/ef/core/saving/execute-insert-update-delete)
- [Spring Framework Reference · Transaction Management](https://docs.spring.io/spring-framework/reference/data-access/transaction.html)
- [Spring Data JPA Reference · Locking](https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html)
- [Oracle · Java SE 25 Documentation](https://docs.oracle.com/en/java/javase/25/)
- [Prisma · Upgrade ke Prisma 7](https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7)
- [Prisma · PostgreSQL dan Driver Adapter](https://www.prisma.io/docs/orm/overview/databases/postgresql)
- [NestJS · Recipe Prisma](https://docs.nestjs.com/recipes/prisma)
- [Node.js Documentation · AsyncLocalStorage](https://nodejs.org/docs/latest/api/async_context.html)
- [PostgreSQL Documentation · Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [PostgreSQL Documentation · Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)

---

← [P04 · Request pipeline: middleware, filter, interceptor, guard](../P04-request-pipeline/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P06 · Model concurrency: async/await vs virtual threads vs event loop](../P06-model-concurrency/README.md) →
