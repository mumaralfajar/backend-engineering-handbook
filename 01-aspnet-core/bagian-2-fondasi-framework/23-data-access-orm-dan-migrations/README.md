<!-- status:draft -->
# Modul 23 · Data access 1: ORM & migrations

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md), service `sqlserver` dari [infra](../../../infra/README.md)

Sampai modul 22, seluruh data aplikasi disimpan di koleksi memori sehingga hilang begitu proses berhenti. Di modul ini Anda menghubungkan aplikasi ASP.NET Core ke SQL Server 2025 di container menggunakan Entity Framework Core (EF Core) 10, mengatur mapping dengan Fluent API, memahami cara kerja change tracking, serta mengelola perubahan skema dan data awal lewat migration yang aman diulang.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan cara kerja [ORM](../../../05-lampiran/glosarium.md#orm), [object-relational impedance mismatch](../../../05-lampiran/glosarium.md#impedance-mismatch), dan trade-off penggunaan EF Core dibanding SQL mentah atau Dapper.
2. Merancang [`DbContext`](../../../05-lampiran/glosarium.md#dbcontext) per request dan entity domain yang tetap bersih dari detail database.
3. Mengonfigurasi mapping tabel, presisi `decimal`, enum teks, constraint `CHECK`, [filtered index](../../../05-lampiran/glosarium.md#filtered-index), dan [concurrency token](../../../05-lampiran/glosarium.md#concurrency-token) lewat [Fluent API](../../../05-lampiran/glosarium.md#fluent-api).
4. Membedakan siklus `EntityState` di [change tracking](../../../05-lampiran/glosarium.md#change-tracking), `AsNoTracking()`, tracked partial update, `DbSet.Update()`, dan `ExecuteUpdateAsync`.
5. Membuat, meninjau, dan menjalankan [migration](../../../05-lampiran/glosarium.md#migration) bertahap dengan `dotnet ef` serta [seeding](../../../05-lampiran/glosarium.md#seeding) idempoten melalui `UseSeeding` dan `UseAsyncSeeding`, serta memulihkan database sesudah migration gagal.
6. Menghubungkan Minimal API ke SQL Server 2025 di Docker Compose, menolak input yang tidak muat di kolom (`400`), serta memetakan kode duplikat dan konflik penulisan ke `409 Conflict`.

## Konsep

### Masalah yang diselesaikan

Di PT Jati Rekaan Furnitama, data master bahan baku papan jati, daftar gudang di Jepara dan Surabaya, serta data supplier kayu sejauh ini hanya hidup di `ConcurrentDictionary`. Begitu server di-restart setelah deploy, seluruh harga pokok standar dan nomor NPWP supplier lenyap.

Anda bisa membuka `SqlConnection` dan menulis string SQL di setiap endpoint. Masalahnya, saat domain berkembang menjadi puluhan tabel, menulis ratusan perintah `INSERT` dan `UPDATE` dengan tangan, memetakan ratusan kolom `SqlDataReader` ke property C# satu per satu, dan menjaga script `ALTER TABLE` manual agar cocok antara laptop developer, server staging, dan production cepat menjadi sumber bug.

Di sinilah ORM hadir. Namun memahami kapan ORM membantu dan kapan ia menyembunyikan masalah adalah pembeda antara sekadar memakai library dan menggunakannya di production.

### Konsep ORM dan trade-off-nya

[Object-relational impedance mismatch](../../../05-lampiran/glosarium.md#impedance-mismatch) terjadi karena cara berpikir object C# di memori tidak sama persis dengan tabel relasional di database:

- Object punya constructor privat, validasi invariant, enum, dan referensi antar-entity. Tabel hanya punya baris, kolom bertipe skalar, dan foreign key.
- Satu perubahan bisnis bisa menyentuh beberapa field pada object yang sudah dimuat, sedangkan SQL meminta perintah `UPDATE` berisi kolom spesifik yang berubah.

EF Core menjembatani kesenjangan itu dengan tiga tugas: memetakan class C# ke tabel, menerjemahkan query LINQ menjadi SQL, dan melacak perubahan object untuk menghasilkan `INSERT`, `UPDATE`, atau `DELETE` di dalam satu transaksi (`SaveChangesAsync`).

Trade-off-nya wajib Anda pegang sejak awal:

| Kelebihan ORM (EF Core) | Kelemahan & batasannya |
|---|---|
| Produktivitas tinggi untuk CRUD, query LINQ yang tipenya diperiksa compiler, dan pengelolaan skema lewat migration | Query kompleks yang melintasi banyak agregasi bisa menghasilkan SQL bertele-tele atau memicu [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1) |
| Change tracking otomatis menghitung selisih kolom dan memeriksa concurrency token di `WHERE` | Biaya memori snapshot untuk setiap entity yang di-track bila dipakai tanpa pandang bulu di endpoint baca |
| Menyatukan beberapa perubahan ke satu [unit of work](../../../05-lampiran/glosarium.md#unit-of-work) atomik di `SaveChangesAsync` | Operasi massal ribuan baris jauh lebih lambat bila dimuat dulu ke memori ketimbang `ExecuteUpdateAsync` |

Prinsip di materi dan capstone ini pragmatis: pakai EF Core untuk transaksi bisnis, mutasi domain, dan migration skema; pakai [projection](../../../05-lampiran/glosarium.md#projection) dan `AsNoTracking()` untuk daftar baca; dan bila suatu laporan butuh query analitik berat (misalnya valuasi persediaan per gudang di modul 24), gunakan SQL terstruktur atau Dapper di jalur baca tersebut.

### DbContext dan entity di EF Core

[`DbContext`](../../../05-lampiran/glosarium.md#dbcontext) adalah pusat koordinasi EF Core. Dalam satu instance, ia menyimpan tiga hal: model pemetaan tabel, antrean perubahan di `ChangeTracker`, dan satu koneksi ke database (diambil dari [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling) `Microsoft.Data.SqlClient` saat dibutuhkan lalu dilepas kembali).

```csharp
// File: src/Belajar.DataAccessApi/Data/ErpDbContext.cs
public sealed class ErpDbContext(DbContextOptions<ErpDbContext> options) : DbContext(options)
{
    public DbSet<Item> Items => Set<Item>();
    public DbSet<Warehouse> Warehouses => Set<Warehouse>();
    public DbSet<Supplier> Suppliers => Set<Supplier>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ErpDbContext).Assembly);
    }
}
```

`DbContext` didaftarkan dengan lifetime `Scoped` melalui `AddDbContext<ErpDbContext>(...)`. Ia tidak thread-safe dan tidak dirancang hidup sepanjang aplikasi. Setiap request HTTP mendapat instance `DbContext` sendiri yang bersih, menjalankan query dan `SaveChangesAsync`, lalu di-dispose saat request selesai.

Untuk primary key [entity](../../../05-lampiran/glosarium.md#entity), contoh di modul ini memakai UUID versi 7 (`Guid.CreateVersion7()`, tersedia sejak .NET 9). ID dibuat di aplikasi, sehingga entity sudah punya identitas sejak constructor-nya dipanggil, tanpa menunggu `INSERT`.

Satu hal sering salah dipahami. UUID v7 membawa timestamp di byte terdepan, tetapi SQL Server membandingkan `uniqueidentifier` mulai dari enam byte terakhir, yang pada v7 berisi bit acak. Jadi di SQL Server nilainya tidak berurutan menurut waktu. Bila primary key ini menjadi [clustered index](../../../05-lampiran/glosarium.md#clustered-index) (index yang menentukan urutan baris di tabel, default EF Core untuk primary key), baris baru tersisip di tengah halaman index dan menimbulkan fragmentasi, sama seperti `Guid.NewGuid()`. Urutan waktu v7 baru bermanfaat di database yang membandingkan byte dari depan, misalnya PostgreSQL.

Untuk master data berisi ratusan atau ribuan baris, dampaknya kecil dan modul ini menerimanya. Untuk tabel dengan insert tinggi seperti mutasi stok, pilih salah satu: jadikan primary key nonclustered lalu taruh clustered index pada kolom yang nilainya terus naik; jangan isi `Id` di constructor (dan hapus `ValueGeneratedNever()`) agar provider SQL Server membuat GUID sequential yang urutannya cocok dengan SQL Server; atau pakai `bigint` identity.

Perhatikan juga `private Item() { }`. EF Core sebenarnya bisa memakai constructor berparameter selama nama parameternya cocok dengan property. Dengan constructor tanpa parameter, EF Core punya jalur sendiri untuk membuat ulang object dari baris database tanpa menjalankan validasi di constructor publik, sehingga satu baris lama yang melanggar aturan baru tidak membuat query gagal. Karena `private`, kode aplikasi tetap wajib melewati constructor publik.

### Konfigurasi: convention, data annotation, dan Fluent API

EF Core punya tiga lapisan konfigurasi yang saling menimpa dari yang paling umum ke yang paling spesifik:

1. **Convention (bawaan).** EF Core menebak nama tabel dari nama `DbSet`, primary key dari property bernama `Id`, dan tipe SQL dari tipe C#. Jebakan terbesar convention SQL Server ada pada `decimal` dan `string`:
   - `decimal` di-map menjadi `decimal(18,2)` secara default. Untuk ERP manufaktur yang menyimpan biaya moving average 4–6 angka di belakang koma atau kuantitas pecahan kayu (seperti `2.5075` m3), nilai dibulatkan ke 2 angka desimal tanpa error. Satu-satunya tanda adalah warning `DecimalTypeDefaultWarning` di log.
   - `string` tanpa batas panjang di-map menjadi `nvarchar(max)` yang tidak bisa diindeks biasa di SQL Server.
2. **[Data annotation](../../../05-lampiran/glosarium.md#data-annotation).** Attribute seperti `[MaxLength(32)]` atau `[Precision(18, 4)]` ditulis langsung di atas property class entity. Praktis untuk prototipe kecil, tetapi mengotori class domain dengan detail tabel dan tidak mampu menyatakan constraint seperti `CHECK` atau [filtered index](../../../05-lampiran/glosarium.md#filtered-index).
3. **[Fluent API](../../../05-lampiran/glosarium.md#fluent-api).** Konfigurasi ditulis terpisah di class `IEntityTypeConfiguration<T>`. Class domain tetap murni C#, sementara seluruh aturan SQL Server berkumpul rapi di folder `Data/Configurations/`. Fluent API selalu menang bila bertabrakan dengan convention atau data annotation.

Tiga lapisan itu untuk satu property yang sama terlihat seperti ini:

```csharp
// Pseudo-code, tidak untuk dijalankan
public decimal SafetyStock { get; set; }   // convention: decimal(18,2)

[Precision(18, 4)]                         // data annotation: decimal(18,4)
public decimal SafetyStock { get; set; }

builder.Property(x => x.SafetyStock).HasPrecision(18, 4);   // Fluent API: decimal(18,4)
```

Di project contoh, lihat empat aturan penting pada `ItemConfiguration` dan `SupplierConfiguration`:

```csharp
// File: src/Belajar.DataAccessApi/Data/Configurations/ItemConfiguration.cs
public sealed class ItemConfiguration : IEntityTypeConfiguration<Item>
{
    public void Configure(EntityTypeBuilder<Item> builder)
    {
        builder.ToTable("Items", table =>
        {
            table.HasCheckConstraint("CK_Items_SafetyStock_NonNegative", "[SafetyStock] >= 0");
            table.HasCheckConstraint("CK_Items_ReorderPoint_NonNegative", "[ReorderPoint] >= 0");
            table.HasCheckConstraint("CK_Items_StandardCostIdr_NonNegative", "[StandardCostIdr] >= 0");
            table.HasCheckConstraint("CK_Items_LeadTimeDays_NonNegative", "[LeadTimeDays] >= 0");
        });

        builder.HasKey(x => x.Id);
        // Id selalu diisi aplikasi (Guid v7), jadi EF Core tidak perlu membuatkan nilai saat Add.
        builder.Property(x => x.Id).ValueGeneratedNever();

        builder.Property(x => x.Code).HasMaxLength(32).IsRequired();
        builder.HasIndex(x => x.Code).IsUnique();

        builder.Property(x => x.Name).HasMaxLength(150).IsRequired();

        // Simpan nama enum agar migration lebih mudah dibaca dan aman saat urutan enum berubah.
        builder.Property(x => x.ItemType)
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(x => x.BaseUomCode).HasMaxLength(16).IsRequired();
        builder.Property(x => x.SafetyStock).HasPrecision(18, 4);
        builder.Property(x => x.ReorderPoint).HasPrecision(18, 4).HasDefaultValue(0m);
        builder.Property(x => x.StandardCostIdr).HasPrecision(19, 4);
        builder.Property(x => x.IsActive).HasDefaultValue(true);

        builder.HasIndex(x => new { x.ItemType, x.IsActive });

        builder.Property(x => x.RowVersion).IsRowVersion();
    }
}
```

Empat detail yang sengaja diterapkan di atas:

- **`ValueGeneratedNever()`**: menurut convention, `Guid` primary key berstatus `ValueGeneratedOnAdd`. Bila `Id` masih kosong saat `Add`, provider SQL Server membuatkan GUID sequential di sisi aplikasi, bukan di database. Contoh ini selalu mengisi `Id` sendiri, dan `ValueGeneratedNever()` menyatakannya terang-terangan.
- **`HasConversion<string>()` pada `ItemType`**: menyimpan `"RawMaterial"` ketimbang `0`. Angka integer `0`, `1`, `2` sulit dibaca saat investigasi langsung di SQL Server dan berbahaya bila seseorang menyisipkan anggota enum di tengah.
- **Check constraint & default di level tabel**: validasi C# melindungi endpoint HTTP, tetapi constraint `[SafetyStock] >= 0` dan `[PaymentTermDays] >= 0` menjaga integritas data meski suatu hari ada import job atau skrip SQL yang menyisipkan baris langsung.
- **`IsRowVersion()`**: di SQL Server, ini memetakan `byte[] RowVersion` ke kolom `rowversion` (muncul sebagai tipe `timestamp` di `INFORMATION_SCHEMA.COLUMNS`). Setiap kali baris diubah di database, SQL Server menaikkan nilainya otomatis. EF Core memakainya sebagai [concurrency token](../../../05-lampiran/glosarium.md#concurrency-token): perintah `UPDATE` menyertakan `WHERE [Id] = @p0 AND [RowVersion] = @p1`, dan melempar `DbUpdateConcurrencyException` bila ternyata ada proses lain yang lebih dulu mengubah baris itu.

Untuk supplier, perhatikan kasus unik SQL Server pada `SupplierConfiguration`:

```csharp
// File: src/Belajar.DataAccessApi/Data/Configurations/SupplierConfiguration.cs
        // Unique index biasa di SQL Server hanya mengizinkan satu baris NULL. EF Core sudah menambahkan
        // filter ini sendiri untuk kolom nullable; HasFilter ditulis agar niatnya terbaca.
        builder.HasIndex(x => x.Npwp)
            .IsUnique()
            .HasFilter("[Npwp] IS NOT NULL");
```

Di PostgreSQL, unique index biasa mengizinkan banyak nilai `NULL`. Di SQL Server, unique index menganggap dua `NULL` sebagai duplikat, sehingga DDL tanpa filter yang Anda tulis sendiri hanya menerima satu supplier tanpa NPWP. Provider SQL Server EF Core menutup celah ini lewat convention: unique index pada kolom nullable otomatis diberi filter `IS NOT NULL`. `HasFilter` di atas menghasilkan SQL yang sama, sedangkan `HasFilter(null)` mematikan filter tersebut.

Konfigurasi default di class yang sama menyimpan jebakan lain:

```csharp
// File: src/Belajar.DataAccessApi/Data/Configurations/SupplierConfiguration.cs
        // Tanpa HasSentinel, nilai 0 (tunai) dianggap "belum diisi" lalu diganti default 30.
        builder.Property(x => x.PaymentTermDays).HasDefaultValue(30).HasSentinel(-1);
```

Untuk kolom yang punya default di database, EF Core harus memutuskan apakah nilai property ikut dikirim di `INSERT`. Ia membandingkannya dengan [sentinel](../../../05-lampiran/glosarium.md#sentinel-value), yaitu nilai penanda "belum diisi", yang secara default sama dengan nilai default CLR (`0` untuk `int`). Tanpa `HasSentinel(-1)`, supplier tunai bertermin `0` hari tidak mengirim kolom itu, database mengisinya `30`, dan tidak ada error. Pilih sentinel yang tidak mungkin menjadi data sah. Untuk `bool` berdefault `true` seperti `IsActive`, EF Core 10 sudah menyetel sentinel `true`, sehingga `false` tetap terkirim.

### CRUD dan change tracking

Saat sebuah `DbContext` memuat atau menerima entity, komponen `ChangeTracker` menyimpan salinan nilai awalnya (snapshot). Setiap entity selalu berada pada salah satu dari lima `EntityState`:

```mermaid
stateDiagram-v2
    [*] --> Detached
    Detached --> Added: DbSet.Add()
    Detached --> Unchanged: Query tanpa AsNoTracking
    Added --> Unchanged: SaveChangesAsync
    Unchanged --> Modified: Ubah property
    Modified --> Unchanged: SaveChangesAsync
    Unchanged --> Deleted: DbSet.Remove()
    Deleted --> Detached: SaveChangesAsync
```

Pemahaman tentang `ChangeTracker` menentukan seberapa efisien dan aman kode Anda:

1. **Query baca tidak perlu tracking.** Query EF Core yang mengembalikan entity **melakukan tracking** secara default. Pada endpoint `GET /api/v1/items`, aplikasi hanya membaca lalu mengirim JSON, jadi snapshot tidak berguna. `.Select(...)` ke DTO memilih hanya kolom yang dibutuhkan, dan hasil yang bukan entity memang tidak di-track. `.AsNoTracking()` menjadi penentu saat Anda memuat entity utuh untuk dibaca; menuliskannya bersama projection menjaga niat query bila suatu hari projection-nya dihapus.
2. **Tracked partial update vs `DbSet.Update(detached)`.** Ketika Anda memuat entity secara tracked di `PUT /api/v1/items/{code}` lalu memanggil `item.UpdateThresholds(...)`, `ChangeTracker` membandingkan nilai sekarang dengan snapshot awalnya. Saat `SaveChangesAsync()` dipanggil, EF Core hanya menyertakan kolom yang benar-benar berubah di klausa `SET`. Sebaliknya, bila Anda membuat/mengirim object `detached` lalu memanggil `db.Items.Update(detached)`, EF Core tidak tahu kolom mana yang berubah, sehingga ia menandai **seluruh kolom non-key** sebagai `Modified` dan menimpa seluruh kolom di database.
3. **`ExecuteUpdateAsync` dan `ExecuteDeleteAsync` melewati change tracker.** Untuk mengubah status ribuan baris sekaligus tanpa memuat satu per satu ke memori, EF Core menyediakan operasi set-based langsung ke SQL: `ExecuteUpdateAsync`. Keuntungannya cepat, tetapi ada jebakan halus: entity yang sudah telanjur di-track di `DbContext` yang sama **tidak** otomatis diperbarui nilainya di memori sampai Anda memanggil `ReloadAsync()` atau memakai `DbContext` baru.

```csharp
// File: tests/Belajar.DataAccessApi.Tests/ChangeTrackingTests.cs
        await using var db = fixture.CreateDbContext();
        var tracked = await db.Items.SingleAsync(i => i.Code == "RM-BULK-1");

        await db.Items
            .Where(i => i.Code == "RM-BULK-1")
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.LeadTimeDays, 99));

        // Entity di memori masih memegang nilai lama karena ExecuteUpdateAsync langsung ke SQL.
        Assert.Equal(3, tracked.LeadTimeDays);

        await db.Entry(tracked).ReloadAsync();
        Assert.Equal(99, tracked.LeadTimeDays);
```

### Konflik penulisan di endpoint

`rowversion` baru berguna bila konfliknya ditangani. Dua request `PUT` untuk item yang sama bisa sama-sama membaca versi lama. Yang menyimpan belakangan mengenai 0 baris, dan EF Core melempar `DbUpdateConcurrencyException`. Tanpa `catch`, client menerima `500` untuk kejadian yang wajar. `DELETE` punya situasi yang sama.

```csharp
// File: src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs
    // rowversion tidak cocok: baris sudah diubah (409) atau sudah dihapus (404) oleh request lain.
    private static async Task<IResult> ConflictOrNotFoundAsync(ErpDbContext db, string code, CancellationToken ct) =>
        await db.Items.AsNoTracking().AnyAsync(i => i.Code == code, ct)
            ? TypedResults.Problem(
                title: $"Item {code} baru saja diubah proses lain. Muat ulang lalu coba lagi.",
                statusCode: StatusCodes.Status409Conflict)
            : TypedResults.NotFound();
```

Perlindungan ini hanya mencakup jeda antara query dan `SaveChangesAsync` di dalam satu request. Client yang membaca item lima menit lalu kemudian mengirim `PUT` tetap menimpa perubahan orang lain ([lost update](../../../05-lampiran/glosarium.md#lost-update)), karena versi yang ia lihat tidak ikut dikirim. Menutup celah itu butuh versi di response dan request, misalnya [ETag](../../../05-lampiran/glosarium.md#etag) dengan `If-Match`. Strategi concurrency dibahas tuntas di modul 25.

Test di `CatalogConcurrencyTests` membuat kedua request benar-benar tumpang tindih: sebuah `SaveChangesInterceptor` menahan keduanya sampai sama-sama selesai membaca. Dua request yang dikirim "bersamaan" tanpa penahan sering berjalan berurutan, sehingga test lulus tanpa pernah menguji konfliknya.

### Migrations dengan `dotnet ef` dan seeding

Mengubah skema langsung lewat `EnsureCreatedAsync()` memang praktis untuk database test sekali pakai, tetapi **tidak punya jalur upgrade**. Bila Anda menambah kolom `ReorderPoint` pada tabel `Items` yang sudah berisi ribuan baris data transaksi di production, `EnsureCreatedAsync()` diam saja dan tidak menyentuh tabel yang sudah ada.

EF Core [migration](../../../05-lampiran/glosarium.md#migration) menyelesaikan hal ini dengan mencatat setiap perubahan skema sebagai class C# ber-timestamp beserta berkas [`ErpDbContextModelSnapshot.cs`](../../../05-lampiran/glosarium.md#model-snapshot). Saat Anda menambah property baru lalu menjalankan `dotnet ef migrations add AddItemReorderPoint`, EF Core membandingkan model C# saat ini terhadap snapshot tersebut—bukan terhadap database production—lalu menghasilkan method `Up(...)` dan `Down(...)`:

```csharp
// File: src/Belajar.DataAccessApi/Data/Migrations/20261208225726_AddItemReorderPoint.cs
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "ReorderPoint",
                table: "Items",
                type: "decimal(18,4)",
                precision: 18,
                scale: 4,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Items_ReorderPoint_NonNegative",
                table: "Items",
                sql: "[ReorderPoint] >= 0");
        }
```

Seluruh riwayat yang sudah diterapkan di database dicatat di tabel sistem `[__EFMigrationsHistory]`. Untuk deployment ke environment nyata ada dua artefak, dan keduanya hanya menerapkan migration yang belum tercatat di tabel itu:

- **Script SQL idempoten** (`dotnet ef migrations script --idempotent`) bisa dibaca dan ditinjau DBA. Script ini hanya berisi SQL, sehingga `UseSeeding` tidak ikut berjalan.
- **[Migration bundle](../../../05-lampiran/glosarium.md#migration-bundle)** (`dotnet ef migrations bundle`) adalah file executable. Ia menjalankan `UseSeeding`, tetapi isinya tidak bisa ditinjau seperti script.

Script dari modul ini harus dijalankan dengan opsi tertentu:

```powershell
dotnet dotnet-ef migrations script --idempotent --project .\src\Belajar.DataAccessApi --output migrate.sql
"SET XACT_ABORT ON;`nGO" | Set-Content xact-abort.sql
sqlcmd -S localhost,1433 -d BelajarModul23_Demo -U "akun_deploy" -C -I -b -i "xact-abort.sql,migrate.sql"
```

`akun_deploy` adalah placeholder, dan `sqlcmd` akan meminta password-nya. `sqlcmd` versi ODBC, termasuk yang ada di container SQL Server, membuka sesi dengan `QUOTED_IDENTIFIER OFF`, sedangkan membuat filtered index mensyaratkan `ON`. Opsi `-I` menyalakannya; tanpa `-I`, script gagal dengan `Msg 1934`. Opsi `-b` membuat `sqlcmd` keluar dengan exit code bukan nol saat error; tanpanya, pipeline menganggap deployment yang gagal itu sukses. File `xact-abort.sql` dijalankan lebih dulu di sesi yang sama; alasannya dijelaskan di bagian pemulihan di bawah. `-C` mempercayai sertifikat self-signed dan hanya pantas untuk lokal.

Dalam praktik production, tim hampir selalu menerapkan strategi **forward-only migration**: bila sebuah rilis ternyata bermasalah sesudah berjalan beberapa jam, kita menulis migration baru yang memperbaiki skema atau data secara aman alih-alih menjalankan `Down()` yang berisi `DropColumn` atau `DropTable`. Menjalankan rollback destruktif terhadap database yang telanjur menerima baris transaksi baru berisiko menghapus data bisnis yang tidak bisa dipulihkan tanpa restore backup penuh. Di sisi desain, implementasi `IDesignTimeDbContextFactory<TContext>` membuat perintah `dotnet ef` bisa menyusun model tanpa menyalakan host web, di mesin developer maupun di pipeline CI/CD.

Untuk **seeding data awal** (seperti gudang `JPR-BB`, supplier contoh, dan item dasar), EF Core 9+ menyediakan `UseSeeding` dan `UseAsyncSeeding` pada konfigurasi `DbContext`:

- Keduanya berjalan sebagai bagian dari `Migrate`, `MigrateAsync`, `EnsureCreated`, dan `dotnet ef database update`, juga ketika tidak ada migration baru. Jalur `Migrate` dan `database update` memegang kunci migration, sehingga dua proses yang berjalan bersamaan tidak saling bentrok. `EnsureCreated` tidak memakai kunci itu dan tidak aman dipanggil beberapa instance sekaligus.
- Logika seeding **wajib idempoten**: periksa lebih dulu apakah baris dengan `Code` unik tersebut sudah ada sebelum memanggil `Add`.
- Daftarkan **keduanya** secara berpasangan: aplikasi memakai `MigrateAsync` + `UseAsyncSeeding`, sedangkan `dotnet ef database update` memanggil jalur sinkron `UseSeeding`.
- Seeding menempel pada options milik `DbContext` yang dipakai. `dotnet ef` memakai design-time factory bila ada, bukan `AddDbContext` milik aplikasi. Factory yang lupa mendaftarkan seeding menghasilkan database kosong, walaupun `database update` melaporkan `Done`.

Ada satu syarat lagi. `dotnet ef database update InitialCreate` (naik atau turun ke migration tertentu) juga memanggil seeding, padahal model C# sudah mengenal kolom yang belum ada di tabel. Seeder contoh ini berhenti lebih awal selama schema belum di versi terbaru:

```csharp
// File: src/Belajar.DataAccessApi/Data/ErpSeedData.cs
        // `database update <target>` juga memanggil seeding. Lewati bila schema belum di versi terbaru.
        if (db.Database.GetPendingMigrations().Any())
        {
            return;
        }
```

Konsekuensinya, pada database yang dibuat `EnsureCreated` semua migration terhitung belum diterapkan, sehingga seeder ini tidak mengisi apa pun. Contoh ini memang hanya memakai migration.

### Bila migration gagal di production

Tabel berikut hasil percobaan pada EF Core 10.0.15 dan SQL Server 2025: dua migration tertunda, dan yang kedua dibuat gagal. Perilaku transaksi migration pernah berubah antar versi EF Core, jadi uji ulang saat upgrade.

| Cara menjalankan | Migration pertama | Migration kedua (gagal) |
|---|---|---|
| Bundle atau `database update` | Tersimpan dan tercatat | Di-rollback utuh, tidak tercatat |
| Script dengan `XACT_ABORT ON` dan `-b` | Tersimpan dan tercatat | Di-rollback utuh, tidak tercatat |
| Script dengan `-b` saja, `UPDATE` data melanggar `CHECK` | Tersimpan dan tercatat | **Tercatat** dan kolom barunya tersimpan, padahal `UPDATE`-nya gagal |

Baris ketiga terjadi karena script menaruh DDL, `UPDATE`, `INSERT` ke `__EFMigrationsHistory`, dan `COMMIT` milik satu migration dalam satu batch. Dengan [`XACT_ABORT OFF`](../../../05-lampiran/glosarium.md#xact-abort) (default `sqlcmd`), pelanggaran constraint itu hanya membatalkan satu statement. Sisa batch tetap berjalan, dan `-b` baru menghentikan `sqlcmd` sesudahnya. `SET XACT_ABORT ON` membuat error semacam ini membatalkan seluruh transaksi. Jangan tertipu bila percobaan Anda aman tanpanya: kegagalan `CREATE UNIQUE INDEX`, misalnya, tetap di-rollback.

Batas rollback adalah per migration, bukan per deployment. Database bisa berhenti di tengah rilis, jadi schema antara itu harus tetap bisa dipakai aplikasi versi lama. Bundle yang prosesnya dimatikan di tengah migration kedua juga meninggalkan keadaan seperti baris pertama, dan kunci migration lepas bersama koneksinya.

Langkah pemulihan:

1. Hentikan pipeline, simpan log-nya, dan tahan deploy aplikasi versi baru.
2. Jalankan `SELECT MigrationId FROM __EFMigrationsHistory ORDER BY MigrationId;`, lalu periksa apakah schema dan data sesuai dengan daftar itu. Bundle menjalankan seeding sesudah semua migration commit, sehingga exit code bukan nol juga bisa muncul ketika semuanya sudah tercatat.
3. Perbaiki penyebabnya, lalu jalankan ulang bundle atau script. Migration yang tercatat dilewati. Ubah isi migration yang gagal hanya bila ia belum tercatat di database bersama mana pun, termasuk staging.
4. Bila migration telanjur tercatat padahal sebagian gagal (baris ketiga), menjalankan ulang tidak menolong. Jalankan statement yang hilang lewat script yang ditinjau, atau tulis migration baru.

Operasi di luar transaksi tidak mengikuti aturan di atas: `migrationBuilder.Sql(..., suppressTransaction: true)` dan beberapa operasi buatan EF Core, misalnya ganti [collation](../../../05-lampiran/glosarium.md#collation) database lewat `modelBuilder.UseCollation`. Keduanya meng-commit pekerjaan sebelumnya di migration yang sama, dan EF Core memberi warning `cannot be executed in a transaction` saat menerapkannya. Dalam percobaan, kolom dan index yang dibuat sebelum titik gagal tertinggal tanpa catatan di history, lalu percobaan ulang gagal dengan `Msg 2705` (kolom sudah ada). Hapus sisa itu lewat script yang ditinjau sebelum mengulang. Taruh operasi semacam ini sendirian di migration tersendiri dan tulis SQL-nya agar aman diulang.

### Koneksi ke SQL Server di container

Di repository ini, service `sqlserver` dari [`infra/`](../../../infra/README.md) menjalankan SQL Server 2025 Developer di port `1433`. Berbeda dengan container PostgreSQL di `infra/` yang memiliki skrip init SQL, SQL Server dibuat tanpa database aplikasi terlebih dahulu—database `BelajarModul23_Demo` (atau `MiniErp` di capstone) diciptakan langsung oleh migration pertama saat `dotnet ef database update` atau `MigrateAsync()` dijalankan.

```csharp
// File: src/Belajar.DataAccessApi/Data/DatabaseSetup.cs
public static class DatabaseSetup
{
    public static void AddErpDatabase(this WebApplicationBuilder builder)
    {
        var connectionString = builder.Configuration.GetConnectionString("ErpDb");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "ConnectionStrings:ErpDb wajib diisi lewat appsettings.Development.json, user-secrets, atau environment variable.");
        }

        builder.Services.AddDbContext<ErpDbContext>(options => options.UseErpSqlServer(connectionString));
    }

    // Satu tempat konfigurasi provider, dipakai aplikasi, design-time factory, dan test.
    public static DbContextOptionsBuilder UseErpSqlServer(
        this DbContextOptionsBuilder options,
        string connectionString) =>
        options
            .UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure(maxRetryCount: 3))
            .UseSeeding((context, _) => ErpSeedData.Seed(context))
            .UseAsyncSeeding((context, _, ct) => ErpSeedData.SeedAsync(context, ct));
}
```

Tiga hal teknis di sini:

1. **Fail-fast pada connection string kosong.** File `appsettings.json` yang di-commit menyimpan `"ErpDb": ""` tanpa password. Jika Anda lupa mengisinya lewat [User Secrets](../../../05-lampiran/glosarium.md#user-secrets), `appsettings.Development.json`, atau environment variable, `AddErpDatabase` melempar exception yang jelas saat startup. Dua cara pertama hanya terbaca di environment `Development`.
2. **`TrustServerCertificate=True` khusus development lokal.** Sertifikat TLS bawaan container SQL Server adalah self-signed. Flag ini mematikan validasi sertifikat, jadi jangan dipakai di production: pasang sertifikat dari CA tepercaya.
3. **`EnableRetryOnFailure(maxRetryCount: 3)`.** Mengaktifkan execution strategy bawaan EF Core untuk mengulang operasi bila koneksi sementara terputus (transient fault). Catat bahwa execution strategy retry juga berinteraksi dengan transaksi manual (`BeginTransactionAsync`), yang akan kita bedah mendalam di modul 25.

## Praktik

Project contoh lengkap ada di [`kode/`](kode/README.md). Langkah berikut merakitnya dengan EF Core `10.0.15` agar tidak menarik package `.NET 11.x` secara tidak sengaja.

### Langkah 1 · Jalankan SQL Server dari `infra/` dan siapkan project

Dari folder `infra/` di root repository:

```powershell
docker compose --profile sqlserver up -d
docker compose --profile sqlserver ps
```

Tunggu hingga status container `belajar-backend-sqlserver-1` menampilkan `healthy` (sekitar 30–60 detik saat pertama kali menyala). Lalu pindah ke folder kerja di luar repository dan siapkan solution `ErpCatalog.slnx` beserta tool manifest lokal `dotnet-ef`:

```powershell
cd $HOME
mkdir DataAccessErp
cd DataAccessErp
dotnet new sln -n ErpCatalog
dotnet new web -f net10.0 -n Belajar.DataAccessApi -o src\Belajar.DataAccessApi
dotnet new xunit -f net10.0 -n Belajar.DataAccessApi.Tests -o tests\Belajar.DataAccessApi.Tests
dotnet sln add src\Belajar.DataAccessApi tests\Belajar.DataAccessApi.Tests
dotnet new tool-manifest
dotnet tool install dotnet-ef --version 10.0.15
```

Ganti isi project aplikasi agar package-nya memakai versi `10.0.15` eksplisit. `UserSecretsId` dibutuhkan oleh `dotnet user-secrets`:

```xml
<!-- File: src/Belajar.DataAccessApi/Belajar.DataAccessApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <UserSecretsId>belajar-modul23-data-access</UserSecretsId>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.EntityFrameworkCore.Design" Version="10.0.15">
      <IncludeAssets>runtime; build; native; contentfiles; analyzers; buildtransitive</IncludeAssets>
      <PrivateAssets>all</PrivateAssets>
    </PackageReference>
    <PackageReference Include="Microsoft.EntityFrameworkCore.SqlServer" Version="10.0.15" />
  </ItemGroup>
</Project>
```

Ganti juga `tests\Belajar.DataAccessApi.Tests\Belajar.DataAccessApi.Tests.csproj` dengan [versi di `kode/`](kode/tests/Belajar.DataAccessApi.Tests/Belajar.DataAccessApi.Tests.csproj), lalu hapus `UnitTest1.cs` bawaan template. File test-nya baru disalin di Langkah 6.

### Langkah 2 · Modelkan domain `Item`, `Warehouse`, dan `Supplier`

Salin [`Domain/ItemType.cs`](kode/src/Belajar.DataAccessApi/Domain/ItemType.cs), [`Domain/Item.cs`](kode/src/Belajar.DataAccessApi/Domain/Item.cs), [`Domain/Warehouse.cs`](kode/src/Belajar.DataAccessApi/Domain/Warehouse.cs), dan [`Domain/Supplier.cs`](kode/src/Belajar.DataAccessApi/Domain/Supplier.cs).

```csharp
// File: src/Belajar.DataAccessApi/Domain/Item.cs
public sealed class Item
{
    private Item() { }
    // ...
    public Guid Id { get; private set; }
    public string Code { get; private set; } = "";
    public string Name { get; private set; } = "";
    public ItemType ItemType { get; private set; }
    public string BaseUomCode { get; private set; } = "";
    public decimal SafetyStock { get; private set; }
    public decimal ReorderPoint { get; private set; }
    public decimal StandardCostIdr { get; private set; }
    public int LeadTimeDays { get; private set; }
    public bool IsActive { get; private set; }
    public DateTimeOffset CreatedAtUtc { get; private set; }
    public DateTimeOffset? UpdatedAtUtc { get; private set; }
    public byte[] RowVersion { get; private set; } = [];
    // ...
}
```

### Langkah 3 · Tulis `ErpDbContext`, konfigurasi Fluent API, dan design-time factory

Salin [`Data/ErpDbContext.cs`](kode/src/Belajar.DataAccessApi/Data/ErpDbContext.cs), [`Data/Configurations/ItemConfiguration.cs`](kode/src/Belajar.DataAccessApi/Data/Configurations/ItemConfiguration.cs), [`Data/Configurations/WarehouseConfiguration.cs`](kode/src/Belajar.DataAccessApi/Data/Configurations/WarehouseConfiguration.cs), [`Data/Configurations/SupplierConfiguration.cs`](kode/src/Belajar.DataAccessApi/Data/Configurations/SupplierConfiguration.cs), [`Data/DatabaseSetup.cs`](kode/src/Belajar.DataAccessApi/Data/DatabaseSetup.cs), [`Data/ErpSeedData.cs`](kode/src/Belajar.DataAccessApi/Data/ErpSeedData.cs), dan [`Data/ErpDbContextFactory.cs`](kode/src/Belajar.DataAccessApi/Data/ErpDbContextFactory.cs).

`IDesignTimeDbContextFactory<ErpDbContext>` dipakai `dotnet ef` untuk membuat `ErpDbContext` tanpa menjalankan host Web API. Karena host tidak berjalan, factory harus membaca sendiri sumber konfigurasi yang biasa dibaca aplikasi, lalu memakai `UseErpSqlServer` yang sama:

```csharp
// File: src/Belajar.DataAccessApi/Data/ErpDbContextFactory.cs
public sealed class ErpDbContextFactory : IDesignTimeDbContextFactory<ErpDbContext>
{
    public ErpDbContext CreateDbContext(string[] args)
    {
        // Sumber konfigurasi yang sama dengan aplikasi saat Development.
        var environment = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") ?? "Development";
        var configuration = new ConfigurationBuilder()
            .SetBasePath(Directory.GetCurrentDirectory())
            .AddJsonFile("appsettings.json", optional: true)
            .AddJsonFile($"appsettings.{environment}.json", optional: true)
            .AddUserSecrets<ErpDbContextFactory>(optional: true)
            .AddEnvironmentVariables()
            .Build();

        var connectionString = configuration.GetConnectionString("ErpDb");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            // Nilai placeholder khusus untuk `dotnet ef migrations add/script` secara offline.
            connectionString = "Server=localhost,1433;Database=BelajarModul23_Design;TrustServerCertificate=True";
        }

        // Tanpa UseSeeding di sini, `dotnet ef database update` tidak memuat data awal.
        var optionsBuilder = new DbContextOptionsBuilder<ErpDbContext>();
        optionsBuilder.UseErpSqlServer(connectionString);

        return new ErpDbContext(optionsBuilder.Options);
    }
}
```

### Langkah 4 · Buat migration bertahap dan tinjau script SQL-nya

Kita tiru evolusi schema dua langkah: rilis pertama belum mengenal `ReorderPoint`. Tanpa mengubah class `Item`, sembunyikan property itu dari model. Di `ItemConfiguration.cs`, jadikan komentar dua baris yang menyebut `ReorderPoint`, lalu tambahkan satu baris `Ignore`:

```csharp
// Pseudo-code, tidak untuk dijalankan: perubahan sementara di ItemConfiguration.cs
// table.HasCheckConstraint("CK_Items_ReorderPoint_NonNegative", "[ReorderPoint] >= 0");
// builder.Property(x => x.ReorderPoint).HasPrecision(18, 4).HasDefaultValue(0m);
builder.Ignore(x => x.ReorderPoint);
```

Buat migration awal:

```powershell
dotnet dotnet-ef migrations add InitialCreate --project src\Belajar.DataAccessApi --output-dir Data\Migrations
```

Sekarang kembalikan `ItemConfiguration.cs` seperti aslinya (hapus baris `Ignore`, aktifkan lagi dua baris tadi), lalu buat migration kedua:

```powershell
dotnet dotnet-ef migrations add AddItemReorderPoint --project src\Belajar.DataAccessApi --output-dir Data\Migrations
```

Periksa keluaran SQL sebelum menyentuh database dengan men-generate script idempoten:

```powershell
dotnet dotnet-ef migrations script --idempotent --project src\Belajar.DataAccessApi
```

Hasil yang diharapkan: `Data/Migrations/` berisi dua migration dan `ErpDbContextModelSnapshot.cs`. `Up()` milik `AddItemReorderPoint` memuat `AddColumn` dan `AddCheckConstraint`; bila kosong, `InitialCreate` dibuat saat `ReorderPoint` masih terpetakan. Script idempoten memuat pemeriksaan `IF NOT EXISTS (SELECT * FROM [__EFMigrationsHistory] ...)` sebelum setiap perubahan.

### Langkah 5 · Tambahkan endpoint Minimal API, validasi, dan deteksi error unik

Salin [`Data/SqlServerErrors.cs`](kode/src/Belajar.DataAccessApi/Data/SqlServerErrors.cs), [`Endpoints/CatalogEndpoints.cs`](kode/src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs), [`Program.cs`](kode/src/Belajar.DataAccessApi/Program.cs), dan [`appsettings.json`](kode/src/Belajar.DataAccessApi/appsettings.json).

> [!WARNING]
> **Jebakan:** `GET /api/v1/items` (juga `/warehouses` dan `/suppliers`) mengembalikan seluruh isi tabel. Ini disederhanakan agar fokus pada EF Core dan belum layak production: ukuran response dan pemakaian memori tumbuh bersama data. Terapkan [pagination](../../../05-lampiran/glosarium.md#pagination) dari [modul 20](../20-rest-api-routing-dto-pagination-dan-versioning/README.md) sebelum memakainya.

```csharp
// File: src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs
            db.Items.Add(item);

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (SqlServerErrors.IsUniqueViolation(ex))
            {
                return TypedResults.Problem(
                    title: $"Kode item {item.Code} sudah terdaftar.",
                    statusCode: StatusCodes.Status409Conflict);
            }

            return TypedResults.Created($"/api/v1/items/{item.Code}", ItemResponse.From(item));
```

Menangkap exception constraint unik (`2601` atau `2627`) di database lebih andal daripada sekadar memeriksa `AnyAsync` di C# lalu memanggil `Add`: dua request paralel yang mengirim kode yang sama dapat sama-sama lolos pemeriksaan `AnyAsync` dan baru bentrok saat `SaveChangesAsync`.

```csharp
// File: src/Belajar.DataAccessApi/Data/SqlServerErrors.cs
public static class SqlServerErrors
{
    // 2601 = duplicate key row in unique index, 2627 = violation of UNIQUE/PRIMARY KEY constraint.
    public static bool IsUniqueViolation(DbUpdateException exception) =>
        exception.InnerException is SqlException sqlEx && sqlEx.Number is 2601 or 2627;
}
```

Mapping yang ketat membawa kewajiban di sisi API. Kode 33 karakter atau angka yang terlalu besar ditolak SQL Server dan menjadi `500`, sedangkan angka dengan lima desimal dibulatkan diam-diam sehingga response `POST` berbeda dari isi database. Validasi karena itu mengulang batas kolom:

```csharp
// File: src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs
    private static void ValidateDecimal(Dictionary<string, string[]> errors, string field, decimal? value, decimal max)
    {
        if (value is null)
        {
            errors[field] = ["Wajib diisi."];
        }
        else if (value < 0 || value > max)
        {
            errors[field] = [$"Harus antara 0 dan {max}."];
        }
        else if (decimal.Round(value.Value, 4) != value)
        {
            errors[field] = ["Maksimal 4 angka di belakang koma."];
        }
    }
```

Kolom `Code` juga punya batas yang tidak ditegakkan database: nilainya menjadi segmen URL dan isi header `Location`. Kestrel menolak karakter non-ASCII di header, sehingga kode seperti `RM–JATI` (tanda pisah panjang hasil salin dari dokumen) menghasilkan `500` sesudah baris tersimpan, lalu percobaan ulang client mendapat `409`. Kode `RM/01` atau `..` diterima `201`, tetapi URL-nya tidak pernah sampai ke item itu, sehingga tidak bisa dibaca, diubah, atau dihapus lewat API. Karena itu karakter kode dibatasi:

```csharp
// File: src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs
    private static void ValidateCode(Dictionary<string, string[]> errors, string? value)
    {
        ValidateText(errors, "code", value, 32);
        var code = value?.Trim();
        if (!string.IsNullOrEmpty(code)
            && (!char.IsAsciiLetterOrDigit(code[0])
                || !code.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-')))
        {
            errors["code"] = ["Diawali huruf atau angka, lalu hanya huruf A-Z, angka, titik, '_', atau '-'."];
        }
    }
```

Property di record request dibuat nullable (`decimal?`, `int?`) karena pada property non-nullable, field yang tidak dikirim diam-diam menjadi `0`.

`itemType` di body dan `type` di query string sengaja diterima sebagai `string`, bukan enum. `JsonStringEnumConverter(allowIntegerValues: false)` dan binding enum sama-sama menerima `"RawMaterial,SemiFinished"`, menggabungkan angkanya (`0` dan `1`), lalu menghasilkan `SemiFinished` yang lolos `Enum.IsDefined`. Karena itu hanya satu nama utuh yang diterima:

```csharp
// File: src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs
    private static ItemType? ParseItemType(string? value) =>
        Enum.GetValues<ItemType>()
            .Cast<ItemType?>()
            .FirstOrDefault(t => string.Equals(t.ToString(), value, StringComparison.OrdinalIgnoreCase));
```

Pelajaran modul 22 juga tetap berlaku: di environment `Development`, JSON rusak sampai ke exception handler sebagai `BadHttpRequestException`. Pertahankan status-nya:

```csharp
// File: src/Belajar.DataAccessApi/Program.cs
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    StatusCodeSelector = exception => exception is BadHttpRequestException badRequest
        ? badRequest.StatusCode
        : StatusCodes.Status500InternalServerError,
});
```

### Langkah 6 · Terapkan migration ke SQL Server dan uji endpoint serta integration test

Dari folder `DataAccessErp`:

```powershell
# Sesuaikan password dengan MSSQL_SA_PASSWORD di infra/.env.example
$env:ConnectionStrings__ErpDb = "Server=localhost,1433;Database=BelajarModul23_Demo;User Id=sa;Password=ganti-dengan-password-dev-anda;TrustServerCertificate=True"
dotnet dotnet-ef database update --project .\src\Belajar.DataAccessApi
dotnet run --project .\src\Belajar.DataAccessApi --urls http://localhost:5233
```

Di terminal lain, baca daftar item hasil seeding:

```powershell
Invoke-RestMethod http://localhost:5233/api/v1/items
```

Hasilnya tiga item: `FG-KM01-JATI`, `RM-JATI-PAPAN`, dan `SF-RANGKA-KM01`. Bila daftarnya kosong, periksa apakah design-time factory memanggil `UseErpSqlServer`.

Hentikan server (`Ctrl+C`). Salin semua file `.cs` dari [`kode/tests/Belajar.DataAccessApi.Tests`](kode/tests/Belajar.DataAccessApi.Tests/) ke project test Anda, lalu jalankan:

```powershell
dotnet test
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:    68, Skipped:     0, Total:    68
```

Setiap class test memakai `TestDatabaseFixture`, yang membuat database SQL Server terisolasi, menjalankan `MigrateAsync()`, lalu menghapusnya di `DisposeAsync`. Fixture memakai `UseErpSqlServer` yang sama dengan aplikasi. Fixture yang mendaftarkan seeding sendiri akan tetap hijau walaupun aplikasi dan factory lupa melakukannya. Untuk memeriksa seluruh isi modul di repository, jalankan `pwsh -NoProfile -File .\uji.ps1` dari folder [`kode/`](kode/README.md).

## Konvensi & best practice production

**Tulis konfigurasi EF Core per entity dengan `IEntityTypeConfiguration<T>`.** Mengumpulkan seluruh konfigurasi puluhan tabel di dalam `OnModelCreating` menghasilkan ratusan baris yang sulit ditinjau saat code review.

**Selalu tetapkan presisi `decimal` dan panjang maksimum `string` secara eksplisit.** Jangan membiarkan konvensi bawaan EF Core membuat `decimal(18,2)` atau `nvarchar(max)` untuk kolom bisnis.

**Commit folder `Migrations/` dan `ModelSnapshot` bersama kode fitur yang membutuhkannya.** Jika Anda mengubah entity tetapi lupa membuat migration, test integrasi seperti `Assert.False(db.Database.HasPendingModelChanges())` akan langsung gagal di CI sebelum deploy.

> [!IMPORTANT]
> **Di production:** jangan memanggil `db.Database.MigrateAsync()` secara membabi buta dari aplikasi web saat startup apabila cluster menjalankan beberapa instance sekaligus dan migration berat berpotensi mengunci tabel. Jalankan migration sebagai langkah deploy terpisah sebelum traffic masuk (memakai migration bundle, atau script `--idempotent` yang sudah ditinjau dan dijalankan dengan `sqlcmd -I -b` dan `XACT_ABORT ON`). Langkah terpisah tidak membuat schema baru kompatibel dengan instance versi lama yang masih berjalan. Karena itu, pecah juga perubahan yang merusak, seperti rename atau hapus kolom, dengan [expand/contract](../../../05-lampiran/glosarium.md#expand-contract): tambahkan struktur baru, pindahkan aplikasi dan data, lalu hapus yang lama di rilis berikutnya.

**Gunakan `AsNoTracking()` dan projection DTO untuk query baca.** Hindari memuat seluruh graph entity ber-tracking di endpoint `GET` lalu melakukan serialisasi JSON atau mapping manual.

**Jangan menghubungkan aplikasi sebagai `sa`.** Modul ini memakai `sa` hanya karena database-nya container lokal. Di environment bersama, ikuti [least privilege](../../../05-lampiran/glosarium.md#least-privilege): akun runtime cukup menjadi anggota role `db_datareader` dan `db_datawriter`, sedangkan migration dijalankan oleh akun deploy terpisah yang punya hak DDL (mengubah schema). Kebocoran connection string aplikasi lalu tidak memberi penyerang kemampuan menghapus tabel.

> [!CAUTION]
> **Keamanan:** jangan pernah menulis password database sungguhan di `appsettings.json`, `Program.cs`, atau skrip CI yang di-commit. Gunakan user secrets saat development dan secret manager / Managed Identity saat deploy. Di log aplikasi, pastikan string koneksi tidak pernah tercetak bila terjadi kegagalan startup.

## Kesalahan umum (anti-pattern)

### 1. Memakai `EnsureCreatedAsync` lalu mengira skema akan ter-update saat entity berubah

```csharp
// File: src/Belajar.DataAccessApi/Program.cs (salah)
// Pseudo-code, tidak untuk dijalankan
await db.Database.EnsureCreatedAsync();
```

Akibatnya: `EnsureCreatedAsync` hanya membuat tabel jika database belum memiliki tabel sama sekali. Ketika Anda menambah kolom `ReorderPoint` di rilis kedua, method ini langsung kembali tanpa error, lalu setiap query ke `Items` melempar `SqlException: Invalid column name 'ReorderPoint'`.

```csharp
// File: tests/Belajar.DataAccessApi.Tests/TestDatabaseFixture.cs
        await using var db = CreateDbContext();
        await db.Database.MigrateAsync();
```

`EnsureCreatedAsync` hanya pantas untuk skrip prototipe cepat yang selalu menghapus database sebelum mulai, bukan aplikasi yang datanya perlu bertahan antar-rilis.

### 2. Menggunakan `Update()` untuk entity detached yang hanya perlu mengubah satu field

```csharp
// File: src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs (salah)
// Pseudo-code, tidak untuk dijalankan
var entity = await db.Items.AsNoTracking().SingleAsync(i => i.Code == code, ct);
entity.UpdateThresholds(safetyStock, reorderPoint, now);
db.Items.Update(entity); // EF Core mengira SEMUA kolom diubah!
```

Akibatnya: `Update()` menandai seluruh property non-key sebagai `Modified`, sehingga `UPDATE` menulis ulang nama, harga pokok, dan `CreatedAtUtc` walaupun hanya ambang stok yang berubah. Pada entity tanpa concurrency token seperti `Warehouse`, pola ini menimpa perubahan kolom lain dari request bersamaan tanpa peringatan. `Item` punya `rowversion`, jadi penimpaan itu berubah menjadi `DbUpdateConcurrencyException`. Variasi yang lebih keliru, membuat `new Item(...)` lalu memanggil `Update()` untuk "mengganti" baris lama, selalu gagal dengan exception tersebut karena `Id` baru dan `RowVersion` kosong tidak cocok dengan baris mana pun.

Perbaikannya: muat entity secara tracked, ubah lewat method domain, lalu simpan.

```csharp
// File: src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs
            // Query tracked: EF Core membandingkan snapshot asli dan hanya meng-UPDATE kolom yang berubah.
            var item = await db.Items.FirstOrDefaultAsync(i => i.Code == normalized, ct);
            if (item is null)
            {
                return TypedResults.NotFound();
            }

            item.UpdateDetails(
                request.Name!,
                request.SafetyStock!.Value,
                request.ReorderPoint!.Value,
                request.StandardCostIdr!.Value,
                request.LeadTimeDays!.Value,
                timeProvider.GetUtcNow());

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                return await ConflictOrNotFoundAsync(db, normalized, ct);
            }
```

### 3. Menganggap `ExecuteUpdateAsync` ikut memperbarui entity di memori

```csharp
// File: tests/Belajar.DataAccessApi.Tests/ChangeTrackingTests.cs (salah)
// Pseudo-code, tidak untuk dijalankan
var tracked = await db.Items.SingleAsync(i => i.Code == "RM-BULK-1");
await db.Items.Where(i => i.Code == "RM-BULK-1").ExecuteUpdateAsync(s => s.SetProperty(i => i.LeadTimeDays, 99));
return tracked.LeadTimeDays; // masih mengembalikan nilai lama (mis. 3)!
```

Akibatnya: keputusan bisnis dan response yang dibaca dari `tracked` memakai nilai basi. `SaveChangesAsync()` tanpa perubahan tidak mengirim apa pun, jadi hasil update massal tidak tertimpa. Namun bila Anda mengubah property lain pada `tracked` lalu menyimpan, `rowversion` yang sudah naik membuatnya gagal dengan `DbUpdateConcurrencyException`. Pada entity tanpa concurrency token, penyimpanan itu berhasil, dan hasil update massal ikut tertimpa bila property yang sama di-set lagi dari hitungan yang basi. Muat ulang entity dengan `ReloadAsync()`, panggil `db.ChangeTracker.Clear()`, atau pisahkan operasi baca lanjutan ke `DbContext` terpisah:

```csharp
// File: tests/Belajar.DataAccessApi.Tests/ChangeTrackingTests.cs
        await db.Items
            .Where(i => i.Code == "RM-BULK-1")
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.LeadTimeDays, 99));

        // Entity di memori masih memegang nilai lama karena ExecuteUpdateAsync langsung ke SQL.
        Assert.Equal(3, tracked.LeadTimeDays);

        await db.Entry(tracked).ReloadAsync();
        Assert.Equal(99, tracked.LeadTimeDays);
```

> [!WARNING]
> **Jebakan:** `UseAsyncSeeding` melayani `MigrateAsync`, sedangkan `Migrate()` dan `dotnet ef database update` memanggil delegate sinkron `UseSeeding`. Bila Anda hanya mendaftarkan `UseAsyncSeeding`, jalur sinkron gagal dengan `InvalidOperationException` yang meminta `UseSeeding`. Daftarkan keduanya menuju logic idempoten yang sama.

### 4. Membiarkan `decimal` tanpa `HasPrecision` untuk data uang dan kuantitas

```csharp
// File: src/Belajar.DataAccessApi/Data/Configurations/ItemConfiguration.cs (salah)
// Pseudo-code, tidak untuk dijalankan
builder.Property(x => x.SafetyStock); // EF Core menghasilkan decimal(18,2) di SQL Server
```

Akibatnya: nilai seperti `12.3456m` (meter kubik papan atau harga moving average) disimpan sebagai `12.35` tanpa error, lalu memicu selisih stok saat opname atau selisih jurnal akuntansi.

```csharp
// File: src/Belajar.DataAccessApi/Data/Configurations/ItemConfiguration.cs
        builder.Property(x => x.SafetyStock).HasPrecision(18, 4);
        builder.Property(x => x.ReorderPoint).HasPrecision(18, 4).HasDefaultValue(0m);
        builder.Property(x => x.StandardCostIdr).HasPrecision(19, 4);
```

## Di dunia nyata

Pada sistem ERP manufaktur maupun akuntansi perusahaan Indonesia, perubahan skema hampir selalu datang beruntun: awal bulan hanya ada master item dan stok awal, bulan berikutnya divisi PPIC meminta tambahan kolom `ReorderPoint` dan `LeadTimeDays`, lalu bulan berikutnya tim finance menambahkan tabel faktur pajak. Tanpa migration berversi di Git, tim akhirnya menyimpan file `.sql` lepas di chat grup dan bingung server mana yang sudah menjalankan script mana.

Selain itu, database di enterprise korporasi hampir tidak pernah diakses oleh aplikasi Anda saja. Biasanya ada skrip ETL malam, sistem gudang lama, atau integrasi Excel yang ikut menulis ke tabel yang sama. Itulah alasan constraint database seperti `UNIQUE`, filtered index, dan `CHECK` tetap wajib dipasang lewat Fluent API dan migration, bukan hanya ditaruh sebagai validasi di C#.

Satu praktik harian lain yang membedakan tim matang: membaca SQL yang benar-benar dikeluarkan EF Core pada integration test atau logging development (`Microsoft.EntityFrameworkCore.Database.Command`). Melihat sendiri apakah sebuah endpoint mengeluarkan 1 `SELECT` ringan atau 40 query beruntun menghemat berjam-jam investigasi saat traffic produksi naik.

## Latihan

Kerjakan di project Anda sendiri memakai SQL Server di `infra/` sebelum melihat `solusi/`.

1. **[Dasar]** Konfigurasikan entity `Supplier` memakai Fluent API (`IEntityTypeConfiguration<Supplier>`) dengan `Code` unik max 24 karakter, `PaymentTermDays` default `30` beserta check constraint `>= 0`, serta filtered unique index pada `Npwp` (`[Npwp] IS NOT NULL`).
   - *Kriteria selesai:* test membuktikan dua supplier dengan `Npwp = null` tersimpan tanpa error, NPWP non-null duplikat ditolak SQL Server (error 2601/2627), `INSERT` SQL tanpa menyebut `PaymentTermDays` mendapat `30`, supplier tunai yang disimpan lewat EF Core dengan `0` tetap terbaca `0`, dan nilai negatif ditolak error `547`. Solusi: [`solusi/latihan-1`](solusi/latihan-1/README.md).
2. **[Menengah]** Buat `StockRule` (`ItemCode`, `WarehouseCode`, `MinQuantity`, `MaxQuantity`) dan buktikan lewat `DbCommandInterceptor` perbedaan antara `AsNoTracking()`, tracked partial update, `DbSet.Update(detached)`, dan `ExecuteUpdateAsync`.
   - *Kriteria selesai:* empat test membuktikan `AsNoTracking()` mengirim 0 SQL `UPDATE`, tracked partial update hanya mengubah `[MinQuantity]` di SQL tanpa `[MaxQuantity]`, `Update(detached)` menulis semua kolom non-key, dan `ExecuteUpdateAsync` meninggalkan nilai lama di memori sampai `ReloadAsync()`. Solusi: [`solusi/latihan-2`](solusi/latihan-2/README.md).
3. **[Menengah]** Susun entity `ProductCategory` dengan **dua** migration `dotnet ef` bertahap (`InitialCategories` lalu `AddCategoryDescription` untuk menambah kolom `Description`) beserta seeding idempoten lewat `UseSeeding` dan `UseAsyncSeeding`.
   - *Kriteria selesai:* kedua migration tercatat di `__EFMigrationsHistory`, `HasPendingModelChanges()` bernilai `false`, migrasi yang berhenti di `InitialCategories` tidak digagalkan seeding, dan pemanggilan ulang seeding sinkron maupun asinkron tetap menghasilkan tepat 3 baris. Solusi: [`solusi/latihan-3`](solusi/latihan-3/README.md).
4. **[Tantangan]** Bangun Minimal API CRUD (daftar, detail, buat, ubah, hapus) untuk entity `Warehouse` (`Code` unik, `CapacityM3` berpresisi `decimal(18,4)` dan tidak negatif) yang memetakan pelanggaran unique index (`DbUpdateException` kode `2601`/`2627`) menjadi `409 Conflict` berformat Problem Details. Batasi karakter `Code` agar aman dipakai di URL.
   - *Kriteria selesai:* test HTTP via `WebApplicationFactory` membuktikan nilai `123.4567m` bertahan utuh saat dibaca kembali, duplikat kode mengembalikan `409` bertipe `application/problem+json`, `PUT` memperbarui data, `DELETE` mengembalikan `204` lalu `404`, field kosong, terlalu panjang, atau negatif mengembalikan `400` pada `POST` maupun `PUT`, kode berisi `/` atau karakter non-ASCII serta kode `..` ditolak `400` tanpa menyimpan baris, kode yang tidak ada mengembalikan `404`, dan aplikasi bisa dijalankan pada database yang belum ada. Solusi: [`solusi/latihan-4`](solusi/latihan-4/README.md).

## Ringkasan

- EF Core menjembatani object C# dan tabel relasional lewat `DbContext`, mapping, translation LINQ ke SQL, dan change tracker.
- Konfigurasi Fluent API dengan `IEntityTypeConfiguration<T>` menjaga class domain tetap bersih dan memungkinkan setting presisi `decimal`, `HasConversion<string>()`, `CHECK` constraint, filtered unique index, dan `IsRowVersion()`.
- Pakai projection DTO dan `.AsNoTracking()` untuk endpoint baca agar tidak membuang memori snapshot.
- Tracked update hanya mengirim kolom yang berubah, `DbSet.Update()` mengirim semua kolom non-key, dan `ExecuteUpdateAsync` melewati change tracker.
- Pakai `dotnet ef migrations` dan commit `ModelSnapshot` agar evolusi skema bisa diulang secara deterministik di setiap environment.
- Saat migration gagal, periksa `__EFMigrationsHistory` beserta schema-nya sebelum mengulang; jalankan script SQL dengan `XACT_ABORT ON`.
- Selalu daftarkan `UseSeeding` dan `UseAsyncSeeding` sekaligus dengan pengecekan idempoten, di konfigurasi yang juga dipakai design-time factory.
- Default di database butuh sentinel yang tepat, dan UUID v7 tidak berurutan di `uniqueidentifier` SQL Server.
- Ulangi batas kolom di validasi API, batasi karakter kode yang masuk ke URL, dan petakan `DbUpdateConcurrencyException` ke `409`.

## Referensi resmi

- [Microsoft Learn · Entity Framework Core overview](https://learn.microsoft.com/en-us/ef/core/)
- [Microsoft Learn · DbContext Lifetime, Configuration, and Initialization](https://learn.microsoft.com/en-us/ef/core/dbcontext-configuration/)
- [Microsoft Learn · Creating and Configuring a Model (Fluent API)](https://learn.microsoft.com/en-us/ef/core/modeling/)
- [Microsoft Learn · Indexes (Filtered Indexes)](https://learn.microsoft.com/en-us/ef/core/modeling/indexes#index-filter)
- [Microsoft Learn · Change Tracking in EF Core](https://learn.microsoft.com/en-us/ef/core/change-tracking/)
- [Microsoft Learn · Tracking vs. No-Tracking Queries](https://learn.microsoft.com/en-us/ef/core/querying/tracking)
- [Microsoft Learn · Managing Migrations Overview](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/)
- [Microsoft Learn · Data Seeding (`UseSeeding` / `UseAsyncSeeding`)](https://learn.microsoft.com/en-us/ef/core/modeling/data-seeding)
- [Microsoft Learn · ExecuteUpdate and ExecuteDelete](https://learn.microsoft.com/en-us/ef/core/saving/execute-insert-update-delete)
- [Microsoft Learn · Handling Concurrency Conflicts](https://learn.microsoft.com/en-us/ef/core/saving/concurrency)
- [Microsoft Learn · Entity types with constructors](https://learn.microsoft.com/en-us/ef/core/modeling/constructors)
- [Microsoft Learn · Generated Values](https://learn.microsoft.com/en-us/ef/core/modeling/generated-properties)
- [Microsoft Learn · Design-time DbContext Creation](https://learn.microsoft.com/en-us/ef/core/cli/dbcontext-creation)
- [Microsoft Learn · Applying Migrations](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying)
- [Microsoft Learn · Comparing GUID and uniqueidentifier values](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/sql/comparing-guid-and-uniqueidentifier-values)
- [Microsoft Learn · sqlcmd utility](https://learn.microsoft.com/en-us/sql/tools/sqlcmd/sqlcmd-utility)
- [Microsoft Learn · SET XACT_ABORT](https://learn.microsoft.com/en-us/sql/t-sql/statements/set-xact-abort-transact-sql)

## Checkpoint capstone

Terapkan modul ini ke [capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) pada milestone M1 (`M1-F01` dan `M1-F02`):

- [ ] Siapkan `ErpDbContext` dan entity master data inti (`Item`, `Uom`, `UomConversion`, `Warehouse`, `Supplier`, `Customer`, `Bom`, `BomLine`) dengan `Guid.CreateVersion7()`. Untuk saat ini rujukan antar-entity cukup berupa property ID; relasi dan navigation property dikerjakan di modul 24.
- [ ] Tetapkan konfigurasi Fluent API: `decimal(19,4)` untuk uang, `decimal(18,4)` untuk kuantitas, `decimal(18,6)` untuk `FactorToBase`, `decimal(5,4)` untuk `ScrapFactor` (harga pokok per unit `decimal(19,6)` menyusul bersama entity stok), batas panjang string, filtered unique index (`Npwp` / `Code`), dan `RowVersion` pada aggregate utama.
- [ ] Buat migration awal dengan `dotnet ef` serta `UseSeeding`/`UseAsyncSeeding` untuk memuat seed minimal secara idempoten, memakai data dari [bagian 14 capstone](../../capstone-erp-manufaktur/README.md#14-data-seed-fiktif) (kode seed demo di modul ini sedikit berbeda).
- [ ] Pastikan `dotnet ef database update` dapat membangun skema dari database kosong ke SQL Server 2025 di `infra/` dan `HasPendingModelChanges()` bernilai `false` di integration test.
- [ ] Pastikan endpoint `GET` master data memakai `.AsNoTracking()` + projection DTO dan penulisan kode duplikat serta konflik `rowversion` mengembalikan Problem Details `409 Conflict`.

---

← [22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) →
