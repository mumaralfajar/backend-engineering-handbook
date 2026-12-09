<!-- status:draft -->
# Modul 24 · Data access 2: relasi & performa query

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md), service `sqlserver` dari [infra](../../../infra/README.md)

Di modul 23, **PT Jati Rekaan Furnitama** hanya menyimpan daftar item, gudang, dan supplier yang berdiri sendiri. Modul ini menyambungkan tabel-tabel itu ke transaksi nyata: pesanan pembelian (`PurchaseOrders` beserta baris dan alamat kirim), Bill of Materials (`Boms` dan `BomLines`), saldo stok, dan kartu stok (`StockMovements`). Begitu tabel saling terhubung dan mutasi menumpuk menjadi ratusan ribu baris, cara Anda memuat data langsung menentukan apakah endpoint tetap ringan atau lambat akibat [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1), transfer kolom yang tidak perlu, atau full table scan. Anda akan merancang relasi di EF Core 10 beserta perilaku hapus dan pemetaan [value object](../../../05-lampiran/glosarium.md#value-object), mengukur langsung bahaya [lazy loading](../../../05-lampiran/glosarium.md#lazy-loading), beralih ke projection DTO dan [split query](../../../05-lampiran/glosarium.md#split-query), memakai raw SQL serta [Dapper](../../../05-lampiran/glosarium.md#dapper) secara aman, dan membuktikan efek [covering index](../../../05-lampiran/glosarium.md#covering-index) lewat [query plan](../../../05-lampiran/glosarium.md#query-plan) SQL Server.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memodelkan relasi one-to-many, [many-to-many](../../../05-lampiran/glosarium.md#many-to-many) (dengan maupun tanpa entity join), [owned type dan complex type](../../../05-lampiran/glosarium.md#owned-type) di EF Core 10, sekaligus mengatur `DeleteBehavior` agar terhindar dari multiple cascade paths SQL Server.
2. Membedakan eager loading (`Include`), explicit loading (`LoadAsync` dan `Query()`), dan lazy loading via proxy, lalu menjelaskan bagaimana akses di loop atau serialisasi JSON memicu N+1 query.
3. Menghilangkan N+1 dan over-fetching dengan projection ke DTO lewat `.Select(...)`, termasuk menghindari jebakan `.ToString()` pada enum di dalam query LINQ.
4. Memilih `.AsNoTracking()`, `.AsNoTrackingWithIdentityResolution()`, dan `.AsSplitQuery()` secara sadar berdasarkan kebutuhan konsistensi snapshot dan risiko perkalian baris.
5. Menulis `FromSql`, `SqlQuery<T>`, dan query [Dapper](../../../05-lampiran/glosarium.md#dapper) yang berbagi koneksi dan transaksi `DbContext` tanpa membuka celah [SQL injection](../../../05-lampiran/glosarium.md#sql-injection), sambil memahami implikasinya terhadap retry dan interceptor EF Core.
6. Merancang [covering index](../../../05-lampiran/glosarium.md#covering-index) (`INCLUDE`) serta predikat [SARGable](../../../05-lampiran/glosarium.md#sargable) (termasuk rentang waktu WIB ke UTC), lalu membaca `SET STATISTICS IO` dan Showplan XML untuk membedakan Index Seek, Key Lookup, Sort, dan Clustered Index Scan.

## Konsep

### Masalah yang diselesaikan

Pada backend ERP manufaktur, ada empat pekerjaan baca-tulis yang tampak sepele di data seed awal tetapi runtuh saat data tumbuh. Pertama, seorang supplier tidak boleh terhapus jika sudah punya riwayat Purchase Order (`PurchaseOrders`), sementara menghapus PO harus membersihkan baris PO (`PurchaseOrderLines`) sekaligus. Kedua, halaman detail supplier di `/api/v1/suppliers/{code}` memuat tiga koleksi sekaligus: daftar kontak, daftar item yang disetujui, dan lima PO terbaru. Jika semuanya digabung ke satu `JOIN`, jumlah baris hasil membengkak secara perkalian silang; jika dimuat satu per satu di dalam loop, jumlah query meledak menjadi N+1. Ketiga, laporan nilai persediaan membutuhkan agregasi `LEFT JOIN` dengan kondisi pada tabel kanan yang lebih jelas ditulis dalam SQL mentah via Dapper dibandingkan ekspresi LINQ yang berbelit. Keempat, kartu stok di `/api/v1/warehouses/{warehouseCode}/items/{itemCode}/stock-card` menyaring ratusan ribu baris mutasi dan mengembalikan 100 entri terbaru: tanpa index yang tepat, SQL Server memindai seluruh tabel dan mengurutkannya di memori setiap kali endpoint dibuka.

Setiap klaim performa dan jebakan di modul ini tidak berhenti pada teori: `kode/tests/Belajar.DataAccessApi.Tests/` menyertakan `SqlRecorder` (berbasis `DbCommandInterceptor`) yang menghitung perintah SQL aktual ke SQL Server 2025 serta `QueryPlanTests` yang membaca XML execution plan nyata.

### Relasi 1-N, M-N, owned type, dan complex type

Pada EF Core, perilaku default penghapusan relasi mengikuti keterikatan nullability [foreign key](../../../05-lampiran/glosarium.md#foreign-key), seperti dibuktikan di `ModelProbeTests`: foreign key wajib (non-nullable) otomatis mendapat `DeleteBehavior.Cascade`, sedangkan foreign key opsional (nullable) mendapat `DeleteBehavior.ClientSetNull`.

Aturan default ini berbahaya bila dibiarkan begitu saja pada master data atau saat dua jalur mengarah ke tabel yang sama:

- Pada `PurchaseOrder`, menghapus `Supplier` akan gagal atau mencoba menyapu riwayat dokumen bila dibiarkan `Cascade`. Karena itu `Supplier` diberi `DeleteBehavior.Restrict` (di SQL Server menghasilkan constraint `NO ACTION`), sehingga percobaan menghapus supplier yang sudah bertransaksi ditolak dengan SQL error `547`.
- `DestinationWarehouseId` bertipe `Guid?` (gudang tujuan pada PO bersifat opsional), dengan default `ClientSetNull`. Artinya database **tidak** memasang `ON DELETE SET NULL`. Bila `Warehouse` dihapus saat `PurchaseOrders` terkait sudah dimuat ke change tracker, EF Core mengosongkan `DestinationWarehouseId = null` sebelum menghapus gudang; bila `PurchaseOrders` tidak dimuat, SQL Server menolaknya dengan error `547`. Test `RelasiOpsional_FkDiNullkanEfHanyaBilaDependentDimuat` membuktikan kedua cabang ini.
- `Lines` pada `PurchaseOrder` adalah komposisi sejati (`Cascade`): baris PO tidak punya makna tanpa header-nya.
- Pada SQL Server, dua jalur `CASCADE` menuju tabel yang sama — misalnya `Part` ke `Recipe` (`Cascade`) dan `Part` ke `RecipeLine` (`Cascade`), sekaligus `Recipe` ke `RecipeLine` (`Cascade`) — langsung ditolak SQL Server saat DDL dibuat dengan **error 1785** (`may cause cycles or multiple cascade paths`). Itulah sebabnya pada `BomLineConfiguration`, `ComponentItem` harus memakai `DeleteBehavior.Restrict`.

```mermaid
flowchart LR
    S["Suppliers"] -->|"Restrict (1-N)"| PO["PurchaseOrders"]
    W["Warehouses"] -->|"ClientSetNull (0..1-N)"| PO
    PO -->|"Cascade (1-N)"| POL["PurchaseOrderLines"]
    S <-->|"M-N join: SupplierItems"| I["Items"]
    I -->|"Restrict"| BL["BomLines (payload)"]
    B["Boms"] -->|"Cascade (1-N)"| BL
```

Untuk relasi [many-to-many](../../../05-lampiran/glosarium.md#many-to-many), tersedia dua pendekatan di model `ErpDbContext`:

1. **Tanpa entity join** (`Supplier.ApprovedItems` ↔ `Item.ApprovedSuppliers`): dipakai ketika tabel penghubung (`SupplierItems`) hanya berisi sepasang foreign key tanpa atribut tambahan. EF Core mengelola `INSERT` dan `DELETE` baris penghubung secara otomatis. Saat menambah atau mencabut item lewat `PUT`/`DELETE /api/v1/suppliers/{code}/items/{itemCode}`, `SupplierEndpoints` memakai **filtered Include** (`.Include(s => s.ApprovedItems.Where(i => i.Id == item.Id)).AsSingleQuery()`) agar hanya baris join yang relevan yang dimuat, bukan ratusan item lain milik supplier tersebut.
2. **Dengan entity join ber-payload** (`BomLine`): dipakai ketika relasi menyimpan data bisnis tambahan (`QuantityPer` dan `ScrapFactor`). Primary key komposit `(BomId, ComponentItemId)` memastikan satu komponen muncul paling banyak satu kali dalam satu versi BOM.

```csharp
// File: src/Belajar.DataAccessApi/Data/Configurations/BomLineConfiguration.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Belajar.DataAccessApi.Data.Configurations;

public sealed class BomLineConfiguration : IEntityTypeConfiguration<BomLine>
{
    public void Configure(EntityTypeBuilder<BomLine> builder)
    {
        builder.ToTable("BomLines", table =>
            table.HasCheckConstraint("CK_BomLines_QuantityPer_Positive", "[QuantityPer] > 0"));

        // Satu komponen muncul sekali di satu BOM.
        builder.HasKey(x => new { x.BomId, x.ComponentItemId });
        builder.Property(x => x.QuantityPer).HasPrecision(18, 4);
        builder.Property(x => x.ScrapFactor).HasPrecision(5, 4);

        builder.HasOne(x => x.ComponentItem)
            .WithMany()
            .HasForeignKey(x => x.ComponentItemId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
```

Untuk memodelkan [value object](../../../05-lampiran/glosarium.md#value-object) tanpa identitas global, modul ini memakai keduanya sesuai karakteristik masing-masing:

- **Owned type (`OwnsMany` / `OwnsOne`)**: `Supplier.Contacts` dipetakan lewat `OwnsMany` ke tabel terpisah `SupplierContacts` dan **otomatis di-load** oleh EF Core bersama `Supplier` tanpa perlu menulis `.Include(s => s.Contacts)`. Untuk value object tunggal, `OwnsOne` memetakan entity terpisah di bawah kap (perbandingan di LINQ membandingkan kunci/identitas, tidak bisa memakai instance yang sama di dua property, dan tidak mendukung `ExecuteUpdateAsync` langsung pada value object).
- **Complex type (`ComplexProperty`, EF Core 8–10)**: `PurchaseOrder.ShipTo` (`sealed record ShippingAddress(string Street, string City, string PostalCode)`) dipetakan lewat `ComplexProperty` menjadi kolom `ShipTo_Street`, `ShipTo_City`, dan `ShipTo_PostalCode` langsung di tabel `PurchaseOrders` tanpa identitas terpisah. `RelationshipTests` (`ComplexType_MenjadiKolomDiTabelPoDanBisaDibandingkanPerNilai`) membuktikan perbandingan nilai `o.ShipTo == wanted` diterjemahkan ke perbandingan ketiga kolom di SQL, sedangkan `ModelProbeTests` membuktikan `c.Shipping == c.Billing` vs `WHERE 0 = 1` pada `OwnsOne`, dukungan `ExecuteUpdateAsync(s => s.SetProperty(c => c.Shipping, c => c.Billing))`, serta kebolehan memakai ulang satu instance `record` di dua property. Mulai **EF Core 10**, `ComplexProperty` juga sudah mendukung properti nullable dalam mode relasional (dan `ComplexCollection` via `.ToJson()`). Yang tetap membutuhkan `OwnsOne`/`OwnsMany` adalah pemodelan koleksi anak di tabel relasional terpisah (non-JSON) atau relasi yang memiliki navigation ke entity lain.

### Eager, explicit, dan lazy loading beserta bahayanya

Secara default di EF Core, jika Anda menjalankan query `db.PurchaseOrders` tanpa `.Include(...)`, navigation property koleksi (`Lines`) bernilai kosong dan reference (`Supplier`) bernilai `null` — **tanpa exception**. Yang sering mengejutkan adalah relationship fix-up: jika `SUP-JATI-01` kebetulan sudah di-load sebelumnya ke `DbContext` yang sama, `o.Supplier` pada hasil query berikutnya tiba-tiba terisi otomatis (`QueryLoadingTests.EntityYangSudahDiTrack_TersambungSendiriWalauTanpaInclude`). Kode yang bergantung pada kebetulan urutan query seperti itu sangat rapuh.

EF Core menyediakan tiga cara memuat relasi:

| Strategi | Kapan SQL dikirim | Catatan utama |
|---|---|---|
| Eager (`Include` / `ThenInclude`) | Bersama query awal (1 query `JOIN` atau N query split) | Mudah memicu over-fetching semua kolom entity atau perkalian baris jika koleksi lebih dari satu |
| Explicit (`Entry(...).LoadAsync` / `.Query()`) | Saat Anda memanggil `.LoadAsync()` secara eksplisit | Aman bila hanya mengambil 1 induk atau agregat via `.Query().CountAsync()`; menjadi N+1 bila ditaruh di dalam loop |
| Lazy (`UseLazyLoadingProxies()`) | Otomatis saat navigation property `virtual` diakses | Menipu mata karena loop C# polos mengirim SQL tersembunyi, mudah crash saat serialisasi JSON atau di luar scope `DbContext` |

`LazyLoadingTests` mendemonstrasikan tiga kegagalan klasik lazy loading memakai model proxy terpisah (class domain utama `PurchaseOrder` dan `Supplier` sengaja dibuat `sealed` agar tidak pernah dipasangi proxy):

```csharp
// File: tests/Belajar.DataAccessApi.Tests/LazyLoadingTests.cs
    [Fact]
    public async Task IgnoreCycles_MenyembunyikanErrorTetapiNPlusSatuTetapTerjadi()
    {
        var sql = new SqlRecorder();
        await using var db = CreateContext(sql);
        var orders = await db.Orders.ToListAsync();
        Assert.Single(sql.Commands);

        var json = JsonSerializer.Serialize(
            orders, new JsonSerializerOptions { ReferenceHandler = ReferenceHandler.IgnoreCycles });

        Assert.Contains("\"Lines\"", json);
        // Serializer yang memicu query, bukan kode Anda.
        Assert.Equal(4, sql.Commands.Count);
    }
```

Pertama, mengiterasi `orders.Sum(o => o.Lines.Count)` untuk 3 PO mengirim `1 + 3 = 4` command SQL (N+1). Kedua, mengembalikan entity lazy langsung ke `JsonSerializer` tanpa `IgnoreCycles` memicu query tambahan lalu meledak dengan `JsonException` karena siklus `Order -> Lines -> Order`. Ketiga, menambalnya dengan `ReferenceHandler.IgnoreCycles` hanya menyembunyikan crash: serializer diam-diam memicu lazy query N+1 saat membaca setiap properti, atau melempar `InvalidOperationException` jika `DbContext` sudah di-dispose sebelum respons diserialisasi.

Explicit loading juga bukan berarti bebas N+1: memanggil `await db.Entry(order).Collection(o => o.Lines).LoadAsync()` di dalam `foreach` untuk 2 PO tetap mengirim `1 + 2 = 3` query. Gunakan explicit loading bukan di loop, melainkan lewat `.Query()` ketika Anda hanya butuh menghitung atau menyaring anak dari satu entity yang sudah ter-load — misalnya `await db.Entry(order).Collection(o => o.Lines).Query().CountAsync(...)`, yang menerjemahkan ke `SELECT COUNT(*)` di SQL tanpa memuat baris koleksi ke memori.

> [!WARNING]
> **Jebakan:** menyalakan `UseLazyLoadingProxies()` sebagai jalan pintas menghindari `Include` adalah sumber latensi tersembunyi yang paling sulit dilacak di review kode, karena tidak ada kata kunci database sama sekali di loop atau DTO mapper tempat query ditembakkan.

### N+1 dan projection ke DTO (`Select`)

Cara paling efektif untuk endpoint baca adalah memproyeksikan langsung ke record DTO lewat `.Select(...)` sebelum memanggil `.ToListAsync()` atau `.SingleOrDefaultAsync()`. Projection menyelesaikan dua masalah sekaligus: seluruh tree DTO diterjemahkan menjadi **satu statement `SELECT`** (zero N+1) dan SQL hanya meminta kolom yang benar-benar dibutuhkan respons HTTP, tanpa kolom berat seperti `RowVersion` atau kolom sensitif seperti `Npwp`. Terlebih lagi, hasil `.Select(...)` ke record/tipe non-entity **tidak dimasukkan ke `ChangeTracker`**, sehingga memori snapshot nol tanpa perlu menulis `.AsNoTracking()`.

Lihat bagaimana `PurchaseOrderQueries.FindAsync` mengambil header PO, kode supplier, kode gudang opsional, complex type `ShipTo`, dan seluruh baris PO terurut dalam satu query:

```csharp
// File: src/Belajar.DataAccessApi/Queries/PurchaseOrderQueries.cs
    public static Task<PurchaseOrderDetail?> FindAsync(ErpDbContext db, Guid id, CancellationToken ct) =>
        db.PurchaseOrders
            .AsNoTracking()
            .Where(o => o.Id == id)
            .Select(o => new PurchaseOrderDetail(
                o.Id,
                o.Number,
                o.OrderDate,
                o.Status,
                o.Supplier.Code,
                o.DestinationWarehouse!.Code,
                o.ShipTo,
                o.TotalAmount,
                o.Lines
                    .OrderBy(l => l.LineNumber)
                    .Select(l => new PurchaseOrderLineDto(
                        l.LineNumber,
                        l.Item.Code,
                        l.Item.Name,
                        l.OrderedQuantity,
                        l.UomCode,
                        l.UnitPrice,
                        l.Amount))
                    .ToList()))
            .SingleOrDefaultAsync(ct);
```

Perhatikan dua detail teknis penting pada projection EF Core:

1. **`o.DestinationWarehouse!.Code` aman di SQL:** meskipun `DestinationWarehouse` boleh `null`, operator `!` di dalam expression tree tidak dieksekusi di C#. EF Core menerjemahkannya ke `LEFT JOIN` sehingga baris dengan gudang `null` tetap muncul dengan `WarehouseCode = null` tanpa `NullReferenceException`.
2. **Jangan panggil `.ToString()` pada enum di dalam `.Select(...)`:** `QueryLoadingTests.ToStringDiProjection_MenjadiCastNvarcharMax` membuktikan bahwa `o.Status.ToString()` diterjemahkan SQL Server menjadi `CAST([p].[Status] AS nvarchar(max))`, memaksa konversi LOB pada setiap baris dan menghambat optimalisasi tipe/index. Proyeksikan properti enum aslinya (`StockMovementType` / `PurchaseOrderStatus`) lalu pasang `[property: JsonConverter(typeof(JsonStringEnumConverter<...>))]` pada record DTO seperti di `StockCardEntry` dan `PurchaseOrderSummary` (endpoint katalog warisan Modul 23 tetap dibiarkan kompatibel agar kontrak API sebelumnya tidak berubah).

### `AsNoTracking` dan split query

`.AsNoTracking()` melewatkan pencatatan snapshot di change tracker untuk query yang mengembalikan entity utuh (bila `.Select(...)` sudah memproyeksikan DTO non-entity, EF Core otomatis tidak men-track). Namun ada selisih penting antara `.AsNoTracking()` dan `.AsNoTrackingWithIdentityResolution()`:

- Dengan **`.AsNoTracking()`**, setiap baris `PurchaseOrderLine` yang merujuk item sama (`RM-JATI-PAPAN`) menciptakan instance objek `Item` baru di memori (`Assert.NotSame`).
- Dengan **`.AsNoTrackingWithIdentityResolution()`**, EF Core memakai kamus identitas sementara selama materialisasi satu query sehingga baris 1 dan baris 2 berbagi referensi objek `Item` yang sama di memori (`Assert.Same`), sementara `db.ChangeTracker.Entries()` tetap kosong. Pilih identity resolution ketika satu graph hasil punya banyak rujukan berulang ke master data yang sama.

Ketika satu query memuat **lebih dari satu koleksi sejajar** (misalnya 1 supplier memiliki 3 kontak, 4 approved item, dan 5 PO), SQL `JOIN` tunggal (`.AsSingleQuery()`) menghasilkan cartesian explosion sebanyak `3 × 4 × 5 = 60` baris mentah yang dikirim dari SQL Server untuk mewakili 12 entitas anak. Pada tabel dengan ratusan baris anak, transfer jaringan dan alokasi materialisasi membengkak tajam.

Solusinya adalah **`.AsSplitQuery()`**, yang memecah pengambilan menjadi satu query induk ditambah satu query per koleksi (`1 + 3 = 4` round trip terurut, hanya `1 + 3 + 4 + 5 = 13` baris mentah pada contoh di atas). Di `DatabaseSetup.cs`, aplikasi mengonfigurasi:

```csharp
// File: src/Belajar.DataAccessApi/Data/DatabaseSetup.cs
    public static DbContextOptionsBuilder UseErpSqlServer(
        this DbContextOptionsBuilder options,
        string connectionString) =>
        options
            .UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure(maxRetryCount: 3))
            // Include dua koleksi tanpa memilih AsSingleQuery atau AsSplitQuery dibuat gagal.
            .ConfigureWarnings(w => w.Throw(RelationalEventId.MultipleCollectionIncludeWarning))
            .UseSeeding((context, _) => ErpSeedData.Seed(context))
            .UseAsyncSeeding((context, _, ct) => ErpSeedData.SeedAsync(context, ct));
```

Memasang `Throw(RelationalEventId.MultipleCollectionIncludeWarning)` memaksa developer memilih secara sadar `.AsSplitQuery()` (seperti `SupplierQueries.FindAsync`) atau `.AsSingleQuery()`, tidak pernah membiarkan cartesian explosion lolos diam-diam.

Namun split query membawa dua konsekuensi nyata:

1. **Bukan satu snapshot atomik antar-query (kecuali di transaksi `SNAPSHOT`/`REPEATABLE READ`):** `QueryLoadingTests.SplitQuery_PenulisLainDiAntaraDuaCommandMenghasilkanDataTidakKonsisten` mensimulasikan request lain menyisipkan baris PO baru tepat di jeda antara command pertama (membaca header `PurchaseOrders`) dan command kedua (membaca `PurchaseOrderLines`). Hasilnya `order.TotalAmount` terbaca `1000m` (keadaan lama) sementara `order.Lines.Sum(...)` terbaca `6000m` (keadaan baru). Untuk laporan finansial atau dokumen yang butuh konsistensi titik waktu mutlak, jalankan di dalam transaksi dengan isolasi yang sesuai atau pakai single query.
2. **Urutan saat memakai `Take`:** di EF Core 10, kombinasi `OrderBy(...).Take(n).Include(...).AsSplitQuery()` otomatis menambahkan primary key (`ORDER BY [p].[OrderDate], [p].[Id]`) pada setiap command anak agar urutan induk identik antar-query — sedangkan `Skip`/`Take` tanpa koleksi tetap hanya mengurutkan kolom yang Anda tulis.

### Raw SQL dan Dapper untuk reporting

EF Core mendukung dua jalur SQL mentah bawaan plus micro-ORM seperti **Dapper**:

- **`FromSql($"...")`** (untuk entity terdaftar di `DbContext`) dan **`db.Database.SqlQuery<TRow>($"...")`** (untuk record DTO bebas tanpa `DbSet`): memakai `FormattableString`, sehingga setiap interpolasi C# `{variable}` otomatis diubah menjadi SQL parameter `@p0`, bukan penggabungan string. Keuntungan besar `SqlQuery<TRow>` adalah hasilnya masih bisa dikomposisi dengan LINQ (`.Where(...)`, `.OrderBy(...)`), yang dibungkus EF Core sebagai subquery `) AS [b]`.
- **Bahaya `FromSqlRaw` dengan string concatenation:** menggabungkan string input user langsung ke `FromSqlRaw("... '" + code + "'")` membuka [SQL injection](../../../05-lampiran/glosarium.md#sql-injection) penuh; `RawSqlAndDapperTests` membuktikan input `"x' OR 1=1 --"` mengembalikan seluruh gudang dari database. Jangan pakai `FromSqlRaw` kecuali semua nilainya dikirim lewat array `SqlParameter` eksplisit.
- **Dapper untuk query analitik/reporting:** query laporan yang memakai `LEFT JOIN` dengan kondisi non-standar atau ekspresi agregasi SQL murni lebih mudah dibaca sebagai SQL eksplisit lewat `QueryAsync<T>`.

```csharp
// File: src/Belajar.DataAccessApi/Queries/InventoryValueReport.cs
        var sql = warehouseCode is null
            ? Select + GroupAndOrder
            : Select + "\nWHERE w.Code = @warehouseCode" + GroupAndOrder;

        var command = new CommandDefinition(
            sql,
            warehouseCode is null ? null : new { warehouseCode },
            // Koneksi dan transaksi milik DbContext dipakai bersama.
            transaction: db.Database.CurrentTransaction?.GetDbTransaction(),
            cancellationToken: ct);

        var rows = await db.Database.GetDbConnection().QueryAsync<InventoryValueRow>(command);
        return rows.AsList();
```

Ketika memanggil Dapper lewat koneksi milik `DbContext` (`GetDbConnection()`), ingat tiga aturan penting yang seluruhnya diuji di `RawSqlAndDapperTests`:

1. **Selalu teruskan `transaction: db.Database.CurrentTransaction?.GetDbTransaction()`:** jika ada transaksi `DbContext` yang aktif dan Anda lupa menyerahkannya ke Dapper, ADO.NET langsung melempar `InvalidOperationException` (`ExecuteReader requires the command to have a transaction...`). Jika diteruskan, Dapper langsung melihat perubahan `SaveChangesAsync()` yang belum di-commit.
2. **Dapper melewati `EnableRetryOnFailure` dan `DbCommandInterceptor` milik EF Core:** karena dipanggil langsung di `DbConnection` ADO.NET, log SQL interceptor EF Core dan retry transien EF Core **tidak aktif** untuk pemanggilan Dapper tersebut (perhatikan log `SqlRecorder` tetap kosong pada test `Dapper_TidakLewatInterceptorEfCore`). Jika query Dapper butuh retry transien saat berada di luar transaksi, bungkus eksekusinya atau pakai execution strategy secara eksplisit.
3. **Dengan `EnableRetryOnFailure` aktif, transaksi manual wajib lewat `CreateExecutionStrategy().ExecuteAsync(...)`:** memanggil `BeginTransactionAsync()` langsung di `DbContext` yang mengaktifkan retry akan langsung ditolak EF Core (mekanisme transaksi & concurrency lengkapnya dibahas di modul 25).

> [!CAUTION]
> **Keamanan:** `FromSql($"...")` dan `SqlQuery<T>($"...")` hanya aman bila argumennya berjenis `FormattableString`. Jika Anda terlebih dahulu menaruh SQL ke variabel `string sql = $"..."` lalu mengoper `sql` ke `SqlQueryRaw` atau Dapper tanpa parameter, kompilator akan membentuk string mentah sebelum masuk ke provider dan parameterisasi hilang seketika! Pastikan hanya konstanta SQL yang dirangkai di string, dan semua input pemanggil lewat parameter `@name` atau interpolasi `FormattableString` langsung.

### Index dan membaca execution plan

Setiap permintaan kartu stok pada 200.000 baris mutasi menjalankan query berikut di `StockCardQueries`:

```csharp
// File: src/Belajar.DataAccessApi/Queries/StockCardQueries.cs
    public static IQueryable<StockCardEntry> Entries(
        ErpDbContext db,
        Guid itemId,
        Guid warehouseId,
        DateTimeOffset fromUtc,
        DateTimeOffset toUtcExclusive,
        int limit) =>
        db.StockMovements
            .AsNoTracking()
            // Kolom dibiarkan apa adanya di sisi kiri perbandingan, sehingga bisa di-seek lewat index.
            .Where(m => m.ItemId == itemId
                && m.WarehouseId == warehouseId
                && m.OccurredAtUtc >= fromUtc
                && m.OccurredAtUtc < toUtcExclusive)
            .OrderByDescending(m => m.OccurredAtUtc).ThenByDescending(m => m.Id)
            .Take(limit)
            .Select(m => new StockCardEntry(m.OccurredAtUtc, m.MovementType, m.Quantity, m.SourceDocument));
```

Dua prinsip desain query bertemu di sini:

1. **Rentang tanggal bisnis WIB → rentang setengah terbuka UTC yang [SARGable](../../../05-lampiran/glosarium.md#sargable):** input user adalah tanggal kalender WIB (`Asia/Jakarta`), bukan UTC. `ToUtcRange(from, to)` mengubah `[2026-11-01, 2026-11-30]` menjadi `[2026-10-31T17:00:00Z, 2026-11-30T17:00:00Z)` lalu membandingkan langsung kolom `m.OccurredAtUtc >= fromUtc && m.OccurredAtUtc < toUtcExclusive`. Kolom di sisi kiri perbandingan dibiarkan murni tanpa dibungkus fungsi seperti `.Year`, `.Month`, atau `DATEADD`. Jika Anda membungkus kolom tanggal dengan `m.OccurredAtUtc.Year == 2026 && m.OccurredAtUtc.Month == 11`, `QueryPlanTests` membuktikan index hanya bisa mencari `(ItemId, WarehouseId)` lalu membaca semua 500 mutasi item di gudang tersebut alih-alih puluhan baris sebulan. Lebih parah lagi, membungkus kolom kunci pertama (`m.ItemId.ToString() == idText`) memaksa SQL Server membaca **seluruh 200.003 baris**.
2. **Covering index `IX_StockMovements_StockCard` dengan `INCLUDE`:** pada `StockMovementConfiguration`, kunci index dipasang pada `(ItemId, WarehouseId, OccurredAtUtc)` yang cocok persis dengan predikat kesamaan + rentang + urutan `ORDER BY`. Sedangkan kolom lain yang hanya di-`SELECT` (`MovementType`, `Quantity`, `SourceDocument`) diletakkan di `.IncludeProperties(...)` (`INCLUDE` di SQL Server).

Dampaknya terlihat langsung di `SET STATISTICS IO ON` dan actual execution plan:

| Kondisi index (200.000 baris) | Operator utama | Key Lookup? | Dampak utama |
|---|---|---|---|
| Tanpa `IX_StockMovements_StockCard` (hanya `PK` + index `ItemId`) | `Clustered Index Scan` + `Sort` | — | Memindai seluruh tabel lalu mengurutkan di memori; >1.000 logical reads |
| Kunci `(ItemId, WarehouseId, OccurredAtUtc)` **tanpa** `INCLUDE` | `Index Seek` + `Key Lookup (Clustered)` | Ya | Harus melompat ke clustered index satu per satu untuk mengambil `MovementType`, `Quantity`, `SourceDocument` (>5× reads dibanding covering) |
| Covering index `IX_StockMovements_StockCard` + `INCLUDE` | `Index Seek` murni + `Top` | Tidak | Langsung membaca daun B-tree dalam urutan mundur tanpa `Sort` dan tanpa menyentuh tabel utama (<20 logical reads) |

Kenapa pada covering index tidak ada operator `Sort` meskipun query menulis `OrderByDescending(m => m.OccurredAtUtc).ThenByDescending(m => m.Id)`? Karena B-tree bersifat terurut dua arah: SQL Server cukup melakukan **backward scan** pada index yang kunci utamanya menaik. Kolom `Id` adalah clustered key `StockMovements` (`bigint IDENTITY`), sehingga di SQL Server kolom clustered key ikut tersimpan di leaf non-clustered index untuk menjaga keunikan tie-breaker secara otomatis.

> [!IMPORTANT]
> **Di production:** index baru tidak boleh diuji hanya di tabel berisi lima baris data seed; SQL Server hampir selalu memilih `Clustered Index Scan` untuk tabel sekecil satu halaman 8 KB. Selalu uji execution plan pada volume data realistis, perbarui statistik tabel (`UPDATE STATISTICS`) bila baru memuat batch besar, dan perhatikan jumlah `logical reads` plus hilangnya operator `Sort` serta `Key Lookup`.

## Praktik

Project contoh modul ini melanjutkan codebase Modul 23 di `kode/` (`ErpCatalog.slnx`). Anda akan menjalankan aplikasi & seluruh test integrasi di SQL Server 2025, lalu mempraktikkan langsung penghapusan dan pembuatan ulang covering index `IX_StockMovements_StockCard` pada 200.000 baris data untuk melihat perubahan `logical reads` dan execution plan secara nyata.

### Langkah 1 · Jalankan SQL Server

Dari folder `infra/` di root repository, pastikan container SQL Server 2025 berjalan dan sehat:

```powershell
docker compose --profile sqlserver up -d
docker compose --profile sqlserver ps
```

### Langkah 2 · Restore tool, siapkan konfigurasi dev & apply migration

Masuk ke folder `kode/` modul ini, restore `dotnet-ef` (`10.0.15`), lalu salin file konfigurasi contoh dan sesuaikan placeholder password dengan `MSSQL_SA_PASSWORD` yang ada di `../../../../infra/.env.example`:

```powershell
dotnet tool restore
Copy-Item .\src\Belajar.DataAccessApi\appsettings.Development.json.example .\src\Belajar.DataAccessApi\appsettings.Development.json
# Ganti placeholder password di appsettings.Development.json dengan MSSQL_SA_PASSWORD di ../../../../infra/.env.example
dotnet build .\ErpCatalog.slnx
dotnet dotnet-ef database update --project .\src\Belajar.DataAccessApi
```

Perintah terakhir menerapkan empat migration berurutan (`InitialCreate`, `AddItemReorderPoint`, `AddPurchasingAndInventory`, `AddStockCardIndex`) lalu mengisi seed awal untuk **PT Jati Rekaan Furnitama** (`JPR-BB`, `SBY-DIST`, `SUP-JATI-01`, `SUP-FIN-02`, 4 item termasuk `FG-KM01-JATI`, 3 PO, 2 BOM, 3 saldo, dan 3 mutasi awal).

### Langkah 3 · Jalankan API dan inspeksi endpoint

Nyalakan API pada port `5241` lalu panggil endpoint baru dari terminal kedua:

```powershell
dotnet run --project .\src\Belajar.DataAccessApi --urls http://localhost:5241
```

Di terminal lain, uji detail supplier (split query 3 koleksi), daftar PO (projection), dan laporan nilai persediaan (Dapper):

```powershell
Invoke-RestMethod http://localhost:5241/api/v1/suppliers/SUP-JATI-01
Invoke-RestMethod "http://localhost:5241/api/v1/purchase-orders?sort=number"
Invoke-RestMethod http://localhost:5241/api/v1/reports/inventory-value
```

Perhatikan output log SQL EF Core di konsol aplikasi ketika memanggil `/api/v1/suppliers/SUP-JATI-01` vs `/api/v1/reports/inventory-value` — yang pertama menampilkan beberapa statement `SELECT` dari `.AsSplitQuery()`, sedangkan yang terakhir berjalan melalui Dapper di luar log SQL EF Core. Hentikan server dengan `Ctrl+C`.

### Langkah 4 · Jalankan seluruh test suite & verifikasi otomatis

Masih dari folder `kode/`, jalankan 171 test integrasi sekaligus script verifikasi menyeluruh `uji.ps1`:

```powershell
dotnet test .\ErpCatalog.slnx
pwsh -NoProfile -File .\uji.ps1
```

Pastikan semua test lulus dan `uji.ps1` ditutup dengan `SEMUA LULUS (12/12 pemeriksaan Modul 24 ASP.NET Core)`.

### Langkah 5 · Ukur query plan sebelum covering index pada 200.000 baris

Sekarang simulasikan kondisi sebelum covering index ada pada database demo `BelajarModul24_Demo` (atau jalankan di database bersih agar urut). Hapus sementara blok `.HasIndex(...)` `IX_StockMovements_StockCard` di `src/Belajar.DataAccessApi/Data/Configurations/StockMovementConfiguration.cs`, hapus migration `AddStockCardIndex`, terapkan ke database bersih, lalu muat 200.000 baris data volume dengan `tools/seed-volume.sql` dan ukur lewat `tools/show-plan.ps1`:

```powershell
dotnet dotnet-ef database drop --force --project .\src\Belajar.DataAccessApi
dotnet dotnet-ef migrations remove --project .\src\Belajar.DataAccessApi
dotnet dotnet-ef database update --project .\src\Belajar.DataAccessApi

Get-Content .\tools\seed-volume.sql -Raw | docker exec -i belajar-backend-sqlserver-1 /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "ganti-dengan-password-dev-anda" -d BelajarModul24_Demo -b -I
pwsh -NoProfile -File .\tools\show-plan.ps1 -Database BelajarModul24_Demo
```

(Ganti placeholder password pada perintah `sqlcmd` di atas dengan nilai `MSSQL_SA_PASSWORD` lokal Anda di `infra/.env.example`; bila mengubah password di `infra/.env`, setel pula `$env:MSSQL_SA_PASSWORD` agar `show-plan.ps1` dan `uji.ps1` memakai nilai yang sama.) Keluaran plan sebelum covering index pada satu eksekusi verifikasi modul menunjukkan pemindaian penuh disertai `Sort`:

```text
logical reads: 2976
operator: Top
operator: Sort
operator: Clustered Index Scan [PK_StockMovements]
```

### Langkah 6 · Tambahkan kembali covering index lewat migration

Kembalikan blok covering index di `StockMovementConfiguration.cs`:

```csharp
// File: src/Belajar.DataAccessApi/Data/Configurations/StockMovementConfiguration.cs
        // Covering index untuk kartu stok: kolom kunci untuk mencari dan mengurutkan,
        // kolom INCLUDE agar SQL Server tidak perlu kembali ke tabel.
        builder.HasIndex(x => new { x.ItemId, x.WarehouseId, x.OccurredAtUtc })
            .IncludeProperties(x => new { x.MovementType, x.Quantity, x.SourceDocument })
            .HasDatabaseName("IX_StockMovements_StockCard");
```

Buat ulang migration `AddStockCardIndex`, periksa file migration yang dihasilkan (perhatikan anotasi `SqlServer:Include` sekaligus drop index bawaan `IX_StockMovements_ItemId` yang sudah tercakup oleh prefix `(ItemId, ...)`), lalu terapkan ke database:

```powershell
dotnet dotnet-ef migrations add AddStockCardIndex --project .\src\Belajar.DataAccessApi
dotnet dotnet-ef database update --project .\src\Belajar.DataAccessApi
```

### Langkah 7 · Ukur ulang sesudah covering index

Jalankan kembali `tools/show-plan.ps1` pada database dan 200.000 baris data yang sama:

```powershell
pwsh -NoProfile -File .\tools\show-plan.ps1 -Database BelajarModul24_Demo
```

Bandingkan hasilnya: `Clustered Index Scan` dan `Sort` hilang seluruhnya, digantikan `Index Seek [IX_StockMovements_StockCard]` tanpa `Key Lookup` dengan `logical reads` turun dari 2.976 menjadi 4 (di bawah 20):

```text
logical reads: 4
operator: Top
operator: Index Seek [IX_StockMovements_StockCard]
```

Bila tidak dipakai lagi, bersihkan database demo dengan `dotnet dotnet-ef database drop --force --project .\src\Belajar.DataAccessApi`.

## Konvensi & best practice production

- **Tulis eksplisit setiap `DeleteBehavior` non-cascade pada konfigurasi:** jangan andalkan ingatan soal default wajib = `Cascade` vs opsional = `ClientSetNull`. Pasang `Restrict` untuk master data (`Supplier`, `Warehouse`, `Item`) dan putus jalur kedua dengan `Restrict` untuk mencegah error 1785 multiple cascade paths.
- **Jangan pernah menyalakan lazy loading pada aggregate API:** jadikan class entity `sealed`, properti navigasi tidak `virtual`, dan baca relasi lewat projection DTO atau query eksplisit.
- **Standarkan query baca pada `.Select(...)` atau `.AsNoTracking()`:** DTO `.Select(...)` tidak men-track entity, mencegah over-fetching kolom sensitif, dan menjamin satu query untuk endpoint daftar. Gunakan `.AsNoTrackingWithIdentityResolution()` bila perlu men-track identitas objek dalam satu graph entitas read-only.
- **Aktifkan `Throw(RelationalEventId.MultipleCollectionIncludeWarning)` di startup:** paksa tim memilih `.AsSplitQuery()` atau `.AsSingleQuery()` setiap kali memuat dua koleksi atau lebih, bukan meledak diam-diam lewat cartesian explosion.
- **Proyeksikan enum langsung ke DTO + `JsonStringEnumConverter<T>`:** hindari `.ToString()` di dalam `.Select(...)` supaya SQL Server tidak menghasilkan `CAST(... AS nvarchar(max))`.
- **Saat memakai Dapper di atas koneksi `DbContext`, wajib teruskan transaksi aktif dan pahami batas retry:** selalu oper `db.Database.CurrentTransaction?.GetDbTransaction()` di `CommandDefinition`, dan jangan lupa Dapper melewati interceptor maupun `EnableRetryOnFailure`.
- **Verifikasi index lewat `logical reads` dan XML Showplan pada data volume:** tulis predikat rentang waktu dalam bentuk setengah terbuka SARGable (`>= from && < toExclusive`) tanpa membungkus kolom di sisi kiri dengan fungsi.

> [!IMPORTANT]
> **Di production:** `AddStockCardIndex` dibangun dengan `CREATE INDEX` biasa, yang menahan table lock penulisan pada SQL Server edisi standar selama index dibangun. Pada tabel mutasi besar di production yang aktif, jadwalkan pembuatan index saat traffic rendah atau gunakan opsi `ONLINE = ON` (tersedia di SQL Server Enterprise/Azure SQL) melalui migration SQL kustom agar transaksi gudang tidak macet.

## Kesalahan umum (anti-pattern)

### 1. Memuat relasi di dalam loop atau memakai lazy loading di balik serializer

```csharp
// File: src/Belajar.DataAccessApi/Queries/PurchaseOrderQueries.cs (salah)
// Pseudo-code, tidak untuk dijalankan
var orders = await db.PurchaseOrders.ToListAsync(ct);
foreach (var order in orders)
{
    await db.Entry(order).Collection(o => o.Lines).LoadAsync(ct);
}
```

Akibatnya: setiap baris PO mengirim round trip query tambahan ke SQL Server, seperti dibuktikan di `ExplicitLoadingDiDalamLoop_AdalahNPlusSatu` dan `LazyLoadingTests`. Perbaikannya adalah projection `.Select(...)` yang menghitung atau memuat detail sekaligus dalam satu perintah SQL:

```csharp
// File: src/Belajar.DataAccessApi/Queries/PurchaseOrderQueries.cs
        // Satu SELECT: nama supplier, kode gudang, dan jumlah baris dihitung database.
        var items = await ordered
            .Skip((filter.Page - 1) * filter.PageSize)
            .Take(filter.PageSize)
            .Select(o => new PurchaseOrderSummary(
                o.Id,
                o.Number,
                o.OrderDate,
                o.Status,
                o.Supplier.Code,
                o.Supplier.Name,
                o.DestinationWarehouse!.Code,
                o.Lines.Count,
                o.TotalAmount))
            .ToListAsync(ct);
```

### 2. Menggabungkan string ke `FromSqlRaw` alih-alih `FormattableString`

```csharp
// File: tests/Belajar.DataAccessApi.Tests/RawSqlAndDapperTests.cs (salah)
// Pseudo-code, tidak untuk dijalankan
var found = await db.Warehouses
    .FromSqlRaw("SELECT * FROM Warehouses WHERE Code = '" + code + "'")
    .ToListAsync();
```

Akibatnya: input `"x' OR 1=1 --"` menembus predikat `WHERE` dan mengembalikan seluruh isi tabel `Warehouses`. Perbaikannya selalu memakai interpolasi terparameter `FromSql($"...")` (atau [parameterized query](../../../05-lampiran/glosarium.md#parameterized-query) `@name` di Dapper):

```csharp
// File: tests/Belajar.DataAccessApi.Tests/RawSqlAndDapperTests.cs
        var found = await db.Warehouses.FromSql($"SELECT * FROM Warehouses WHERE Code = {Attack}").ToListAsync();
```

### 3. Membungkus kolom ber-index dengan fungsi tanggal atau konversi tipe

```csharp
// File: src/Belajar.DataAccessApi/Queries/StockCardQueries.cs (salah)
// Pseudo-code, tidak untuk dijalankan
var entries = await db.StockMovements
    .Where(m => m.ItemId == itemId
        && m.WarehouseId == warehouseId
        && m.OccurredAtUtc.Year == 2026
        && m.OccurredAtUtc.Month == 11)
    .ToListAsync(ct);
```

Akibatnya: predikat menjadi non-SARGable, sehingga index tidak dapat mempersempit rentang waktu (`QueryPlanTests` membuktikan 500 mutasi seumur hidup item terbaca semua alih-alih puluhan mutasi November saja). Pada Latihan 3 pun, mengirim parameter `datetime` (`DateTime` biasa) terhadap kolom SQL `date` memaksa SQL Server menyisipkan operator konversi `Nested Loops (GetRangeThroughConvert)` — mengikatnya dengan `DbType.Date` menyingkirkan konversi tersebut. Perbaikannya adalah rentang setengah terbuka langsung pada kolom asli:

```csharp
// File: src/Belajar.DataAccessApi/Queries/StockCardQueries.cs
            // Kolom dibiarkan apa adanya di sisi kiri perbandingan, sehingga bisa di-seek lewat index.
            .Where(m => m.ItemId == itemId
                && m.WarehouseId == warehouseId
                && m.OccurredAtUtc >= fromUtc
                && m.OccurredAtUtc < toUtcExclusive)
```

### 4. Membiarkan multiple cascade paths atau memanggil `ToString()` enum di `Select`

```csharp
// File: tests/Belajar.DataAccessApi.Tests/ModelProbeTests.cs (salah)
// Pseudo-code, tidak untuk dijalankan
modelBuilder.Entity<Recipe>().HasOne<Part>().WithMany().HasForeignKey(r => r.ParentPartId);
modelBuilder.Entity<RecipeLine>().HasOne<Part>().WithMany().HasForeignKey(l => l.ComponentPartId);
```

Akibatnya: EF Core menghasilkan dua jalur `ON DELETE CASCADE` menuju `RecipeLine`, yang langsung ditolak SQL Server saat membuat tabel dengan error `1785` (`ModelProbeTests.DuaJalurCascadeKeSatuTabel_DitolakSqlServerDenganError1785`). Begitu pula menulis `o.Status.ToString()` di `.Select(...)` menghasilkan `CAST([p].[Status] AS nvarchar(max))`. Perbaikannya: putus jalur cascade dengan `.OnDelete(DeleteBehavior.Restrict)` seperti di `BomLineConfiguration`, dan proyeksikan tipe enum aslinya lalu konversi ke teks di lapisan JSON.

## Di dunia nyata

Pada aplikasi backend bisnis dengan SQL Server, bagian terbesar dari "database mendadak lambat di production setelah 6 bulan" hampir selalu berasal dari kombinasi tiga hal yang diuji di modul ini:

1. **Lazy loading dan `Include` berlebih pada API daftar:** di hari pertama dengan 20 baris contoh, `Include` 4 level atau lazy loading terasa cepat; ketika tiap pelanggan memiliki ratusan baris riwayat, cartesian explosion atau ratusan round trip kecil membanjiri connection pool. Tim yang disiplin mewajibkan unit test penghitung command SQL pada endpoint utama sehingga refactor yang memicu N+1 langsung gagal di CI.
2. **Conversion implisit akibat parameter tak sejenis:** mengirim string sebagai `nvarchar` ke kolom `varchar` atau mengirim `DateTime` terhadap kolom `date` membuat SQL Server gagal memakai Index Seek secara bersih. Di produksi, hal ini muncul sebagai index scan yang memakan CPU tinggi padahal index sudah ada.
3. **Migration index yang mengunci tabel sibuk atau lupa statistik:** menyusun index lewat migration menjaga sinkronisasi lingkungan staging–production, tetapi mengubah atau menambah index pada tabel puluhan juta baris perlu koordinasi waktu rilis, `ONLINE = ON` bila didukung edisi database, serta penghapusan index redundan yang prefix-nya sudah tercakup index komposit baru agar overhead penulisan tetap ringan.

## Latihan

Empat latihan di folder solusi ([`latihan-1`](solusi/latihan-1/README.md) sampai [`latihan-4`](solusi/latihan-4/README.md)) menguji seluruh konsep modul ini secara terisolasi. Kerjakan terlebih dahulu sebelum membuka folder solusi.

1. **[Dasar] Relasi dokumen penerimaan barang dan perilaku `DeleteBehavior`** (`GoodsReceipt`, `GoodsReceiptLine`, `Warehouse`, `Carrier`): modelkan komposisi header-baris (`Cascade`), rujukan master gudang (`Restrict`), rujukan ekspedisi opsional (`ClientSetNull`), dan enkapsulasi `AddLine` dengan validasi argumen.
   - *Kriteria selesai:* menghapus `GoodsReceipt` tanpa memuat `Lines` menghapus semua `GoodsReceiptLines` di SQL Server; menghapus `Warehouse` yang terpakai ditolak SQL error `547`; menghapus `Carrier` ditolak bila `GoodsReceipt` tidak di-track dan mengosongkan `CarrierId = null` bila `GoodsReceipt` sedang di-track; **4/4 test** di [`solusi/latihan-1`](solusi/latihan-1/README.md) lulus.
2. **[Menengah] Eliminasi N+1 ke DTO projection pada ringkasan BOM**: bandingkan implementasi awal `BomReports.NaiveAsync` (explicit load di dalam loop) dengan `BomReports.ProjectedAsync` menggunakan DTO `.Select(...)` terurut deterministik.
   - *Kriteria selesai:* hasil `ProjectedAsync` identik dengan `NaiveAsync`; `NaiveAsync` mengirim 11 command untuk 5 BOM dan 21 command untuk 10 BOM, sementara `ProjectedAsync` tetap mengirim tepat **1 command** dan meninggalkan `db.ChangeTracker.Entries()` kosong; **3/3 test** di [`solusi/latihan-2`](solusi/latihan-2/README.md) lulus.
3. **[Menengah] Laporan pembelian bulanan dengan Dapper dan covering index**: tulis `MonthlyPurchaseReport.GetAsync` memakai Dapper pada koneksi/transaksi `DbContext`, predikat setengah terbuka `@From <= OrderDate < @ToExclusive` berparameter `DbType.Date`, mengecualikan status `Cancelled`, plus covering index `IX_PurchaseOrders_MonthlyReport` pada `OrderDate` `INCLUDE (SupplierCode, Status, TotalAmount)`.
   - *Kriteria selesai:* agregat bulanan per supplier tepat dan input `year` di luar `2000–2100` atau `month` di luar `1–12` melempar `ArgumentOutOfRangeException`; pada 100.000 baris PO, execution plan berubah dari `Clustered Index Scan` menjadi `Index Seek` tanpa `Key Lookup` dan `logical reads` turun >10×; **6/6 test** di [`solusi/latihan-3`](solusi/latihan-3/README.md) lulus.
4. **[Tantangan] Endpoint kebutuhan material BOM multi-level dengan recursive CTE**: bangun `GET /api/v1/items/{code}/material-requirements?quantity=...` lewat `db.Database.SqlQuery<ExplosionRow>` memakai recursive CTE yang melacak `Path` untuk deteksi siklus, membatasi kedalaman maksimal 20 tingkat, menjumlahkan leaf material lintas jalur dengan `ScrapFactor` (`AwayFromZero` 4 desimal), dan memvalidasi ketat input string `quantity`.
   - *Kriteria selesai:* total query selalu tepat **2 command SQL** (1 lookup item+BOM, 1 recursive CTE); siklus (`PUTAR-A`), kedalaman 21 tingkat (`DALAM-0`), dan overflow SQL error `8115` (`BESAR-1`) dijawab `422 Unprocessable Entity` sementara kedalaman tepat 20 tingkat (`DALAM-1`) lulus `200 OK`; input tak sah dijawab `400`/`404`; **16/16 test** di [`solusi/latihan-4`](solusi/latihan-4/README.md) lulus.

## Ringkasan

- EF Core menyetel default `Cascade` untuk FK wajib dan `ClientSetNull` untuk FK opsional; tulis `Restrict` eksplisit untuk master data dan putus jalur kedua menuju tabel yang sama untuk mencegah SQL Server error `1785`.
- `OwnsMany`/`OwnsOne` memodelkan entitas milik di tabel anak atau bersama navigasi entitas, sedangkan `ComplexProperty` (EF Core 10) memetakan value object (termasuk nullable) langsung ke kolom tabel pemilik dengan dukungan perbandingan nilai SQL dan `ExecuteUpdateAsync`.
- Lazy loading via proxy dan explicit loading di loop memicu N+1 query tersembunyi (bahkan lewat serializer JSON walau memakai `IgnoreCycles`); projection `.Select(...)` menurunkan query ke 1 statement tanpa tracking dan tanpa over-fetching.
- Hindari `.ToString()` pada enum di `.Select(...)` agar SQL Server tidak membuat `CAST(... AS nvarchar(max))`.
- Pasang `MultipleCollectionIncludeWarning` sebagai error di startup, lalu pilih `.AsSplitQuery()` untuk koleksi sejajar dengan kesadaran bahwa split query non-transaksional tidak membentuk satu snapshot atomik antar-query.
- Gunakan `FromSql`/`SqlQuery<T>` (`FormattableString`) atau Dapper berparameter `@name`; selalu teruskan transaksi aktif `DbContext` ke `CommandDefinition` dan ingat Dapper melewati interceptor maupun `EnableRetryOnFailure`.
- Rancang predikat waktu SARGable berrentang setengah terbuka dan covering index (`INCLUDE`) agar SQL Server memilih `Index Seek` tanpa `Sort` dan tanpa `Key Lookup`.

## Referensi resmi

- [Microsoft Learn · Relationships in EF Core](https://learn.microsoft.com/en-us/ef/core/modeling/relationships)
- [Microsoft Learn · Cascade Delete](https://learn.microsoft.com/en-us/ef/core/saving/cascade-delete)
- [Microsoft Learn · Owned Entity Types vs Complex Types](https://learn.microsoft.com/en-us/ef/core/modeling/owned-entities)
- [Microsoft Learn · Complex Types](https://learn.microsoft.com/en-us/ef/core/modeling/complex-types)
- [Microsoft Learn · Loading Related Data (Eager, Explicit, Lazy)](https://learn.microsoft.com/en-us/ef/core/querying/related-data/)
- [Microsoft Learn · Split Queries vs Single Queries](https://learn.microsoft.com/en-us/ef/core/querying/single-split-queries)
- [Microsoft Learn · Tracking vs No-Tracking Queries](https://learn.microsoft.com/en-us/ef/core/querying/tracking)
- [Microsoft Learn · Raw SQL Queries (`FromSql` & `SqlQuery`)](https://learn.microsoft.com/en-us/ef/core/querying/sql-queries)
- [Microsoft Learn · Efficient Querying](https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying)
- [Microsoft Learn · SQL Server Indexes with Included Columns](https://learn.microsoft.com/en-us/ef/core/modeling/indexes#included-columns)
- [Dapper · GitHub & CommandDefinition Documentation](https://github.com/DapperLib/Dapper)

## Checkpoint capstone

Terapkan konsep modul ini ke [capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) pada milestone **M1** (`M1-F01`, `M1-F02`, `M1-F06`, `M1-F10`):

- [ ] Lengkapi relasi antar-entity M1 (`Item`, `Warehouse`, `Supplier`, `Bom`, `BomLine`, `PurchaseOrder`, `PurchaseOrderLine`, `StockMovement`, `StockBalance`) beserta `DeleteBehavior` eksplisit (nol multiple cascade paths SQL Server `1785`) dan value object lewat `OwnsOne`/`OwnsMany` atau `ComplexProperty`. (Catatan: kode seed demo di modul ini seperti `JPR-BB`/`SBY-DIST`/`SUP-JATI-01` berbeda dari kode seed di bagian 14 capstone `SBY-DC`/`SUP-001` — selalu rujuk bagian 14 capstone untuk data seed capstone.)
- [ ] Semua endpoint list dan detail (`M1-F01`, `M1-F06`) memakai `.AsNoTracking()` + projection DTO `.Select(...)` (enum diproyeksikan langsung dengan `JsonStringEnumConverter`, pembulatan uang `MidpointRounding.AwayFromZero` sesuai `BR-01`) dan test menghitung command SQL membuktikan nol N+1.
- [ ] Implementasikan endpoint explode BOM multi-level (`M1-F02`) memakai recursive CTE di `SqlQuery<T>` dengan proteksi siklus dan batas kedalaman.
- [ ] Implementasikan laporan nilai persediaan per gudang (`M1-F10`) dengan Dapper yang berbagi `DbConnection` dan `CurrentTransaction` `DbContext`.
- [ ] Tambahkan covering index untuk kartu stok (`M1-F06`) dan predikat rentang tanggal WIB→UTC yang SARGable, lalu catat hasil perbandingan `logical reads` & operator plan (`Clustered Index Scan` → `Index Seek`) pada data volume.

---

← [23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [25 · Data access 3: transaksi, concurrency & idempotency](../25-data-access-transaksi-concurrency-dan-idempotency/README.md) →
