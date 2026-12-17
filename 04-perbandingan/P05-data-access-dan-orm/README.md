# P05 · Data access: EF Core vs JPA vs Prisma

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±3 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Sebagian besar bottleneck dan bug integritas data di sistem backend berasal dari lapisan akses data—bukan dari routing HTTP. EF Core 10, Spring Data JPA/Hibernate, dan Prisma 7 mewakili tiga mazhab berbeda dalam menjembatani object model dengan database relasional (terutama PostgreSQL dan SQL Server).

---

## 1. Filosofi tiga mazhab akses data

1. **EF Core 10 (Data Mapper + LINQ + Change Tracker eksplisit):**
   Model didefinisikan sebagai class C# (Code-First) dengan Fluent API (`IEntityTypeConfiguration<T>`). LINQ diterjemahkan langsung ke SQL yang sangat ekspresif saat runtime atau pre-compiled. EF Core melacak perubahan object di memori (`ChangeTracker`), namun hanya menulis ke database saat `SaveChangesAsync()` dipanggil. Untuk pembacaan murni, `.AsNoTracking()` menonaktifkan tracker demi menghemat CPU dan alokasi memori.

2. **Spring Data JPA / Hibernate (ORM penuh dengan Persistence Context & Dirty Checking):**
   Entity dikelola di dalam `EntityManager` (Level-1 Cache / Persistence Context). Di dalam scope `@Transactional`, perubahan properti pada entity terkelola otomatis dideteksi (dirty checking) dan di-flush ke database saat commit tanpa perlu memanggil `save()` ulang. Kelemahannya adalah kurva belajar perilaku tersembunyi seperti `LazyInitializationException`, generasi SQL tak terduga akibat relasi `@OneToMany`, dan perlunya `@EntityGraph` atau DTO projection untuk mencegah N+1. Untuk laporan analitik berat, tim Java sering memadukannya dengan `JdbcClient` atau jOOQ.

3. **Prisma 7 (Schema-first, tanpa Identity Map / Change Tracker):**
   Semua tabel dan relasi didefinisikan di `schema.prisma`, lalu Prisma meng-generate client TypeScript bertipe sangat ketat (fully typed). Prisma **tidak** memiliki dirty checking, lazy loading tersembunyi, atau unit-of-work di memori—setiap pemanggilan `prisma.order.update()` langsung mengirim SQL. Ini membuat perilaku SQL jauh lebih mudah ditebak dan terbebas dari bug `LazyInitializationException`, namun fitur PostgreSQL tingkat lanjut seperti Row-Level Security (RLS) dan `EXCLUDE USING gist` perlu dikelola melalui migrasi SQL kustom (`prisma migrate diff` / raw SQL).

```mermaid
flowchart TD
    Q["Kebutuhan Mutasi Data Transaksional"] --> EF["EF Core: ChangeTracker + SaveChangesAsync"]
    Q --> JPA["JPA/Hibernate: Persistence Context + Dirty Checking saat Commit"]
    Q --> PR["Prisma 7: Explicit $transaction + Direct SQL Queries"]

    EF --> E2["Opt-out tracking: AsNoTracking / ExecuteUpdateAsync"]
    JPA --> J2["Atasi N+1: @EntityGraph / JOIN FETCH / DTO Projection"]
    PR --> P2["Fitur PG lanjutan: $executeRaw + Custom SQL Migration"]
```

---

## 2. Matriks perbandingan teknis

| Aspek Teknis | EF Core 10 (.NET) | Spring Data JPA / Hibernate (Java) | Prisma 7 (TypeScript) |
|---|---|---|---|
| **Sumber Kebenaran Skema** | C# Entities + Fluent API (`DbContext`) | JPA `@Entity` atau Flyway/Liquibase SQL | `schema.prisma` + SQL migrations |
| **Migration Tooling** | `dotnet ef migrations` | Flyway / Liquibase (rekomendasi production) | `prisma migrate deploy` |
| **Pencegahan N+1** | `.Include()`, `.AsSplitQuery()`, projection `.Select()` | `@EntityGraph`, `JOIN FETCH`, DTO projection | `include` / `select` (terpisah atau SQL join) |
| **Bulk Update/Delete** | `ExecuteUpdateAsync` / `ExecuteDeleteAsync` (tanpa load entity) | `@Modifying` JPQL query (perlu `clearAutomatically = true`) | `updateMany` / `deleteMany` |
| **Optimistic Concurrency** | `[Timestamp]` / `IsRowVersion()` -> `DbUpdateConcurrencyException` | `@Version` -> `OptimisticLockException` | `where: { id, version }` + `updateMany` count check |
| **Pessimistic Lock** | Raw SQL `FOR UPDATE` (`FromSqlInterpolated`) | `@Lock(LockModeType.PESSIMISTIC_WRITE)` | `$queryRaw` `SELECT ... FOR UPDATE` |
| **Multi-Tenancy Filter** | Global Query Filters (`HasQueryFilter`) | Hibernate `@Filter` (perlu diaktifkan per session) | PostgreSQL RLS + `SET LOCAL app.tenant_id` di `$transaction` |
| **Connection Pooling** | Bawaan ADO.NET (`Npgsql` / `SqlClient`) | HikariCP (standar emas JVM) | Built-in pool / `@prisma/adapter-pg` (`pg.Pool`) |

