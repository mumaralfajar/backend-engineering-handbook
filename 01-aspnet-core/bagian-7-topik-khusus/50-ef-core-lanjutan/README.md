# Modul 50 — EF Core Lanjutan di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 49 · AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md), [Modul 24 · Data access 2: relasi & performa query](../../bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md), [Modul 25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Di tahap lanjut Mini ERP **PT Jati Rekaan Furnitama**, kebutuhan akses data melampaui CRUD dan pencegahan N+1 query. Tim pajak dan auditor internal menuntut [audit trail](../../../05-lampiran/glosarium.md#audit-trail) otomatis, [soft delete](../../../05-lampiran/glosarium.md#soft-delete), isolasi multi-company (`CompanyId`), serta query harga bahan baku historis pada tanggal terbit Purchase Order. Di saat yang sama, lookup barcode berfrekuensi tinggi dan pengarsipan ribuan baris harus tetap ringan tanpa membebani `ChangeTracker`.

Modul ini membedah fitur lanjutan [ORM](../../../05-lampiran/glosarium.md#orm) EF Core 10 untuk kebutuhan lintas-entitas tersebut: `SaveChangesInterceptor`, Global Query Filter (termasuk Named Query Filters EF Core 10), Temporal Table SQL Server beserta `ValueConverter`, Compiled Query (`EF.CompileAsyncQuery`), serta `ExecuteUpdateAsync`/`ExecuteDeleteAsync`. Anda juga akan membedakan laboratorium offline SQLite in-memory di `kode/` dari konfigurasi SQL Server di production.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang `SaveChangesInterceptor` untuk mengotomatiskan pencatatan audit trail perubahan data (`INSERT`, `UPDATE`, `SOFT_DELETE`) dan mengubah penghapusan entity menjadi soft delete tanpa mengandalkan disiplin manual di setiap endpoint.
2. Menerapkan Global Query Filter (`HasQueryFilter`) untuk isolasi multi-company dan soft delete, membedakan perilaku `IgnoreQueryFilters()` klasik dengan Named Query Filters di EF Core 10, serta menutup risiko kebocoran data lintas-perusahaan.
3. Mengonfigurasi query harga historis berbasis titik waktu (`AsOf`) menggunakan SQL Server Temporal Table maupun simulasi rentang setengah terbuka di SQLite lengkap dengan `ValueConverter` `DateTimeOffset` ke `UtcTicks`.
4. Memilih kapan `EF.CompileAsyncQuery` memberikan penurunan overhead CPU yang relevan dan kapan caching query bawaan EF Core sudah memadai.
5. Menjalankan perubahan dan penghapusan massal dengan `ExecuteUpdateAsync`/`ExecuteDeleteAsync` sambil memitigasi risiko bypass terhadap `ChangeTracker`, `SaveChangesInterceptor`, dan concurrency token.
6. Menggabungkan `AsNoTracking()`, [projection](../../../05-lampiran/glosarium.md#projection) `.Select(...)`, dan guard otorisasi sisi server untuk menyiapkan jalur akses data sesuai kriteria milestone `M5` (`M5-F07`) pada capstone Mini ERP.

## Konsep

### Masalah yang diselesaikan

Saat backend ERP bertumbuh menjadi ratusan handler, aturan lintas-entitas yang ditulis manual di setiap endpoint pasti bocor. Satu endpoint `DELETE /api/v1/items/{sku}` yang memanggil `Remove(item)` atau satu laporan stok baru tanpa klausa `Where(x => x.CompanyId == currentCompanyId && !x.IsDeleted)` cukup untuk menghapus referensi SKU yang dipakai PO lama atau membocorkan daftar harga antar-perusahaan di grup PT Jati Rekaan Furnitama (`JATI` dan `ROTAN`).

Tim finance dan gudang juga menghadapi dua masalah lain:

- **Integritas harga historis:** saat harga papan jati naik dari Rp100.000 menjadi Rp125.000 pada 10 Desember, audit PO tanggal 5 Desember harus tetap melihat harga Rp100.000.
- **Overhead jalur panas dan operasi massal:** pemindaian barcode SKU memicu lookup identik ribuan kali per menit, sedangkan pengarsipan stok musiman bisa mengubah puluhan ribu baris. Memuat seluruh baris itu ke memori menghabiskan RAM dan menahan kunci database terlalu lama.

Folder `kode/` menyediakan laboratorium offline EF Core 10 terhadap SQLite in-memory (`DataSource=:memory:`). Lab ini mengeksekusi `SaveChangesInterceptor`, Global Query Filter, `ValueConverter`, dan query rentang temporal secara nyata tanpa Docker SQL Server.

### `SaveChangesInterceptor` untuk audit trail dan soft delete

Sebuah [interceptor](../../../05-lampiran/glosarium.md#interceptor) di EF Core (`SaveChangesInterceptor`, `DbCommandInterceptor`, `IMaterializationInterceptor`) menyisipkan logika tepat di dalam pipeline eksekusi EF Core tanpa harus mengubah kode pemanggil. Berbeda dari logging pasif, interceptor dapat memeriksa state `ChangeTracker`, memodifikasi nilai property, mengubah `EntityState`, menulis catatan audit, atau bahkan membatalkan operasi sebelum perintah SQL dikirim ke database.

Kenapa mekanisme ini lebih kuat dibanding menulis log di setiap controller atau service? Karena setiap perubahan yang melewati `DbContext.SaveChanges()` atau `SaveChangesAsync()` otomatis melewati satu titik gerbang tunggal. Anda cukup mendaftarkan interceptor sekali di konfigurasi `DbContext` lewat `.AddInterceptors(...)`, lalu semua endpoint yang sudah ada maupun yang akan ditulis enam bulan lagi otomatis tunduk pada aturan audit yang sama.

```mermaid
flowchart LR
    CMD["Perubahan Entity (SaveChanges / SaveChangesAsync)"] --> INT["SaveChangesInterceptor"]
    INT -->|"Deleted menjadi Modified + IsDeleted=true"| DB["Database (SQLite lab / SQL Server)"]
    INT -->|"Catat INSERT / UPDATE / SOFT_DELETE"| AUD["Audit Trail"]
    Q["Query LINQ Biasa"] --> GQF["Global Query Filter (IsDeleted & CompanyId)"]
    GQF --> DB
```

Pada implementasi lab `kode/src/Belajar.EfAdvApi/Program.cs`, `AuditTrailInterceptor` memeriksa setiap entry `CatalogItemEntity` yang berubah di `ChangeTracker` dan membaca `OriginalValue` untuk membedakan perubahan harga biasa dari transisi soft delete:

```csharp
// File: src/Belajar.EfAdvApi/Program.cs
public sealed class AuditTrailInterceptor(ConcurrentQueue<string> auditTrail) : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        RecordAudit(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    private void RecordAudit(DbContext? context)
    {
        if (context is null) return;

        foreach (var entry in context.ChangeTracker.Entries<CatalogItemEntity>())
        {
            var e = entry.Entity;
            if (entry.State == EntityState.Added)
            {
                auditTrail.Enqueue($"INSERT:{e.CompanyId}:{e.Sku}:{e.PriceIdr}");
            }
            else if (entry.State == EntityState.Modified)
            {
                var wasDeleted = entry.Property(x => x.IsDeleted).OriginalValue;
                if (!wasDeleted && e.IsDeleted)
                {
                    auditTrail.Enqueue($"SOFT_DELETE:{e.CompanyId}:{e.Sku}");
                }
                else
                {
                    var oldPrice = entry.Property(x => x.PriceIdr).OriginalValue;
                    auditTrail.Enqueue($"UPDATE:{e.CompanyId}:{e.Sku}:{oldPrice}->{e.PriceIdr}");
                }
            }
        }
    }
}
```

Keputusan desain utama pada kode di atas dibanding sistem production:

- **Konversi `EntityState.Deleted` ke `EntityState.Modified`:** di `Program.cs`, `SoftDelete` menyetel `item.IsDeleted = true` sehingga entry berstatus `Modified`. Di production, tambahkan cabang `EntityState.Deleted` yang mengubah status ke `Modified`, menyetel `IsDeleted = true`, dan mengisi `DeletedAtUtc` dari `TimeProvider`, agar pemanggilan `db.Remove(item)` pun berubah menjadi soft delete.
- **Override sinkron vs asynchronous:** lab hanya meng-override `SavingChanges` karena `EfAdvancedCatalogService` memanggil `db.SaveChanges()`. Pada API ASP.NET Core production yang memakai `SaveChangesAsync`, Anda **wajib** meng-override `SavingChangesAsync` (sebaiknya keduanya), karena jika terlewat interceptor diam saja tanpa error.
- **Atomisitas audit log:** `ConcurrentQueue<string>` di memori tidak ikut rollback bila `SaveChanges()` gagal akibat constraint database. Di production, tambahkan entity `AuditLog` ke `DbContext` yang sama di `SavingChangesAsync` agar data bisnis dan audit berada dalam satu transaksi atomik (kecualikan entity `AuditLog` dari loop audit agar tidak rekursif), atau kirim keluar di `SavedChangesAsync`.
- **Aktor dan waktu UTC:** gunakan `TimeProvider` dan layanan scoped `ICurrentUser` (dari `ClaimsPrincipal` atau `system-job`). Hindari state mutable per-request di interceptor singleton.

Kapan sebaiknya Anda memakai `SaveChangesInterceptor` dibanding alternatif lain? Tabel berikut merangkum trade-off utamanya:

| Pendekatan | Kelebihan utama | Kelemahan utama | Cocok untuk |
|---|---|---|---|
| `SaveChangesInterceptor` | Satu titik pusat untuk semua `SaveChanges`, membaca `OriginalValue`/`CurrentValue` langsung | Dilewati oleh `ExecuteUpdateAsync`, `ExecuteDeleteAsync`, dan raw SQL/Dapper | Audit trail perubahan entity, soft delete otomatis, stempel waktu UTC |
| Database trigger | Menangkap semua tulisan termasuk raw SQL, Dapper, dan skrip DBA | Sulit di-debug, tidak tahu identitas user aplikasi tanpa session context, membebani migration | Audit kepatuhan ketat yang mencakup akses langsung ke SQL Server |
| Domain events / handler eksplisit | Jelas secara semantik bisnis (mis. `PriceRevised`, `OrderApproved`) | Tidak menangkap perubahan ad-hoc jika ada path di luar method aggregate | Integrasi lintas modul dan notifikasi bisnis |

### Global Query Filter multi-company dan soft delete

Global Query Filter adalah predikat LINQ yang ditempelkan di level model (`OnModelCreating`) menggunakan `HasQueryFilter(...)`. Setelah terdaftar, EF Core menyisipkan kondisi `WHERE` tersebut ke **setiap** query LINQ yang menyentuh entity itu — termasuk saat entity dimuat lewat navigation property `Include(...)` atau subquery proyeksi.

Alasan utamanya adalah pertahanan berlapis (defense in depth). Developer tidak perlu mengulang `.Where(e => !e.IsDeleted && e.CompanyId == companyId)` di ratusan endpoint, dan risiko kebocoran data lintas-perusahaan akibat kelupaan satu klausa filter turun drastis.

Lihat cara `ErpAdvancedDbContext` mendefinisikan filter gabungan dan primary key komposit `{ CompanyId, Sku }`:

```csharp
// File: src/Belajar.EfAdvApi/Program.cs
public sealed class ErpAdvancedDbContext(
    DbContextOptions<ErpAdvancedDbContext> options,
    CompanyContext companyContext) : DbContext(options)
{
    public DbSet<CatalogItemEntity> CatalogItems => Set<CatalogItemEntity>();
    public DbSet<TemporalPriceEntity> TemporalPrices => Set<TemporalPriceEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<CatalogItemEntity>(entity =>
        {
            entity.HasKey(e => new { e.CompanyId, e.Sku });
            // Global query filter: isolasi companyId + sembunyikan baris soft-deleted secara default.
            entity.HasQueryFilter(e => !e.IsDeleted && e.CompanyId == companyContext.CurrentCompanyId);
        });
```

Detail teknis terpenting di baris `HasQueryFilter` di atas adalah **mengapa `companyContext.CurrentCompanyId` diakses lewat field object `companyContext`, bukan disimpan sebagai variabel string lokal**. EF Core hanya menjalankan `OnModelCreating` satu kali per tipe model dan meng-cache struktur query plan tersebut untuk semua request berikutnya. Ketika ekspresi filter merujuk property dari instance field `DbContext` (atau `companyContext` yang di-inject per `DbContext`), EF Core memperlakukannya sebagai parameter SQL yang dievaluasi ulang pada setiap query sesuai instance `DbContext` yang sedang aktif. Sebaliknya, jika Anda menaruh string literal atau nilai lokal yang dibaca saat `OnModelCreating`, nilai perusahaan pertama akan membeku selamanya di semua request berikutnya.

Perhatikan pula alur eksekusi query ketika request normal vs request audit terotorisasi masuk ke sistem:

```mermaid
sequenceDiagram
    participant C as Client API
    participant E as Endpoint / Policy
    participant S as EfAdvancedCatalogService
    participant DB as ErpAdvancedDbContext (SQLite)

    C->>E: GET /api/ef-adv/items?companyId=JATI
    E->>S: QueryItems("JATI", false)
    S->>DB: CreateDbContext("JATI") + db.CatalogItems
    DB-->>S: WHERE IsDeleted = 0 AND CompanyId = 'JATI'
    S-->>C: 200 OK (hanya baris aktif JATI)

    C->>E: GET /api/ef-adv/items?companyId=JATI&includeDeleted=true
    E-->>C: 403 Forbidden (tanpa izin audit)

    C->>E: GET /api/ef-adv/items?companyId=JATI&includeDeleted=true&auditAuthorized=true
    E->>S: QueryItems("JATI", true)
    S->>DB: IgnoreQueryFilters().Where(i => i.CompanyId == "JATI")
    DB-->>S: WHERE CompanyId = 'JATI' (termasuk soft-deleted)
    S-->>C: 200 OK (termasuk baris IsDeleted = true)
```

> [!NOTE]
> Sebelum EF Core 10, setiap entity hanya boleh memiliki **satu** Global Query Filter gabungan sehingga memanggil `IgnoreQueryFilters()` mematikan seluruh filter sekaligus — itu sebabnya `QueryItems` di `Program.cs` menulis ulang `.Where(i => i.CompanyId == companyId)`. Mulai **EF Core 10**, fitur Named Query Filters memungkinkan pemisahan filter (`HasQueryFilter("SoftDelete", e => !e.IsDeleted)` dan `HasQueryFilter("Company", e => e.CompanyId == companyContext.CurrentCompanyId)`) dan penonaktifan selektif via `IgnoreQueryFilters(["SoftDelete"])`, sehingga isolasi perusahaan tetap aktif saat auditor melihat data terhapus.

Tiga edge case Global Query Filter yang sering muncul di sistem besar:

1. **Navigation wajib ke parent ter-soft-delete:** jika `PurchaseOrder` ber-FK wajib ke `Supplier` yang memiliki filter `!IsDeleted`, `INNER JOIN` otomatis menyaring PO milik supplier nonaktif secara diam-diam. Samakan kebijakan filter atau pisahkan query histori audit.
2. **Keunikan kunci dengan soft delete:** pada `CatalogItemEntity` (`{ CompanyId, Sku }`), `INSERT` ulang SKU terhapus melanggar PK, sebab itu `UpsertItem` memakai `IgnoreQueryFilters()`. Di SQL Server, pakai filtered unique index (`WHERE [IsDeleted] = 0`) bila kode bisnis boleh dipakai ulang.
3. **Otorisasi bypass di server:** query parameter `auditAuthorized=true` di lab hanya memudahkan test tanpa server OIDC/JWT. Di production, izin bypass wajib berasal dari `ClaimsPrincipal` terverifikasi di server.

### Temporal Table dan `ValueConverter` untuk riwayat harga

Pada sistem ERP manufaktur, tabel master `CatalogItems` hanya menyimpan harga aktif hari ini. Saat audit pajak atau rekonsiliasi tagihan berjalan berbulan-bulan kemudian, sistem tetap harus menjawab berapa harga standar SKU `JATI-01` tepat pada `2026-12-05T00:00:00Z`.

Pada SQL Server, fitur System-Versioned Temporal Table menangani ini otomatis di engine database: setiap `UPDATE` atau `DELETE` menyalin baris lama ke tabel histori beserta kolom periode UTC (`PeriodStart`, `PeriodEnd`). Di EF Core, Anda mengaktifkannya dengan `builder.ToTable("CatalogItems", t => t.IsTemporal())`, lalu membaca titik waktu masa lalu melalui `TemporalAsOf(asOfUtc)`, `TemporalBetween(fromUtc, toUtc)`, atau `TemporalAll()`.

Karena SQLite tidak memiliki system-versioned Temporal Table bawaan, lab di `kode/` memodelkan tabel histori eksplisit `TemporalPriceEntity` dengan rentang setengah terbuka `[ValidFromUtc, ValidToUtc)`. Pola ini juga umum dipakai di luar SQL Server ketika Anda membutuhkan effective date bisnis yang berbeda dari waktu transaksi database.

Rentang setengah terbuka `ValidFromUtc <= asOfUtc && (ValidToUtc == null || ValidToUtc > asOfUtc)` mencegah dua bug klasik:

- **Tanpa celah (no gap):** saat harga baru masuk tepat di `t2 = 2026-12-10T00:00:00Z`, baris lama ditutup dengan `ValidToUtc = t2` dan baris baru dibuka dengan `ValidFromUtc = t2`. Tidak ada celah waktu tanpa harga.
- **Tanpa tumpang tindih (no overlap):** batas bawah inklusif (`<=`) dan batas atas eksklusif (`>`) memastikan query tepat di `t2` hanya mengembalikan baris baru.
- **Satu baris aktif (`ValidToUtc == null`):** harga yang sedang berlaku selalu ditandai `null` pada `ValidToUtc`.

Di sinilah `ValueConverter` (`HasConversion`) berperan. Pada provider `Microsoft.EntityFrameworkCore.Sqlite`, penyimpanan default `DateTimeOffset` berbentuk string sehingga SQLite kesulitan menerjemahkan perbandingan urutan seperti `p.ValidFromUtc <= asOfUtc`. `ErpAdvancedDbContext` mengonversi `DateTimeOffset` menjadi integer 64-bit `UtcTicks` (dan `long?` untuk `ValidToUtc`):

```csharp
// File: src/Belajar.EfAdvApi/Program.cs
        modelBuilder.Entity<TemporalPriceEntity>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.ValidFromUtc)
                .HasConversion(v => v.UtcTicks, v => new DateTimeOffset(v, TimeSpan.Zero));
            entity.Property(e => e.ValidToUtc)
                .HasConversion(
                    v => v.HasValue ? v.Value.UtcTicks : (long?)null,
                    v => v.HasValue ? new DateTimeOffset(v.Value, TimeSpan.Zero) : null);
        });
```

Trade-off konversi `UtcTicks`: semua offset otomatis dinormalisasi ke UTC dan perbandingan rentang di SQLite berjalan sebagai integer yang cepat untuk index dengan presisi `100 ns`. Sebaliknya, nilai kolom di tool GUI SQLite tampak sebagai angka panjang (bukan ISO-8601). Di SQL Server production, tidak perlu `UtcTicks` — pakai tipe native `datetime2` UTC. Untuk tipe mutable/koleksi yang memakai `ValueConverter`, sertakan juga `ValueComparer` agar snapshot `ChangeTracker` akurat.

Perhatikan keterbatasan simulasi `TemporalPriceEntity` di `kode/`: penutupan `openRows` hanya menutup baris dengan `ValidToUtc == null`. Jika dua request paralel membawa `EffectiveFromUtc` identik atau backdated, validasi urutan dan penguncian transaksi wajib ditambahkan. Pada production, gunakan system-versioned Temporal Table SQL Server atau constraint eksklusi (seperti `EXCLUDE USING gist` di PostgreSQL).

### Compiled Query untuk jalur baca berfrekuensi tinggi

Setiap kali aplikasi menjalankan query LINQ biasa (`db.CatalogItems.Where(x => x.Sku == sku).FirstOrDefaultAsync(ct)`), EF Core melalui beberapa tahap di sisi CPU: membangun expression tree, menghitung cache key dari bentuk expression tree tersebut, mencari SQL ter-cache di dictionary internal EF Core, mengekstrak nilai parameter dari closure, lalu mengeksekusi SQL. Meskipun SQL-nya sendiri sudah di-cache oleh EF Core setelah pemanggilan pertama, proses hashing dan traversal expression tree tetap berjalan pada setiap request.

**Compiled Query** (`EF.CompileQuery` untuk sinkron dan `EF.CompileAsyncQuery` untuk asynchronous) memindahkan seluruh proses kompilasi expression tree ke satu kali inisialisasi delegate statis. Saat request masuk, EF Core langsung melompat ke eksekusi SQL berparameter tanpa mengulang traversal expression tree.

```csharp
// Ilustrasi pola production (tidak di proyek kode/)
private static readonly Func<ErpAdvancedDbContext, string, CancellationToken, Task<decimal?>> GetActivePriceCompiled =
    EF.CompileAsyncQuery((ErpAdvancedDbContext db, string sku, CancellationToken ct) =>
        db.CatalogItems
            .AsNoTracking()
            .Where(i => i.Sku == sku)
            .Select(i => (decimal?)i.PriceIdr)
            .FirstOrDefault());
```

Batasan utama compiled query:

- **Ukur dulu:** bila latensi jaringan database mendominasi (3–15 ms), penghematan mikrodetik CPU hampir tidak terasa. Fokuskan pada lookup berfrekuensi tinggi (mis. scan barcode gudang).
- **Bentuk query statis:** filter opsional dinamis tidak cocok dimasukkan ke delegate statis.
- **Model konsisten & filter tetap aktif:** memakainya lintas model dinamis berbeda melempar `CompiledQueryDifferentModel`; `HasQueryFilter` tetap berjalan otomatis per instance `db`.

### Operasi massal `ExecuteUpdateAsync` dan `ExecuteDeleteAsync`

Bayangkan di akhir kuartal, tim merchandising PT Jati Rekaan Furnitama harus menonaktifkan 5.000 SKU furnitur musiman yang tidak lagi diproduksi. Pendekatan klasik — memuat 5.000 objek ke `ChangeTracker`, melakukan `foreach` untuk menyetel `IsDeleted = true`, lalu memanggil `SaveChangesAsync()` — menyebabkan lonjakan alokasi memori snapshot, ribuan baris dikirim melintasi jaringan, dan waktu transaksi yang panjang.

Sejak EF Core 7 (dan disempurnakan hingga EF Core 10), `ExecuteUpdateAsync` dan `ExecuteDeleteAsync` menerjemahkan predikat LINQ langsung menjadi satu statement SQL set-based (`UPDATE ... SET ... WHERE ...` atau `DELETE FROM ... WHERE ...`) tanpa memuat satu pun entity ke `ChangeTracker`.

Namun, efisiensi ekstrem ini membawa **konsekuensi arsitektural yang sangat serius**:

| Aspek | `ChangeTracker` + `SaveChangesAsync` | `ExecuteUpdateAsync` / `ExecuteDeleteAsync` |
|---|---|---|
| Jumlah round trip & memori | Memuat seluruh entity ke RAM, membuat snapshot | 1 SQL set-based, alokasi memori entity nol |
| `SaveChangesInterceptor` | **Terpanggil otomatis** | **DILEWATI sepenuhnya** |
| Token concurrency (`RowVersion`) | Diperiksa otomatis per baris | Tidak diperiksa kecuali ditulis manual di `.Where(...)` |
| Entity yang sudah ter-track di `DbContext` | Tersinkron otomatis | Menjadi **stale** di memori sampai di-reload atau `ChangeTracker.Clear()` |
| Cascade delete sisi client (`ClientSetNull`) | Dijalankan EF Core pada dependent yang ter-track | Mengikuti aturan FK database saja |

Karena `ExecuteUpdateAsync` melewati `SaveChangesInterceptor`, setiap pemakaian operasi bulk **wajib** menyertakan pembaruan kolom audit (`IsDeleted`, `UpdatedAtUtc`, `UpdatedBy`) dan menulis catatan ringkasan audit trail secara eksplisit di dalam **satu transaksi database yang sama**:

```csharp
// Ilustrasi pola production (tidak di proyek kode/)
await using var tx = await db.Database.BeginTransactionAsync(ct);

var affectedRows = await db.CatalogItems
    .Where(i => i.CompanyId == companyId && skusToArchive.Contains(i.Sku))
    .ExecuteUpdateAsync(setters => setters
        .SetProperty(i => i.IsDeleted, true)
        .SetProperty(i => i.UpdatedAtUtc, nowUtc), ct);

db.AuditLogs.Add(new AuditLogEntity
{
    CompanyId = companyId,
    Action = "BULK_ARCHIVE",
    AffectedRows = affectedRows,
    ActorId = currentUser.UserId,
    OccurredAtUtc = nowUtc
});
await db.SaveChangesAsync(ct);
await tx.CommitAsync(ct);
```

Di **EF Core 10**, `ExecuteUpdateAsync` mendapat dua peningkatan praktis yang patut diketahui: pertama, parameter setter kini menerima **lambda non-expression reguler** sehingga Anda bisa menyusun `SetProperty` secara kondisional memakai `if` biasa di dalam blok setter tanpa merakit expression tree manual; kedua, `ExecuteUpdateAsync` kini mendukung pembaruan properti di dalam kolom JSON relasional secara langsung.

### Ringkasan strategi optimasi performa ORM

Dua kebiasaan dari Modul 24 tetap menjadi fondasi harian:

1. **Gunakan `.AsNoTracking()` dan projection `.Select(...)` ke DTO** pada jalur baca agar EF Core tidak membuat snapshot atau menarik kolom berlebih (diterapkan pada `QueryItems` dan `GetTemporalPriceAsOf`).
2. **Hati-hati memadukan `AddDbContextPool` dengan multi-company:** field `CurrentCompanyId` yang tidak direset sempurna bisa membocorkan tenant antar-request. Bila risiko keamanan lebih tinggi daripada penghematan alokasi instance, gunakan `AddDbContext` (scoped).

## Praktik

Pada bagian ini kita menelusuri isi lengkap proyek laboratorium offline `kode/ErpEfAdv.slnx` yang menguji `SaveChangesInterceptor`, Global Query Filter multi-company & soft delete, `ValueConverter` `UtcTicks`, dan query harga temporal `AsOf` secara nyata dengan SQLite in-memory.

### Langkah 1 · Memeriksa struktur proyek dan dependency lab SQLite

Seluruh solusi berada di `01-aspnet-core/bagian-7-topik-khusus/50-ef-core-lanjutan/kode/` dengan struktur berikut:

```text
kode/
├── ErpEfAdv.slnx
├── uji.ps1
├── src/
│   └── Belajar.EfAdvApi/
│       ├── Belajar.EfAdvApi.csproj
│       └── Program.cs
└── tests/
    └── Belajar.EfAdvApi.Tests/
        ├── Belajar.EfAdvApi.Tests.csproj
        └── EfAdvIntegrationTests.cs
```

Lihat konfigurasi file proyek `src/Belajar.EfAdvApi/Belajar.EfAdvApi.csproj` — seluruh versi package di-pin secara eksplisit dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` aktif agar peringatan compiler maupun nullability langsung gagal di build:

```xml
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.EntityFrameworkCore.Sqlite" Version="10.0.16" />
  </ItemGroup>
</Project>
```

Sementara proyek pengujian `tests/Belajar.EfAdvApi.Tests/Belajar.EfAdvApi.Tests.csproj` memakai `Microsoft.AspNetCore.Mvc.Testing` (`10.0.15`), `Microsoft.NET.Test.Sdk` (`18.12.1`), `xunit` (`2.9.3`), dan `xunit.runner.visualstudio` (`3.1.5`) untuk menjalankan integration test penuh lewat `WebApplicationFactory<Program>` tanpa membuka port TCP sungguhan.

Penggunaan **SQLite in-memory** membuat seluruh lab ini bisa berjalan offline dalam ~2 detik melalui `pwsh -NoProfile -File .\kode\uji.ps1`, sambil tetap memvalidasi translasi SQL EF Core 10 nyata (bukan fake in-memory collection). Perlu dicatat dengan tegas: SQLite di sini adalah substitusi laboratorium untuk perilaku engine SQL Server Temporal Table dan layanan autentikasi/otorisasi production.

### Langkah 2 · Memodelkan entity, `CompanyContext`, dan `AuditTrailInterceptor`

Di `src/Belajar.EfAdvApi/Program.cs`, kita mendefinisikan tiga model data utama (`CreateCatalogItemRequest`, `CatalogItemEntity`, `TemporalPriceEntity`) serta wadah konteks perusahaan `CompanyContext`:

```csharp
// File: src/Belajar.EfAdvApi/Program.cs
public sealed record CreateCatalogItemRequest(string Sku, string CompanyId, decimal PriceIdr, DateTimeOffset EffectiveFromUtc);

public sealed class CatalogItemEntity
{
    public required string Sku { get; init; }
    public required string CompanyId { get; init; }
    public decimal PriceIdr { get; set; }
    public bool IsDeleted { get; set; }
}

public sealed class TemporalPriceEntity
{
    public int Id { get; set; }
    public required string Sku { get; init; }
    public decimal PriceIdr { get; init; }
    public DateTimeOffset ValidFromUtc { get; init; }
    public DateTimeOffset? ValidToUtc { get; set; }
}

public sealed class CompanyContext
{
    public string CurrentCompanyId { get; set; } = string.Empty;
}
```

Perhatikan tipe `decimal` untuk `PriceIdr` (tidak pernah memakai `double` atau `float` untuk uang) dan tipe `DateTimeOffset` untuk seluruh penanda waktu UTC. Property `CompanyId` dan `Sku` memakai `required` serta `init` agar identitas komposit tidak dapat diubah setelah entity dibuat.

`AuditTrailInterceptor` (yang sudah kita bahas di bagian Konsep) menerima `ConcurrentQueue<string>` melalui primary constructor C# 14. Saat `SavingChanges` berjalan, ia membaca `entry.Property(x => x.IsDeleted).OriginalValue` dan `entry.Property(x => x.PriceIdr).OriginalValue` langsung dari snapshot `ChangeTracker` untuk menulis log berformat `INSERT:{CompanyId}:{Sku}:{PriceIdr}`, `UPDATE:{CompanyId}:{Sku}:{oldPrice}->{newPrice}`, atau `SOFT_DELETE:{CompanyId}:{Sku}`.

### Langkah 3 · Mengonfigurasi Global Query Filter dan `ValueConverter` di `ErpAdvancedDbContext`

`ErpAdvancedDbContext` menyatukan konfigurasi primary key komposit, Global Query Filter, dan `ValueConverter` `UtcTicks` di `OnModelCreating`:

- `CatalogItemEntity` menggunakan `HasKey(e => new { e.CompanyId, e.Sku })` sehingga dua perusahaan berbeda (`JATI` dan `ROTAN`) boleh memiliki kode SKU yang sama tanpa tabrakan, lalu memasang `HasQueryFilter(e => !e.IsDeleted && e.CompanyId == companyContext.CurrentCompanyId)`.
- `TemporalPriceEntity` mengonversi `ValidFromUtc` dan `ValidToUtc` ke `long` / `long?` berbasis `UtcTicks` agar SQLite mengeksekusi perbandingan rentang waktu sebagai integer UTC secara presisi.

```csharp
// File: src/Belajar.EfAdvApi/Program.cs
    private ErpAdvancedDbContext CreateDbContext(string companyId) =>
        new(_options, new CompanyContext { CurrentCompanyId = companyId });
```

Perhatikan pola `CreateDbContext(string companyId)` pada `EfAdvancedCatalogService`: setiap operasi membuat `DbContext` dan `CompanyContext` baru agar instance tetap berumur pendek (short-lived) tanpa sisa state `CompanyId` antar-operasi.

### Langkah 4 · Membangun `EfAdvancedCatalogService` dan endpoint Minimal API

`EfAdvancedCatalogService` mengelola satu koneksi `SqliteConnection("DataSource=:memory:")` yang tetap terbuka selama umur aplikasi (karena database SQLite `:memory:` hilang segera setelah koneksi terakhir ditutup), membuat schema lewat `db.Database.EnsureCreated()`, dan menjaga akses konkuren dengan `lock (_gate)` karena SQLite in-memory tidak dirancang untuk multi-thread writer paralel pada satu koneksi.

Empat operasi utamanya menggambarkan skenario inti modul ini:

1. **`UpsertItem`:** memakai `db.CatalogItems.IgnoreQueryFilters()` secara sadar agar SKU yang pernah di-soft-delete dapat ditemukan (tidak memicu pelanggaran PK komposit saat `INSERT` ulang), memperbarui `PriceIdr`, menutup baris temporal terbuka (`ValidToUtc == null`) ke `req.EffectiveFromUtc`, lalu menambahkan baris `TemporalPriceEntity` baru.
2. **`SoftDelete`:** mencari item dengan filter default aktif (sehingga tidak mungkin menghapus item milik `CompanyId` lain atau item yang sudah terhapus), menyetel `item.IsDeleted = true`, dan memanggil `db.SaveChanges()` sehingga `AuditTrailInterceptor` mencatat `SOFT_DELETE:...`.
3. **`QueryItems`:** menjalankan query default terfilter saat `ignoreSoftDeleteFilter` bernilai `false`, atau memanggil `IgnoreQueryFilters()` yang **langsung diikuti** `.Where(i => i.CompanyId == companyId)` saat mode audit diizinkan. Keduanya mengakhiri query dengan `.AsNoTracking().ToList()`.
4. **`GetTemporalPriceAsOf`:** menyaring `TemporalPrices` memakai predikat setengah terbuka `p.ValidFromUtc <= asOfUtc && (p.ValidToUtc == null || p.ValidToUtc > asOfUtc)`, mengurutkan `OrderByDescending(p => p.Id)` sebagai tie-breaker deterministik bila ada duplikasi timestamp, dan memproyeksikan `(decimal?)p.PriceIdr` dengan `.AsNoTracking()`.

Di atas service tersebut, Minimal API mengekspos empat endpoint:

```csharp
// File: src/Belajar.EfAdvApi/Program.cs
app.MapPost("/api/ef-adv/items", (CreateCatalogItemRequest req, EfAdvancedCatalogService svc) =>
    Results.Ok(svc.UpsertItem(req)));

app.MapDelete("/api/ef-adv/items/{sku}", (string sku, string companyId, EfAdvancedCatalogService svc) =>
    svc.SoftDelete(sku, companyId) ? Results.NoContent() : Results.NotFound());

app.MapGet("/api/ef-adv/items", (string companyId, bool? includeDeleted, bool? auditAuthorized, EfAdvancedCatalogService svc) =>
{
    if (includeDeleted == true && auditAuthorized != true)
    {
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    }
    return Results.Ok(svc.QueryItems(companyId, includeDeleted == true));
});

app.MapGet("/api/ef-adv/items/{sku}/price-as-of", (string sku, DateTimeOffset asOfUtc, EfAdvancedCatalogService svc) =>
{
    var price = svc.GetTemporalPriceAsOf(sku, asOfUtc);
    return price is null ? Results.NotFound() : Results.Ok(new { sku, asOfUtc, priceIdr = price });
});
```

### Langkah 5 · Membedah integration test `EfAdvIntegrationTests`

File `tests/Belajar.EfAdvApi.Tests/EfAdvIntegrationTests.cs` menjalankan satu alur end-to-end penuh lewat `WebApplicationFactory<Program>` yang memverifikasi kelima perilaku utama secara berurutan:

```csharp
// File: tests/Belajar.EfAdvApi.Tests/EfAdvIntegrationTests.cs
        var hist = await _client.GetFromJsonAsync<JsonElement>("/api/ef-adv/items/JATI-01/price-as-of?asOfUtc=2026-12-05T00:00:00Z");
        Assert.Equal(100_000m, hist.GetProperty("priceIdr").GetDecimal());

        var del = await _client.DeleteAsync("/api/ef-adv/items/JATI-01?companyId=JATI");
        Assert.Equal(HttpStatusCode.NoContent, del.StatusCode);

        // Global query filter menyembunyikan data terhapus dan mengisolasi companyId
        var listJati = await _client.GetFromJsonAsync<JsonElement>("/api/ef-adv/items?companyId=JATI");
        Assert.Equal(0, listJati.GetArrayLength());

        var listRotan = await _client.GetFromJsonAsync<JsonElement>("/api/ef-adv/items?companyId=ROTAN");
        Assert.Equal(1, listRotan.GetArrayLength());

        // Bypass filter tanpa izin eksplisit ditolak
        var bypass = await _client.GetAsync("/api/ef-adv/items?companyId=JATI&includeDeleted=true");
        Assert.Equal(HttpStatusCode.Forbidden, bypass.StatusCode);

        // Bypass dengan izin audit mengembalikan baris soft-deleted melalui IgnoreQueryFilters()
        var auditList = await _client.GetFromJsonAsync<JsonElement>("/api/ef-adv/items?companyId=JATI&includeDeleted=true&auditAuthorized=true");
        Assert.Equal(1, auditList.GetArrayLength());
        Assert.True(auditList[0].GetProperty("isDeleted").GetBoolean());
        Assert.Equal("JATI-01", auditList[0].GetProperty("sku").GetString());

        var svc = _factory.Services.GetRequiredService<EfAdvancedCatalogService>();
        Assert.Contains(svc.AuditTrail, a => a.StartsWith("INSERT:JATI:JATI-01"));
        Assert.Contains(svc.AuditTrail, a => a.StartsWith("UPDATE:JATI:JATI-01"));
        Assert.Contains(svc.AuditTrail, a => a.StartsWith("SOFT_DELETE:JATI:JATI-01"));
```

Test ini membuktikan bahwa:
- Nilai harga historis pada `2026-12-05` tetap `100_000m` meskipun harga `JATI-01` sudah diubah menjadi `125_000m` per `2026-12-10`.
- Penghapusan menghasilkan `204 No Content`, menyembunyikan `JATI-01` dari query normal `companyId=JATI`, sekaligus tidak menyentuh `ROTAN-01` milik `companyId=ROTAN`.
- Permintaan bypass tanpa otorisasi ditolak `403 Forbidden`, sementara bypass terotorisasi mengembalikan baris dengan `isDeleted: true`.
- `AuditTrailInterceptor` benar-benar merekam ketiga jenis peristiwa (`INSERT`, `UPDATE`, `SOFT_DELETE`).

### Menjalankan dan menguji

Jalankan skrip verifikasi `uji.ps1` dari folder modul `50-ef-core-lanjutan`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.EfAdvApi -> ...\kode\src\Belajar.EfAdvApi\bin\Release\net10.0\Belajar.EfAdvApi.dll
  Belajar.EfAdvApi.Tests -> ...\kode\tests\Belajar.EfAdvApi.Tests\bin\Release\net10.0\Belajar.EfAdvApi.Tests.dll
Test run for ...\Belajar.EfAdvApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 2 s - Belajar.EfAdvApi.Tests.dll (net10.0)
LULUS ErpEfAdv.slnx
```

Untuk menjalankan keempat skrip solusi latihan secara mandiri menggunakan dukungan file-based app di .NET 10:

```powershell
dotnet run .\solusi\latihan-1\SoftDeleteAuditInterceptor.cs
dotnet run .\solusi\latihan-2\MultiCompanyQueryFilter.cs
dotnet run .\solusi\latihan-3\TemporalPriceHistoryQuery.cs
dotnet run .\solusi\latihan-4\BulkUpdateBypassWarning.cs
```

Hasil yang diharapkan:

```text
LULUS SoftDeleteAuditInterceptor
LULUS MultiCompanyQueryFilter
LULUS TemporalPriceHistoryQuery
LULUS BulkUpdateBypassWarning
```

## Konvensi & best practice production

Tim backend enterprise yang memelihara sistem ERP jangka panjang umumnya membakukan aturan berikut di dalam repository dan review pull request:

- **Tulis `AuditLog` dalam transaksi yang sama dan simpan di tabel terpisah (append-only):** berikan hak akses database `INSERT` dan `SELECT` saja kepada akun aplikasi untuk tabel `AuditLogs` (tanpa `UPDATE`/`DELETE`), agar catatan audit tidak dapat diubah secara diam-diam bahkan jika aplikasi terkena bug.
- **Ambil `CompanyId` dan hak akses audit dari token terverifikasi, bukan input client:** selalu petakan `CompanyId` dan role `Auditor` dari `ClaimsPrincipal` JWT/OIDC di server lewat scoped context service. Terapkan kebijakan otorisasi eksplisit sebelum kode mana pun boleh memanggil `IgnoreQueryFilters`.
- **Gunakan EF Core 10 Named Query Filters untuk memisahkan kebijakan:** pisahkan filter `"SoftDelete"` dan `"Company"` agar endpoint audit yang butuh melihat data terhapus cukup menonaktifkan `"SoftDelete"` tanpa pernah membuka isolasi antar-perusahaan.
- **Standarisasi interface entity (`ISoftDeletable`, `ICompanyScoped`, `IAuditable`):** daripada meng-hardcode pengecekan untuk satu class seperti `CatalogItemEntity`, terapkan filter dan interceptor secara generik melalui interface marker agar entity bisnis baru otomatis ikut terlindungi begitu mengimplementasikan interface tersebut.
- **Lindungi `TemporalTable` dan histori harga dari pencampuran zona waktu:** simpan semua stempel waktu (`ValidFromUtc`, `ValidToUtc`, `CreatedAtUtc`, `UpdatedAtUtc`) dalam UTC menggunakan `TimeProvider` yang bisa di-inject saat test; lakukan konversi ke `Asia/Jakarta` (WIB), `Asia/Makassar` (WITA), atau `Asia/Jayapura` (WIT) hanya di lapisan presentasi atau laporan cetak.
- **Pasang aturan review untuk `IgnoreQueryFilters`, `ExecuteUpdateAsync`, dan `ExecuteDeleteAsync`:** anggap ketiganya sebagai sensitive API yang wajib lolos code review, termasuk memastikan setiap operasi bulk menulis catatan audit dan memperbarui kolom `UpdatedAtUtc`.

> [!IMPORTANT]
> **Di production:** selalu gunakan `.AsNoTracking()` dan projection `.Select(...)` ke DTO untuk endpoint baca agar EF Core tidak mengalokasikan snapshot change tracker untuk ratusan ribu objek. Pada sistem multi-company, pisahkan pemakaian `IgnoreQueryFilters()` di balik authorization policy khusus auditor dan tulis integration test yang membuktikan data perusahaan lain tidak pernah bocor bahkan saat mode audit aktif.

## Kesalahan umum (anti-pattern)

### 1. Memanggil `IgnoreQueryFilters()` tanpa memasang ulang filter `CompanyId`

```csharp
// Salah: mematikan filter soft delete sekaligus mematikan isolasi multi-company
var auditRows = db.CatalogItems
    .IgnoreQueryFilters()
    .AsNoTracking()
    .ToList();
```

Akibatnya: saat auditor dari perusahaan `JATI` membuka laporan item yang sudah dihapus, respons API ikut mengembalikan seluruh katalog aktif maupun terhapus milik perusahaan `ROTAN`. Di lingkungan ERP korporasi, ini adalah insiden kebocoran data lintas-entitas.

```csharp
// Benar: pasang ulang CompanyId eksplisit (atau gunakan Named Query Filter di EF Core 10)
var auditRows = db.CatalogItems
    .IgnoreQueryFilters()
    .Where(i => i.CompanyId == companyId)
    .AsNoTracking()
    .ToList();
```

### 2. Mengandalkan `SaveChangesInterceptor` saat memakai `ExecuteUpdateAsync`

```csharp
// Salah: mengira AuditTrailInterceptor otomatis merekam perubahan bulk update
await db.CatalogItems
    .Where(i => i.CompanyId == companyId && i.PriceIdr < 50_000m)
    .ExecuteUpdateAsync(s => s.SetProperty(i => i.IsDeleted, true), ct);
```

Akibatnya: `ExecuteUpdateAsync` dikirim langsung sebagai satu SQL `UPDATE` ke database. `SaveChangesInterceptor` **tidak pernah terpanggil**, kolom `UpdatedAtUtc` tidak ikut diperbarui, tidak ada catatan `SOFT_DELETE` yang masuk ke audit trail, dan entity `CatalogItemEntity` yang sudah telanjur di-track di `DbContext` yang sama tetap menampilkan `IsDeleted == false` di memori.

```csharp
// Benar: perbarui stempel waktu dan tulis audit secara eksplisit dalam satu transaksi
await using var tx = await db.Database.BeginTransactionAsync(ct);
var affected = await db.CatalogItems
    .Where(i => i.CompanyId == companyId && i.PriceIdr < 50_000m)
    .ExecuteUpdateAsync(s => s
        .SetProperty(i => i.IsDeleted, true)
        .SetProperty(i => i.UpdatedAtUtc, nowUtc), ct);

db.AuditLogs.Add(new AuditLogEntity
{
    CompanyId = companyId,
    Action = "BULK_ARCHIVE",
    AffectedRows = affected,
    OccurredAtUtc = nowUtc
});
await db.SaveChangesAsync(ct);
await tx.CommitAsync(ct);
```

> [!WARNING]
> **Jebakan:** `ExecuteUpdateAsync` dan `ExecuteDeleteAsync` berjalan langsung ke database dan **melewati** `SaveChangesInterceptor` maupun pemeriksaan concurrency token default. Jika Anda memakai bulk update untuk mengarsipkan data atau menyesuaikan harga massal, sertakan pembaruan kolom `UpdatedAtUtc`/`IsDeleted` serta audit secara eksplisit di dalam transaksi yang sama.

### 3. Hanya meng-override `SavingChanges` sinkron pada API asynchronous

```csharp
// Salah: interceptor hanya meng-override jalur sinkron
public sealed class AuditInterceptor : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData, InterceptionResult<int> result)
    {
        RecordAudit(eventData.Context);
        return base.SavingChanges(eventData, result);
    }
}
```

Akibatnya: di lab `kode/` hal ini bekerja karena `EfAdvancedCatalogService` memanggil `db.SaveChanges()` sinkron. Begitu Anda menyalin class tersebut ke API ASP.NET Core production yang memanggil `await db.SaveChangesAsync(ct)`, method `SavingChanges` tidak pernah dipanggil dan audit trail berhenti merekam tanpa satu pun exception atau peringatan!

```csharp
// Benar: override SavingChanges dan SavingChangesAsync dengan logika inti bersama
public sealed class AuditInterceptor : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData, InterceptionResult<int> result)
    {
        RecordAudit(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        RecordAudit(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }
}
```

### 4. Membekukan `CompanyId` ke dalam variabel lokal saat `OnModelCreating`

```csharp
// Salah: membaca string sekali saat OnModelCreating membangun model cache
protected override void OnModelCreating(ModelBuilder modelBuilder)
{
    var currentCompany = _companyContext.CurrentCompanyId;
    modelBuilder.Entity<CatalogItemEntity>()
        .HasQueryFilter(e => !e.IsDeleted && e.CompanyId == currentCompany);
}
```

Akibatnya: karena EF Core hanya memanggil `OnModelCreating` satu kali per model, nilai `currentCompany` dari request pertama (atau `""` saat startup) dibekukan sebagai konstanta di query plan. Semua request berikutnya dari perusahaan lain tetap disaring memakai nilai pertama tersebut sehingga data kosong atau justru bocor ke perusahaan yang salah.

```csharp
// Benar: rujuk property melalui instance field sehingga EF Core menjadikannya parameter query
protected override void OnModelCreating(ModelBuilder modelBuilder)
{
    modelBuilder.Entity<CatalogItemEntity>()
        .HasQueryFilter(e => !e.IsDeleted && e.CompanyId == _companyContext.CurrentCompanyId);
}
```

### 5. Memercayai flag bypass filter dari request client

```csharp
// Salah: mengizinkan caller menyetel sendiri izin audit melalui query string
app.MapGet("/api/ef-adv/items", (string companyId, bool? includeDeleted, bool? auditAuthorized, EfAdvancedCatalogService svc) =>
{
    if (includeDeleted == true && auditAuthorized != true)
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    return Results.Ok(svc.QueryItems(companyId, includeDeleted == true));
});
```

Akibatnya: pola di lab offline di atas sengaja disederhanakan untuk menguji jalur `403` dan `200` tanpa server identitas. Jika pola ini terbawa ke production, siapa pun yang memiliki akses endpoint tinggal menambahkan `&auditAuthorized=true` di URL untuk membaca seluruh data terhapus!

```csharp
// Benar: verifikasi policy dan role Auditor di server dari ClaimsPrincipal
app.MapGet("/api/v1/items", async (
    bool? includeDeleted,
    ClaimsPrincipal user,
    ICurrentCompany currentCompany,
    CatalogService svc,
    CancellationToken ct) =>
{
    if (includeDeleted == true && !user.IsInRole("Auditor"))
        return Results.Forbid();
    return Results.Ok(await svc.QueryItemsAsync(currentCompany.Id, includeDeleted == true, ct));
}).RequireAuthorization();
```

## Di dunia nyata

Di perusahaan manufaktur furnitur seperti **PT Jati Rekaan Furnitama**, tiga skenario nyata hampir selalu menjadi pemicu adopsi pola EF Core lanjutan ini:

1. **Audit pajak dan sengketa harga PO tahunan:** pada akhir tahun buku, auditor eksternal sering meminta bukti perubahan master harga papan jati, rotan, dan finishing sepanjang 12 bulan terakhir beserta siapa yang mengubahnya dan kapan perubahan terjadi. Kombinasi `SaveChangesInterceptor` (merekam siapa dan nilai sebelum/sesudah ke tabel `AuditLogs` append-only) dan SQL Server Temporal Table (`TemporalAsOf`) memungkinkan tim finance menjawab pertanyaan tersebut lewat satu query reproduktif dalam hitungan detik, tanpa harus memulihkan backup database bulanan ke server terpisah.
2. **Ekspansi grup usaha ke beberapa anak perusahaan:** saat perusahaan membuka entitas hukum baru (misalnya unit bisnis ekspor rotan terpisah dari unit produksi kayu jati), menjalankan satu deployment aplikasi dengan `CompanyId` + Global Query Filter lebih hemat biaya operasional dibanding memelihara banyak database terpisah di tahap awal. Namun, konsekuensinya tim wajib disiplin memasang integration test isolasi lintas-company di pipeline CI dan menjaga seluruh `IgnoreQueryFilters()` di balik policy `Auditor`.
3. **Penyesuaian harga musiman dan pengarsipan massal:** ketika tarif bahan baku kayu berubah akibat musim panen atau kurs valas, tim purchasing sering memperbarui harga ribuan SKU sekaligus lewat batch malam hari. Di sinilah tim berpengalaman membedakan jalur interaktif (memakai `SaveChangesAsync` + interceptor agar perubahan satu-dua item kaya akan konteks audit) dari jalur batch (`ExecuteUpdateAsync` dalam transaksi bersama `AuditLog` ringkasan dan pembaruan `TemporalPrices` eksplisit agar proses selesai dalam detik, bukan menit).

## Latihan

Empat latihan di folder `solusi/` ([`latihan-1`](solusi/latihan-1/README.md) sampai [`latihan-4`](solusi/latihan-4/README.md)) melatih setiap konsep inti secara terisolasi. Kerjakan sendiri terlebih dahulu sebelum membuka folder solusi. Setiap latihan dijalankan dengan `dotnet run <NamaFile>.cs` di PowerShell.

1. **[Dasar] Soft Delete & Audit Interceptor** (`SoftDeleteAuditInterceptor.cs`): ubah penghapusan entity `ITEM-1` menjadi soft delete (`isDeleted = true`) dan catat entri `SOFT_DELETE:ITEM-1` ke koleksi audit secara otomatis. Sebagai pengayaan tambahan, terapkan cabang `EntityState.Deleted` di `AuditTrailInterceptor` pada `kode/src/Belajar.EfAdvApi/Program.cs` agar pemanggilan `db.Remove(item)` ikut berubah menjadi soft delete.
   - *Kriteria selesai:* penghapusan tidak menghapus baris secara fisik, `audit.Count == 1` berisi `"SOFT_DELETE:ITEM-1"`, dan `dotnet run .\solusi\latihan-1\SoftDeleteAuditInterceptor.cs` mencetak `LULUS SoftDeleteAuditInterceptor`.
2. **[Menengah] Multi-Company Query Filter** (`MultiCompanyQueryFilter.cs`): saring kumpulan baris lintas perusahaan (`JATI`, `ROTAN`) yang memuat baris aktif dan terhapus agar query default untuk `JATI` hanya mengembalikan baris aktif milik `JATI` (`KAYU-1`). Sebagai pengayaan tambahan, ubah `HasQueryFilter` di `kode/src/Belajar.EfAdvApi/Program.cs` menjadi dua **Named Query Filters** (`"SoftDelete"` dan `"Company"`) lalu gunakan `IgnoreQueryFilters(["SoftDelete"])` di `QueryItems`.
   - *Kriteria selesai:* `visibleJati` berisi tepat 1 baris dengan `Sku == "KAYU-1"`, dan `dotnet run .\solusi\latihan-2\MultiCompanyQueryFilter.cs` mencetak `LULUS MultiCompanyQueryFilter`.
3. **[Menengah] Temporal Price History Query** (`TemporalPriceHistoryQuery.cs`): implementasikan pencarian harga historis `AsOf` pada daftar riwayat berrentang setengah terbuka `[From, To)` agar target `2026-12-05T00:00:00Z` mengembalikan `100_000m`, lalu uji pula titik batas `2026-12-10T00:00:00Z` yang harus mengembalikan `125_000m` tanpa ambiguitas.
   - *Kriteria selesai:* hasil lookup pada `2026-12-05T00:00:00Z` bernilai `100_000m`, dan `dotnet run .\solusi\latihan-3\TemporalPriceHistoryQuery.cs` mencetak `LULUS TemporalPriceHistoryQuery`.
4. **[Tantangan] Bulk Update Bypass Warning** (`BulkUpdateBypassWarning.cs`): simulasikan pengarsipan massal `ExecuteUpdateAsync` terhadap 250 baris yang melewati `SaveChangesInterceptor` dengan mencatat entri audit eksplisit `"BULK_ARCHIVE:rows=250"`. Sebagai pengayaan lanjutan, tambahkan metode `BulkSoftDeleteAsync` di `EfAdvancedCatalogService` yang memakai `ExecuteUpdateAsync` di dalam transaksi eksplisit sambil mencatat entri `BULK_ARCHIVE` ke `AuditTrail` hanya jika commit berhasil.
   - *Kriteria selesai:* `audit.Count == 1` berisi `"BULK_ARCHIVE:rows=250"`, dan `dotnet run .\solusi\latihan-4\BulkUpdateBypassWarning.cs` mencetak `LULUS BulkUpdateBypassWarning`.

## Ringkasan

- `SaveChangesInterceptor` memusatkan pencatatan audit trail (`INSERT`, `UPDATE`, `SOFT_DELETE`) dan konversi hapus menjadi soft delete di satu titik gerbang; pada API async production, Anda wajib meng-override `SavingChangesAsync` (bukan hanya `SavingChanges`).
- Global Query Filter (`HasQueryFilter`) menegakkan isolasi `CompanyId` dan penyaringan `IsDeleted == false` secara default pada seluruh query LINQ; selalu rujuk field/property instance (bukan variabel lokal) agar parameter query dievaluasi per request.
- `IgnoreQueryFilters()` mematikan seluruh filter sekaligus sehingga Anda wajib memasang ulang predikat `CompanyId` atau mengadopsi **Named Query Filters** di EF Core 10 (`IgnoreQueryFilters(["SoftDelete"])`).
- SQL Server Temporal Table (`IsTemporal()` + `TemporalAsOf`) menyimpan histori baris otomatis di engine database; saat memodelkan histori manual di SQLite, gunakan interval setengah terbuka `[ValidFromUtc, ValidToUtc)` bersama `ValueConverter` `DateTimeOffset` ke `UtcTicks`.
- `EF.CompileAsyncQuery` memangkas overhead kompilasi expression tree pada jalur lookup berfrekuensi tinggi, tetapi harus dipilih berdasarkan hasil profiling karena bentuk query-nya bersifat statis.
- `ExecuteUpdateAsync` dan `ExecuteDeleteAsync` mengeksekusi SQL set-based yang hemat memori dan round trip, tetapi **melewati** `SaveChangesInterceptor`, `ChangeTracker`, dan concurrency token default sehingga pencatatan audit serta pembaruan `UpdatedAtUtc` harus ditulis manual dalam satu transaksi.
- Laboratorium di `kode/` memakai SQLite in-memory dan query parameter `auditAuthorized` untuk kemudahan pengujian offline; di production, gunakan SQL Server/PostgreSQL sesuai arsitektur, simpan `AuditLogs` di tabel append-only, dan turunkan izin bypass dari `ClaimsPrincipal` server.

## Referensi resmi

- [Microsoft Learn · Interceptors in EF Core](https://learn.microsoft.com/en-us/ef/core/logging-events-diagnostics/interceptors)
- [Microsoft Learn · Global Query Filters](https://learn.microsoft.com/en-us/ef/core/querying/filters)
- [Microsoft Learn · What's New in EF Core 10 (Named Query Filters & ExecuteUpdate)](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/whatsnew)
- [Microsoft Learn · SQL Server Temporal Tables in EF Core](https://learn.microsoft.com/en-us/ef/core/providers/sql-server/temporal-tables)
- [Microsoft Learn · Value Conversions](https://learn.microsoft.com/en-us/ef/core/modeling/value-conversions)
- [Microsoft Learn · Compiled Queries](https://learn.microsoft.com/en-us/ef/core/performance/advanced-performance-topics#compiled-queries)
- [Microsoft Learn · ExecuteUpdate and ExecuteDelete](https://learn.microsoft.com/en-us/ef/core/saving/execute-insert-update-delete)
- [Microsoft Learn · Tracking vs. No-Tracking Queries](https://learn.microsoft.com/en-us/ef/core/querying/tracking)
- [Microsoft Learn · Efficient Querying](https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying)
- [Microsoft Learn · SQLite EF Core Provider Limitations](https://learn.microsoft.com/en-us/ef/core/providers/sqlite/limitations)

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) pada milestone **M5** (khususnya `M5-F07`):

- [ ] Terapkan `SaveChangesInterceptor` (meng-override `SavingChanges` dan `SavingChangesAsync`) untuk mengisi `UpdatedAtUtc`, mengubah `EntityState.Deleted` menjadi soft delete (`IsDeleted = true`), dan menulis entri `AuditLog` append-only dalam transaksi yang sama (mengacu `NFR-08`).
- [ ] Aktifkan Global Query Filter soft delete di semua entity yang mendukung soft delete, dan bila fitur multi-company dikerjakan (`M2-F03`), pisahkan filter soft delete dan `CompanyId` dengan Named Query Filters EF Core 10.
- [ ] Lindungi seluruh jalur bypass filter (`IgnoreQueryFilters`) di balik authorization policy role `Auditor` berbasis `ClaimsPrincipal` dan tambahkan integration test yang membuktikan data terhapus serta data perusahaan lain tidak bocor tanpa izin eksplisit.
- [ ] Konfigurasikan SQL Server Temporal Table (`IsTemporal()`) pada tabel harga master/katalog dan sediakan query riwayat `TemporalAsOf(utcTime)` untuk keperluan audit PO historis.
- [ ] Audit seluruh pemakaian `ExecuteUpdateAsync`/`ExecuteDeleteAsync` agar memperbarui `UpdatedAtUtc`/`IsDeleted` dan mencatat ringkasan audit secara eksplisit di dalam transaksi database.
- [ ] Pastikan seluruh endpoint baca memakai `.AsNoTracking()` dan projection DTO `.Select(...)` (serta evaluasi `EF.CompileAsyncQuery` pada lookup SKU berfrekuensi tinggi bila hasil profiling membutuhkannya).

---

← [49 · AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [51 · Aspire lanjutan & cloud-native .NET](../51-aspire-lanjutan-dan-cloud-native-dotnet/README.md) →
