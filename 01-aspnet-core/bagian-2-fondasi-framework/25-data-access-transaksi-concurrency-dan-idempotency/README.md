# Modul 25 · Data access 3: transaksi, concurrency & idempotency

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md), service `sqlserver` dari [infra](../../../infra/README.md) (project contoh di `kode/` memakai SQLite lokal agar dapat diuji mandiri)

Pada modul sebelumnya, Anda menghubungkan master data dan dokumen transaksi **PT Jati Rekaan Furnitama** serta mengoptimalkan pembacaan query. Namun di sistem ERP yang melayani banyak operator gudang sekaligus, query yang cepat saja belum cukup untuk menjaga kebenaran data. Begitu dua staf gudang memotong stok kayu jati yang sama pada detik yang sama, atau handheld scanner mengirim ulang request reservasi karena koneksi Wi-Fi gudang terputus sesaat, data persediaan bisa langsung korup: stok menjadi negatif, mutasi tercatat ganda, atau transaksi berhenti di tengah jalan dalam keadaan setengah jadi.

Modul ini membahas tiga pilar keandalan penulisan data di ASP.NET Core dan Entity Framework Core: **transaksi database** untuk menjaga atomisitas lintas operasi, **concurrency control** (optimistic dan pessimistic locking beserta pencegahan deadlock dan transient retry) untuk menangani akses bersamaan, serta **idempotency** untuk memastikan pengulangan request akibat gangguan jaringan tidak pernah menggandakan efek mutasi.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan transaksi implicit pada `SaveChangesAsync()` dari transaksi explicit menggunakan `BeginTransactionAsync()` untuk menjaga jaminan [ACID](../../../05-lampiran/glosarium.md#acid) lintas beberapa operasi database.
2. Memilih [isolation level](../../../05-lampiran/glosarium.md#isolation-level) SQL Server (termasuk `READ COMMITTED SNAPSHOT`) berdasarkan trade-off antara konsistensi data, blocking reader, dan beban `tempdb`.
3. Menerapkan [optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) dengan [concurrency token](../../../05-lampiran/glosarium.md#concurrency-token) (`[ConcurrencyCheck]` atau `rowversion`) serta memahami kapan [pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking) (`UPDLOCK`) diperlukan beserta batasannya.
4. Mencegah [deadlock](../../../05-lampiran/glosarium.md#deadlock) melalui pengurutan lock yang deterministik dan mengonfigurasi transient retry (`EnableRetryOnFailure()`) bersama `CreateExecutionStrategy()`.
5. Melindungi endpoint mutasi stok menggunakan [idempotency key](../../../05-lampiran/glosarium.md#idempotency-key) berbasis hash payload yang disimpan atomik di database, serta mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`409 Conflict`) saat terjadi bentrokan versi atau payload.

## Konsep

### Masalah yang diselesaikan

Bayangkan operasional harian di dua fasilitas **PT Jati Rekaan Furnitama**: gudang bahan baku di Jepara (`JPR-01`) dan gudang distribusi di Surabaya (`SBY-01`). Tiga insiden klasik berikut hampir selalu muncul ketika sistem mulai dipakai secara bersamaan oleh banyak pengguna:

1. **Lost update (pembaruan yang saling menimpa):** Sisa stok `KAYU-JATI` di `JPR-01` tercatat `100` unit. Operator A dan operator B sama-sama membuka halaman Work Order dan melihat angka `100`. Operator A mereservasi `15` unit dan menyimpan `100 - 15 = 85`. Satu detik kemudian, operator B mereservasi `20` unit berdasarkan nilai `100` yang masih tampil di layarnya, lalu menulis `100 - 20 = 80`. Reservasi operator A hilang tanpa pesan error, padahal total stok yang keluar sebenarnya `35` unit dan saldo seharusnya `65`.
2. **Partial failure (kegagalan setengah jalan):** Saat memindahkan `50` unit `KAYU-JATI` dari `SBY-01` ke `JPR-01`, langkah pertama mengurangi saldo `SBY-01` berhasil, tetapi langkah kedua menambah saldo `JPR-01` gagal karena validasi atau koneksi putus. Tanpa transaksi atomik, `50` unit kayu lenyap dari sistem.
3. **Duplicate mutation (mutasi ganda akibat retry):** Staf gudang menekan tombol konfirmasi reservasi dari handheld scanner. Server sebenarnya sudah memotong stok dan meng-commit transaksi, tetapi respons `200 OK` gagal sampai ke perangkat karena sinyal terputus. Aplikasi klien lalu mengirim ulang request `POST` yang sama. Tanpa idempotency, stok terpotong dua kali.

Semua skenario ini tidak bisa diselesaikan hanya dengan validasi `if` di memori C#. Kita membutuhkan mekanisme koordinasi di level database dan protokol HTTP yang bekerja bersama secara konsisten.

### Transaksi implicit, transaksi explicit, dan unit of work

Secara default, EF Core menerapkan pola [Unit of Work](../../../05-lampiran/glosarium.md#unit-of-work): setiap panggilan `await db.SaveChangesAsync()` otomatis membungkus seluruh perintah `INSERT`, `UPDATE`, dan `DELETE` yang ada di `ChangeTracker` ke dalam **satu transaksi implicit** (kecuali jika sudah ada transaksi aktif). Apabila baris kedua gagal karena constraint database, baris pertama otomatis di-rollback.

Namun, transaksi implicit `SaveChangesAsync()` tidak cukup ketika alur bisnis Anda memiliki salah satu dari kondisi berikut:

- Anda membaca data terlebih dahulu, melakukan pemeriksaan aturan bisnis di C#, lalu menulis perubahan ke beberapa tabel dan ingin pembacaan serta penulisan berada dalam satu batas transaksi yang sama.
- Anda perlu memanggil `SaveChangesAsync()` lebih dari satu kali dalam satu operasi bisnis (misalnya setelah `INSERT` header untuk mendapatkan nilai generated column dari database sebelum memproses langkah lanjutan).
- Anda menggabungkan query EF Core dengan perintah SQL mentah (`ExecuteSqlAsync` atau Dapper pada `DbConnection` yang sama) dan keduanya harus berhasil atau gagal bersama.

Untuk kasus tersebut, Anda membuka **transaksi explicit** lewat `await using var tx = await db.Database.BeginTransactionAsync()`. Penggunaan `await using` sangat penting: jika terjadi exception yang tidak tertangkap sebelum `await tx.CommitAsync()` dipanggil, blok `DisposeAsync()` otomatis melakukan rollback saat keluar dari scope sehingga koneksi database tidak pernah menggantung dalam keadaan transaksi terbuka.

Pada `kode/src/Belajar.TransaksiApi/StockMutationService.cs`, baik `ReserveAsync` maupun `TransferAsync` membuka transaksi explicit karena operasi membaca saldo terkini, memvalidasi stok atau versi, memperbarui saldo, dan (pada `ReserveAsync`) mencatat `IdempotencyRecord` dalam satu batas atomik.

### Isolation level dan Read Committed Snapshot (RCSI)

[Isolation level](../../../05-lampiran/glosarium.md#isolation-level) menentukan seberapa jauh sebuah transaksi terlindung dari efek transaksi lain yang berjalan bersamaan. SQL Server menyediakan beberapa level isolasi standar dengan trade-off langsung antara konsistensi dan konkurensi:

| Isolation level | Dirty read | Non-repeatable read | Phantom read | Mekanisme utama di SQL Server |
|---|---|---|---|---|
| `READ UNCOMMITTED` | Mungkin terjadi | Mungkin terjadi | Mungkin terjadi | Membaca tanpa shared lock (setara `NOLOCK`) |
| `READ COMMITTED` (default locking) | Dicegah | Mungkin terjadi | Mungkin terjadi | Shared lock dilepas setelah baris selesai dibaca; reader bisa terblokir oleh writer |
| `READ COMMITTED SNAPSHOT` (RCSI) | Dicegah | Mungkin terjadi | Mungkin terjadi | Reader membaca versi baris terakhir yang sudah di-commit dari `tempdb` tanpa memblokir writer |
| `REPEATABLE READ` | Dicegah | Dicegah | Mungkin terjadi | Shared lock ditahan sampai transaksi selesai; meningkatkan risiko deadlock |
| `SERIALIZABLE` | Dicegah | Dicegah | Dicegah | Key-range lock menahan rentang data; throughput paling rendah |
| `SNAPSHOT` | Dicegah | Dicegah | Dicegah | Snapshot konsisten tingkat transaksi penuh; mendeteksi konflik tulis (error `3960`) |

Mengapa perbedaan antara `READ COMMITTED` default dan **Read Committed Snapshot Isolation (RCSI)** sangat krusial di sistem ERP?

Pada SQL Server on-premises default, `READ COMMITTED` memakai mode *locking*. Ketika seorang staf gudang sedang memproses mutasi stok yang belum di-commit, baris tersebut memegang exclusive lock (`X`). Jika pada saat yang sama seorang manajer membuka dashboard laporan stok, query `SELECT` membutuhkan shared lock (`S`) sehingga harus **menunggu** sampai transaksi writer selesai. Di sistem dengan banyak transaksi berjalan paralel, antrean reader yang menunggu writer ini membuat latensi API melonjak drastis.

Dengan mengaktifkan `ALTER DATABASE [ErpDb] SET READ_COMMITTED_SNAPSHOT ON`, SQL Server mengubah perilaku `READ COMMITTED` menjadi berbasis *row versioning* (pada Azure SQL Database, RCSI sudah aktif secara default). Saat sebuah baris diubah, versi sebelum diubah disalin ke *version store* di `tempdb`. Reader tidak lagi meminta shared lock dan tidak diblokir oleh writer; mereka langsung membaca snapshot konsisten terakhir yang sudah di-commit.

Trade-off RCSI yang wajib Anda perhitungkan di production adalah beban tambahan pada `tempdb`: transaksi tulis yang panjang akan menahan versi baris lama di `tempdb` lebih lama, sehingga ukuran dan IOPS `tempdb` perlu dipantau. Selain itu, RCSI maupun `READ COMMITTED` **tidak** mencegah *lost update* atau *write skew* jika Anda membaca nilai lalu menghitung nilai baru di memori aplikasi tanpa concurrency token atau lock pembaruan.

### Optimistic locking vs pessimistic locking

Setelah memahami isolasi transaksi, pertanyaan berikutnya adalah bagaimana mencegah dua transaksi menimpa baris yang sama. Ada dua pendekatan utama: [optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) dan [pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking).

**Optimistic locking** berasumsi konflik jarang terjadi. Alih-alih mengunci baris saat dibaca, entity menyimpan sebuah [concurrency token](../../../05-lampiran/glosarium.md#concurrency-token). Ketika data dikirim ke client (atau dibaca di awal mutasi), token tersebut ikut dibawa. Saat menyimpan perubahan, EF Core menyertakan nilai token lama ke dalam klausa `WHERE`:

```sql
UPDATE [StockItems]
SET [Quantity] = @p0, [Version] = @p1
WHERE [Id] = @p2 AND [Version] = @p3;
```

Jika di antara waktu baca dan tulis sudah ada transaksi lain yang mengubah baris tersebut, nilai `Version` di database sudah berubah. Akibatnya klausa `WHERE` tidak cocok dengan baris mana pun (`@@ROWCOUNT = 0`), dan EF Core langsung melempar `DbUpdateConcurrencyException`.

Di ASP.NET Core dan EF Core, ada dua cara mendefinisikan concurrency token:

1. **Aplikasi-managed token (`[ConcurrencyCheck]` / `.IsConcurrencyToken()`):** Cocok untuk angka versi integer (`Version`) atau GUID yang Anda naikkan sendiri setiap kali mutasi berhasil, dan mudah diuji secara portabel lintas database termasuk SQLite. Ini pendekatan yang dipakai pada `StockItem.Version` di `kode/src/Belajar.TransaksiApi/InventoryDbContext.cs`.
2. **Database-managed token (`[Timestamp]` / `.IsRowVersion()`):** Di SQL Server, tipe `byte[]` dipetakan ke kolom `rowversion` (alias `timestamp`) berukuran 8 byte yang otomatis dinaikkan oleh SQL Server setiap kali baris di-update. Perlu dicatat bahwa SQLite tidak memiliki tipe `rowversion` otomatis seperti SQL Server; jika Anda memakai `rowversion` di SQL Server sambil mengetes dengan SQLite, Anda harus menjaga pembaruan tokennya secara manual saat testing atau memakai Testcontainers SQL Server.

```csharp
// File: src/Belajar.TransaksiApi/InventoryDbContext.cs
public sealed class StockItem
{
    public string Id { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public int Quantity { get; set; }

    [ConcurrencyCheck]
    public int Version { get; set; }
}
```

**Pessimistic locking** mengambil pendekatan sebaliknya: langsung mengunci baris target pada saat dibaca di dalam transaksi sehingga transaksi lain yang ingin mengubah baris yang sama harus menunggu sampai transaksi pertama selesai (`CommitAsync` atau `RollbackAsync`). Di SQL Server, pola yang lazim dipakai lewat raw SQL (`FromSqlInterpolated`) adalah kombinasi hint `WITH (UPDLOCK, ROWLOCK)`:

```csharp
// Contoh konseptual SQL Server (tidak ada di project SQLite kode/)
var item = await db.StockItems
    .FromSqlInterpolated($"SELECT * FROM StockItems WITH (UPDLOCK, ROWLOCK) WHERE Id = {itemId}")
    .SingleOrDefaultAsync(ct);
```

Mengapa `UPDLOCK` lebih baik daripada `XLOCK` biasa saat membaca? Karena `UPDLOCK` kompatibel dengan shared lock dari reader biasa (bila tidak memakai RCSI), tetapi **tidak kompatibel** dengan `UPDLOCK` atau `XLOCK` dari writer lain. Dua writer yang sama-sama ingin memotong stok tidak bisa sama-sama memegang `UPDLOCK` pada baris yang sama, sehingga mencegah skenario klasik *conversion deadlock* (dua transaksi sama-sama memegang shared lock lalu keduanya mencoba naik ke exclusive lock).

Perlu dicatat secara teknis bahwa pada SQL Server, **`ROWLOCK` adalah hint dan bukan jaminan granularitas kunci**. Di bawah tekanan memori atau ketika jumlah kunci yang dipegang satu transaksi melewati ambang tertentu, SQL Server tetap dapat melakukan *lock escalation* menjadi page lock atau bahkan table lock. Selain itu, pastikan filter `WHERE` pada query `UPDLOCK` didukung oleh index (seperti Primary Key `Id`); tanpa index, SQL Server akan memindai seluruh tabel dan mengunci jauh lebih banyak baris daripada yang Anda duga.

Kapan memilih optimistic vs pessimistic?

| Faktor | Optimistic locking | Pessimistic locking |
|---|---|---|
| Tingkat kontensi | Rendah hingga sedang | Tinggi (banyak request memperebutkan baris yang sama sekaligus) |
| Durasi alur | Cocok untuk alur lintas request HTTP (baca form → edit user → submit `PUT`) | Hanya untuk transaksi database singkat di dalam satu request |
| Perilaku saat bentrok | Request kedua langsung gagal (`409 Conflict`) tanpa menunggu | Request kedua menunggu sampai lock dilepas (risiko timeout jika antrean panjang) |
| Dukungan lintas provider | Mudah dengan `[ConcurrencyCheck]` di EF Core | Bergantung dialek SQL (`WITH (UPDLOCK, ROWLOCK)` di SQL Server, `FOR UPDATE` di PostgreSQL) |

### Pencegahan deadlock dan transient retry

Ketika satu transaksi mengunci lebih dari satu baris, bahaya [deadlock](../../../05-lampiran/glosarium.md#deadlock) muncul. Bayangkan dua permintaan transfer stok berjalan persis bersamaan:

- Transaksi 1 (transfer `JPR-01` → `SBY-01`): mengunci `JPR-01`, lalu menunggu lock `SBY-01`.
- Transaksi 2 (transfer `SBY-01` → `JPR-01`): mengunci `SBY-01`, lalu menunggu lock `JPR-01`.

Keduanya saling menunggu selamanya sampai SQL Server mendeteksi siklus tunggu tersebut, memilih satu transaksi sebagai *deadlock victim*, membunuh transaksi tersebut dengan **SQL error `1205`**, dan melakukan rollback.

Cara paling efektif mencegah deadlock jenis ini bukan menambah kompleksitas catch-retry, melainkan menghilangkan kondisi *circular wait* melalui **deterministic lock ordering**: setiap kali sebuah operasi harus membaca untuk menulis (atau mengunci) dua atau lebih resource sejenis, urutkan ID-nya secara konsisten sebelum mengakses database. Di `StockMutationService.TransferAsync`, kode selalu membandingkan `string.CompareOrdinal(req.FromItemId, req.ToItemId)` sehingga baik transfer `JPR-01 -> SBY-01` maupun `SBY-01 -> JPR-01` sama-sama mengakses `JPR-01` terlebih dahulu baru `SBY-01`.

Di samping deadlock, lingkungan jaringan dan cloud database (seperti Azure SQL atau SQL Server di cluster) sesekali mengalami **transient error**: koneksi terputus sesaat, failover singkat, atau deadlock victim (`1205`). EF Core menyediakan mekanisme retry bawaan melalui `EnableRetryOnFailure()` pada konfigurasi `UseSqlServer(...)`:

```csharp
// Contoh konseptual konfigurasi SQL Server di production (tidak dipakai di project SQLite kode/)
builder.Services.AddDbContext<InventoryDbContext>(opt =>
    opt.UseSqlServer(connectionString, sql =>
        sql.EnableRetryOnFailure(
            maxRetryCount: 5,
            maxRetryDelay: TimeSpan.FromSeconds(10),
            errorNumbersToAdd: null)));
```

Namun ada aturan keras di EF Core yang sering dilanggar: ketika `EnableRetryOnFailure()` aktif, Anda **tidak boleh** memanggil `BeginTransactionAsync()` secara langsung begitu saja. Mengapa? Karena `ExecutionStrategy` hanya bisa mengulang seluruh unit kerja dari awal jika transaksi gagal di tengah jalan. Memanggil `BeginTransactionAsync()` manual di luar strategy akan membuat EF Core melempar `InvalidOperationException`. Anda wajib membungkus seluruh blok transaksi di dalam `db.Database.CreateExecutionStrategy().ExecuteAsync(...)`, dan memastikan seluruh langkah di dalam delegasi tersebut aman bila diulang dari awal (misalnya dengan membersihkan atau membuat ulang state yang belum di-commit).

### Idempotency key, payload hash, dan Problem Details

Dalam spesifikasi HTTP (RFC 9110), method `GET`, `PUT`, dan `DELETE` bersifat idempotent secara semantik, sedangkan `POST` tidak. Pada endpoint mutasi seperti `POST /api/v1/stock/reserve`, jika klien mengirim ulang request yang sama karena timeout jaringan, server tanpa perlindungan akan mengeksekusi mutasi kedua kalinya.

Solusinya adalah mewajibkan header `Idempotency-Key` (biasanya UUID v4 yang dibuat oleh klien per aksi pengguna) dan menyimpannya di tabel `IdempotencyRecords` **dalam transaksi database yang sama** dengan mutasi bisnisnya.

```mermaid
flowchart LR
    A["Request POST + Idempotency-Key"] --> B{"Cek IdempotencyRecords"}
    B -->|"Belum Ada"| C["BeginTransactionAsync"]
    B -->|"Ada + Hash Sama"| D["Kembalikan ResponseJson Tersimpan"]
    B -->|"Ada + Hash Berbeda"| E["409 Conflict ProblemDetails"]
    C --> F["Cek Version & Stok"]
    F -->|"Version Tidak Cocok"| G["Rollback + 409 Conflict"]
    F -->|"Stok Kurang"| H["Rollback + 422 Unprocessable Entity"]
    F -->|"Valid"| I["Update Stok + Insert IdempotencyRecord + Commit"]
```

Perhatikan tiga detail penting pada diagram dan implementasi `StockMutationService.ReserveAsync`:

1. **Verifikasi payload hash (`RequestHash`):** Jangan hanya mengecek keberadaan `Key`. Jika klien secara keliru memakai `Idempotency-Key` yang sama (`idem-100`) untuk payload berbeda (misalnya awalnya `Amount = 15`, lalu dikirim ulang dengan `Amount = 30`), server **tidak boleh** diam-diam mengembalikan hasil `Amount = 15`. Server harus menolak dengan `409 Conflict` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457) agar bug di klien segera terdeteksi.
2. **Atomisitas penyimpanan `IdempotencyRecord`:** `IdempotencyRecord` ditambahkan ke `db.IdempotencyRecords` dan disimpan lewat `SaveChangesAsync()` di dalam `tx` yang sama dengan pembaruan `StockItem`. Jika `CommitAsync()` gagal atau di-rollback, catatan idempotency ikut batal sehingga request retry berikutnya bisa diproses dengan bersih. Sebaliknya, jika mutasi sukses dan respons HTTP hilang di jaringan, catatan idempotency sudah tersimpan permanen sehingga retry berikutnya langsung mengembalikan `ResponseJson` hasil pertama tanpa memotong stok lagi.
3. **Race condition dua request paralel dengan key identik:** Pada sistem konkuren tinggi, dua request dengan `Idempotency-Key` yang sama persis bisa lolos dari pengecekan awal (`existing is null`) secara bersamaan sebelum salah satunya sempat `CommitAsync()`. Karena `IdempotencyRecord.Key` adalah Primary Key di database, transaksi kedua akan gagal saat `SaveChangesAsync()` karena pelanggaran `UNIQUE` / Primary Key constraint. Di production, Anda bisa menangkap pelanggaran unique constraint tersebut lalu membaca ulang record yang sudah berhasil di-commit oleh request pertama (atau mengembalikan `409 Conflict` jika masih dalam proses).

## Praktik

Project contoh modul ini berada di folder [`kode/`](kode/README.md) dengan solution `ErpTransaksi.slnx`. Agar Anda dapat menjalankan seluruh kode dan test integrasi secara langsung tanpa bergantung pada container eksternal, project `Belajar.TransaksiApi` memakai SQLite lokal, sementara seluruh pola transaksi, concurrency token, lock ordering, dan idempotency tetap identik dengan arsitektur SQL Server di production.

### Langkah 1 · Memeriksa struktur project dan konfigurasi

Lihat file project dan konfigurasi utama di `kode/src/Belajar.TransaksiApi/`. Project ini menggunakan .NET 10, mengaktifkan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, serta hanya bergantung pada `Microsoft.EntityFrameworkCore.Sqlite` versi `10.0.15`.

```xml
<!-- File: src/Belajar.TransaksiApi/Belajar.TransaksiApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.EntityFrameworkCore.Sqlite" Version="10.0.15" />
  </ItemGroup>
</Project>
```

### Langkah 2 · Memodelkan `StockItem` dan `IdempotencyRecord` di `InventoryDbContext`

Buka `InventoryDbContext.cs`. Terdapat dua entity inti: `StockItem` untuk menyimpan saldo stok per lokasi gudang dan `IdempotencyRecord` untuk menyimpan kunci idempotency, hash SHA-256 dari payload request, serta JSON respons yang pernah dihasilkan.

```csharp
// File: src/Belajar.TransaksiApi/InventoryDbContext.cs
using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace Belajar.TransaksiApi;

public sealed class StockItem
{
    public string Id { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public int Quantity { get; set; }

    [ConcurrencyCheck]
    public int Version { get; set; }
}

public sealed class IdempotencyRecord
{
    public string Key { get; set; } = string.Empty;
    public string RequestHash { get; set; } = string.Empty;
    public string ResponseJson { get; set; } = string.Empty;
}

public sealed class InventoryDbContext(DbContextOptions<InventoryDbContext> options)
    : DbContext(options)
{
    public DbSet<StockItem> StockItems => Set<StockItem>();
    public DbSet<IdempotencyRecord> IdempotencyRecords => Set<IdempotencyRecord>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<StockItem>(b =>
        {
            b.HasKey(x => x.Id);
            b.Property(x => x.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<IdempotencyRecord>(b =>
        {
            b.HasKey(x => x.Key);
        });
    }
}
```

Perhatikan bahwa `Version` ditandai dengan `[ConcurrencyCheck]` sekaligus `.IsConcurrencyToken()` di Fluent API. Ketika `SaveChangesAsync()` dijalankan, EF Core otomatis menghasilkan klausa `WHERE Id = @p0 AND Version = @p1`. Bila ada transaksi lain yang sudah menaikkan `Version` di database, jumlah baris terdampak menjadi nol dan `DbUpdateConcurrencyException` dilempar.

### Langkah 3 · Membangun `ReserveAsync` dengan idempotency dan optimistic concurrency

Buka `StockMutationService.cs`. Bagian pertama layanan ini menangani reservasi stok (`ReserveAsync`) yang memvalidasi input, menghitung hash SHA-256 dari payload, memeriksa `IdempotencyRecords`, lalu menjalankan transaksi explicit dengan pengecekan `ExpectedVersion` dan `DbUpdateConcurrencyException`.

```csharp
// File: src/Belajar.TransaksiApi/StockMutationService.cs
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Belajar.TransaksiApi;

public sealed record ReserveStockRequest(string ItemId, int Amount, int ExpectedVersion);
public sealed record TransferStockRequest(string FromItemId, string ToItemId, int Amount);
public sealed record MutationResult(bool Success, int StatusCode, string Message, int? NewQuantity = null, int? NewVersion = null);

public sealed class StockMutationService(InventoryDbContext db)
{
    public async Task<MutationResult> ReserveAsync(string idempotencyKey, ReserveStockRequest req)
    {
        if (string.IsNullOrWhiteSpace(idempotencyKey))
            return new MutationResult(false, 400, "Header Idempotency-Key wajib diisi.");
        if (req.Amount <= 0)
            return new MutationResult(false, 400, "Jumlah reservasi harus lebih dari nol.");

        var hash = ComputeHash($"{req.ItemId}:{req.Amount}:{req.ExpectedVersion}");
        var existing = await db.IdempotencyRecords.AsNoTracking().FirstOrDefaultAsync(x => x.Key == idempotencyKey);
        if (existing is not null)
        {
            if (existing.RequestHash != hash)
                return new MutationResult(false, 409, "Idempotency-Key sudah dipakai dengan payload berbeda.");
            return JsonSerializer.Deserialize<MutationResult>(existing.ResponseJson)!;
        }

        await using var tx = await db.Database.BeginTransactionAsync();
        var item = await db.StockItems.FirstOrDefaultAsync(x => x.Id == req.ItemId);
        if (item is null)
            return new MutationResult(false, 404, "Item stok tidak ditemukan.");
        if (item.Version != req.ExpectedVersion)
            return new MutationResult(false, 409, "Konflik concurrency: versi stok telah berubah.");
        if (item.Quantity < req.Amount)
            return new MutationResult(false, 422, "Stok tidak mencukupi.");

        item.Quantity -= req.Amount;
        item.Version += 1;

        var result = new MutationResult(true, 200, "Reservasi stok berhasil.", item.Quantity, item.Version);
        db.IdempotencyRecords.Add(new IdempotencyRecord
        {
            Key = idempotencyKey,
            RequestHash = hash,
            ResponseJson = JsonSerializer.Serialize(result),
        });

        try
        {
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return result;
        }
        catch (DbUpdateConcurrencyException)
        {
            await tx.RollbackAsync();
            return new MutationResult(false, 409, "Konflik concurrency saat menyimpan.");
        }
    }
```

Perhatikan dua lapisan proteksi concurrency pada `ReserveAsync`:

1. **Pemeriksaan awal (`item.Version != req.ExpectedVersion`):** Menghentikan request yang datang membawa versi lama lebih awal sebelum mencoba menulis ke database.
2. **Penangkapan `DbUpdateConcurrencyException`:** Menjaga skenario balapan (*race condition*) ketika dua request sama-sama lolos pemeriksaan awal karena membaca `Version` yang sama, lalu salah satunya meng-commit lebih dulu sebelum yang kedua memanggil `SaveChangesAsync()`.

### Langkah 4 · Membangun `TransferAsync` dengan lock ordering dan rollback

Masih di `StockMutationService.cs`, metode `TransferAsync` memindahkan stok antara dua gudang (`FromItemId` dan `ToItemId`). Sebelum memulai pembacaan dan pembaruan di dalam transaksi, kedua ID diurutkan terlebih dahulu dengan `string.CompareOrdinal` agar urutan akses selalu deterministik.

```csharp
// File: src/Belajar.TransaksiApi/StockMutationService.cs
    public async Task<MutationResult> TransferAsync(TransferStockRequest req)
    {
        if (req.Amount <= 0 || req.FromItemId == req.ToItemId)
            return new MutationResult(false, 400, "Parameter transfer stok tidak valid.");

        var orderedIds = string.CompareOrdinal(req.FromItemId, req.ToItemId) <= 0
            ? new[] { req.FromItemId, req.ToItemId }
            : new[] { req.ToItemId, req.FromItemId };

        await using var tx = await db.Database.BeginTransactionAsync();
        var first = await db.StockItems.FirstOrDefaultAsync(x => x.Id == orderedIds[0]);
        var second = await db.StockItems.FirstOrDefaultAsync(x => x.Id == orderedIds[1]);
        var source = req.FromItemId == orderedIds[0] ? first : second;
        var target = req.ToItemId == orderedIds[0] ? first : second;

        if (source is null || target is null)
            return new MutationResult(false, 404, "Gudang asal atau tujuan tidak ditemukan.");
        if (source.Quantity < req.Amount)
        {
            await tx.RollbackAsync();
            return new MutationResult(false, 422, "Stok gudang asal tidak cukup; transaksi di-rollback.");
        }

        source.Quantity -= req.Amount;
        source.Version += 1;
        target.Quantity += req.Amount;
        target.Version += 1;

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return new MutationResult(true, 200, "Transfer antargudang berhasil.", source.Quantity, source.Version);
    }

    private static string ComputeHash(string raw) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
}
```

Jika saldo `source` tidak mencukupi, `tx.RollbackAsync()` dipanggil dan status `422` dikembalikan tanpa mengubah saldo gudang mana pun. Jika memenuhi syarat, pengurangan `source`, penambahan `target`, dan kenaikan `Version` keduanya disimpan atomik dalam satu `SaveChangesAsync()` + `CommitAsync()`.

### Langkah 5 · Menghubungkan endpoint Minimal API dan Problem Details

Buka `Program.cs`. Kedua endpoint menerima request JSON, membaca header `Idempotency-Key` pada `/api/v1/stock/reserve`, lalu memetakan hasil gagal ke `Results.Problem(...)` agar format error konsisten sesuai RFC 9457.

```csharp
// File: src/Belajar.TransaksiApi/Program.cs
using Belajar.TransaksiApi;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var dbPath = builder.Configuration["ConnectionStrings:ErpTransaksi"] ?? "Data Source=erptransaksi.db";
builder.Services.AddDbContext<InventoryDbContext>(opt => opt.UseSqlite(dbPath));
builder.Services.AddScoped<StockMutationService>();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<InventoryDbContext>();
    db.Database.EnsureCreated();
}

app.MapPost("/api/v1/stock/reserve", async (HttpRequest http, ReserveStockRequest req, StockMutationService svc) =>
{
    var key = http.Headers["Idempotency-Key"].ToString();
    var res = await svc.ReserveAsync(key, req);
    return res.Success
        ? Results.Ok(res)
        : Results.Problem(title: "Mutasi gagal", detail: res.Message, statusCode: res.StatusCode);
});

app.MapPost("/api/v1/stock/transfer", async (TransferStockRequest req, StockMutationService svc) =>
{
    var res = await svc.TransferAsync(req);
    return res.Success
        ? Results.Ok(res)
        : Results.Problem(title: "Transfer gagal", detail: res.Message, statusCode: res.StatusCode);
});

app.Run();

public partial class Program;
```

### Menjalankan dan menguji

Suite pengujian integrasi berada di `kode/tests/Belajar.TransaksiApi.Tests/TransaksiConcurrencyTests.cs`. Menggunakan `WebApplicationFactory<Program>` dan database SQLite terisolasi per test case, test memverifikasi tiga skenario utama:

1. `Reserve_IdempotencyReplay_DoesNotDeductTwice_AndConflictOnDifferentPayload`: memastikan request ulang dengan `Idempotency-Key: idem-100` dan payload identik mengembalikan `NewQuantity = 85` tanpa memotong stok kedua kali, sedangkan payload berbeda (`Amount = 30`) dengan key yang sama ditolak dengan `409 Conflict`.
2. `Reserve_StaleVersion_Returns409Conflict`: memastikan request dengan `ExpectedVersion = 999` ditolak dengan `409 Conflict`.
3. `Transfer_InsufficientStock_RollsBackCleanly`: memastikan transfer `50` unit dari `SBY-01` yang hanya memiliki `20` unit mengembalikan `422 UnprocessableEntity` dan saldo `SBY-01` di database tetap utuh `20`.

Jalankan test dari folder `kode/` melalui PowerShell:

```powershell
cd 01-aspnet-core/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/kode
dotnet test .\ErpTransaksi.slnx -c Release
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3, Duration: 2 s - Belajar.TransaksiApi.Tests.dll (net10.0)
LULUS  Modul 25 ASP.NET Core (ErpTransaksi.slnx)
```

## Konvensi & best practice production

Saat membawa pola dari project contoh ini ke sistem production berbasis SQL Server, tim backend profesional menerapkan konvensi berikut:

> [!IMPORTANT]
> **Di production:** Aktifkan `EnableRetryOnFailure()` pada `UseSqlServer(...)` hanya untuk error transient; apabila Anda memakai `BeginTransactionAsync()` manual, bungkus seluruh blok transaksi tersebut di dalam `db.Database.CreateExecutionStrategy().ExecuteAsync(...)`.

- **Aktifkan `READ_COMMITTED_SNAPSHOT ON` pada database SQL Server:** Langkah ini menghilangkan antrean blocking antara reader (laporan, dashboard, lookup katalog) dan writer (mutasi stok, Goods Receipt, Work Order) tanpa mengubah kode C# satu baris pun. Pantau pemakaian `tempdb` pada server database Anda saat trafik tulis tinggi.
- **Gunakan `rowversion` di SQL Server atau `[ConcurrencyCheck]` konsisten di seluruh aggregate:** Untuk tabel master dan saldo yang sering diubah dari UI maupun API, simpan token versi pada DTO respons (`ETag` atau field `version`) dan wajibkan klien mengirimkannya kembali saat `PUT`/`PATCH`/`POST` mutasi.
- **Simpan `IdempotencyRecord` di database yang sama dengan mutasi:** Jangan pisahkan penyimpanan kunci idempotency ke Redis atau memory terpisah jika efek sampingnya berada di database relasional, karena tidak ada transaksi atomik lintas Redis dan SQL Server. Sertakan kolom `CreatedAtUtc` dan siapkan job pembersihan berkala (misalnya retensi 24–72 jam) agar tabel `IdempotencyRecords` tidak tumbuh tanpa batas.
- **Log konflik concurrency dan idempotency sebagai event terstruktur:** Catat `Idempotency-Key`, `ItemId`, `ExpectedVersion`, dan `CorrelationId` pada level `Information` atau `Warning` (bukan `Error`), karena `409 Conflict` adalah penolakan bisnis yang valid akibat persaingan akses, bukan crash aplikasi.
- **Gunakan `TimeProvider` untuk TTL idempotency dan audit waktu:** Hindari `DateTime.UtcNow` langsung di service agar pengujian kedaluwarsa `IdempotencyRecord` tetap deterministik saat unit test maupun integration test.

## Kesalahan umum (anti-pattern)

### 1. Menyimpan Idempotency-Key di memory aplikasi (`ConcurrentDictionary`)

```csharp
// Salah: cache in-memory hilang saat restart dan tidak sinkron antar-instance
private static readonly ConcurrentDictionary<string, MutationResult> _cache = new();

public Task<MutationResult> ReserveAsync(string key, ReserveStockRequest req)
{
    if (_cache.TryGetValue(key, out var cached))
        return Task.FromResult(cached);
    // ... mutasi database ...
}
```

Akibatnya: ketika container di-restart, di-scale menjadi dua replika di belakang load balancer, atau terjadi crash tepat setelah `CommitAsync()`, replika lain tidak memiliki catatan kunci tersebut sehingga mutasi tetap tereksekusi dua kali.

```csharp
// Benar: simpan IdempotencyRecord di database dalam transaksi yang sama
await using var tx = await db.Database.BeginTransactionAsync();
// ... mutasi StockItems ...
db.IdempotencyRecords.Add(new IdempotencyRecord
{
    Key = idempotencyKey,
    RequestHash = hash,
    ResponseJson = JsonSerializer.Serialize(result),
});
await db.SaveChangesAsync();
await tx.CommitAsync();
```

### 2. Memanggil `BeginTransactionAsync()` manual saat `EnableRetryOnFailure()` aktif

```csharp
// Salah: melempar InvalidOperationException ketika ExecutionStrategy retry aktif
await using var tx = await db.Database.BeginTransactionAsync();
await db.SaveChangesAsync();
await tx.CommitAsync();
```

Akibatnya: EF Core menolak pembuatan transaksi manual karena `SqlServerRetryingExecutionStrategy` tidak dapat mengulang transaksi yang dimulai di luar kendalinya. Aplikasi langsung gagal di runtime begitu retry diaktifkan.

```csharp
// Benar: bungkus transaksi explicit di dalam CreateExecutionStrategy()
var strategy = db.Database.CreateExecutionStrategy();
await strategy.ExecuteAsync(async () =>
{
    await using var tx = await db.Database.BeginTransactionAsync();
    // baca ulang state bersih dari database, lakukan mutasi, simpan
    await db.SaveChangesAsync();
    await tx.CommitAsync();
});
```

### 3. Mengunci dua baris sesuai urutan parameter request tanpa lock ordering

```csharp
// Salah: request A->B mengunci A lalu B, request B->A mengunci B lalu A
var source = await db.StockItems.FirstOrDefaultAsync(x => x.Id == req.FromItemId);
var target = await db.StockItems.FirstOrDefaultAsync(x => x.Id == req.ToItemId);
```

Akibatnya: ketika dua transfer berlawanan arah berjalan bersamaan di bawah pessimistic lock (`UPDLOCK`), masing-masing transaksi memegang satu lock dan menunggu lock milik pihak lain hingga terjadi deadlock (SQL error `1205`).

```csharp
// Benar: urutkan ID secara deterministik sebelum query ke database
var orderedIds = string.CompareOrdinal(req.FromItemId, req.ToItemId) <= 0
    ? new[] { req.FromItemId, req.ToItemId }
    : new[] { req.ToItemId, req.FromItemId };

var first = await db.StockItems.FirstOrDefaultAsync(x => x.Id == orderedIds[0]);
var second = await db.StockItems.FirstOrDefaultAsync(x => x.Id == orderedIds[1]);
```

### 4. Membiarkan `DbUpdateConcurrencyException` menjadi `500 Internal Server Error`

```csharp
// Salah: exception tidak ditangkap, klien mengira server rusak dan melakukan blind retry
await db.SaveChangesAsync();
await tx.CommitAsync();
```

Akibatnya: klien menerima status `500`, padahal kegagalan disebabkan oleh data usang yang masih bisa diperbaiki dengan memuat ulang versi terbaru.

```csharp
// Benar: tangkap DbUpdateConcurrencyException, rollback, dan kembalikan 409 Conflict
try
{
    await db.SaveChangesAsync();
    await tx.CommitAsync();
    return result;
}
catch (DbUpdateConcurrencyException)
{
    await tx.RollbackAsync();
    return new MutationResult(false, 409, "Konflik concurrency saat menyimpan.");
}
```

> [!WARNING]
> **Jebakan:** Jangan mengandalkan `WITH (UPDLOCK, ROWLOCK)` dengan anggapan SQL Server pasti selalu mengunci tepat satu baris saja. `ROWLOCK` hanyalah **hint**; jika jumlah kunci melewati ambang tertentu atau memori server tertekan, SQL Server tetap bisa melakukan *lock escalation* menjadi page lock atau table lock. Selain itu, selalu pastikan tabel `IdempotencyRecords` tidak menyimpan data pribadi sensitif secara mentah di `ResponseJson` tanpa memperhatikan kebijakan retensi dan kepatuhan UU PDP.

## Di dunia nyata

Pada **Mini ERP Manufaktur (PT Jati Rekaan Furnitama)**, pola transaksi dan concurrency di modul ini melindungi tiga proses paling rawan selisih di lantai pabrik dan gudang:

1. **Reservasi bahan baku produksi (Jepara):** Beberapa Work Order untuk proyek hotel atau toko mebel sering sama-sama membutuhkan kayu jati grade A dari `JPR-01`. Concurrency token pada `StockBalance` mencegah dua PPIC atau supervisor produksi mengklaim stok yang sama secara bersamaan, sementara `Idempotency-Key` memastikan tap ganda di tablet produksi tidak mencatat reservasi ganda.
2. **Transfer antargudang (Jepara ↔ Surabaya):** Saat gudang Surabaya (`SBY-01`) mengirim kembali komponen ke Jepara (`JPR-01`) pada waktu yang sama dengan pengiriman barang jadi ke Surabaya, pengurutan lock berdasarkan ID memastikan kedua transaksi tidak saling menjebak dalam deadlock.
3. **Integrasi handheld scanner lama:** Perangkat scanner di gudang Surabaya sering beroperasi di area dengan sinyal Wi-Fi terbatas. Dengan menyimpan `IdempotencyRecord` (berisi kunci dan hash payload) dalam satu transaksi yang sama dengan mutasi stok, scanner dapat melakukan retry otomatis secara aman begitu koneksi pulih tanpa risiko stok terpotong dua kali.

## Latihan

Empat latihan di bawah ini melatih komponen inti modul secara terpisah dan memiliki solusi referensi di folder `solusi/`. Jalankan masing-masing file solusi dengan `dotnet run` dari foldernya.

1. **[Dasar]** Implementasikan fungsi `TryApplyMutation(int currentVersion, int expectedVersion, out int nextVersion)` di [`solusi/latihan-1/`](solusi/latihan-1/README.md) untuk memvalidasi optimistic concurrency token dan menaikkan versi saat cocok.
   - *Kriteria selesai:* `dotnet run .\OptimisticTokenValidator.cs` mencetak `Latihan 1 OK` dan seluruh `Debug.Assert` lulus tanpa error.
2. **[Menengah]** Implementasikan guard idempotency berbasis pasangan `(Key, PayloadHash)` di [`solusi/latihan-2/`](solusi/latihan-2/README.md) yang membedakan request baru (`PROCESS`), replay aman (`REPLAY`), dan penyalahgunaan key dengan payload berbeda (`CONFLICT`).
   - *Kriteria selesai:* `dotnet run .\IdempotencyGuard.cs` mencetak `Latihan 2 OK` dan skenario conflict terdeteksi benar.
3. **[Menengah]** Implementasikan helper `OrderLockIds(string a, string b)` di [`solusi/latihan-3/`](solusi/latihan-3/README.md) menggunakan perbandingan leksikografis ordinal agar dua transfer berlawanan arah menghasilkan urutan kunci identik.
   - *Kriteria selesai:* `dotnet run .\LockOrdering.cs` mencetak `Latihan 3 OK` untuk pasangan `("SBY-01", "JPR-01")` maupun `("JPR-01", "SBY-01")`.
4. **[Tantangan]** Implementasikan kalkulator jeda exponential backoff `ComputeBackoffMs(int attempt, int baseMs = 50, int maxMs = 1000)` di [`solusi/latihan-4/`](solusi/latihan-4/README.md) yang membatasi jeda maksimum agar tidak memicu retry storm ke database.
   - *Kriteria selesai:* `dotnet run .\RetryBackoff.cs` mencetak `Latihan 4 OK` dengan hasil `50`, `100`, dan ter-cap di `1000` pada percobaan ke-6.

## Ringkasan

- Gunakan transaksi explicit (`BeginTransactionAsync()` + `await using`) setiap kali satu operasi bisnis melibatkan pembacaan sebelum penulisan atau beberapa langkah `SaveChangesAsync()` yang harus atomik.
- Aktifkan `READ_COMMITTED_SNAPSHOT ON` pada SQL Server agar query baca tidak terblokir oleh transaksi tulis yang sedang berjalan.
- Pilih **optimistic locking** (`[ConcurrencyCheck]` / `rowversion`) untuk kontensi rendah-sedang, dan **pessimistic locking** (`UPDLOCK`, dengan kesadaran bahwa `ROWLOCK` hanya hint) untuk hot row dengan kontensi tinggi.
- Hilangkan risiko deadlock antar-resource dengan **deterministic lock ordering**, dan bungkus transaksi manual di dalam `CreateExecutionStrategy().ExecuteAsync(...)` ketika `EnableRetryOnFailure()` aktif.
- Wajibkan `Idempotency-Key` pada endpoint mutasi penting, verifikasi hash payload untuk mendeteksi konflik (`409 Conflict` berformat Problem Details), dan simpan `IdempotencyRecord` dalam transaksi database yang sama dengan mutasi.

## Referensi resmi

- [EF Core Docs: Transactions](https://learn.microsoft.com/en-us/ef/core/saving/transactions)
- [EF Core Docs: Handling Concurrency Conflicts](https://learn.microsoft.com/en-us/ef/core/saving/concurrency)
- [EF Core Docs: Connection Resiliency (`EnableRetryOnFailure`)](https://learn.microsoft.com/en-us/ef/core/miscellaneous/connection-resiliency)
- [SQL Server Docs: Transaction Locking and Row Versioning Guide](https://learn.microsoft.com/en-us/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide)
- [SQL Server Docs: Table Hints (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql-table)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)

## Checkpoint capstone

Terapkan pola dari modul ini pada **Milestone M1** di [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md):

- [ ] Transaksi explicit atomik diterapkan pada mutasi stok, Goods Receipt, dan transfer antargudang.
- [ ] Concurrency token (`Version` atau `rowversion`) aktif pada `StockBalance` dan mengembalikan `409 Conflict` (Problem Details) saat bentrok.
- [ ] Pengurutan lock deterministik diterapkan pada operasi transfer antargudang untuk mencegah deadlock.
- [ ] Header `Idempotency-Key` beserta verifikasi hash payload dan penyimpanan `IdempotencyRecord` di database melindungi endpoint mutasi utama.

---

**Navigasi:** [← 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [26 · Authentication →](../../bagian-3-production-ready/26-authentication/README.md)