---

## 3. Contoh sejajar: Pengurangan stok atomik dengan optimistic concurrency

Masalah yang sama: mengurangi stok produk hanya jika `version` cocok dan `stock >= qty`, mencegah lost update saat dua request datang bersamaan.

### EF Core 10 (C# 14)

```csharp
var updated = await db.Products
    .Where(p => p.Id == productId && p.Version == expectedVersion && p.Stock >= qty)
    .ExecuteUpdateAsync(s => s
        .SetProperty(p => p.Stock, p => p.Stock - qty)
        .SetProperty(p => p.Version, p => p.Version + 1), ct);

if (updated == 0)
    throw new ConcurrencyConflictException("Stok tidak cukup atau data berubah.");
```

### Spring Data JPA (Java 25)

```java
@Modifying
@Query("""
    UPDATE Product p
    SET p.stock = p.stock - :qty, p.version = p.version + 1
    WHERE p.id = :id AND p.version = :expectedVersion AND p.stock >= :qty
    """)
int decrementStock(UUID id, int expectedVersion, int qty);
```

### Prisma 7 (TypeScript 7)

```typescript
const result = await prisma.product.updateMany({
  where: {
    id: productId,
    version: expectedVersion,
    stock: { gte: qty },
  },
  data: {
    stock: { decrement: qty },
    version: { increment: 1 },
  },
});

if (result.count === 0) {
  throw new ConflictException('Stok tidak cukup atau data berubah.');
}
```

Perhatikan bagaimana pendekatan **atomic conditional update** (`UPDATE ... WHERE version = ? AND stock >= ?`) menghasilkan SQL yang nyaris identik, bebas race condition, dan jauh lebih efisien daripada membaca entity lalu memodifikasinya di memori aplikasi.

> [!IMPORTANT]
> **Di production:** Untuk workload baca-saja (dashboard, listing, pagination), selalu pakai `.AsNoTracking()` di EF Core atau DTO projection / `@Transactional(readOnly = true)` di Spring Boot. Untuk skema production, percayakan DDL migration kepada alat yang deterministik (EF Migrations idempotent script, Flyway, atau `prisma migrate deploy`)—jangan pernah memakai `hibernate.ddl-auto=update` di production.

> [!WARNING]
> **Jebakan:**
> - **EF Core:** Memanggil `.ToListAsync()` sebelum `.Where()`, atau melupakan `.AsNoTracking()` pada query ribuan baris sehingga memory `ChangeTracker` membengkak.
> - **JPA/Hibernate:** Menaruh `@Transactional` di controller atau membiarkan `spring.jpa.open-in-view=true` (OSIV) aktif—keduanya menahan koneksi HikariCP tetap terbuka saat serialisasi JSON berlangsung.
> - **Prisma:** Mengirim panggilan eksternal (HTTP payment gateway / LLM) di dalam callback `prisma.$transaction(...)`; ini memakan slot koneksi pool dan sering memicu timeout default 5 detik.

---

## Latihan analisis

1. Bandingkan implementasi multi-tenancy pada [M50 EF Core Lanjutan](../../01-aspnet-core/bagian-7-topik-khusus/50-ef-core-lanjutan/README.md) (Global Query Filter) dengan [M50 Multi-tenancy NestJS](../../03-nestjs/bagian-7-topik-khusus/50-multi-tenancy-lanjutan/README.md) (PostgreSQL Row-Level Security).
2. Jika sebuah request lupa memanggil filter tenant, mekanisme mana yang gagal secara fail-closed di level database, dan apa dampaknya jika ada background worker lintas tenant?

---

## Ringkasan

- EF Core 10 menawarkan keseimbangan antara produktivitas LINQ, `ChangeTracker`, dan kontrol performa melalui `AsNoTracking` serta `ExecuteUpdateAsync`.
- Spring Data JPA sangat produktif untuk model domain kompleks, tetapi menuntut disiplin tinggi terhadap `OSIV=false`, `@EntityGraph`, dan `@Transactional`.
- Prisma 7 menghindari kompleksitas Persistence Context sehingga perilaku query transparan, dan mudah dipadukan dengan fitur native PostgreSQL via `$transaction` dan raw SQL.

---

← [P04 · Request pipeline: middleware, filter, interceptor, guard](../P04-request-pipeline/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P06 · Model concurrency: async/await vs virtual threads vs event loop](../P06-model-concurrency/README.md) →
