# Modul 37 — Modular Monolith di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 36 · Domain-Driven Design](../36-domain-driven-design/README.md)

Pada fase awal pengembangan mini ERP **PT Jati Rekaan Furnitama**, menyatukan seluruh kode ke dalam satu aplikasi [monolith](../../../05-lampiran/glosarium.md#monolith) mempercepat pengiriman fitur. Namun seiring bertambahnya [bounded context](../../../05-lampiran/glosarium.md#bounded-context) seperti Purchasing, Inventory, Production, Sales, Tax, dan Accounting, batas antar-area bisnis sering memudar. Modul Sales mulai mengimpor langsung `InventoryDbContext`, melakukan SQL `JOIN` lintas tabel stok, dan mengubah saldo gudang tanpa melalui aturan reservasi. Akibatnya, satu perubahan kecil di skema stok memicu kerusakan berantai di modul penjualan dan membuat rencana mengekstrak modul Inventory menjadi service terpisah pada Milestone M3 menjadi mustahil tanpa penulisan ulang besar-besaran.

Modul ini membahas cara merancang dan menegakkan [modular monolith](../../../05-lampiran/glosarium.md#modular-monolith) di ASP.NET Core (.NET 10) sebagai jembatan yang disiplin antara monolith terbuka dan microservices. Anda akan memisahkan kontrak publik modul dari implementasi `internal`, mengisolasi schema database per bounded context tanpa foreign key atau `JOIN` lintas modul, menghubungkan modul secara sinkron maupun asinkron lewat [domain event](../../../05-lampiran/glosarium.md#domain-event), serta menegakkan batas arsitektur dan pencegahan [circular dependency](../../../05-lampiran/glosarium.md#circular-dependency) secara otomatis melalui architecture test di CI.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan monolith terbuka (big ball of mud), modular monolith, dan microservices berdasarkan batas enkapsulasi kode, isolasi data, serta biaya operasionalnya.
2. Merancang batas modul di .NET dengan memisahkan namespace atau project kontrak publik (`*.Contracts`) dari implementasi `internal` (`*.Internal`) dan membatasi aksesnya hanya melalui kontrak resmi.
3. Menerapkan isolasi schema database per bounded context (`purchasing`, `inventory`, `production`, `sales`) tanpa foreign key maupun query `JOIN` lintas schema, sekaligus merancang strategi pembacaan data lintas modul.
4. Mengimplementasikan komunikasi antarmodul secara sinkron melalui interface kontrak publik dan secara longgar (decoupled) melalui event bus in-process serta memahami transisinya ke outbox pattern di production.
5. Menulis architecture test berbasis reflection (serta memahami perannya bersama NetArchTest/ArchUnitNET) untuk mendeteksi pelanggaran akses `*.Internal` dan mencegah circular dependency antarmodul di pipeline CI.

## Konsep

### Masalah yang diselesaikan

Ketika tim backend membangun sistem ERP manufaktur seperti di **PT Jati Rekaan Furnitama**, ada dua kutub ekstrem yang sama-sama berisiko. Kutub pertama adalah **monolith terbuka** (sering disebut *big ball of mud*), di mana seluruh controller, service, entity, dan `DbContext` berada di satu project tanpa batas akses yang jelas. Hari ini, developer di tim Sales merasa paling praktis menyuntikkan `InventoryDbContext` langsung ke `SalesOrderService` untuk mengecek stok kayu jati (`RM-JATI-PAPAN`) atau kursi jadi (`FG-KM-01`) lewat satu query `JOIN`. Enam bulan kemudian, tim Inventory ingin mengubah struktur tabel `StockBalances` atau memisahkan pencatatan reservasi stok ke tabel `StockReservations`, tetapi perubahan itu langsung memecahkan puluhan query di modul Sales dan Production.

Kutub kedua yang sama berbahayanya adalah **melompat langsung ke microservices** sebelum batas domain stabil. Memecah delapan bounded context ERP menjadi delapan service terpisah sejak hari pertama memaksa tim mengelola delapan pipeline deployment, latensi jaringan, serialisasi, *distributed tracing*, transaksi terdistribusi, dan *eventual consistency* saat model bisnisnya sendiri masih sering berubah. Jika batas antar-domain belum matang, pemecahan prematur hanya melahirkan [distributed monolith](../../../05-lampiran/glosarium.md#distributed-monolith): sistem tetap harus di-deploy bersamaan, tetapi kini ditambah biaya kegagalan jaringan.

Modular monolith menyelesaikan masalah kedua kutub tersebut dengan satu prinsip utama: **satu unit deployment, tetapi modularitas internalnya seketat layanan terpisah**. Di dalam satu proses ASP.NET Core, modul Sales, Inventory, dan Production tetap berjalan in-process dengan latensi pemanggilan fungsi biasa dan kemudahan debugging lokal, namun setiap modul memiliki batas enkapsulasi kode dan kepemilikan data yang tegas. Bila di Milestone M3 atau fase berikutnya modul Inventory memang harus diekstrak menjadi service gRPC mandiri karena kebutuhan skalabilitas atau tim tersendiri, batas kontraknya sudah siap dan tidak ada ketergantungan tersembunyi ke tabel internalnya.

> [!NOTE]
> Proyek lab di folder `./kode/` mensimulasikan modular monolith secara offline dan in-memory (`InventoryStockStore` memakai `ConcurrentDictionary` dan `InProcessEventBus` berjalan di memori satu proses). Di lingkungan production, isolasi tersebut dipasangkan dengan schema terpisah di SQL Server atau PostgreSQL, `DbContext` per modul, serta pola keandalan seperti [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) sebelum event dikirim ke message broker.

### Anatomi modular monolith di .NET: kontrak publik vs internal

Di .NET, penegakan batas modul bertumpu pada dua mekanisme yang saling melengkapi: **struktur kontrak vs implementasi** dan **modifier akses C#**. Setiap modul dibagi menjadi dua area tanggung jawab yang tegas:

1. **Kontrak publik (`Modules.<Nama>.Contracts`):** Berisi interface layanan modul (misalnya `IInventoryModuleApi`), DTO request/response lintas modul, dan definisi event integrasi atau domain event publik (`SalesOrderConfirmedEvent`). Hanya bagian inilah yang boleh diakses oleh modul lain.
2. **Implementasi internal (`Modules.<Nama>.Internal` atau project terpisah `Modules.<Nama>`):** Berisi entity domain, aggregate root, `DbContext` modul, repository, handler, serta class implementasi layanan seperti `InventoryStockStore`. Seluruh tipe di area ini diberi modifier `internal sealed` agar tidak dapat diinstansiasi atau direferensikan dari luar assembly modul tersebut.

Mengapa pemisahan ini penting? Tanpa pemisahan kontrak dan implementasi, setiap class yang dibuat `public` di modul Inventory otomatis menjadi bagian dari API publik yang bisa dipakai siapa saja di dalam solution. Sekali modul lain memanggil method helper internal atau mengakses entity EF Core milik Inventory secara langsung, enkapsulasi modul runtuh.

Di ekosistem .NET, ada dua cara menata struktur fisiknya:

- **Pendekatan multi-project (umum di codebase skala menengah-besar):** Setiap modul memiliki dua `.csproj`, yaitu `MiniErp.Modules.Inventory.Contracts.csproj` (hanya berisi interface, DTO, dan event) dan `MiniErp.Modules.Inventory.csproj` (berisi implementasi `internal`). Modul Sales hanya menambahkan `<ProjectReference>` ke `*.Contracts`, **bukan** ke project implementasi `Inventory`. Hanya host API utama (`MiniErp.Api`) yang mereferensikan seluruh project implementasi untuk mendaftarkan dependency injection di `Program.cs`, sementara project test unit modul diberi `<InternalsVisibleTo>` khusus ke modul yang diujinya.
- **Pendekatan namespace terstruktur dalam satu project (seperti di lab `./kode/`):** Untuk menjaga fokus pembelajaran tanpa puluhan file `.csproj`, `./kode/src/Belajar.ModulithApi/ErpModules.cs` memisahkan modul berdasarkan konvensi namespace `ErpModules.<Modul>.Contracts` dan `ErpModules.<Modul>.Internal`, lalu menegakkannya dengan `ModuleBoundaryGuard`.

Perlu dicatat sebuah realitas penting di compiler .NET: **`dotnet build` tidak otomatis menolak pelanggaran arsitektur jika sebuah `<ProjectReference>` sudah terpasang**. Sebagai contoh, jika seorang developer secara tidak sengaja menambahkan referensi dari `MiniErp.Modules.Sales.csproj` ke `MiniErp.Modules.Inventory.csproj`, atau membuat class implementasi berstatus `public`, compiler akan mengizinkannya selama kode tersebut valid secara sintaks C#. Karena itu, struktur folder dan modifier `internal` harus selalu dikawal oleh architecture test otomatis di CI.

```mermaid
flowchart LR
    SAL["Modul: Sales"] --> API["Inventory.Contracts.IInventoryModuleApi"]
    API --> INT["Inventory.Internal.InventoryStockStore (internal)"]
    SAL -. "DILARANG akses langsung" .-> INT
    SAL -- "SalesOrderConfirmedEvent" --> BUS["InProcessEventBus"]
    BUS --> PROD["Modul: Production"]
```

Diagram di atas memperlihatkan alur ketergantungan yang sehat pada contoh modul di `./kode/`. Modul `Sales` hanya mengenal kontrak publik `IInventoryModuleApi`, sementara implementasi `InventoryStockStore` tersembunyi di balik modifier `internal` dan namespace `ErpModules.Inventory.Internal`. Untuk memicu perencanaan kerja di `Production`, `Sales` menerbitkan `SalesOrderConfirmedEvent` melalui `InProcessEventBus` tanpa perlu mengetahui keberadaan `ProductionModuleListener`.

Berikut implementasi nyata kontrak publik dan store internal pada modul Inventory di `ErpModules.cs`:

```csharp
// File: kode/src/Belajar.ModulithApi/ErpModules.cs
using System.Collections.Concurrent;
using System.Reflection;

namespace ErpModules.Inventory.Contracts
{
    public interface IInventoryModuleApi
    {
        bool TryReserveStock(string sku, decimal qty);
        decimal GetAvailable(string sku);
    }
}

namespace ErpModules.Inventory.Internal
{
    using ErpModules.Inventory.Contracts;

    internal sealed class InventoryStockStore : IInventoryModuleApi
    {
        private readonly ConcurrentDictionary<string, decimal> _stocks = new();

        public InventoryStockStore()
        {
            _stocks["FG-BOLT-10"] = 200m;
        }

        public bool TryReserveStock(string sku, decimal qty)
        {
            decimal current = _stocks.GetValueOrDefault(sku, 0m);
            if (qty <= 0m || current < qty)
            {
                return false;
            }
            _stocks[sku] = current - qty;
            return true;
        }

        public decimal GetAvailable(string sku) => _stocks.GetValueOrDefault(sku, 0m);
    }
}
```

Perhatikan beberapa detail pada potongan kode di atas:

- `IInventoryModuleApi` berada di `ErpModules.Inventory.Contracts` dan bertipe `public`. Ia hanya mengekspos operasi bisnis yang relevan bagi modul luar (`TryReserveStock` dan `GetAvailable`) dengan tipe parameter primitif/DTO sederhana (`string`, `decimal`), bukan entitas internal atau struktur penyimpanan `_stocks`.
- `InventoryStockStore` berada di `ErpModules.Inventory.Internal` dan bertipe `internal sealed`. Di dalam satu assembly `Belajar.ModulithApi`, `Program.cs` masih bisa mendaftarkannya ke container DI (`AddSingleton<IInventoryModuleApi, InventoryStockStore>()`), tetapi jika modul dipisah ke assembly tersendiri, `InventoryStockStore` bahkan tidak terlihat oleh assembly modul lain.
- Nilai kuantitas memakai `decimal` (`200m`, `0m`) mengikuti konvensi presisi numerik bisnis, dan penyimpanan in-memory memakai `ConcurrentDictionary` agar aman untuk simulasi concurrent request di API.

### Isolasi data dan schema database per bounded context

Memisahkan namespace dan project C# saja tidak cukup jika di lapisan database seluruh modul masih berbagi tabel yang sama atau saling menembak SQL `JOIN`. Dalam modular monolith, **isolasi data adalah garis pertahanan kedua yang sama pentingnya dengan enkapsulasi kode**.

Aturan utamanya sederhana tetapi tegas: **satu modul adalah pemilik tunggal (single owner) atas datanya**. Tidak ada modul lain yang boleh melakukan `INSERT`, `UPDATE`, `DELETE`, maupun `SELECT` langsung ke tabel milik modul lain. Di database relasional seperti SQL Server atau PostgreSQL, kita tetap dapat memakai satu instance database fisik untuk kemudahan operasional dan backup, tetapi tabelnya dipisah ke dalam **schema database yang berbeda** per bounded context:

| Bounded Context | Schema Database | Contoh Tabel Milik Sendiri | `DbContext` Khusus |
|---|---|---|---|
| Purchasing | `purchasing` | `purchase_requests`, `purchase_orders`, `goods_receipts` | `PurchasingDbContext` |
| Inventory | `inventory` | `stock_balances`, `stock_movements`, `stock_reservations` | `InventoryDbContext` |
| Production | `production` | `work_orders`, `material_issues`, `mrp_runs` | `ProductionDbContext` |
| Sales | `sales` | `sales_orders`, `delivery_orders`, `sales_invoices` | `SalesDbContext` |

Setiap `DbContext` dikonfigurasi dengan default schema masing-masing lewat `modelBuilder.HasDefaultSchema("inventory")` dan tabel riwayat migrasi EF Core terpisah (misalnya `HistoryRepository.DefaultTableName` di schema masing-masing lewat `MigrationsHistoryTable("__EFMigrationsHistory", "inventory")`). Dengan demikian, migrasi skema di modul `Sales` tidak pernah menyentuh atau mengunci migrasi milik `Inventory`.

Konsekuensi logis dari isolasi schema ini adalah dua larangan keras di level database:

1. **Dilarang membuat foreign key lintas schema.** Misalnya, `sales.sales_orders` tidak boleh memiliki constraint `FOREIGN KEY` menuju `inventory.items` atau `master.customers`. Sebagai gantinya, `sales.sales_orders` menyimpan identifier bisnis atau UUID (`ItemId`, `Sku`, `CustomerId`) sebagai nilai skalar biasa.
2. **Dilarang melakukan SQL `JOIN` lintas schema.** Query di dalam `SalesDbContext` hanya boleh menyentuh tabel di schema `sales.*`.

Lalu bagaimana jika halaman daftar Sales Order di **PT Jati Rekaan Furnitama** perlu menampilkan nama barang atau sisa stok terkini tanpa melakukan `JOIN` ke schema `inventory`? Ada tiga pola standar yang bisa dipilih sesuai kebutuhan konsistensi dan latensinya:

- **Panggilan kontrak sinkron (API composition):** Untuk data yang butuh konsistensi seketika (seperti mengecek ketersediaan stok saat konfirmasi Sales Order), modul `Sales` memanggil `IInventoryModuleApi.GetAvailable(sku)` atau `TryReserveStock(sku, qty)` secara sinkron melalui kontrak publik.
- **Replikasi data referensi terbatas (local read copy):** Untuk atribut yang jarang berubah seperti nama item, satuan dasar (`BaseUom`), atau nama customer, modul `Sales` menyimpan salinan lokal terbatas (`sales.catalog_items`) yang diperbarui secara asinkron setiap kali modul Master Data menerbitkan event `ItemUpdatedEvent`. Dengan cara ini, query daftar SO tetap cepat dan 100% terisolasi di schema `sales`.
- **Modul pelaporan / CQRS read model terpisah:** Untuk laporan analitik berat lintas departemen (misalnya laporan nilai persediaan vs penjualan per bulan), gunakan pipeline proyeksi atau read replica khusus pelaporan agar modul transaksional tidak dikotori oleh query agregasi lintas domain.

Di dalam repository ini, latihan `SchemaIsolationRule` memperlihatkan bagaimana aturan isolasi schema dapat divalidasi secara terprogram sebelum query dijalankan atau di dalam interceptor/test statis: setiap string SQL milik `sales` yang kedapatan merujuk `inventory.`, `purchasing.`, atau `production.` langsung ditolak.

### Komunikasi antarmodul: sinkron via kontrak vs asinkron via event

Setelah kode dan schema database dipisahkan, pertanyaan berikutnya adalah bagaimana modul-modul tersebut berkolaborasi menjalankan proses bisnis end-to-end. Di **PT Jati Rekaan Furnitama**, alur *order-to-cash* dan *plan-to-produce* membutuhkan kerja sama minimal antara `Sales`, `Inventory`, dan `Production`. Ketika staf Sales mengonfirmasi Sales Order (`SO-2026-01`), sistem harus memastikan stok barang jadi tersedia untuk direservasi, lalu memicu pembuatan rencana Work Order di `Production`.

Ada dua gaya komunikasi antarmodul di modular monolith, dan masing-masing memiliki trade-off yang jelas:

| Aspek | Komunikasi Sinkron (Interface Kontrak) | Komunikasi Asinkron / Longgar (Event Bus) |
|---|---|---|
| Mekanisme | Memanggil interface publik (`IInventoryModuleApi.TryReserveStock`) | Menerbitkan event (`InProcessEventBus.Publish(SalesOrderConfirmedEvent)`) |
| Arah ketergantungan | Pemanggil (`Sales`) bergantung pada kontrak penyedia (`Inventory.Contracts`) | Penerbit (`Sales`) hanya bergantung pada event di `Shared`; tidak mengenal `Production` |
| Konsistensi | Langsung tahu hasil berhasil/gagal saat itu juga (`bool` / hasil reservasi) | Penerima bereaksi setelah kejadian terjadi (*fire-and-react*); cocok untuk efek samping bisnis |
| Risiko | Rantai panggilan sinkron yang terlalu panjang memperlambat respons HTTP dan memperketat kopling | Jika handler in-process gagal atau aplikasi crash sebelum broker mengirim pesan, butuh mekanisme retry/outbox |

Mengapa konfirmasi SO pada contoh `./kode/` memakai **keduanya** secara berdampingan? Karena kebutuhan bisnisnya berbeda:

1. **Reservasi stok bersifat blocking dan butuh jawaban seketika.** `Sales` tidak boleh menyatakan SO dikonfirmasi jika stok `FG-BOLT-10` tidak mencukupi. Oleh sebab itu, `SalesOrderModuleService.ConfirmOrder` memanggil `inventoryApi.TryReserveStock(sku, qty)` secara sinkron. Jika gagal, method langsung mengembalikan `false` dan endpoint mengembalikan HTTP `422 Unprocessable Entity` (`Stok Tidak Cukup`).
2. **Pembuatan rencana Work Order di Production adalah reaksi atas fakta bisnis yang sudah terjadi.** `Sales` tidak seharusnya mengimpor `IProductionModuleApi` dan ikut bertanggung jawab mengatur struktur Work Order. Cukup dengan menerbitkan `SalesOrderConfirmedEvent`, modul `Production` yang mendengarkan event tersebut melalui `ProductionModuleListener` dapat langsung menambahkan rencana Work Order (`WO-FOR-SO-2026-01:FG-BOLT-10`). Jika suatu hari modul `Accounting` atau `Notification` juga perlu bereaksi saat SO dikonfirmasi, keduanya cukup berlangganan event yang sama tanpa menyentuh satu baris pun kode di `SalesOrderModuleService`.

Mari kita lihat implementasi `InProcessEventBus`, `ProductionModuleListener`, dan `SalesOrderModuleService` di `ErpModules.cs`:

```csharp
// File: kode/src/Belajar.ModulithApi/ErpModules.cs
namespace ErpModules.Shared
{
    public sealed record SalesOrderConfirmedEvent(string SoNumber, string Sku, decimal Qty);

    public sealed class InProcessEventBus
    {
        private readonly List<Action<SalesOrderConfirmedEvent>> _handlers = [];

        public void Subscribe(Action<SalesOrderConfirmedEvent> handler) => _handlers.Add(handler);

        public void Publish(SalesOrderConfirmedEvent ev)
        {
            foreach (var handler in _handlers)
            {
                handler(ev);
            }
        }
    }
}

namespace ErpModules.Production
{
    using ErpModules.Shared;

    public sealed class ProductionModuleListener
    {
        public List<string> PlannedWorkOrders { get; } = [];

        public ProductionModuleListener(InProcessEventBus bus)
        {
            bus.Subscribe(ev => PlannedWorkOrders.Add($"WO-FOR-{ev.SoNumber}:{ev.Sku}"));
        }
    }
}

namespace ErpModules.Sales
{
    using ErpModules.Inventory.Contracts;
    using ErpModules.Shared;

    public sealed class SalesOrderModuleService(IInventoryModuleApi inventoryApi, InProcessEventBus bus)
    {
        public bool ConfirmOrder(string soNumber, string sku, decimal qty)
        {
            if (!inventoryApi.TryReserveStock(sku, qty))
            {
                return false;
            }
            bus.Publish(new SalesOrderConfirmedEvent(soNumber, sku, qty));
            return true;
        }
    }
}
```

Perhatikan satu detail penting mengenai implementasi event bus di atas:

- Pada lab `./kode/`, `InProcessEventBus` dijalankan secara **sinkron in-memory** di dalam thread yang sama dengan request HTTP. Artinya, saat `bus.Publish(...)` dipanggil, setiap handler yang terdaftar dieksekusi langsung sebelum `ConfirmOrder` mengembalikan `true`. Ini sangat berguna untuk demonstrasi decoupling di tingkat kode, tetapi **belum tahan terhadap crash atau kegagalan parsial antar-transaksi database**.
- Di production, ketika `Sales` menyimpan perubahan ke schema `sales` dan `Production` menyimpan Work Order ke schema `production`, kita tidak boleh mengandalkan event in-memory semata jika kedua modul memakai transaksi `DbContext` terpisah atau bersiap diekstrak ke service terpisah. Solusi production-nya adalah menyimpan event integrasi ke tabel **Outbox** di dalam transaksi database yang sama dengan `SalesOrder`, lalu background worker mengirimkannya secara asinkron (misalnya lewat RabbitMQ, Azure Service Bus, atau Kafka) dengan jaminan *at-least-once delivery* dan consumer yang idempotent.
- Perhatikan juga bahwa contoh ini menggunakan `InProcessEventBus` eksplisit tanpa library pihak ketiga seperti `MediatR`. Sejak perubahan lisensi komersial pada beberapa library ekosistem .NET populer (seperti MediatR dan AutoMapper untuk penggunaan komersial di atas ambang tertentu), menulis dispatcher atau event bus eksplisit seperti ini menjaga codebase bebas dari beban lisensi komersial sekaligus membuat alur panggilan lebih mudah ditelusuri saat debugging.

### Architecture test dan pencegahan circular dependency

Aturan arsitektur yang hanya tertulis di dokumen Wiki atau dibahas saat onboarding pasti akan dilanggar ketika tenggat rilis semakin dekat. Tanpa pagar otomatis, cukup satu pull request yang terburu-buru untuk mengimpor `ErpModules.Inventory.Internal` dari modul `Sales` atau menciptakan siklus ketergantungan `Sales -> Inventory -> Sales`.

Di sinilah peran **architecture test** dan **cycle detection**:

1. **Architecture test berbasis reflection / library analisis dependensi:** Test ini berjalan layaknya unit test biasa di `dotnet test`, sehingga langsung menggagalkan pipeline CI jika ada tipe di modul A yang menyuntikkan atau mereferensikan tipe internal milik modul B. Pada proyek besar dengan banyak assembly, tim ASP.NET Core umumnya memakai library open-source seperti **NetArchTest.Rules** atau **ArchUnitNET**, atau menulis Roslyn Analyzer kustom agar pelanggaran muncul langsung sebagai compiler error di IDE. Pada lab `./kode/`, kita membangun `ModuleBoundaryGuard` menggunakan `System.Reflection` murni agar mekanisme di balik layar terlihat transparan tanpa dependency eksternal.
2. **Deteksi circular dependency pada graf modul:** Ketergantungan antarmodul harus membentuk **Directed Acyclic Graph (DAG)** — graf berarah tanpa siklus. Jika modul `Sales` bergantung pada `Inventory`, dan `Inventory` kembali bergantung pada `Sales`, maka:
   - Di level compile/project: `<ProjectReference>` melingkar akan ditolak oleh MSBuild.
   - Di level DI container / runtime dalam satu project: ASP.NET Core IoC container akan melempar `InvalidOperationException` saat mencoba me-resolve constructor yang saling mengarah.
   - Di level konseptual: kedua modul terkunci secara permanen dan tidak bisa diuji, dikembangkan, atau diekstrak secara independen.

```mermaid
flowchart TD
    subgraph Valid["Graf Asiklik (DAG) - Sehat"]
        S1["Sales"] --> I1["Inventory.Contracts"]
        S1 --> SH1["Shared Events"]
        I1 --> SH1
        P1["Production"] --> SH1
    end

    subgraph Invalid["Circular Dependency - Dilarang"]
        S2["Sales"] --> I2["Inventory"]
        I2 --> S2
    end
```

Mari kita lihat bagaimana `ModuleBoundaryGuard` di `ErpModules.cs` memeriksa batas modul melalui reflection:

```csharp
// File: kode/src/Belajar.ModulithApi/ErpModules.cs
namespace Belajar.ModulithApi
{
    public static class ModuleBoundaryGuard
    {
        public static IReadOnlyList<string> VerifyAssembly(Assembly assembly)
        {
            var violations = new List<string>();
            foreach (Type type in assembly.GetTypes())
            {
                string? ownerModule = ExtractModule(type.Namespace);
                if (ownerModule is null) continue;

                foreach (ConstructorInfo ctor in type.GetConstructors(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance))
                {
                    foreach (ParameterInfo param in ctor.GetParameters())
                    {
                        CheckTarget(type, ownerModule, param.ParameterType, violations);
                    }
                }
            }
            return violations;
        }

        private static void CheckTarget(Type owner, string ownerModule, Type target, List<string> violations)
        {
            string? targetNs = target.Namespace;
            string? targetModule = ExtractModule(targetNs);
            if (targetModule is null || ownerModule == targetModule) return;

            if (targetNs is not null && targetNs.Contains(".Internal", StringComparison.Ordinal))
            {
                violations.Add($"{owner.FullName} melanggar batas dengan mengakses {target.FullName}");
            }
        }

        private static string? ExtractModule(string? ns)
        {
            const string prefix = "ErpModules.";
            if (ns is null || !ns.StartsWith(prefix, StringComparison.Ordinal)) return null;
            string rest = ns[prefix.Length..];
            int dot = rest.IndexOf('.');
            return dot == -1 ? rest : rest[..dot];
        }
    }
}
```

Cermati cara kerja `ModuleBoundaryGuard`:

- `VerifyAssembly` memindai seluruh tipe di dalam `Assembly`, lalu mengekstrak nama modul pemilik berdasarkan prefiks namespace `ErpModules.<NamaModul>`.
- Untuk setiap constructor (baik `public` maupun `non-public`), ia memeriksa tipe setiap parameter dependency yang di-inject.
- Jika `targetModule` berbeda dengan `ownerModule` dan namespace target mengandung `.Internal`, pelanggaran langsung dicatat ke daftar `violations`.
- Perlu diperhatikan batasannya: versi sederhana di lab ini memeriksa parameter constructor (jalur DI utama). Di skenario production yang lebih kompleks, NetArchTest atau ArchUnitNET memeriksa lebih jauh ke field, properti, tipe kembalian method, hingga instruksi IL di dalam body method (misalnya pemanggilan `new InventoryStockStore()` langsung tanpa DI).

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek `ErpModulith.slnx` di folder `kode/` langkah demi langkah, melihat bagaimana kontrak, event bus, endpoint Minimal API, dan architecture test dirangkai, lalu menjalankan verifikasi otomatisnya di PowerShell.

### Langkah 1 · Memeriksa struktur solution dan konfigurasi project

Proyek contoh terdiri atas satu file solution `kode/ErpModulith.slnx` yang menaungi dua project: aplikasi web ASP.NET Core `Belajar.ModulithApi` dan project test `Belajar.ModulithApi.Tests`.

```xml
<!-- File: kode/ErpModulith.slnx -->
<Solution>
  <Project Path="src/Belajar.ModulithApi/Belajar.ModulithApi.csproj" />
  <Project Path="tests/Belajar.ModulithApi.Tests/Belajar.ModulithApi.Tests.csproj" />
</Solution>
```

Project utama menggunakan .NET 10 dengan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` agar setiap peringatan nullability maupun kode berpotensi bermasalah langsung menghentikan build:

```xml
<!-- File: kode/src/Belajar.ModulithApi/Belajar.ModulithApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Sementara project test menggunakan `xUnit` dan `Microsoft.AspNetCore.Mvc.Testing` (`WebApplicationFactory<Program>`) untuk menjalankan integration test in-memory terhadap endpoint HTTP sekaligus mengeksekusi architecture test:

```xml
<!-- File: kode/tests/Belajar.ModulithApi.Tests/Belajar.ModulithApi.Tests.csproj -->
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
    <ProjectReference Include="..\..\src\Belajar.ModulithApi\Belajar.ModulithApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

### Langkah 2 · Meninjau modul Inventory, Shared, Production, dan Sales

Seluruh batas modul pada lab ini didefinisikan di `kode/src/Belajar.ModulithApi/ErpModules.cs`. Alurnya terbagi menjadi empat namespace modul:

1. `ErpModules.Inventory.Contracts` mendeklarasikan `IInventoryModuleApi` sebagai satu-satunya pintu masuk ke modul Inventory.
2. `ErpModules.Inventory.Internal` menyembunyikan `InventoryStockStore` dengan modifier `internal sealed` dan menginisialisasi stok awal `FG-BOLT-10` sebesar `200m`.
3. `ErpModules.Shared` menampung kontrak event bersama `SalesOrderConfirmedEvent` serta `InProcessEventBus`.
4. `ErpModules.Production` mendaftarkan `ProductionModuleListener` ke bus agar setiap konfirmasi SO otomatis menambah entri `WO-FOR-<SoNumber>:<Sku>` ke daftar `PlannedWorkOrders`.
5. `ErpModules.Sales` mendefinisikan `SalesOrderModuleService` yang menerima `IInventoryModuleApi` (bukan `InventoryStockStore`) dan `InProcessEventBus`.

Di aplikasi production nyata, masing-masing namespace tersebut dipindahkan ke folder atau project tersendiri lengkap dengan `DbContext`, konfigurasi EF Core, dan handler masing-masing.

### Langkah 3 · Merangkai DI container dan endpoint di `Program.cs`

Di file komposisi utama (`Program.cs`), aplikasi host bertindak sebagai *composition root*: satu-satunya tempat yang mengenal implementasi konkret `InventoryStockStore` untuk diikat ke kontrak `IInventoryModuleApi`.

```csharp
// File: kode/src/Belajar.ModulithApi/Program.cs
using Belajar.ModulithApi;
using ErpModules.Inventory.Contracts;
using ErpModules.Inventory.Internal;
using ErpModules.Production;
using ErpModules.Sales;
using ErpModules.Shared;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<InProcessEventBus>();
builder.Services.AddSingleton<IInventoryModuleApi, InventoryStockStore>();
builder.Services.AddSingleton<ProductionModuleListener>();
builder.Services.AddSingleton<SalesOrderModuleService>();

var app = builder.Build();
// Inisialisasi listener Production agar tersubscribe ke InProcessEventBus
_ = app.Services.GetRequiredService<ProductionModuleListener>();

app.MapPost("/api/v1/modulith/sales-orders/confirm", (ConfirmSoRequest req, SalesOrderModuleService sales, ProductionModuleListener prod) =>
{
    bool confirmed = sales.ConfirmOrder(req.SoNumber, req.Sku, req.Qty);
    return confirmed
        ? Results.Ok(new { Confirmed = true, PlannedWorkOrders = prod.PlannedWorkOrders })
        : Results.Problem(title: "Stok Tidak Cukup", statusCode: StatusCodes.Status422UnprocessableEntity);
});

app.MapGet("/api/v1/modulith/verify-boundaries", () =>
{
    var violations = ModuleBoundaryGuard.VerifyAssembly(typeof(SalesOrderModuleService).Assembly);
    return Results.Ok(new { Valid = violations.Count == 0, Violations = violations });
});

app.Run();

public sealed record ConfirmSoRequest(string SoNumber, string Sku, decimal Qty);

public partial class Program;
```

Perhatikan baris `_ = app.Services.GetRequiredService<ProductionModuleListener>();`. Karena `ProductionModuleListener` didaftarkan sebagai singleton dan melakukan `bus.Subscribe(...)` di dalam constructor-nya, jika tidak di-resolve saat startup atau sebelum request pertama, listener tersebut belum berlangganan saat `SalesOrderModuleService` pertama kali memanggil `bus.Publish(...)` (jika kebetulan endpoint tidak ikut meng-inject `ProductionModuleListener`). Baris `public partial class Program;` di bagian bawah memungkinkan `WebApplicationFactory<Program>` di project test mengakses entrypoint aplikasi.

### Langkah 4 · Menulis architecture test dan integration test

Di `kode/tests/Belajar.ModulithApi.Tests/ModulithIntegrationTests.cs`, ada dua test utama: pertama memastikan nol pelanggaran batas `*.Internal`, dan kedua menguji alur HTTP lengkap dari verifikasi batas modul hingga konfirmasi Sales Order yang memicu pembuatan Work Order di modul Production.

```csharp
// File: kode/tests/Belajar.ModulithApi.Tests/ModulithIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ErpModules.Sales;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.ModulithApi.Tests;

public sealed class ModulithIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void ArchitectureTestMemastikanNolPelanggaranInternal()
    {
        var violations = ModuleBoundaryGuard.VerifyAssembly(typeof(SalesOrderModuleService).Assembly);
        Assert.Empty(violations);
    }

    [Fact]
    public async Task KonfirmasiSalesOrderMemicuEventKeProductionDanLolosBoundaryCheck()
    {
        using var client = factory.CreateClient();

        var verifyRes = await client.GetAsync("/api/v1/modulith/verify-boundaries");
        Assert.Equal(HttpStatusCode.OK, verifyRes.StatusCode);

        var confirmRes = await client.PostAsJsonAsync("/api/v1/modulith/sales-orders/confirm", new
        {
            soNumber = "SO-2026-01",
            sku = "FG-BOLT-10",
            qty = 25m
        });
        Assert.Equal(HttpStatusCode.OK, confirmRes.StatusCode);

        using var doc = JsonDocument.Parse(await confirmRes.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("confirmed").GetBoolean());
        Assert.Equal(1, doc.RootElement.GetProperty("plannedWorkOrders").GetArrayLength());
    }
}
```

### Menjalankan dan menguji

Jalankan skrip uji atau perintah `dotnet test` langsung dari folder `01-aspnet-core/bagian-4-arsitektur/37-modular-monolith` di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan `dotnet test` secara manual dari dalam folder `kode`:

```powershell
dotnet test .\kode\ErpModulith.slnx -c Release
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.ModulithApi -> ...\Belajar.ModulithApi.dll
  Belajar.ModulithApi.Tests -> ...\Belajar.ModulithApi.Tests.dll
Test run for ...\Belajar.ModulithApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 684 ms - Belajar.ModulithApi.Tests.dll (net10.0)
LULUS ErpModulith.slnx
```

Jika Anda ingin mencoba endpoint HTTP secara manual dengan `Invoke-RestMethod` di PowerShell, jalankan server terlebih dahulu lewat `dotnet run --project .\kode\src\Belajar.ModulithApi\Belajar.ModulithApi.csproj` pada satu terminal, lalu uji endpoint `verify-boundaries` dan `sales-orders/confirm` dari terminal lain sesuai port yang tampil di log startup.

## Konvensi & best practice production

Membangun modular monolith yang siap bertahan bertahun-tahun membutuhkan disiplin di level solution, database, dan CI/CD:

1. **Pisahkan project `.Contracts` dan implementasi per modul di solution nyata:** Buat dua project untuk setiap bounded context (`MiniErp.Modules.Inventory.Contracts` dan `MiniErp.Modules.Inventory`), serta jadikan seluruh implementasi, entity EF Core, dan `InventoryDbContext` berstatus `internal sealed`. Tambahkan `<InternalsVisibleTo Include="MiniErp.Modules.Inventory.Tests" />` hanya pada file `.csproj` modul tersebut untuk keperluan unit test.
2. **Satu `DbContext` per modul dengan schema database terisolasi:** Konfigurasikan `HasDefaultSchema("<nama_modul>")` dan `MigrationsHistoryTable("__EFMigrationsHistory", "<nama_modul>")` pada setiap `DbContext`. Untuk isolasi lebih ketat di SQL Server atau PostgreSQL saat production, setiap modul bahkan dapat memakai user/role database berbeda yang hanya memiliki izin `SELECT/INSERT/UPDATE/DELETE` pada schema miliknya sendiri.
3. **Jadikan composition root satu-satunya perekat modul:** Hanya project host (`MiniErp.Api`) yang mereferensikan project implementasi semua modul untuk memanggil method ekstensi seperti `builder.Services.AddInventoryModule(builder.Configuration)` dan `app.MapInventoryEndpoints()`. Modul tidak boleh saling mendaftarkan service milik modul lain.
4. **Lindungi keandalan event lintas modul dengan Outbox pattern:** Saat event memicu perubahan state pada database modul lain (misalnya `SalesOrderConfirmedEvent` memicu pembuatan `WorkOrder` di `Production`), jangan hanya mengandalkan panggilan in-memory tanpa transaksi. Simpan event ke tabel `outbox_messages` di dalam transaksi yang sama dengan penyimpanan Sales Order, lalu proses melalui background worker dengan *idempotent consumer* agar tidak ada data tersimpan tanpa event atau sebaliknya.
5. **Jalankan architecture test di setiap Pull Request:** Masukkan test NetArchTest, ArchUnitNET, atau guard reflection ke suite CI wajib. Jangan mengandalkan review manual untuk mendeteksi impor namespace `*.Internal` atau referensi silang antarmodul.

> [!IMPORTANT]
> **Di production:** Gunakan modifier akses `internal` di C# pada class implementasi dan `DbContext` modul (hanya proyek test modul tersebut yang diberi `InternalsVisibleTo`), serta tambahkan NetArchTest atau guard test di suite CI untuk mengawal batas modul dan melarang ketergantungan ke namespace `*.Internal`.

## Kesalahan umum (anti-pattern)

### 1. Modul lain menyuntikkan implementasi internal atau `DbContext` langsung

Kesalahan paling umum saat pindah dari monolith biasa adalah membiarkan class store atau `DbContext` berstatus `public`, lalu modul `Sales` langsung menyuntikkannya ke constructor.

```csharp
// File: SalesOrderService.cs (salah - pseudo-code ilustrasi anti-pattern)
namespace ErpModules.Sales;

using ErpModules.Inventory.Internal;

public sealed class SalesOrderService(InventoryStockStore stockStore)
{
    public bool Confirm(string sku, decimal qty) => stockStore.TryReserveStock(sku, qty);
}
```

Akibatnya: Modul `Sales` terikat erat pada struktur internal `InventoryStockStore`. Jika tim Inventory mengubah mekanisme penyimpanan stok (misalnya beralih ke `InventoryDbContext` dengan tabel `StockReservations`), modul `Sales` ikut rusak dan `ModuleBoundaryGuard` maupun architecture test akan langsung gagal.

```csharp
// File: kode/src/Belajar.ModulithApi/ErpModules.cs (benar)
namespace ErpModules.Sales
{
    using ErpModules.Inventory.Contracts;
    using ErpModules.Shared;

    public sealed class SalesOrderModuleService(IInventoryModuleApi inventoryApi, InProcessEventBus bus)
    {
        public bool ConfirmOrder(string soNumber, string sku, decimal qty)
        {
            if (!inventoryApi.TryReserveStock(sku, qty))
            {
                return false;
            }
            bus.Publish(new SalesOrderConfirmedEvent(soNumber, sku, qty));
            return true;
        }
    }
}
```

### 2. SQL `JOIN` dan foreign key lintas schema database

Saat tabel-tabel modul masih berada di satu instance SQL Server atau PostgreSQL, godaan terbesar adalah menulis satu query `JOIN` lintas schema agar laporan atau validasi selesai dalam satu round-trip.

```sql
-- Pseudo-code SQL (salah - melanggar isolasi schema)
SELECT o.so_number, s.available_qty
FROM sales.sales_orders o
JOIN inventory.stock_balances s ON o.sku = s.sku
WHERE o.id = @id;
```

Akibatnya: Kedua modul terkunci pada skema fisik yang sama. Ketika di Milestone M3 modul `Inventory` harus diekstrak menjadi service gRPC dengan database terpisah, seluruh query `JOIN` di modul `Sales` akan langsung gagal secara fatal (*invalid object name*). Selain itu, perubahan indeks atau kolom di `inventory.stock_balances` berisiko merusak query milik tim `Sales` tanpa peringatan compiler.

```sql
-- Pseudo-code SQL (benar - hanya menyentuh schema milik sendiri)
SELECT o.so_number, o.sku, o.ordered_qty
FROM sales.sales_orders o
WHERE o.id = @id;
-- Kebutuhan stok diambil lewat kontrak publik IInventoryModuleApi atau salinan read model lokal
```

> [!WARNING]
> **Jebakan:** Melakukan SQL `JOIN` antara `sales.sales_orders` dan `inventory.stock_balances` memang terasa cepat hari ini, tetapi langsung mengunci kedua modul sehingga `Inventory` mustahil diekstrak menjadi service terpisah di Milestone M3.

### 3. Circular dependency antarmodul lewat panggilan sinkron dua arah

Kadang dua modul saling memanggil secara sinkron: `Sales` memanggil `IInventoryModuleApi` untuk reservasi stok, sementara `Inventory` memanggil `ISalesModuleApi` untuk mengecek status kredit pelanggan atau detail pesanan sebelum melepas reservasi.

```csharp
// Pseudo-code (salah - circular dependency dua arah)
namespace ErpModules.Sales
{
    public sealed class SalesOrderService(IInventoryModuleApi inventory) { /* ... */ }
}

namespace ErpModules.Inventory.Internal
{
    internal sealed class InventoryStockStore(ISalesModuleApi sales) : IInventoryModuleApi { /* ... */ }
}
```

Akibatnya: Container Dependency Injection di ASP.NET Core tidak dapat menentukan modul mana yang harus diinstansiasi lebih dulu dan melempar `InvalidOperationException` saat startup (`A circular dependency was detected`). Secara arsitektur, kedua modul tersebut sebenarnya tidak lagi terpisah dan selalu harus diubah bersamaan.

```csharp
// File: kode/src/Belajar.ModulithApi/ErpModules.cs (benar - komunikasi satu arah + event)
// Sales -> IInventoryModuleApi (sinkron)
// Sales -> SalesOrderConfirmedEvent -> InProcessEventBus -> Production (asinkron/decoupled)
```

Untuk memutus siklus, teruskan data yang dibutuhkan sebagai parameter kontrak (misalnya `TryReserveStock(string sku, decimal qty)`), atau balikkan ketergantungan menjadi event satu arah (`SalesOrderConfirmedEvent` / `StockReservedEvent`) sehingga graf ketergantungan tetap asiklik (DAG).

### 4. Berbagi entity domain atau `Shared` yang membengkak menjadi tempat sampah

Karena folder `Shared` mudah diakses semua modul, developer sering tergoda menaruh entity `Item`, `Customer`, atau bahkan `BaseDbContext` raksasa ke dalam `ErpModules.Shared` agar tidak perlu mendefinisikan DTO atau model lokal di masing-masing modul.

```csharp
// Pseudo-code (salah - Shared menjadi god-library berisi entity lintas domain)
namespace ErpModules.Shared;

public class ItemEntity
{
    public string Sku { get; set; } = "";
    public decimal UnitCost { get; set; }       // Milik Accounting/Inventory
    public decimal SellingPrice { get; set; }   // Milik Sales
    public int LeadTimeDays { get; set; }       // Milik Purchasing/PPIC
}
```

Akibatnya: Setiap modul kembali terikat pada satu model raksasa yang sama. Mengubah aturan `SellingPrice` di modul `Sales` memaksa kompilasi ulang dan pengujian modul `Purchasing` serta `Inventory`.

```csharp
// File: kode/src/Belajar.ModulithApi/ErpModules.cs (benar - Shared hanya berisi kontrak event/primitif tipis)
namespace ErpModules.Shared
{
    public sealed record SalesOrderConfirmedEvent(string SoNumber, string Sku, decimal Qty);
    // ... InProcessEventBus
}
```

Simpan di `Shared` hanya kontrak event integrasi, tipe primitif lintas domain (seperti `Money` atau `DateRange` yang benar-benar universal), dan abstraksi bus/messaging ringan. Setiap modul tetap mendefinisikan representasi `Item` sesuai sudut pandang konteksnya sendiri.

## Di dunia nyata

Pada sistem ERP manufaktur menengah seperti **PT Jati Rekaan Furnitama** (pabrik furnitur kayu di Jepara dengan gudang distribusi di Surabaya), jumlah tim pengembang umumnya tidak sebesar perusahaan teknologi raksasa—sering kali hanya terdiri atas 1 hingga 3 squad backend. Jika perusahaan langsung memecah sistem menjadi 8 microservices sejak hari pertama, sebagian besar waktu engineer habis untuk mengurus infrastruktur Kubernetes, sinkronisasi versi kontrak API, dan pelacakan bug lintas jaringan, bukan menyelesaikan masalah bisnis seperti akurasi BOM atau *three-way match* faktur supplier.

Dengan arsitektur **modular monolith**, PT Jati Rekaan Furnitama cukup menjalankan satu layanan utama di container produksi untuk tahap awal, sementara batas antar-domain—Master Data, Purchasing, Inventory, Production, Sales, Tax, dan Accounting—tetap dijaga seketat layanan terpisah.

Keuntungan nyatanya terasa saat ada kebutuhan pemisahan di kemudian hari. Misalnya, ketika beban transaksi pemindaian barcode di gudang Jepara dan gudang Surabaya melonjak tinggi atau aplikasi gudang lama berbasis WCF perlu berintegrasi secara intensif dengan modul **Inventory**, tim dapat mengekstrak modul `Inventory` menjadi service gRPC mandiri (seperti pada Milestone M3 capstone). Karena modul `Sales` dan `Production` sejak awal hanya berkomunikasi lewat `IInventoryModuleApi` dan event, serta tidak pernah melakukan SQL `JOIN` ke schema `inventory`, proses ekstraksi tersebut cukup mengganti implementasi `IInventoryModuleApi` dari pemanggil in-memory/EF Core lokal menjadi klien gRPC—tanpa mengubah logika bisnis `Sales` maupun `Production`.

## Latihan

Kerjakan 4 latihan berikut secara mandiri untuk memperkuat pemahaman Anda sebelum membandingkan dengan solusi di folder `solusi/`. Setiap file latihan di `solusi/` adalah file C# mandiri yang dapat langsung dijalankan di .NET 10 dengan perintah `dotnet run .\<NamaFile>.cs`.

1. **[Dasar] Internal Boundary Checker:** Buat fungsi `IsAllowed(string callerType, string targetType)` yang memeriksa apakah tipe pemanggil dari satu modul boleh mengakses tipe target di modul lain. Izinkan akses jika berasal dari modul yang sama atau menuju kontrak publik, dan tolak jika modul luar mencoba mengakses namespace `*.Internal.*`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\InternalBoundaryChecker.cs` berjalan tanpa assertion error dan mencetak `LULUS: InternalBoundaryChecker`.
2. **[Menengah] In-Process Domain Event Bus:** Implementasikan class `EventBus` generik (`Subscribe<T>` dan `Publish<T>`) berbasis `Dictionary<Type, List<Action<object>>>` agar modul `Sales` dapat menerbitkan `SalesOrderConfirmed` dan modul `Production` dapat berlangganan tanpa saling mereferensikan secara langsung. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\InProcessDomainEventBus.cs` memverifikasi bahwa 1 event `SalesOrderConfirmed` menghasilkan tepat 1 entri Work Order (`WO-SO-01`) dan mencetak `LULUS: InProcessDomainEventBus`.
3. **[Menengah] Schema Isolation Rule:** Buat fungsi `IsIsolatedQuery(string ownerSchema, string sql)` untuk mendeteksi pelanggaran isolasi schema database. Fungsi harus mengizinkan query yang hanya menyentuh schema pemilik (`sales.*`), namun menolak query yang menyertakan prefiks schema modul lain (`purchasing.`, `inventory.`, `production.`). Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\SchemaIsolationRule.cs` lulus seluruh `Debug.Assert` untuk query valid maupun query `JOIN` lintas schema dan mencetak `LULUS: SchemaIsolationRule`.
4. **[Tantangan] Module Cycle Detector:** Implementasikan fungsi `HasCycle(Dictionary<string, string[]> graph)` menggunakan algoritma Depth-First Search (DFS) tiga status (`0 = unvisited`, `1 = visiting`, `2 = visited`) untuk mendeteksi circular dependency pada graf ketergantungan antarmodul. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\ModuleCycleDetector.cs` mengembalikan `false` untuk graf asiklik (`Sales -> Inventory -> Shared`) dan `true` untuk graf bersiklus (`Sales -> Inventory -> Sales`), lalu mencetak `LULUS: ModuleCycleDetector`.

## Ringkasan

- **Modular monolith** menggabungkan kesederhanaan deployment satu aplikasi monolith dengan disiplin enkapsulasi dan isolasi data layaknya microservices.
- Pisahkan kontrak publik modul (`*.Contracts`) dari implementasi `internal sealed` (`*.Internal`), serta ingat bahwa compiler (`dotnet build`) tidak otomatis menolak `<ProjectReference>` yang melanggar aturan arsitektur—gunakan architecture test di CI untuk mengawalnya.
- Setiap bounded context wajib menjadi pemilik tunggal datanya melalui **schema database dan `DbContext` terpisah**, tanpa foreign key maupun SQL `JOIN` lintas schema.
- Gunakan panggilan **kontrak sinkron** hanya ketika modul pemanggil membutuhkan hasil validasi seketika (seperti reservasi stok), dan gunakan **domain event** untuk reaksi bisnis di modul lain (seperti pemicuan Work Order di Production).
- Di production, event in-memory perlu ditingkatkan dengan **outbox pattern** dan *idempotent consumer* agar integritas data lintas modul tetap terjaga saat terjadi kegagalan parsial.
- Pastikan graf ketergantungan antarmodul selalu berbentuk **Directed Acyclic Graph (DAG)** tanpa circular dependency agar setiap modul dapat diuji dan diekstrak secara independen.

## Referensi resmi

- [Architect Modern Web Applications with ASP.NET Core and Azure — Common web application architectures (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/architecture/modern-web-apps-azure/common-web-application-architectures)
- [.NET Microservices: Architecture for Containerized .NET Applications — Designing a microservice-oriented application / Bounded Contexts (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/architect-microservice-container-applications/identify-microservice-domain-model-boundaries)
- [Access Modifiers in C# — `internal` and `InternalsVisibleTo` (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/access-modifiers)
- [EF Core — Schemas, Multiple DbContexts, and Migrations History Table (Microsoft Learn)](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/managing)
- [ASP.NET Core Integration Tests with `WebApplicationFactory` (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests)

## Checkpoint capstone

Terapkan pola modular monolith dari modul ini ke [Capstone Mini ERP Manufaktur — Milestone M3](../../capstone-erp-manufaktur/README.md):

- [ ] Struktur solution M3 memisahkan setiap bounded context (`MasterData`, `Purchasing`, `Inventory`, `Production`, `Sales`, `Tax`, `Accounting`, `Identity`) dengan kontrak publik (`*.Contracts`) dan implementasi `internal`.
- [ ] Setiap modul memiliki `DbContext` tersendiri dengan schema database terpisah (`HasDefaultSchema`) dan tidak ada foreign key atau SQL `JOIN` lintas schema.
- [ ] Alur konfirmasi Sales Order dan komunikasi antarmodul memakai kontrak publik sinkron untuk reservasi stok serta event untuk pemicu lintas context tanpa circular dependency.
- [ ] Suite test CI menyertakan architecture test otomatis yang memastikan nol pelanggaran batas modul sebelum ekstraksi service Inventory gRPC dimulai.

---

← [36 · Domain-Driven Design](../36-domain-driven-design/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [38 · CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md) →
