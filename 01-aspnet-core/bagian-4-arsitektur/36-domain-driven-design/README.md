# Modul 36 — Domain-Driven Design (DDD) di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 35 · Arsitektur Aplikasi](../35-arsitektur-aplikasi/README.md)

Di sistem mini ERP **PT Jati Rekaan Furnitama** (pabrik furnitur kayu di Jepara dengan gudang distribusi di Surabaya), aturan bisnis yang paling sering menyebabkan kerugian finansial jarang rusak karena bug syntax. Kerusakan justru terjadi ketika dua proses berbeda mengubah tabel yang sama dengan asumsi yang bertentangan: bagian penjualan mereservasi stok yang sudah terpakai produksi, atau purchase order diterbitkan tanpa satu pun baris item lalu lolos ke bagian keuangan. Pada [Modul 35](../35-arsitektur-aplikasi/README.md), Anda sudah memisahkan lapisan dependensi dengan Clean Architecture agar domain tidak terikat pada database atau HTTP framework. Modul ini melangkah satu tingkat lebih dalam: mengisi lapisan domain tersebut dengan model bisnis yang kaya, menjaga konsistensi data secara ketat, dan memetakan batas antarbagian bisnis menggunakan [Domain-Driven Design (DDD)](../../../05-lampiran/glosarium.md#ddd).

Anda akan mempelajari dua sisi DDD secara berurutan. Pertama, **Strategic DDD** untuk memecah sistem ERP besar menjadi [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context) yang saling berbicara lewat [Ubiquitous Language](../../../05-lampiran/glosarium.md#ubiquitous-language) dan [Context Map](../../../05-lampiran/glosarium.md#context-map). Kedua, **Tactical DDD** di C# 14 dan .NET 10 untuk membangun [Value Object](../../../05-lampiran/glosarium.md#value-object), [Entity](../../../05-lampiran/glosarium.md#entity), [Aggregate](../../../05-lampiran/glosarium.md#aggregate), [Domain Event](../../../05-lampiran/glosarium.md#domain-event), serta membedakan kapan sebuah aturan ditegakkan di memori, di batas transaksi database, atau lewat arsitektur test otomatis.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memetakan domain bisnis kompleks menjadi beberapa [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context) dan mendokumentasikan relasi integrasinya dalam [Context Map](../../../05-lampiran/glosarium.md#context-map) tanpa memaksakan satu model data tunggal.
2. Merancang [Value Object](../../../05-lampiran/glosarium.md#value-object) immutable di C# (`Money`, `Quantity`, `Npwp`) yang memvalidasi dirinya sendiri saat konstruksi dan menentukan strategi pemetaannya di EF Core 10 (`HasConversion`, `ComplexProperty`, atau `OwnsOne`).
3. Membangun [Aggregate](../../../05-lampiran/glosarium.md#aggregate) Root (`StockBalanceAggregate`, `PurchaseOrderAggregate`) yang mengenkapsulasi state internal dan menegakkan seluruh [Invariant](../../../05-lampiran/glosarium.md#invariant) bisnis di dalam method domain tanpa mengekspos setter publik.
4. Menerbitkan dan menangani [Domain Event](../../../05-lampiran/glosarium.md#domain-event) untuk menjaga konsistensi antar-aggregate secara eksplisit tanpa bergantung pada library berlisensi komersial.
5. Menulis unit test domain dan integration test Minimal API dengan `WebApplicationFactory<Program>` yang memverifikasi pelanggaran invariant berubah menjadi respons HTTP `422 Unprocessable Entity` secara konsisten.

## Konsep

### Masalah yang diselesaikan

Bayangkan aplikasi mini ERP **PT Jati Rekaan Furnitama** baru saja melewati fase awal. Di database, ada tabel `Items`, `PurchaseOrders`, `StockBalances`, `WorkOrders`, dan `SalesOrders`. Awalnya, setiap endpoint Minimal API langsung menyuntikkan `DbContext`, memvalidasi input memakai [FluentValidation](../../../05-lampiran/glosarium.md#fluentvalidation) atau kondisi `if` sederhana di handler, lalu mengubah properti entity secara langsung seperti `stock.Reserved += req.Quantity`.

Pendekatan prosedural seperti itu disebut [Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model): class entity hanya menjadi kantong data berisi `get; set;` tanpa perilaku, sementara seluruh logika bisnis tercecer di puluhan endpoint, service, dan background job. Ketika sistem bertumbuh, muncul empat masalah nyata:

1. **Aturan bisnis mudah dilewati dari jalur lain.** Jika validasi "stok tersedia harus cukup sebelum reservasi" hanya hidup di endpoint HTTP `POST /api/v1/sales-orders/{id}/confirm`, maka background job MRP atau consumer message broker yang memanggil tabel `StockBalances` langsung bisa membuat nilai `Reserved` lebih besar daripada `OnHand`.
2. **Satu model `Item` dipaksa melayani semua divisi.** Bagian Purchasing butuh harga beli terakhir, minimal order quantity (MOQ), dan NPWP supplier. Bagian Inventory butuh satuan rak, stok fisik, dan stok tereservasi. Bagian Production butuh komponen Bill of Materials (BOM) dan rasio susut kayu. Menyatukan seluruh kolom itu ke satu class `Item` menghasilkan puluhan kolom nullable dan bug yang saling menimpa antar-tim.
3. **Mutasi parsial merusak integritas dokumen.** Seorang developer bisa mengubah `po.Status = "APPROVED"` padahal `po.Lines` masih kosong, atau mengubah nominal `Money` dari mata uang berbeda tanpa konversi.
4. **Ketergantungan antardivisi menjadi benang kusut.** Saat gudang menerima barang (Goods Receipt), kode `Purchasing` langsung mengutak-atik tabel `StockBalances` dan tabel `JournalEntries` dalam satu transaksi raksasa. Setiap kali tim Inventory mengubah struktur tabelnya, kode Purchasing ikut patah.

DDD menyelesaikan masalah ini bukan dengan menambah banyak folder atau pola abstrak tanpa alasan, melainkan dengan menempatkan **batas tanggung jawab bisnis** di pusat desain perangkat lunak.

### Strategic DDD: Ubiquitous Language, Bounded Context, dan Context Map

Sebelum menulis satu baris class pun, Strategic DDD memaksa tim engineering dan pemangku kepentingan bisnis memakai bahasa yang sama. **Ubiquitous Language** adalah kosakata bersama yang dipakai secara konsisten di ruang rapat bisnis, dokumen spesifikasi, nama class, nama method, hingga skema API. Di **PT Jati Rekaan Furnitama**, jika kepala gudang menyebut tindakan mengunci bahan baku untuk pesanan proyek sebagai "reserve stok" dan melepasnya kembali sebagai "release stok", maka nama method di kode harus `Reserve(...)` dan `Release(...)`, bukan `UpdateStockFlag(...)` atau `ModifyQty(...)`.

Namun kosakata yang sama bisa bermakna berbeda di divisi yang berbeda. Kata **"Item"** adalah contoh paling jelas:

- Di konteks **Purchasing**, `SupplierItem` berarti barang yang dibeli dari pemasok dengan harga kontrak, lead time pengiriman, dan satuan beli (misalnya meter kubik kayu jati).
- Di konteks **Inventory**, `StockItem` berarti unit fisik di gudang tertentu dengan saldo `OnHand`, `Reserved`, dan lokasi rak.
- Di konteks **Production**, `BomComponent` berarti bahan penyusun kursi makan `KM-01` beserta faktor susut pemotongan kayu.

Memisahkan makna tersebut melahirkan **[Bounded Context](../../../05-lampiran/glosarium.md#bounded-context)**: batas eksplisit tempat sebuah model domain dan bahasa bisnisnya berlaku secara utuh dan konsisten. Di dalam satu bounded context, setiap istilah punya satu arti tunggal yang tidak ambigu. Di luar batas itu, konteks lain tidak boleh menyentuh tabel internal atau mengubah state secara langsung.

Hubungan antar-konteks dipetakan dalam **[Context Map](../../../05-lampiran/glosarium.md#context-map)** berikut:

```mermaid
flowchart LR
    PUR["Context: Purchasing (PurchaseOrder)"] -->|"GoodsReceivedEvent"| INV["Context: Inventory (StockBalance)"]
    SAL["Context: Sales (SalesOrder)"] -->|"ReserveStockCommand"| INV
    INV -->|"StockBelowReorderEvent"| PROD["Context: Production (WorkOrder)"]
```

Perhatikan bagaimana arah panah di Context Map menentukan pola integrasi antar-konteks:

- **Customer-Supplier / Event-Driven (`Purchasing` ke `Inventory`):** Ketika barang diterima di gudang penerima, konteks `Purchasing` tidak langsung menjalankan `UPDATE StockBalances`. Ia menerbitkan `GoodsReceivedEvent` yang dikonsumsi konteks `Inventory` untuk menambah saldo stok.
- **Command / Published Language (`Sales` ke `Inventory`):** Saat `SalesOrder` dikonfirmasi, konteks `Sales` mengirim kontrak permintaan reservasi yang jelas ke `Inventory`. Konteks `Inventory` tetap menjadi pemilik tunggal aturan apakah stok mencukupi atau tidak.
- **Anti-Corruption Layer (ACL):** Ketika sistem baru berintegrasi dengan aplikasi gudang lama berbasis WCF di Surabaya atau simulator PJAP pajak eksternal, konteks kita tidak boleh ikut memakai struktur data aneh milik sistem eksternal tersebut. Kita memasang lapisan penerjemah (ACL) di perbatasan agar model domain internal tetap bersih.

Trade-off dari Strategic DDD adalah **duplikasi model yang disengaja**. Anda akan melihat konsep barang muncul sebagai `PurchaseOrderLine` di Purchasing dan `StockBalanceAggregate` di Inventory. Biaya memelihara pemetaan antar-konteks ini memang lebih tinggi daripada memakai satu tabel bersama pada aplikasi CRUD kecil, tetapi untuk sistem ERP multi-divisi, biaya tersebut jauh lebih murah dibandingkan kekacauan regresi akibat satu perubahan skema merusak empat modul sekaligus.

### Value Object: Immutability, Validasi Konstruksi, dan Pemetaan EF Core 10

**[Value Object](../../../05-lampiran/glosarium.md#value-object)** adalah objek domain yang merepresentasikan nilai atau ukuran deskriptif tanpa identitas unik. Dua instance `Money(50_000m, "IDR")` adalah objek yang identik secara bisnis; Anda tidak peduli apakah itu "lembar uang A" atau "lembar uang B". Karena tidak punya identitas, Value Object wajib bersifat **immutable** (tidak bisa diubah setelah dibuat) dan memvalidasi dirinya sendiri di dalam constructor.

Mengapa validasi ditaruh di constructor Value Object, bukan di controller atau service? Karena dengan begitu, **tidak mungkin ada instance Value Object yang tidak valid di seluruh aplikasi**. Begitu sebuah method menerima parameter bertipe `Npwp` atau `Quantity`, method tersebut langsung mendapat jaminan dari type system bahwa NPWP tersebut tepat 16 digit dan kuantitasnya bernilai positif.

Di C# 14 dan .NET 10, kita punya dua pilihan utama untuk menulis Value Object:

1. **`readonly record struct`:** Cocok untuk Value Object kecil berukuran tetap yang sering dibuat di memori (seperti `Money` dan `Quantity`), karena menghindari alokasi heap berulang sekaligus memberi value-based equality bawaan dari `record`.
2. **`sealed record` (reference type):** Cocok untuk Value Object berbasis `string` atau koleksi tervalidasi (seperti `Npwp`), karena `readonly record struct` yang memiliki default constructor tanpa parameter masih memungkinkan kode lain memanggil `default(Npwp)` dan menghasilkan `Digits == null`. Dengan `sealed record` tanpa parameterless constructor, `default` bernilai `null` yang langsung ditangkap oleh compiler lewat fitur nullable reference types (`<Nullable>enable</Nullable>`).

Lihat implementasi ketiga Value Object tersebut pada proyek contoh di modul ini:

```csharp
// File: kode/src/Belajar.DddApi/ErpDddModel.cs
public sealed class DomainInvariantException(string message) : Exception(message);

public readonly record struct Money
{
    public decimal Amount { get; }
    public string Currency { get; }

    public Money(decimal amount, string currency = "IDR")
    {
        if (amount < 0m)
        {
            throw new DomainInvariantException("Nominal uang tidak boleh negatif.");
        }
        if (string.IsNullOrWhiteSpace(currency))
        {
            throw new DomainInvariantException("Mata uang wajib diisi.");
        }
        Amount = decimal.Round(amount, 2, MidpointRounding.AwayFromZero);
        Currency = currency.ToUpperInvariant();
    }

    public Money Add(Money other)
    {
        if (Currency != other.Currency)
        {
            throw new DomainInvariantException($"Mata uang tidak cocok: {Currency} vs {other.Currency}.");
        }
        return new Money(Amount + other.Amount, Currency);
    }
}

public readonly record struct Quantity
{
    public decimal Value { get; }

    public Quantity(decimal value)
    {
        if (value <= 0m)
        {
            throw new DomainInvariantException("Kuantitas harus lebih dari nol.");
        }
        Value = value;
    }
}

public sealed record Npwp
{
    public string Digits { get; }

    public Npwp(string raw)
    {
        string normalized = new string((raw ?? string.Empty).Where(char.IsDigit).ToArray());
        if (normalized.Length != 16)
        {
            throw new DomainInvariantException("NPWP harus tepat 16 digit (PMK-112/PMK.03/2022).");
        }
        Digits = normalized;
    }
}
```

Perhatikan tiga detail penting pada kode di atas:

- **Uang memakai `decimal` dengan pembulatan eksplisit:** `Money` menggunakan `decimal.Round(amount, 2, MidpointRounding.AwayFromZero)` alih-alih `double` atau `float`, sehingga tidak pernah terkena galat representasi biner floating-point. Operasi `Add` mengembalikan instance `Money` baru dan menolak penjumlahan lintas mata uang.
- **Normalisasi di konstruktor `Npwp`:** Input pengguna seperti `"01.234.567.8-901.0001"` dibersihkan dari tanda baca lalu diperiksa panjangnya harus tepat 16 digit sesuai aturan PMK-112/PMK.03/2022.
- **Edge case `Quantity`:** Pada contoh ini `Quantity` menolak nilai `<= 0m` karena dipakai untuk pemesanan dan reservasi. Jika di modul lain Anda butuh kuantitas yang boleh nol (misalnya hasil hitung stock opname yang kosong), buatlah type terpisah seperti `StockCountQuantity` daripada melonggarkan aturan `Quantity`.

Saat Value Object dipersistensikan ke database relasional menggunakan EF Core 10, Anda memilih strategi pemetaan berdasarkan jumlah kolomnya:

| Karakteristik Value Object | Strategi EF Core 10 | Contoh |
|---|---|---|
| Nilai tunggal (1 kolom) | `HasConversion(v => v.Digits, v => new Npwp(v))` (`ValueConverter`) | `Npwp`, `Quantity`, `SkuCode` |
| Komposit (lebih dari 1 kolom, menempel di tabel induk) | `ComplexProperty(...)` (didukung penuh untuk nullable & projection di EF Core 10) | `Money` (`Amount`, `Currency`), `ShippingAddress` |
| Koleksi Value Object anak di tabel terpisah | `OwnsMany(...)` | Daftar kontak supplier atau riwayat alamat |

`ComplexProperty` lebih disukai daripada `OwnsOne` untuk Value Object komposit tunggal karena EF Core tidak menciptakan entitas tersembunyi di `ChangeTracker`, mengizinkan satu instance `record` dipakai ulang di dua properti, dan mendukung perbandingan nilai langsung di query LINQ (`o.TotalPrice == targetMoney`).

### Entity, Aggregate Root, dan Penegakan Invariant

Berbeda dengan Value Object, **[Entity](../../../05-lampiran/glosarium.md#entity)** didefinisikan oleh **identitas uniknya** yang bertahan sepanjang siklus hidup, meskipun atributnya berubah. Dua `PurchaseOrder` dengan nomor dokumen berbeda tetaplah dua entitas berbeda walau supplier, tanggal, dan daftar itemnya sama persis.

Di dalam aplikasi ERP, entitas jarang berdiri sendirian. Sebuah `PurchaseOrder` memiliki daftar `PurchaseOrderLine`. Jika kode luar diizinkan mengambil objek `PurchaseOrderLine` secara langsung dari database lalu mengubah kuantitasnya tanpa sepengetahuan header `PurchaseOrder`, maka total nilai PO atau status `APPROVED` bisa menjadi tidak sinkron.

Untuk mencegah celah tersebut, DDD memperkenalkan **[Aggregate](../../../05-lampiran/glosarium.md#aggregate)**: gugusan Entity dan Value Object yang diperlakukan sebagai satu kesatuan konsistensi data. Setiap Aggregate memiliki tepat satu **Aggregate Root** (entitas pintu masuk utama). Aturan emasnya ada tiga:

1. **Akses dari luar hanya boleh lewat Aggregate Root.** Repository hanya boleh memuat dan menyimpan Aggregate Root (`PurchaseOrderAggregate`, `StockBalanceAggregate`), bukan entity anak (`PurchaseOrderLine`) secara langsung.
2. **Referensi antar-Aggregate memakai ID atau Value Object, bukan object graph.** `PurchaseOrderAggregate` menyimpan `Npwp` atau `SupplierId`, bukan referensi langsung ke class `SupplierAggregate`. Ini menjaga batas transaksi tetap kecil dan mencegah satu query menarik seluruh isi database.
3. **Semua [Invariant](../../../05-lampiran/glosarium.md#invariant) dijaga di dalam method domain.** Invariant adalah aturan bisnis yang harus selalu benar setiap saat, tidak peduli siapa yang memanggilnya.

Lihat bagaimana `StockBalanceAggregate` dan `PurchaseOrderAggregate` di `ErpDddModel.cs` menegakkan aturan tersebut:

```csharp
// File: kode/src/Belajar.DddApi/ErpDddModel.cs
public sealed record StockReservedEvent(string Sku, decimal ReservedQty, decimal RemainingAvailable);

public sealed class StockBalanceAggregate(string sku, decimal initialOnHand)
{
    public string Sku { get; } = sku;
    public decimal OnHand { get; private set; } = initialOnHand;
    public decimal Reserved { get; private set; }

    public decimal Available => OnHand - Reserved;

    public StockReservedEvent Reserve(Quantity qty)
    {
        if (Available < qty.Value)
        {
            throw new DomainInvariantException($"Stok tersedia {Sku} ({Available}) tidak cukup untuk reservasi {qty.Value}.");
        }
        Reserved += qty.Value;
        return new StockReservedEvent(Sku, qty.Value, Available);
    }

    public void Release(Quantity qty)
    {
        if (Reserved < qty.Value)
        {
            throw new DomainInvariantException("Jumlah release melebihi stok yang di-reserve.");
        }
        Reserved -= qty.Value;
    }
}

public sealed record PurchaseOrderLine(string Sku, Quantity Qty, Money UnitPrice);

public sealed class PurchaseOrderAggregate(string poNumber, Npwp supplierNpwp)
{
    private readonly List<PurchaseOrderLine> _lines = [];
    public string PoNumber { get; } = poNumber;
    public Npwp SupplierNpwp { get; } = supplierNpwp;
    public string Status { get; private set; } = "DRAFT";
    public IReadOnlyCollection<PurchaseOrderLine> Lines => _lines.AsReadOnly();

    public void AddLine(string sku, Quantity qty, Money unitPrice)
    {
        if (Status != "DRAFT")
        {
            throw new DomainInvariantException("Hanya PO berstatus DRAFT yang boleh ditambah baris.");
        }
        _lines.Add(new PurchaseOrderLine(sku, qty, unitPrice));
    }

    public void Approve()
    {
        if (_lines.Count == 0)
        {
            throw new DomainInvariantException("Purchase Order tidak bisa di-approve tanpa minimal 1 baris item.");
        }
        if (Status != "DRAFT")
        {
            throw new DomainInvariantException("Purchase Order sudah diproses sebelumnya.");
        }
        Status = "APPROVED";
    }
}
```

Perhatikan teknik enkapsulasi yang dipakai di sini:

- `OnHand`, `Reserved`, dan `Status` memakai `private set`. Tidak ada kode di luar class yang dapat menulis `stock.Reserved = -5` atau `po.Status = "APPROVED"`.
- `Lines` diekspos sebagai `IReadOnlyCollection<PurchaseOrderLine>` yang membungkus `_lines.AsReadOnly()`. Pemanggil tidak bisa melakukan cast kembali ke `List<PurchaseOrderLine>` untuk memanggil `.Add()` atau `.Clear()`, sehingga penambahan baris wajib melewati `AddLine(...)` yang memeriksa status `"DRAFT"`.
- `Available` adalah properti terhitung (`OnHand - Reserved`), bukan kolom terpisah yang rawan tidak sinkron.

**Trade-off ukuran Aggregate:** Semakin besar sebuah Aggregate (misalnya Anda menaruh seluruh `Warehouse` beserta ribuan `StockBalance` di dalamnya), semakin tinggi risiko lock contention di database karena dua transaksi pada SKU berbeda saling mengunci baris gudang yang sama. Sebaliknya, memilih `StockBalanceAggregate` per SKU dan gudang membuat transaksi reservasi `RM-STL-01` tidak memblokir reservasi `RM-JATI-PAPAN`. Di production dengan database relasional, Anda juga menambahkan token concurrency seperti `RowVersion` (`byte[]` dengan `.IsRowVersion()`) agar dua request yang membaca saldo `Available = 100` bersamaan tidak sama-sama meloloskan reservasi `80`.

### Domain Event, Domain Service, dan Batas Konsistensi Transaksional

Ketika `StockBalanceAggregate.Reserve(...)` berhasil dijalankan, ia mengembalikan `StockReservedEvent(Sku, qty.Value, Available)`. **[Domain Event](../../../05-lampiran/glosarium.md#domain-event)** adalah catatan fakta yang sudah terjadi di masa lampau di dalam domain (karena itu penamaannya selalu bentuk lampau: `StockReservedEvent`, `PurchaseOrderApprovedEvent`, `GoodsReceivedEvent`).

Mengapa kita butuh Domain Event alih-alih langsung memanggil service lain di dalam method Aggregate?

1. **Aggregate harus bebas dari infrastruktur.** `StockBalanceAggregate` tidak boleh menerima `DbContext`, `HttpClient`, atau message broker client di dalam method `Reserve(...)`. Jika ia bergantung pada layanan eksternal, logika domain tidak lagi bisa di-unit-test secara murni dan transaksi database akan tertahan selama menunggu panggilan jaringan.
2. **Satu transaksi, satu Aggregate.** Dalam DDD klasik, satu transaksi database sebaiknya hanya memodifikasi **satu** Aggregate Root. Perubahan pada Aggregate lain (misalnya mengirim notifikasi reorder ke Production saat stok menipis, atau membuat jurnal akuntansi saat PO diterima) dipicu lewat Domain Event dengan pola **[Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency)**.

Di aplikasi production, Aggregate biasanya menyimpan daftar event di field privat (misalnya `_domainEvents`), lalu layer Application mem-publish event tersebut setelah `SaveChangesAsync()` berhasil—atau lebih aman lagi, menyimpannya ke tabel **Outbox** di transaksi database yang sama sebelum dikirim ke RabbitMQ/Kafka agar tidak hilang jika proses crash tepat setelah commit.

Bagaimana jika ada logika bisnis yang memang tidak alami ditaruh di satu Aggregate saja—misalnya menghitung harga kontrak berdasarkan diskon volume lintas beberapa kategori supplier, atau memverifikasi tiga arah (three-way match) antara PO, Goods Receipt, dan Invoice Supplier? Untuk kasus seperti itu, gunakan **[Domain Service](../../../05-lampiran/glosarium.md#domain-service)**: class stateless di layer Domain yang mengoordinasikan beberapa Aggregate atau Value Object tanpa memiliki state sendiri. Namun berhati-hatilah: jika hampir semua logika Anda pindah ke Domain Service dan Aggregate kembali kosong, Anda sedang jatuh kembali ke Anemic Domain Model.

Saat mengimplementasikan pengiriman Domain Event atau Command di ASP.NET Core, banyak tutorial lama langsung menyarankan library `MediatR` dan `AutoMapper`. Pada ekosistem .NET saat ini, **MediatR dan AutoMapper sudah beralih ke skema lisensi komersial** untuk penggunaan bisnis di atas ambang tertentu. Di track ini, kita **tidak menggunakan `MediatR` maupun `AutoMapper` pada jalur utama**: untuk mengirim Domain Event secara in-process, cukup definisikan interface dispatcher eksplisit seperti `IDomainEventDispatcher` beserta handler bertipe `IDomainEventHandler<TEvent>` yang didaftarkan di built-in DI container ASP.NET Core (`IServiceCollection`). Kode lebih transparan, mudah di-debug dengan *Go to Implementation*, tanpa refleksi tersembunyi, dan bebas risiko perubahan lisensi.

### Batas Kompilasi vs Architecture Test untuk Aturan Dependency

Pada [Modul 35](../35-arsitektur-aplikasi/README.md), Anda menyusun proyek mengikuti Clean Architecture: `Domain` tidak boleh bergantung pada `Application`, `Infrastructure`, atau `Api`. Prinsip yang sama berlaku ketat pada DDD taktis—class seperti `StockBalanceAggregate` dan `PurchaseOrderAggregate` harus tetap murni dari dependensi EF Core maupun `Microsoft.AspNetCore.Http`.

Satu hal krusial yang sering disalahpahami developer .NET: **compiler .NET (`dotnet build`) tidak secara otomatis menolak `<ProjectReference>` yang melanggar aturan Clean/Hexagonal Architecture**. Jika seorang anggota tim secara tidak sengaja menambahkan `<ProjectReference Include="..\Belajar.Infrastructure\Belajar.Infrastructure.csproj" />` ke dalam `.csproj` milik `Domain`, atau mengimpor `Microsoft.EntityFrameworkCore` di file Aggregate, `dotnet build` akan tetap sukses selama tidak terjadi ketergantungan melingkar (circular dependency).

Karena itu, batas arsitektur DDD wajib dijaga secara otomatis melalui **architecture test** di pipeline CI menggunakan library seperti **NetArchTest.Rules** atau **ArchUnitNET** (atau Roslyn analyzer khusus). Test tersebut memindai assembly hasil kompilasi dan langsung gagal jika ada tipe di namespace `*.Domain` yang mereferensikan `Microsoft.EntityFrameworkCore`, `System.Net.Http`, atau namespace `*.Infrastructure`.

## Praktik

Pada bagian praktik ini, kita akan menelusuri implementasi lengkap di folder `kode/` yang memodelkan Value Object, Aggregate Root, in-memory store simulasi, endpoint Minimal API, serta integration test HTTP.

> [!NOTE]
> Proyek di `kode/` dirancang sebagai **simulasi offline in-memory** (`DddErpStore` berbasis `ConcurrentDictionary`) agar Anda dapat menguji seluruh aturan Value Object, Aggregate invariant, dan pemetaan HTTP `422` secara instan tanpa menyiapkan SQL Server, PostgreSQL, atau message broker. Di sistem production (seperti pada Capstone M3), `DddErpStore` digantikan oleh [Repository](../../../05-lampiran/glosarium.md#repository) berbasis EF Core, concurrency token `RowVersion`, dan Outbox Pattern untuk Domain Event.

### Langkah 1 · Memeriksa struktur solution dan konfigurasi project

Solution `kode/ErpDdd.slnx` memakai format `.slnx` modern di .NET 10 dan menghubungkan dua project: `Belajar.DddApi` dan `Belajar.DddApi.Tests`.

```xml
<!-- File: kode/ErpDdd.slnx -->
<Solution>
  <Project Path="src/Belajar.DddApi/Belajar.DddApi.csproj" />
  <Project Path="tests/Belajar.DddApi.Tests/Belajar.DddApi.Tests.csproj" />
</Solution>
```

Kedua file `.csproj` mengaktifkan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` sesuai standar track ASP.NET Core agar potensi `NullReferenceException` pada Value Object atau Aggregate tertangkap saat kompilasi.

```xml
<!-- File: kode/src/Belajar.DddApi/Belajar.DddApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Sementara project test menggunakan xUnit dan `Microsoft.AspNetCore.Mvc.Testing` dengan versi package yang di-pin secara eksplisit:

```xml
<!-- File: kode/tests/Belajar.DddApi.Tests/Belajar.DddApi.Tests.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <IsPackable>false</IsPackable>
    <IsTestProject>true</IsTestProject>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\..\src\Belajar.DddApi\Belajar.DddApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

### Langkah 2 · Memodelkan Value Object dan Exception Domain

Buka `kode/src/Belajar.DddApi/ErpDddModel.cs`. Di bagian atas file, kita mendefinisikan `DomainInvariantException` sebagai tipe exception khusus untuk membedakan pelanggaran aturan bisnis dari kegagalan teknis (seperti koneksi putus atau `NullReferenceException`). Kemudian kita mendefinisikan `Money`, `Quantity`, dan `Npwp`.

```csharp
// File: kode/src/Belajar.DddApi/ErpDddModel.cs
using System.Collections.Concurrent;

namespace Belajar.DddApi;

public sealed class DomainInvariantException(string message) : Exception(message);

public readonly record struct Money
{
    public decimal Amount { get; }
    public string Currency { get; }

    public Money(decimal amount, string currency = "IDR")
    {
        if (amount < 0m)
        {
            throw new DomainInvariantException("Nominal uang tidak boleh negatif.");
        }
        if (string.IsNullOrWhiteSpace(currency))
        {
            throw new DomainInvariantException("Mata uang wajib diisi.");
        }
        Amount = decimal.Round(amount, 2, MidpointRounding.AwayFromZero);
        Currency = currency.ToUpperInvariant();
    }

    public Money Add(Money other)
    {
        if (Currency != other.Currency)
        {
            throw new DomainInvariantException($"Mata uang tidak cocok: {Currency} vs {other.Currency}.");
        }
        return new Money(Amount + other.Amount, Currency);
    }
}
```

Dengan menaruh `DomainInvariantException` di lapisan model, endpoint API nanti cukup menangkap tipe exception ini dan menerjemahkannya ke status HTTP `422 Unprocessable Entity` (Problem Details), sedangkan bug tak terduga tetap jatuh ke handler `500 Internal Server Error`.

### Langkah 3 · Membangun Aggregate Root dan Store Simulasi

Masih di `kode/src/Belajar.DddApi/ErpDddModel.cs`, setelah definisi `StockBalanceAggregate` dan `PurchaseOrderAggregate` yang menjaga invariant reservasi dan persetujuan PO, bagian bawah file menyediakan `DddErpStore` sebagai pengganti repository database untuk kebutuhan lab lokal:

```csharp
// File: kode/src/Belajar.DddApi/ErpDddModel.cs
public sealed class DddErpStore
{
    public ConcurrentDictionary<string, StockBalanceAggregate> Stocks { get; } = new();

    public DddErpStore()
    {
        Stocks["RM-STL-01"] = new StockBalanceAggregate("RM-STL-01", 100m);
    }
}
```

`DddErpStore` menginisialisasi satu SKU awal (`RM-STL-01`) dengan saldo `OnHand = 100m` dan `Reserved = 0m`. Di lingkungan production, data awal seperti ini berasal dari database dan setiap perubahan di-commit melalui [Unit of Work](../../../05-lampiran/glosarium.md#unit-of-work) (`DbContext.SaveChangesAsync`).

### Langkah 4 · Mengekspos Endpoint Minimal API

Selanjutnya, `kode/src/Belajar.DddApi/Program.cs` bertindak sebagai Application/API layer yang tipis. Perhatikan bahwa `Program.cs` **tidak** menulis ulang logika `if (qty <= 0)` atau `if (available < qty)`. Ia hanya meneruskan input primitif dari DTO request ke Value Object dan method Aggregate, lalu menangkap `DomainInvariantException`.

```csharp
// File: kode/src/Belajar.DddApi/Program.cs
using Belajar.DddApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<DddErpStore>();

var app = builder.Build();

app.MapPost("/api/v1/ddd/stock/{sku}/reserve", (string sku, ReserveStockRequest req, DddErpStore store) =>
{
    if (!store.Stocks.TryGetValue(sku, out var aggregate))
    {
        return Results.Problem(title: "SKU Tidak Ditemukan", detail: $"SKU {sku} tidak ada.", statusCode: StatusCodes.Status404NotFound);
    }

    try
    {
        var ev = aggregate.Reserve(new Quantity(req.Quantity));
        return Results.Ok(ev);
    }
    catch (DomainInvariantException ex)
    {
        return Results.Problem(title: "Pelanggaran Invariant Domain", detail: ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
    }
});

app.MapPost("/api/v1/ddd/po/approve", (ApprovePoRequest req) =>
{
    try
    {
        var po = new PurchaseOrderAggregate(req.PoNumber, new Npwp(req.SupplierNpwp));
        foreach (var line in req.Lines)
        {
            po.AddLine(line.Sku, new Quantity(line.Quantity), new Money(line.UnitPrice));
        }
        po.Approve();
        return Results.Ok(new { po.PoNumber, po.Status, LineCount = po.Lines.Count });
    }
    catch (DomainInvariantException ex)
    {
        return Results.Problem(title: "Pelanggaran Invariant PO", detail: ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
    }
});

app.Run();

public sealed record ReserveStockRequest(decimal Quantity);
public sealed record PoLineDto(string Sku, decimal Quantity, decimal UnitPrice);
public sealed record ApprovePoRequest(string PoNumber, string SupplierNpwp, List<PoLineDto> Lines);

public partial class Program;
```

Baris `public partial class Program;` di akhir file diperlukan agar `WebApplicationFactory<Program>` pada project test dapat melakukan bootstrap host aplikasi secara in-memory.

### Langkah 5 · Menulis Unit Test Domain dan Integration Test HTTP

File `kode/tests/Belajar.DddApi.Tests/DddIntegrationTests.cs` menguji dua lapis sekaligus:

1. **Test domain murni** (`ValueObjectDanAggregateMenolakPelanggaranInvariant`): memverifikasi normalisasi NPWP 16 digit, penolakan NPWP pendek dan nominal uang negatif, serta penolakan `Approve()` pada PO kosong—tanpa menyalakan server HTTP sama sekali.
2. **Test integrasi HTTP** (`EndpointReserveDanApprovePoMenegakkanInvariant`): mengirim request ke `/api/v1/ddd/stock/RM-STL-01/reserve` (reservasi `40` sukses `200 OK`, lalu reservasi `80` ditolak `422 Unprocessable Entity` karena sisa stok tersedia tinggal `60`) serta mengirim PO tanpa baris ke `/api/v1/ddd/po/approve` yang ditolak dengan `422 Unprocessable Entity`.

```csharp
// File: kode/tests/Belajar.DddApi.Tests/DddIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.DddApi.Tests;

public sealed class DddIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void ValueObjectDanAggregateMenolakPelanggaranInvariant()
    {
        var npwp = new Npwp("01.234.567.8-901.0001");
        Assert.Equal("0123456789010001", npwp.Digits);

        Assert.Throws<DomainInvariantException>(() => new Npwp("12345"));
        Assert.Throws<DomainInvariantException>(() => new Money(-100m));

        var po = new PurchaseOrderAggregate("PO-001", npwp);
        Assert.Throws<DomainInvariantException>(() => po.Approve());
    }

    [Fact]
    public async Task EndpointReserveDanApprovePoMenegakkanInvariant()
    {
        using var client = factory.CreateClient();

        var okReserve = await client.PostAsJsonAsync("/api/v1/ddd/stock/RM-STL-01/reserve", new { quantity = 40m });
        Assert.Equal(HttpStatusCode.OK, okReserve.StatusCode);

        var failReserve = await client.PostAsJsonAsync("/api/v1/ddd/stock/RM-STL-01/reserve", new { quantity = 80m });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, failReserve.StatusCode);

        var emptyPo = await client.PostAsJsonAsync("/api/v1/ddd/po/approve", new
        {
            poNumber = "PO-2026-01",
            supplierNpwp = "0123456789012345",
            lines = Array.Empty<object>()
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, emptyPo.StatusCode);
    }
}
```

### Menjalankan dan menguji

Jalankan seluruh pengujian di PowerShell dari folder modul (`01-aspnet-core/bagian-4-arsitektur/36-domain-driven-design/`):

```powershell
dotnet test .\kode\ErpDdd.slnx -c Release
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.DddApi -> ...\Belajar.DddApi.dll
  Belajar.DddApi.Tests -> ...\Belajar.DddApi.Tests.dll
Test run for ...\Belajar.DddApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 857 ms - Belajar.DddApi.Tests.dll (net10.0)
LULUS ErpDdd.slnx
```

## Konvensi & best practice production

Saat membawa pola DDD dari lab simulasi ke kode production ASP.NET Core, tim engineering profesional menerapkan konvensi berikut:

- **Enkapsulasi penuh di Aggregate Root:** Seluruh properti state memakai `private set`, sedangkan koleksi anak diekspos sebagai `IReadOnlyCollection<T>` yang didukung field privat (`private readonly List<PurchaseOrderLine> _lines = [];`). Untuk EF Core, konfigurasikan backing field tersebut lewat `builder.Metadata.FindNavigation(nameof(PurchaseOrderAggregate.Lines))?.SetPropertyAccessMode(PropertyAccessMode.Field)` agar EF Core mengisi `_lines` langsung tanpa membutuhkan setter publik.
- **Konkurensi optimistik untuk menjaga invariant di database:** Method `StockBalanceAggregate.Reserve(...)` aman secara logika di memori satu thread, tetapi di production dua request HTTP paralel bisa membaca baris `StockBalance` yang sama sebelum salah satunya melakukan `SaveChangesAsync()`. Tambahkan kolom `RowVersion` (`byte[]` dengan `.IsRowVersion()`) pada Aggregate Root yang sering diperebutkan, lalu tangkap `DbUpdateConcurrencyException` untuk me-retry atau mengembalikan `409 Conflict`.
- **Dispatcher Domain Event eksplisit tanpa library berlisensi komersial:** Hindari penggunaan `MediatR` dan `AutoMapper` pada jalur utama karena perubahan lisensinya menjadi komersial bagi perusahaan di atas ambang tertentu. Buat interface dispatcher tipis (`IDomainEventDispatcher`) yang di-inject ke layer Application atau interceptor `DbContext`, dan gunakan constructor/factory method eksplisit untuk pemetaan DTO.
- **Pisahkan validasi sintaksis dari invariant domain:** Gunakan endpoint filter atau DTO validation hanya untuk bentuk input (misalnya field JSON wajib diisi atau panjang string maksimal), sedangkan seluruh aturan bisnis (saldo cukup, status `DRAFT`, minimal 1 baris PO, NPWP 16 digit) wajib berada di Value Object dan Aggregate Root.
- **Jaga batas arsitektur dengan Architecture Test:** Karena `dotnet build` tidak menolak `<ProjectReference>` yang melanggar aturan arah dependensi antar-layer atau antar-Bounded Context, pasang test otomatis (seperti NetArchTest atau ArchUnitNET) di suite CI untuk memverifikasi bahwa assembly `Domain` tidak pernah mengimpor `Infrastructure`, `EntityFrameworkCore`, atau namespace Bounded Context lain.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengekspos `public set` pada `StockBalanceAggregate.OnHand` atau `PurchaseOrderAggregate.Lines` sebagai `List<T>` yang bisa diubah bebas dari luar. Gunakan `IReadOnlyCollection<T>` dengan field privat `_lines` dan ubah state hanya melalui method domain (`AddLine`, `Approve`, `Reserve`, `Release`).

## Kesalahan umum (anti-pattern)

Berikut empat kesalahan yang paling sering ditemui saat tim mulai menerapkan DDD di ASP.NET Core.

### 1. Anemic Domain Model dengan public setter di Entity

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public class PurchaseOrder
{
    public string Status { get; set; } = "DRAFT";
    public List<PurchaseOrderLine> Lines { get; set; } = [];
}

// Di endpoint atau service:
po.Status = "APPROVED"; // Lolos walau Lines kosong dan tanpa cek status awal
```

Akibatnya: Tidak ada satu pun tempat yang menjamin integritas dokumen. Setiap developer baru yang menulis fitur tambahan harus menghafal seluruh aturan bisnis secara manual, sehingga bug data korup (seperti PO disetujui tanpa baris item) terus berulang di production.

```csharp
// File: kode/src/Belajar.DddApi/ErpDddModel.cs (benar)
public sealed class PurchaseOrderAggregate(string poNumber, Npwp supplierNpwp)
{
    private readonly List<PurchaseOrderLine> _lines = [];
    public string Status { get; private set; } = "DRAFT";
    public IReadOnlyCollection<PurchaseOrderLine> Lines => _lines.AsReadOnly();

    public void Approve()
    {
        if (_lines.Count == 0)
        {
            throw new DomainInvariantException("Purchase Order tidak bisa di-approve tanpa minimal 1 baris item.");
        }
        if (Status != "DRAFT")
        {
            throw new DomainInvariantException("Purchase Order sudah diproses sebelumnya.");
        }
        Status = "APPROVED";
    }
}
```

### 2. Validasi invariant hanya di Minimal API endpoint atau FluentValidation

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapPost("/api/v1/stock/{sku}/reserve", (string sku, ReserveStockRequest req, DddErpStore store) =>
{
    var stock = store.Stocks[sku];
    if (req.Quantity <= 0 || stock.Available < req.Quantity)
        return Results.UnprocessableEntity("Stok tidak cukup");

    stock.Reserved += req.Quantity; // Langsung mutasi properti jika ada setter publik
    return Results.Ok();
});
```

Akibatnya: Ketika background worker MRP atau consumer event dari RabbitMQ memanggil logika reservasi tanpa melewati HTTP endpoint, pemeriksaan `Available < req.Quantity` terlewati dan stok menjadi minus.

```csharp
// File: kode/src/Belajar.DddApi/Program.cs (benar)
    try
    {
        var ev = aggregate.Reserve(new Quantity(req.Quantity));
        return Results.Ok(ev);
    }
    catch (DomainInvariantException ex)
    {
        return Results.Problem(title: "Pelanggaran Invariant Domain", detail: ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
    }
```

> [!WARNING]
> **Jebakan:** Menyimpan logika validasi `Quantity > 0` dan `Available >= Quantity` hanya di endpoint Minimal API atau FluentValidation membuat pemanggil internal (seperti background job atau consumer event) bisa melewati aturan dan membuat stok menjadi negatif.

### 3. Menggabungkan beberapa Aggregate ke dalam satu transaksi besar

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public void ReceiveGoods(PurchaseOrderAggregate po, StockBalanceAggregate stock, JournalAggregate journal)
{
    po.MarkAsReceived();
    stock.IncreaseOnHand(po.TotalQty);
    journal.PostDebitCredit(po.TotalAmount);
    // Semua disimpan bersama, saling bergantung erat secara langsung
}
```

Akibatnya: Tiga Bounded Context (`Purchasing`, `Inventory`, `Accounting`) terkunci dalam satu transaksi database panjang. Jika sistem gudang sedang sibuk atau aturan jurnal akuntansi berubah, penerimaan barang ikut gagal dan memblokir seluruh transaksi lain.

```csharp
// File: kode/src/Belajar.DddApi/ErpDddModel.cs (benar — satu Aggregate fokus pada tanggung jawabnya)
    public StockReservedEvent Reserve(Quantity qty)
    {
        if (Available < qty.Value)
        {
            throw new DomainInvariantException($"Stok tersedia {Sku} ({Available}) tidak cukup untuk reservasi {qty.Value}.");
        }
        Reserved += qty.Value;
        return new StockReservedEvent(Sku, qty.Value, Available);
    }
```

Di production, `Purchasing` cukup menyimpan perubahan status `PurchaseOrder` dan menaruh `GoodsReceivedEvent` di Outbox; `Inventory` dan `Accounting` memproses event tersebut secara terpisah dan idempotent.

### 4. Memakai `double`/`float` untuk uang atau mencampur mata uang tanpa guard

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public record struct Money(double Amount, string Currency)
{
    public Money Add(Money other) => new(Amount + other.Amount, Currency);
}
```

Akibatnya: Operasi `0.1 + 0.2` menghasilkan `0.30000000000000004` yang memicu selisih jurnal akuntansi dan faktur pajak, sementara menjumlahkan `100_000 IDR` dengan `10 USD` menghasilkan `100_010 IDR` secara diam-diam tanpa error.

```csharp
// File: kode/src/Belajar.DddApi/ErpDddModel.cs (benar)
    public Money Add(Money other)
    {
        if (Currency != other.Currency)
        {
            throw new DomainInvariantException($"Mata uang tidak cocok: {Currency} vs {other.Currency}.");
        }
        return new Money(Amount + other.Amount, Currency);
    }
```

## Di dunia nyata

Pada sistem ERP manufaktur seperti **PT Jati Rekaan Furnitama**, penerapan DDD tidak dilakukan sekaligus di hari pertama untuk semua tabel master sederhana. Master data statis seperti daftar satuan ukur (`Uom`) atau kode wilayah tetap cukup memakai model CRUD biasa agar tim tidak membuang waktu membuat pola berlebih.

DDD baru memberikan imbal hasil terbesar pada **core domain** yang penuh aturan bisnis dan sengketa antar-divisi:

- **Purchasing:** `PurchaseOrderAggregate` menegakkan aturan bahwa PO tidak bisa di-approve tanpa baris item, pembuat PR tidak boleh menyetujui dokumennya sendiri (segregation of duties), dan nilai diskon tidak boleh melebihi total baris.
- **Inventory:** `StockBalanceAggregate` menjadi satu-satunya penjaga saldo `OnHand` dan `Reserved` per gudang (Jepara dan Surabaya). Divisi Sales maupun Production tidak pernah menyentuh tabel stok secara langsung; keduanya berinteraksi lewat command reservasi atau domain event penerimaan barang.
- **Tax & Accounting:** Value Object `Npwp` (16 digit sesuai PMK-112/PMK.03/2022) dan `Money` (berbasis `decimal` dengan pembulatan eksplisit) mencegah kesalahan input sebelum dokumen dikirim ke simulator PJAP atau buku besar.

Saat aplikasi berkembang dari monolith awal (Milestone M1–M2) menuju modular monolith di Milestone M3, pemisahan Bounded Context dan Aggregate Root ini juga membuat proses mengekstrak satu modul (misalnya modul `Inventory` menjadi service gRPC terpisah) jauh lebih aman karena kontrak antar-konteks sudah terisolasi sejak awal.

## Latihan

Kerjakan empat latihan berikut secara berurutan tanpa melihat folder `solusi/` terlebih dahulu. Setiap latihan berdiri sendiri sebagai single-file C# program di .NET 10 sehingga bisa langsung dijalankan memakai `dotnet run .\<NamaFile>.cs`. Setelah selesai, bandingkan pendekatan Anda dengan implementasi dan penjelasan di masing-masing folder `solusi/`.

1. **[Dasar]** **Value Object NPWP 16 Digit** (`solusi/latihan-1/`): Buat `sealed record Npwp` immutable yang menerima string mentah (boleh mengandung tanda baca `.` dan `-`), membersihkan karakter non-angka, lalu menolak panjang yang bukan tepat 16 digit dengan exception yang jelas.
   - *Kriteria selesai:* Menjalankan `dotnet run .\NpwpValueObject.cs` mencetak `LULUS: NpwpValueObject` tanpa assertion failure, input `"01.234.567.8-901.0001"` ternormalisasi menjadi `"0123456789010001"`, dan input `"01234"` melempar exception.
2. **[Menengah]** **Value Object Quantity & Money** (`solusi/latihan-2/`): Implementasikan `readonly record struct Money` immutable yang menolak nominal negatif di constructor serta menyediakan method `Add` dan `Subtract` yang menolak operasi lintas mata uang maupun hasil pengurangan negatif.
   - *Kriteria selesai:* Menjalankan `dotnet run .\QuantityMoneyVo.cs` mencetak `LULUS: QuantityMoneyVo`, `m1.Add(m2)` dan `m1.Subtract(m2)` mengembalikan instance baru dengan nilai tepat, dan penjumlahan `IDR` dengan `USD` ditolak dengan exception.
3. **[Menengah]** **Invariant StockBalanceAggregate** (`solusi/latihan-3/`): Buat `StockBalance` Aggregate Root tanpa setter publik pada `OnHand` dan `Reserved`, memiliki properti terhitung `Available`, serta method `Reserve` dan `Release` yang menjamin `0 <= Reserved <= OnHand` dan mengembalikan event `StockReserved`.
   - *Kriteria selesai:* Menjalankan `dotnet run .\StockBalanceAggregate.cs` mencetak `LULUS: StockBalanceAggregate`, reservasi `40` dari saldo `100` menyisakan `Available == 60`, dan reservasi berikutnya sebesar `70` ditolak.
4. **[Tantangan]** **Invariant PurchaseOrderAggregate** (`solusi/latihan-4/`): Buat `PurchaseOrder` Aggregate Root yang menyimpan baris item secara privat, lalu pastikan `Approve()` menolak PO yang belum memiliki baris item atau yang statusnya bukan `DRAFT`.
   - *Kriteria selesai:* Menjalankan `dotnet run .\PurchaseOrderInvariant.cs` mencetak `LULUS: PurchaseOrderInvariant`, pemanggilan `Approve()` saat baris masih kosong melempar exception, dan setelah `AddLine(...)` dipanggil, `Approve()` mengubah `Status` menjadi `"APPROVED"`.

## Ringkasan

- **Strategic DDD** membagi sistem besar menjadi **Bounded Context** yang masing-masing punya **Ubiquitous Language** konsisten dan terhubung lewat **Context Map**, mencegah satu class raksasa seperti `Item` dipaksa melayani kebutuhan Purchasing, Inventory, dan Production sekaligus.
- **Value Object** (`Money`, `Quantity`, `Npwp`) bersifat immutable, dibandingkan berdasarkan nilai, dan memvalidasi dirinya sendiri di constructor sehingga tidak ada objek berstatus cacat yang bisa beredar di aplikasi.
- **Aggregate Root** (`StockBalanceAggregate`, `PurchaseOrderAggregate`) melindungi **Invariant** bisnis dengan menyembunyikan `private set`, membungkus koleksi sebagai `IReadOnlyCollection<T>`, dan memaksa semua perubahan state melewati method domain yang bermakna.
- **Domain Event** mencatat fakta bisnis yang telah terjadi (`StockReservedEvent`) untuk memicu reaksi di Aggregate atau Bounded Context lain secara eventual consistent tanpa mengikat Aggregate ke infrastruktur atau library berlisensi komersial seperti `MediatR`.
- **Compiler `.NET` (`dotnet build`)** tidak otomatis memblokir `<ProjectReference>` yang melanggar aturan ketergantungan DDD/Clean Architecture, sehingga batas tersebut wajib dijaga menggunakan **architecture test** otomatis di CI.

## Referensi resmi

- [Microservices architecture on .NET: Designing a DDD-oriented microservice (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/ddd-oriented-microservice)
- [Implementing value objects in .NET (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/implement-value-objects)
- [Domain events: design and implementation in .NET (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/domain-events-design-implementation)
- [Complex Types in Entity Framework Core (Microsoft Learn)](https://learn.microsoft.com/en-us/ef/core/modeling/complex-types)
- [Value Conversions in Entity Framework Core (Microsoft Learn)](https://learn.microsoft.com/en-us/ef/core/modeling/value-conversions)
- [Bounded Context (Martin Fowler)](https://martinfowler.com/bliki/BoundedContext.html)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) pada **Milestone M3** (`M3-F02`):

- [ ] Seluruh Value Object inti (`Money`, `Quantity`, `Npwp`) diimplementasikan secara immutable dengan validasi konstruktor dan dipetakan dengan benar di EF Core (`HasConversion` / `ComplexProperty`).
- [ ] Aggregate Root `PurchaseOrder`, `StockBalance`, `WorkOrder`, dan `SalesOrder` menyingkirkan public setter pada state kritis dan menegakkan seluruh invariant bisnis di method domain.
- [ ] Mutasi antar-Bounded Context (seperti penerimaan barang dari Purchasing ke Inventory) berkomunikasi lewat Domain Event/kontrak eksplisit tanpa memodifikasi tabel konteks lain secara langsung.
- [ ] Architecture test memastikan layer Domain di setiap Bounded Context bebas dari referensi ke EF Core, ASP.NET Core HTTP, maupun assembly Bounded Context lain.

---

← [35 · Arsitektur Aplikasi](../35-arsitektur-aplikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [37 · Modular Monolith](../37-modular-monolith/README.md) →
