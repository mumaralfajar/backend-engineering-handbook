# Modul 35 — Arsitektur Aplikasi: Layered, Clean, Hexagonal & Vertical Slice

> **Track:** ASP.NET Core (C#) · **Bagian IV:** Arsitektur · **Level:** Menengah-Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 34 — File, Dokumen & Notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md)

Pada Bagian II dan III, Anda sudah membangun fondasi API, akses data, keamanan, background job, hingga pengiriman dokumen untuk **PT Jati Rekaan Furnitama**. Ketika jumlah fitur masih belasan endpoint, menyatukan controller, logika bisnis, dan `DbContext` dalam satu project terasa cepat dan praktis. Namun begitu sistem Mini ERP berkembang mencakup pembelian, gudang Jepara dan Surabaya, produksi (Work Order), penjualan, perpajakan, serta akuntansi, struktur tanpa batas yang jelas berubah menjadi sumber regresi: perubahan kecil di format scanner gudang memaksa kita menyentuh logika pemotongan stok, dan mengetes aturan bisnis sederhana membutuhkan SQL Server yang aktif.

Modul ini membedah empat gaya arsitektur aplikasi yang paling sering dipakai di ekosistem .NET modern: [Layered Architecture](../../../05-lampiran/glosarium.md#layered-architecture), [Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture), [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture) (Ports & Adapters), dan [Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice). Anda akan mempelajari cara membalik arah dependensi agar inti domain bebas dari framework, membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) untuk melindungi domain dari protokol eksternal, menegakkan aturan referensi antar-project `.csproj`, serta memetakan kapan sebuah fitur cukup ditulis sebagai vertical slice tanpa abstraksi berlapis. Proyek praktik di folder `kode/` sengaja memakai simulasi in-memory (`InMemoryStockLedgerAdapter`) agar unit test dan integration test berjalan luring dalam hitungan milidetik, sementara bagian konsep dan best practice menguraikan perbedaannya dengan infrastruktur persisten di production.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan arah dependensi, isolasi domain, biaya boilerplate, dan trade-off antara [Layered Architecture](../../../05-lampiran/glosarium.md#layered-architecture), [Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture), [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture), dan [Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice) pada aplikasi ASP.NET Core 10.
2. Menerapkan Dependency Inversion Principle dari prinsip [SOLID](../../../05-lampiran/glosarium.md#solid) melalui port (`IStockLedgerPort`) dan adapter sehingga use case bisnis dapat diuji secara deterministik tanpa database maupun server HTTP.
3. Merancang [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) pada batas sistem untuk menerjemahkan payload protokol eksternal (seperti frame barcode scanner gudang `WH01|RM-STL-01|25`) menjadi command domain yang tervalidasi.
4. Menyusun aturan referensi antar-project `.csproj` (`Domain`, `Application`, `Infrastructure`, `Api`) dan menjelaskan mengapa `dotnet build` tidak otomatis menolak pelanggaran Clean Architecture.
5. Menentukan arsitektur yang proporsional per modul dalam sebuah [modular monolith](../../../05-lampiran/glosarium.md#modular-monolith) serta mencatat alasan keputusannya di [ADR](../../../05-lampiran/glosarium.md#adr).
6. Menguji use case domain secara terisolasi dan memverifikasi endpoint Minimal API beserta pemetaan RFC 9457 `ProblemDetails` melalui `WebApplicationFactory<Program>`.

## Konsep

### Masalah yang diselesaikan

Bayangkan dua insiden yang terjadi bersamaan di pabrik furnitur **PT Jati Rekaan Furnitama** di Jepara dan gudang distribusinya di Surabaya:

1. **Aturan pemotongan stok tidak bisa diuji tanpa database:** Di lantai produksi, saat supervisor merilis Work Order untuk 50 unit kursi makan, sistem harus memeriksa apakah stok bahan baku `RM-STL-01` (rangka besi) di gudang `WH01` mencukupi, menolak permintaan jika kurang atau bernilai nol/negatif, lalu mengurangi saldo stok. Pada arsitektur berlapis klasik (`Endpoint -> Service -> DbContext`), class service memanggil `ErpDbContext` secara langsung. Untuk mengetes satu kondisi "tolak jika stok kurang", developer terpaksa menyiapkan instance SQL Server atau menambal dengan `InMemory` EF Core yang perilakunya berbeda dari database relasional sungguhan.
2. **Protokol perangkat gudang bocor ke logika bisnis:** Handheld scanner di gudang Surabaya mengirim data mentah berupa string berpemisah pipa seperti `WH01|RM-STL-01|25`. Jika parsing string `Split('|')` diletakkan di dalam method bisnis yang sama dengan pengecekan stok, maka perubahan format scanner (misalnya penambahan kolom batch atau pergantian ke JSON) berisiko merusak logika persediaan inti.

Sebaliknya, menerapkan arsitektur empat-layer penuh ke *setiap* endpoint—termasuk endpoint laporan stok sederhana atau pembuatan draft Purchase Order—sering melahirkan puluhan interface dan DTO perantara yang hanya meneruskan data dari satu kelas ke kelas lain tanpa nilai tambah. Karena itu, seorang senior engineer perlu memahami spektrum arsitektur dari Layered hingga Vertical Slice agar bisa memilih batas yang tepat di tempat yang tepat.

### Layered Architecture klasik dan batasannya

[Layered Architecture](../../../05-lampiran/glosarium.md#layered-architecture) (sering disebut N-tier atau 3-layer architecture) membagi kode berdasarkan peran teknis secara horizontal:

- **Presentation / API Layer:** Menangani HTTP request, routing, validasi input awal, dan serialisasi JSON.
- **Business Logic Layer (BLL):** Berisi aturan bisnis dan koordinasi proses.
- **Data Access Layer (DAL):** Berisi `DbContext`, konfigurasi EF Core, atau query Dapper ke SQL Server.

Pendekatan ini sangat intuitif bagi tim kecil karena alur eksekusinya lurus dari atas ke bawah: `Api -> BusinessLogic -> DataAccess -> Database`. Namun, saat aplikasi membesar melewati puluhan tabel, muncul tiga masalah struktural:

- **Dependensi transitif ke database:** Karena BLL bergantung langsung pada DAL, secara tidak langsung BLL ikut terikat pada EF Core, tipe data SQL, dan perilaku `ChangeTracker`. Apabila Anda ingin mengganti cara penyimpanan atau menjalankan unit test murni di memori, BLL tidak bisa dikompilasi tanpa menyertakan library database.
- **Model domain yang anemic dan berorientasi tabel:** Developer cenderung mengembalikan entity EF Core langsung dari DAL ke BLL, bahkan sampai ke layer API. Akibatnya, struktur class bisnis didikte oleh kebutuhan foreign key dan navigation property ORM, bukan oleh invariant bisnis.
- **Titik perubahan yang melebar:** Mengubah skema tabel atau query di DAL sering memaksa perubahan di BLL dan DTO presentation karena tidak ada kontrak eksplisit yang memisahkan kepentingan bisnis dari detail penyimpanan.

```mermaid
flowchart TB
    subgraph L["Layered Architecture Klasik"]
        L_API["Presentation / API"] --> L_BLL["Business Logic"]
        L_BLL --> L_DAL["Data Access (EF Core)"]
        L_DAL --> L_DB["SQL Server"]
    end

    subgraph C["Clean / Hexagonal (Dependency Inversion)"]
        C_API["API / Driving Adapter"] --> C_APP["Application / Use Case"]
        C_APP --> C_DOM["Domain Inti"]
        C_APP --> C_PORT["Port (Interface)"]
        C_INF["Infrastructure (EF Core / In-Memory)"] -.->|"implements"| C_PORT
        C_INF --> C_DB["SQL Server / Store"]
    end
```

Perbedaan paling mendasar pada diagram di atas adalah **arah panah antara logika bisnis dan akses data**. Pada Layered Architecture klasik, bisnis bergantung pada database. Pada Clean dan Hexagonal Architecture, akses data justru bergantung pada kontrak (`interface`) yang dimiliki oleh layer aplikasi atau domain.

### Clean Architecture dan Dependency Rule

[Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture) (dipopulerkan oleh Robert C. Martin) menata kode dalam lingkaran konsentris dengan satu hukum utama bernama **Dependency Rule**: *dependensi kode sumber hanya boleh mengarah ke dalam*. Layer yang lebih dalam tidak boleh mengetahui apa pun tentang layer di luarnya—baik nama class, tipe framework HTTP, maupun library ORM.

Dalam solusi `.NET` multi-project, lingkaran tersebut umumnya dipetakan menjadi empat project `.csproj`:

| Project `.csproj` | Isi utama | Boleh mereferensikan | Dilarang mereferensikan |
|---|---|---|---|
| `MiniErp.Domain` | Entity, Value Object, Domain Exception, aturan invariant murni | Tidak ada project lain (hanya BCL .NET) | `Application`, `Infrastructure`, `Api`, EF Core, ASP.NET Core |
| `MiniErp.Application` | Use Case / Handler, Command/Result DTO, Port (`interface`) | `MiniErp.Domain` | `Infrastructure`, `Api`, ASP.NET Core |
| `MiniErp.Infrastructure` | Implementasi Port: `DbContext`, adapter SQL Server, client HTTP, email, Redis | `MiniErp.Application`, `MiniErp.Domain` | `Api` |
| `MiniErp.Api` | Composition Root (`Program.cs`), Minimal API endpoint, middleware, autentikasi | `MiniErp.Application`, `MiniErp.Infrastructure` (untuk registrasi DI) | — |

Satu hal krusial yang sering disalahpahami developer .NET pemula adalah batas kemampuan compiler. Ketika Anda memisahkan project menjadi `MiniErp.Domain.csproj` dan `MiniErp.Infrastructure.csproj`, **compiler .NET (`dotnet build`) dan MSBuild tidak otomatis menolak pelanggaran Clean Architecture**. MSBuild hanya menolak *circular reference* (misalnya `A` mereferensikan `B` dan `B` mereferensikan `A`). Jika seorang developer tanpa sengaja menambahkan `<ProjectReference Include="..\MiniErp.Infrastructure\MiniErp.Infrastructure.csproj" />` ke dalam `MiniErp.Domain.csproj` dan `Infrastructure` tidak balik mereferensikan `Domain`, solusi tetap terkompilasi tanpa error maupun warning.

Karena itu, di lingkungan production, aturan arah dependensi harus ditegakkan secara otomatis di pipeline CI melalui **architecture test** (misalnya dengan library NetArchTest atau ArchUnitNET, atau dengan mem-parsing graf `.csproj` seperti pada Latihan 3), Roslyn analyzer khusus, atau target validasi MSBuild. Dengan cara ini, pull request yang menyisipkan referensi terlarang langsung gagal di tahap test sebelum sempat di-merge.

### Hexagonal Architecture (Ports and Adapters) dan Anti-Corruption Layer

Jika Clean Architecture menekankan lapisan konsentris, [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture) (atau *Ports & Adapters*, diperkenalkan oleh Alistair Cockburn) melihat aplikasi sebagai sebuah heksagon inti yang dikelilingi oleh dunia luar. Tidak ada "atas" dan "bawah" seperti pada Layered Architecture; yang ada hanyalah **bagian dalam (domain/use case)** dan **bagian luar (aktor pemicu dan sistem eksternal)**.

Komponen di dalam heksagon berkomunikasi dengan dunia luar melalui dua jenis **port** (kontrak berupa `interface` atau tipe input/output):

1. **Driving (Primary) Side:** Pihak yang memicu aplikasi agar melakukan sesuatu—misalnya HTTP Minimal API endpoint, worker background job, atau unit test. Driving adapter menerjemahkan input eksternal menjadi pemanggilan use case inti.
2. **Driven (Secondary) Side:** Pihak yang dipanggil oleh aplikasi untuk membaca atau menyimpan state—misalnya database SQL Server, message broker, atau sistem akuntansi eksternal. Aplikasi mendefinisikan port (seperti `IStockLedgerPort`), sedangkan `InMemoryStockLedgerAdapter` atau adapter EF Core mengimplementasikan port tersebut.

```mermaid
flowchart LR
    SCAN["Adapter Scanner Gudang"] -- "Frame: WH01|RM-STL-01|25" --> ACL["BarcodeScannerAclAdapter"]
    ACL -- "IssueMaterialCommand" --> UC["IssueMaterialUseCase (Inti Domain)"]
    HTTP["Minimal API Endpoint"] --> ACL
    UC --> PORT["IStockLedgerPort (Port Abstrak)"]
    PORT -.-> MEM["InMemoryStockLedgerAdapter (Simulasi Lab)"]
    PORT -.-> SQL["SqlServerStockLedgerAdapter (Production)"]
```

Di antara adapter scanner dan use case inti, diagram di atas menempatkan **Anti-Corruption Layer (ACL)**. [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) adalah lapisan penerjemah di batas sistem yang mencegah model, penamaan, atau format protokol pihak luar mencemari model domain kita.

Perhatikan bagaimana prinsip ini terwujud nyata pada `kode/src/Belajar.ArchApi/ErpArchDomain.cs`:

```csharp
// File: src/Belajar.ArchApi/ErpArchDomain.cs
public sealed record IssueMaterialCommand(string WarehouseCode, string Sku, decimal Quantity);

public sealed record IssueMaterialResult(string WarehouseCode, string Sku, decimal RemainingStock);

public sealed class InsufficientStockException(string message) : Exception(message);

public interface IStockLedgerPort
{
    decimal GetAvailableStock(string warehouseCode, string sku);
    decimal DeductStock(string warehouseCode, string sku, decimal quantity);
}
```

Perhatikan bahwa `IssueMaterialUseCase` hanya mengenal `IssueMaterialCommand` dan `IStockLedgerPort`:

```csharp
// File: src/Belajar.ArchApi/ErpArchDomain.cs
public sealed class IssueMaterialUseCase(IStockLedgerPort ledgerPort)
{
    public IssueMaterialResult Execute(IssueMaterialCommand command)
    {
        if (command.Quantity <= 0m)
        {
            throw new ArgumentException("Jumlah material harus lebih dari nol.");
        }

        decimal available = ledgerPort.GetAvailableStock(command.WarehouseCode, command.Sku);
        if (available < command.Quantity)
        {
            throw new InsufficientStockException(
                $"Stok {command.Sku} di {command.WarehouseCode} tidak mencukupi (tersedia {available}, diminta {command.Quantity}).");
        }

        decimal remaining = ledgerPort.DeductStock(command.WarehouseCode, command.Sku, command.Quantity);
        return new IssueMaterialResult(command.WarehouseCode, command.Sku, remaining);
    }
}
```

Sementara itu, tugas membedah string mentah dari barcode scanner (`WH01|RM-STL-01|25`) diisolasi sepenuhnya di `BarcodeScannerAclAdapter`:

```csharp
// File: src/Belajar.ArchApi/ErpArchDomain.cs
public sealed class BarcodeScannerAclAdapter(IssueMaterialUseCase useCase)
{
    public IssueMaterialResult HandleRawScan(string rawBarcodeFrame)
    {
        string[] parts = rawBarcodeFrame.Split('|', StringSplitOptions.TrimEntries);
        if (parts.Length != 3 || !decimal.TryParse(parts[2], out decimal qty))
        {
            throw new ArgumentException("Format frame barcode scanner tidak valid. Gunakan WH|SKU|QTY.");
        }

        var command = new IssueMaterialCommand(parts[0], parts[1], qty);
        return useCase.Execute(command);
    }
}
```

Keuntungan pemisahan ini langsung terasa:
- Bila minggu depan gudang Jepara beralih ke scanner baru yang mengirim JSON alih-alih string pipa `|`, Anda hanya menambah atau mengganti adapter ACL tanpa menyentuh satu baris pun di `IssueMaterialUseCase`.
- Bila Anda ingin menguji aturan penolakan stok kurang, Anda cukup menyuntikkan fake `IStockLedgerPort` di unit test tanpa server HTTP maupun SQL Server.

> [!NOTE]
> **Simulasi in-memory vs infrastruktur production:** Pada lab `kode/ErpArch.slnx`, `InMemoryStockLedgerAdapter` menyimpan saldo di `ConcurrentDictionary<string, decimal>` agar seluruh uji coba berjalan luring tanpa database eksternal. Di sistem production **PT Jati Rekaan Furnitama**, adapter yang sama digantikan oleh implementasi EF Core + SQL Server yang membaca dan mengurangi tabel `StockBalances` di dalam satu transaksi database (`IsolationLevel` atau optimistic concurrency `RowVersion`) supaya dua operator gudang yang memindai SKU sama pada milidetik bersamaan tidak mengalami race condition antara `GetAvailableStock` dan `DeductStock`.

### Vertical Slice Architecture dan kapan menghindari abstraksi berlapis

Clean dan Hexagonal Architecture sangat kuat untuk domain transaksi yang sarat aturan bisnis, tetapi membawa biaya: setiap fitur baru sering membutuhkan file Command, Validator, Port, Adapter, dan Handler yang tersebar di beberapa folder atau project berbeda. Untuk fitur yang sifatnya langsung—misalnya endpoint daftar supplier dengan filter pencarian, laporan aging piutang, atau pembuatan draft Purchase Order sederhana—abstraksi berlapis justru memperlambat pengembangan.

[Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice) Architecture (dipopulerkan oleh Jimmy Bogard) membalik cara pengelompokan kode: alih-alih memotong aplikasi secara horizontal per layer teknis (`Controllers/`, `Services/`, `Repositories/`), kode dipotong secara vertikal **per fitur atau use case**. Di dalam satu folder fitur (misalnya `Features/PurchaseOrders/CreatePurchaseOrder/`), Anda menempatkan Request DTO, logika validasi, handler, dan query/persistensi yang dibutuhkan oleh fitur tersebut saja.

Berikut perbandingan karakteristik keempat pendekatan untuk konteks Mini ERP ASP.NET Core:

| Aspek | Layered Klasik | Clean Architecture | Hexagonal (Ports & Adapters) | Vertical Slice |
|---|---|---|---|---|
| **Pengelompokan utama** | Layer teknis horizontal | Lingkaran konsentris (Dependency Rule) | Inti domain + Port & Adapter eksternal | Folder mandiri per fitur / skenario |
| **Arah dependensi** | Atas ke bawah (ke DB) | Selalu mengarah ke `Domain` | Dunia luar mengarah ke inti domain | Minimal antar-slice; setiap slice independen |
| **Uji tanpa database** | Sulit (terikat `DbContext`) | Sangat mudah lewat interface/port | Sangat mudah lewat fake driven port | Bervariasi (unit test untuk logika murni, `WebApplicationFactory` + DB test untuk query) |
| **Boilerplate awal** | Rendah | Tinggi (banyak project & mapping) | Sedang–Tinggi | Rendah (hanya kode yang dipakai fitur itu) |
| **Risiko utama** | Tight coupling ke ORM & database | Over-engineering untuk CRUD/laporan | Terlalu banyak port generik | Duplikasi logika bisnis jika invariant kompleks tidak ditarik ke domain |
| **Cocok di PT Jati Rekaan Furnitama** | Prototipe sangat kecil / script internal | Modul inti multi-aturan (`Purchasing`, `Accounting`) | Modul dengan integrasi perangkat/eksternal (`Inventory` + scanner, `Tax` + PJAP) | Query pelaporan, dashboard PPIC, endpoint master data sederhana |

Banyak tutorial Vertical Slice di internet memasangkannya dengan library `MediatR` dan `AutoMapper` untuk mengirim command dan memetakan DTO. Perlu dicatat bahwa `MediatR` dan `AutoMapper` telah beralih ke model lisensi komersial untuk penggunaan organisasi tertentu di atas ambang ketentuan lisensinya. Di track ASP.NET Core ini, kita **tidak memakai `MediatR` maupun `AutoMapper`** di jalur utama: ASP.NET Core Minimal API sudah menyediakan dependency injection langsung per parameter endpoint, dan pemetaan DTO cukup ditulis secara eksplisit atau memakai projection LINQ `.Select(...)`. Kode menjadi lebih transparan, bebas biaya lisensi, lebih cepat saat startup, dan lebih mudah ditelusuri dengan *Go to Definition* di IDE.

### Memilih arsitektur per modul dan mencatat ADR

Dalam sistem skala menengah-besar seperti Mini ERP **PT Jati Rekaan Furnitama**, Anda tidak harus memilih satu gaya arsitektur secara dogmatis untuk seluruh repository. Pola yang matang di industri adalah menggabungkannya di dalam satu [modular monolith](../../../05-lampiran/glosarium.md#modular-monolith):

- Setiap [bounded context](../../../05-lampiran/glosarium.md#bounded-context) (`Inventory`, `Purchasing`, `Production`, `Sales`, `Tax`, `Accounting`) diisolasi batas datanya sehingga modul lain tidak boleh melakukan `JOIN` langsung ke tabel internalnya.
- Modul dengan aturan bisnis kompleks dan integrasi eksternal (seperti `Inventory` yang berhadapan dengan scanner gudang, reservasi stok, dan valuasi) memakai **Hexagonal / Clean Architecture**.
- Fitur baca-tulis yang relatif datar di dalam modul (seperti endpoint rekap stok per gudang atau pembuatan PO draft sederhana) memakai **Vertical Slice** dengan query EF Core/Dapper langsung tanpa membungkusnya ke repository generik yang tidak perlu.

Setiap kali tim memutuskan gaya arsitektur, pengecualian batas modul, atau pilihan library penting, catat keputusan tersebut dalam **Architecture Decision Record ([ADR](../../../05-lampiran/glosarium.md#adr))** singkat di folder `docs/adr/` (misalnya `ADR-003-hexagonal-untuk-inventory-vertical-slice-untuk-laporan.md`). ADR berisi empat bagian ringkas: **Konteks** (masalah yang dihadapi), **Keputusan** (pilihan yang diambil), **Alternatif yang dipertimbangkan**, dan **Konsekuensi** (trade-off yang diterima tim). Enam bulan kemudian, ketika engineer baru bertanya mengapa modul `Inventory` punya `IStockLedgerPort` sedangkan laporan `Purchasing` langsung memakai query SQL, jawabannya tersedia secara tertulis beserta alasannya.

## Praktik

Pada bagian ini kita menelusuri implementasi nyata di `kode/` (`ErpArch.slnx`), yang memadukan Hexagonal Architecture, Anti-Corruption Layer, Minimal API, serta pengujian berlapis tanpa dan dengan server HTTP uji.

### Langkah 1 · Memeriksa struktur solution dan konfigurasi project

Struktur proyek di `kode/` terdiri dari satu project API dan satu project test:

```text
kode/
├── ErpArch.slnx
├── README.md
├── uji.ps1
├── src/
│   └── Belajar.ArchApi/
│       ├── Belajar.ArchApi.csproj
│       ├── ErpArchDomain.cs
│       └── Program.cs
└── tests/
    └── Belajar.ArchApi.Tests/
        ├── ArchIntegrationTests.cs
        └── Belajar.ArchApi.Tests.csproj
```

File solution memakai format `.slnx` modern di .NET 10, dan project API mengaktifkan nullable reference types serta memperlakukan seluruh compiler warning sebagai error:

```xml
<!-- File: src/Belajar.ArchApi/Belajar.ArchApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Untuk menjaga lab ini ringkas dan mudah dijalankan dalam satu command, batas Clean/Hexagonal dimodelkan di dalam satu project `Belajar.ArchApi` dengan pemisahan kontrak dan kelas yang tegas (`ErpArchDomain.cs` vs `Program.cs`). Pada tahap refactoring ke [modular monolith](../../../05-lampiran/glosarium.md#modular-monolith) di Capstone Milestone M3 nanti, pemisahan ini ditingkatkan menjadi project `.csproj` terpisah per bounded context dan layer (`Domain`, `Application`, `Infrastructure`, `Api`).

### Langkah 2 · Mendefinisikan command, exception, dan port di inti domain

Di bagian atas `ErpArchDomain.cs`, kita mendefinisikan model input/output, exception domain khusus, dan driven port `IStockLedgerPort`. Perhatikan penggunaan `decimal` untuk kuantitas material—bukan `double` atau `float`—agar tidak ada galat presisi pembulatan saat pengurangan stok berulang:

```csharp
// File: src/Belajar.ArchApi/ErpArchDomain.cs
public sealed record IssueMaterialCommand(string WarehouseCode, string Sku, decimal Quantity);

public sealed record IssueMaterialResult(string WarehouseCode, string Sku, decimal RemainingStock);

public sealed class InsufficientStockException(string message) : Exception(message);

public interface IStockLedgerPort
{
    decimal GetAvailableStock(string warehouseCode, string sku);
    decimal DeductStock(string warehouseCode, string sku, decimal quantity);
}
```

### Langkah 3 · Mengimplementasikan use case bisnis yang bebas framework

`IssueMaterialUseCase` menerima `IStockLedgerPort` melalui primary constructor C#. Kelas ini sama sekali tidak mengimpor `Microsoft.AspNetCore.*` maupun library database apa pun:

```csharp
// File: src/Belajar.ArchApi/ErpArchDomain.cs
public sealed class IssueMaterialUseCase(IStockLedgerPort ledgerPort)
{
    public IssueMaterialResult Execute(IssueMaterialCommand command)
    {
        if (command.Quantity <= 0m)
        {
            throw new ArgumentException("Jumlah material harus lebih dari nol.");
        }

        decimal available = ledgerPort.GetAvailableStock(command.WarehouseCode, command.Sku);
        if (available < command.Quantity)
        {
            throw new InsufficientStockException(
                $"Stok {command.Sku} di {command.WarehouseCode} tidak mencukupi (tersedia {available}, diminta {command.Quantity}).");
        }

        decimal remaining = ledgerPort.DeductStock(command.WarehouseCode, command.Sku, command.Quantity);
        return new IssueMaterialResult(command.WarehouseCode, command.Sku, remaining);
    }
}
```

Apabila kuantitas kurang atau sama dengan nol, use case melempar `ArgumentException`. Apabila stok tersedia lebih kecil daripada permintaan, ia melempar `InsufficientStockException` dengan pesan diagnostik yang jelas.

### Langkah 4 · Membangun adapter penyimpanan in-memory dan Anti-Corruption Layer

Selanjutnya, `InMemoryStockLedgerAdapter` mengimplementasikan `IStockLedgerPort` menggunakan `ConcurrentDictionary` dengan data seed awal untuk dua SKU bahan baku di gudang `WH01` (`RM-STL-01` = `100m`, `RM-ALU-02` = `20m`), sedangkan `BarcodeScannerAclAdapter` bertugas mem-parsing frame scanner `WH|SKU|QTY`:

```csharp
// File: src/Belajar.ArchApi/ErpArchDomain.cs
public sealed class InMemoryStockLedgerAdapter : IStockLedgerPort
{
    private readonly ConcurrentDictionary<string, decimal> _stocks = new();

    public InMemoryStockLedgerAdapter()
    {
        _stocks["WH01:RM-STL-01"] = 100m;
        _stocks["WH01:RM-ALU-02"] = 20m;
    }

    public decimal GetAvailableStock(string warehouseCode, string sku)
        => _stocks.GetValueOrDefault($"{warehouseCode}:{sku}", 0m);

    public decimal DeductStock(string warehouseCode, string sku, decimal quantity)
    {
        string key = $"{warehouseCode}:{sku}";
        decimal current = _stocks.GetValueOrDefault(key, 0m);
        decimal remaining = current - quantity;
        _stocks[key] = remaining;
        return remaining;
    }
}

public sealed class BarcodeScannerAclAdapter(IssueMaterialUseCase useCase)
{
    public IssueMaterialResult HandleRawScan(string rawBarcodeFrame)
    {
        string[] parts = rawBarcodeFrame.Split('|', StringSplitOptions.TrimEntries);
        if (parts.Length != 3 || !decimal.TryParse(parts[2], out decimal qty))
        {
            throw new ArgumentException("Format frame barcode scanner tidak valid. Gunakan WH|SKU|QTY.");
        }

        var command = new IssueMaterialCommand(parts[0], parts[1], qty);
        return useCase.Execute(command);
    }
}
```

### Langkah 5 · Menyambungkan Minimal API dan Composition Root di `Program.cs`

`Program.cs` berperan sebagai **Composition Root** sekaligus driving adapter HTTP. Di sini port `IStockLedgerPort` dipasangkan ke implementasi konkret `InMemoryStockLedgerAdapter`, dan exception domain diterjemahkan menjadi HTTP status code yang sesuai standar `ProblemDetails`:

```csharp
// File: src/Belajar.ArchApi/Program.cs
using Belajar.ArchApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<IStockLedgerPort, InMemoryStockLedgerAdapter>();
builder.Services.AddSingleton<IssueMaterialUseCase>();
builder.Services.AddSingleton<BarcodeScannerAclAdapter>();

var app = builder.Build();

app.MapPost("/api/v1/arch/scanner/issue", (ScannerIssueRequest request, BarcodeScannerAclAdapter acl) =>
{
    try
    {
        var result = acl.HandleRawScan(request.RawFrame);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(title: "Frame Scanner Invalid", detail: ex.Message, statusCode: StatusCodes.Status400BadRequest);
    }
    catch (InsufficientStockException ex)
    {
        return Results.Problem(title: "Stok Tidak Mencukupi", detail: ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
    }
});

app.Run();

public sealed record ScannerIssueRequest(string RawFrame);

public partial class Program;
```

Perhatikan deklarasi `public partial class Program;` di baris terakhir. Deklarasi itu diperlukan agar project test dapat mereferensikan `Program` melalui `WebApplicationFactory<Program>`.

### Langkah 6 · Menguji domain secara terisolasi dan endpoint via `WebApplicationFactory`

File `ArchIntegrationTests.cs` membuktikan dua level pengujian sekaligus:

1. `UseCaseDomainDapatDiujiTanpaWebServer`: membuat `FakeStockPort` lokal ber-saldo `50m`, memanggil `IssueMaterialUseCase.Execute` untuk mengambil `15m`, dan memverifikasi sisa stok `35m` tanpa ASP.NET Core sama sekali.
2. `ScannerAclEndpointMengembalikan200Dan422SesuaiStok`: mengirim HTTP `POST` ke `/api/v1/arch/scanner/issue` via `WebApplicationFactory<Program>`, memverifikasi status `200 OK` dengan `RemainingStock == 75m` untuk `"WH01|RM-STL-01|25"`, serta status `422 UnprocessableEntity` saat meminta `50` unit `"WH01|RM-ALU-02|50"` yang stok awalnya hanya `20`.

```csharp
// File: tests/Belajar.ArchApi.Tests/ArchIntegrationTests.cs
public sealed class ArchIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private sealed class FakeStockPort : IStockLedgerPort
    {
        private decimal _stock = 50m;
        public decimal GetAvailableStock(string warehouseCode, string sku) => _stock;
        public decimal DeductStock(string warehouseCode, string sku, decimal quantity) => _stock -= quantity;
    }

    [Fact]
    public void UseCaseDomainDapatDiujiTanpaWebServer()
    {
        var useCase = new IssueMaterialUseCase(new FakeStockPort());
        var result = useCase.Execute(new IssueMaterialCommand("WH01", "RM-STL-01", 15m));
        Assert.Equal(35m, result.RemainingStock);
    }

    [Fact]
    public async Task ScannerAclEndpointMengembalikan200Dan422SesuaiStok()
    {
        using var client = factory.CreateClient();

        var okResponse = await client.PostAsJsonAsync("/api/v1/arch/scanner/issue", new { rawFrame = "WH01|RM-STL-01|25" });
        Assert.Equal(HttpStatusCode.OK, okResponse.StatusCode);

        var body = await okResponse.Content.ReadFromJsonAsync<IssueMaterialResult>();
        Assert.NotNull(body);
        Assert.Equal(75m, body.RemainingStock);

        var lowStockResponse = await client.PostAsJsonAsync("/api/v1/arch/scanner/issue", new { rawFrame = "WH01|RM-ALU-02|50" });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, lowStockResponse.StatusCode);
    }
}
```

### Menjalankan dan menguji

Jalankan skrip verifikasi atau perintah `dotnet test` langsung dari folder modul `35-arsitektur-aplikasi` di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan `dotnet test` secara eksplisit di dalam folder `kode/`:

```powershell
dotnet test .\kode\ErpArch.slnx -c Release
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.ArchApi -> ...\kode\src\Belajar.ArchApi\bin\Release\net10.0\Belajar.ArchApi.dll
  Belajar.ArchApi.Tests -> ...\kode\tests\Belajar.ArchApi.Tests\bin\Release\net10.0\Belajar.ArchApi.Tests.dll
Test run for ...\kode\tests\Belajar.ArchApi.Tests\bin\Release\net10.0\Belajar.ArchApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 703 ms - Belajar.ArchApi.Tests.dll (net10.0)
LULUS ErpArch.slnx
```

## Konvensi & best practice production

Tim backend ASP.NET Core profesional tidak hanya menggambar diagram arsitektur di wiki, tetapi menguncinya di struktur project dan pipeline CI:

1. **Paksakan batas dependensi secara otomatis di CI:** Jangan pernah mengandalkan review manual semata untuk menjaga agar `Domain` tidak mengimpor `Infrastructure` atau `Api`. Tambahkan architecture test (misalnya memakai NetArchTest atau ArchUnitNET) di suite test yang gagal apabila ada tipe di namespace `*.Domain.*` atau `*.Application.*` yang mereferensikan `Microsoft.EntityFrameworkCore`, `Microsoft.AspNetCore.*`, atau `*.Infrastructure.*`.
2. **Definisikan port berdasarkan kebutuhan use case, bukan tabel database:** Hindari membuat port raksasa seperti `IInventoryService` dengan 25 method. Ikuti Interface Segregation Principle (bagian dari [SOLID](../../../05-lampiran/glosarium.md#solid)): setiap use case atau sekelompok use case terkait cukup bergantung pada port ramping seperti `IStockLedgerPort`.
3. **Jaga Composition Root hanya di project host (`Api` / `Worker`):** Hanya `Program.cs` (dan extension method registrasi DI di masing-masing modul) yang boleh mengenal implementasi konkret dari `Infrastructure`. Jangan pernah melakukan `new SqlStockLedgerAdapter(...)` di dalam `Application`.
4. **Gunakan ACL di setiap integrasi protokol eksternal:** Semua payload pihak ketiga—baik string scanner barcode, XML faktur pajak, webhook ekspedisi, maupun respons service legacy WCF—harus berhenti di adapter ACL dan dikonversi menjadi command/DTO internal sebelum menyentuh logika domain.
5. **Pilih Vertical Slice untuk skenario baca dan CRUD sederhana:** Untuk query dashboard, pencarian katalog, atau laporan, hindari memaksa pemanggilan port/repository jika EF Core projection `.Select(...)` atau Dapper di dalam satu slice handler sudah cukup bersih, aman, dan teruji lewat integration test.

> [!IMPORTANT]
> **Di production:** Tegakkan aturan referensi antar-project di file `.csproj` (misalnya `Domain.csproj` tidak boleh memiliki `<ProjectReference>` ke `Infrastructure.csproj`). Compiler .NET dan MSBuild **hanya** menolak *circular reference* secara bawaan—bukan pelanggaran arah dependensi Clean Architecture. Untuk menegakkan arah arsitektur secara otomatis, gunakan architecture test (seperti NetArchTest/ArchUnitNET), Roslyn analyzer, atau target validasi MSBuild khusus di CI.

## Kesalahan umum (anti-pattern)

### 1. Membuat repository generik `IRepository<T>` yang membungkus `DbContext` secara naif

Banyak developer yang baru belajar Clean Architecture merasa wajib membuat interface generik `IRepository<T>` dengan method `GetAll()`, `Find(Expression<Func<T, bool>>)`, `Add()`, dan `SaveChanges()` hanya demi menyembunyikan EF Core:

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public interface IRepository<T> where T : class
{
    IQueryable<T> Query();
    Task<T?> GetByIdAsync(Guid id, CancellationToken ct);
    Task AddAsync(T entity, CancellationToken ct);
}
```

Akibatnya: `DbContext` sendiri sebenarnya sudah mengimplementasikan pola Repository dan Unit of Work (`DbSet<T>` dan `SaveChangesAsync`). Membungkusnya lagi dengan `IRepository<T>` generik yang mengembalikan `IQueryable<T>` justru membocorkan perilaku translator SQL EF Core ke use case (query bisa gagal di runtime saat di-mock dengan `List<T>.AsQueryable()`), sementara versi tanpa `IQueryable<T>` sering memaksa pemuatan seluruh kolom entity sehingga fitur penting seperti projection `.Select(...)`, `.AsNoTracking()`, dan `.AsSplitQuery()` hilang tanpa manfaat nyata.

```csharp
// File: src/Belajar.ArchApi/ErpArchDomain.cs (benar)
public interface IStockLedgerPort
{
    decimal GetAvailableStock(string warehouseCode, string sku);
    decimal DeductStock(string warehouseCode, string sku, decimal quantity);
}
```

> [!WARNING]
> **Jebakan:** Membuat repository generik `IRepository<T>` yang membungkus `DbContext` secara naif di Clean Architecture sering membuat fitur EF Core seperti projection `Select` dan `AsNoTracking` hilang tanpa manfaat nyata. Definisikan port yang spesifik terhadap kebutuhan use case bisnis (`IStockLedgerPort`), dan untuk endpoint baca/laporan gunakan Vertical Slice dengan projection langsung ke DTO.

### 2. Membocorkan format protokol eksternal ke dalam use case domain

Developer sering tergoda menaruh parsing payload mentah langsung di dalam service bisnis agar tidak perlu membuat kelas adapter tambahan:

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public sealed class BadIssueMaterialUseCase(IStockLedgerPort ledgerPort)
{
    public IssueMaterialResult ExecuteFromScanner(string rawFrame)
    {
        string[] parts = rawFrame.Split('|');
        decimal qty = decimal.Parse(parts[2]);
        if (ledgerPort.GetAvailableStock(parts[0], parts[1]) < qty)
        {
            throw new InsufficientStockException("Stok kurang");
        }
        return new IssueMaterialResult(parts[0], parts[1], ledgerPort.DeductStock(parts[0], parts[1], qty));
    }
}
```

Akibatnya: use case inti domain menjadi rapuh terhadap perubahan format perangkat keras atau protokol integrasi. Jika scanner berubah dari delimiter `|` menjadi `;` atau JSON, seluruh test domain ikut rusak. Lebih buruk lagi, komponen lain seperti Work Order produksi yang sudah punya `WarehouseCode`, `Sku`, dan `Quantity` terstruktur terpaksa merangkai string palsu `"WH01|RM-STL-01|25"` hanya untuk memanggil use case ini.

```csharp
// File: src/Belajar.ArchApi/ErpArchDomain.cs (benar)
public sealed class BarcodeScannerAclAdapter(IssueMaterialUseCase useCase)
{
    public IssueMaterialResult HandleRawScan(string rawBarcodeFrame)
    {
        string[] parts = rawBarcodeFrame.Split('|', StringSplitOptions.TrimEntries);
        if (parts.Length != 3 || !decimal.TryParse(parts[2], out decimal qty))
        {
            throw new ArgumentException("Format frame barcode scanner tidak valid. Gunakan WH|SKU|QTY.");
        }

        var command = new IssueMaterialCommand(parts[0], parts[1], qty);
        return useCase.Execute(command);
    }
}
```

### 3. Mengembalikan tipe HTTP (`IResult` / `ActionResult`) dari use case domain

Kesalahan klasik lain saat membangun Clean atau Hexagonal Architecture di ASP.NET Core adalah mengimpor `Microsoft.AspNetCore.Http` di project `Application` agar use case bisa langsung mengembalikan `Results.Ok(...)` atau `Results.UnprocessableEntity(...)`:

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public IResult Execute(IssueMaterialCommand command)
{
    if (command.Quantity <= 0m)
        return Results.BadRequest("Jumlah harus > 0");

    // ...
    return Results.Ok(result);
}
```

Akibatnya: use case `IssueMaterialUseCase` kini terkunci pada HTTP pipeline ASP.NET Core. Ketika besok **PT Jati Rekaan Furnitama** memanggil use case yang sama dari background worker RabbitMQ, gRPC service, atau CLI import, Anda tidak bisa memakainya karena return type-nya terikat ke respons HTTP.

```csharp
// File: src/Belajar.ArchApi/Program.cs (benar — terjemahkan exception domain di adapter HTTP)
app.MapPost("/api/v1/arch/scanner/issue", (ScannerIssueRequest request, BarcodeScannerAclAdapter acl) =>
{
    try
    {
        var result = acl.HandleRawScan(request.RawFrame);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(title: "Frame Scanner Invalid", detail: ex.Message, statusCode: StatusCodes.Status400BadRequest);
    }
    catch (InsufficientStockException ex)
    {
        return Results.Problem(title: "Stok Tidak Mencukupi", detail: ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
    }
});
```

### 4. Mengandalkan `dotnet build` untuk menjaga batas arsitektur

Sebagian tim memecah solusi menjadi `MiniErp.Domain.csproj`, `MiniErp.Application.csproj`, dan `MiniErp.Infrastructure.csproj`, lalu berasumsi bahwa compiler C# otomatis mencegah programmer dari pelanggaran arah dependensi.

```xml
<!-- Contoh pelanggaran di MiniErp.Domain.csproj (salah — tetap lolos dotnet build!) -->
<ItemGroup>
  <ProjectReference Include="..\MiniErp.Infrastructure\MiniErp.Infrastructure.csproj" />
</ItemGroup>
```

Akibatnya: selama tidak ada siklus (`Infrastructure` tidak balik mereferensikan `Domain`), `dotnet build` selesai dengan exit code `0`. Pelanggaran baru disadari berbulan-bulan kemudian ketika seluruh layer sudah saling terikat.

Perbaikannya adalah memverifikasi graf referensi `.csproj` atau assembly di suite test otomatis (seperti pola pada `solusi/latihan-3/ProjectReferenceRuleChecker.cs`) serta memasang architecture test di CI yang menolak setiap referensi dari `Domain` maupun `Application` ke `Infrastructure` dan `Api`.

## Di dunia nyata

Pada sistem ERP manufaktur **PT Jati Rekaan Furnitama**, kode tidak pernah berhenti pada satu pola arsitektur selamanya. Pada fase awal (Milestone M1–M2), seluruh fitur berada dalam satu monolith terstruktur agar tim bisa merilis alur Purchase Order, Goods Receipt, dan saldo stok dengan cepat ke pabrik Jepara. Namun saat memasuki skala operasional penuh (Milestone M3), dua tekanan nyata muncul:

- **Integrasi perangkat keras dan sistem lama:** Gudang Surabaya mengoperasikan handheld barcode scanner dan layanan WCF lama dengan format pesan yang kaku (`WH01|RM-STL-01|25`), sementara bagian pajak harus mengirim faktur ke simulator PJAP Coretax. Dengan membungkus integrasi ini menggunakan **Hexagonal Architecture + Anti-Corruption Layer**, perubahan protokol di gudang atau PJAP tidak pernah memaksa refactor pada perhitungan stok maupun jurnal akuntansi.
- **Kecepatan pengembangan fitur baca vs ketahanan transaksi:** Tim PPIC dan manajemen di Jepara terus meminta variasi laporan baru (rekap kebutuhan material MRP, aging hutang supplier, daftar PO menunggu approval). Menyusun laporan semacam ini sebagai **Vertical Slice** mandiri yang langsung memproyeksikan DTO lewat query SQL/LINQ membuat siklus rilis jauh lebih cepat daripada memaksakan setiap laporan melewati tiga lapis abstraksi, sementara transaksi kritis (`StockBalance`, `WorkOrder`, `PurchaseOrder`) tetap terlindungi di dalam batas Hexagonal/Clean Architecture.

## Latihan

Kerjakan 4 latihan berikut secara berurutan tanpa melihat folder `solusi/` terlebih dahulu. Setiap latihan berupa program C# single-file (.NET 10) yang dapat dijalankan langsung dengan `dotnet run .\<NamaFile>.cs`:

1. **[Dasar] Hexagonal Material Issue:** Buat program console C# yang mendefinisikan port `IStockPort` (`Available`, `Deduct`), implementasi `FakeStockPort` in-memory bersaldo awal `100m`, dan `IssueMaterialUseCase` yang melempar `InvalidOperationException` bila stok kurang. Verifikasi skenario sukses (`100 - 30 = 70`) dan skenario gagal (`80 > 70`). (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
   - *Kriteria selesai:* `dotnet run .\HexagonalMaterialIssue.cs` berjalan tanpa error dan mencetak `LULUS: HexagonalMaterialIssue` dengan seluruh `Debug.Assert` lulus.
2. **[Dasar] Barcode ACL Parser:** Buat fungsi `ParseScannerFrame(string frame)` di batas Anti-Corruption Layer yang mem-parsing format `WH01|RM-STL-01|25` menjadi `record MaterialCommand(string Warehouse, string Sku, decimal Qty)`, serta melempar `ArgumentException` apabila jumlah segmen bukan 3, kuantitas gagal di-parse, atau kuantitas `<= 0`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
   - *Kriteria selesai:* `dotnet run .\BarcodeAclParser.cs` memvalidasi input valid maupun `"BROKEN-FRAME"` dan mencetak `LULUS: BarcodeAclParser`.
3. **[Menengah] Project Reference Rule Checker:** Buat class `ProjectGraph` dan fungsi `IsCleanArchitectureValid(ProjectGraph graph)` yang memeriksa daftar `<ProjectReference>` antar-project `MiniErp.Domain`, `MiniErp.Application`, `MiniErp.Infrastructure`, dan `MiniErp.Api`. Fungsi harus mengembalikan `false` jika `MiniErp.Domain` atau `MiniErp.Application` mereferensikan `MiniErp.Infrastructure` atau `MiniErp.Api`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
   - *Kriteria selesai:* `dotnet run .\ProjectReferenceRuleChecker.cs` meluluskan graf yang valid, menolak graf saat `MiniErp.Domain` mereferensikan `MiniErp.Infrastructure`, dan mencetak `LULUS: ProjectReferenceRuleChecker`.
4. **[Tantangan] Vertical Slice PO Handler:** Gabungkan `CreatePoRequest`, validasi input (`SupplierCode` tidak kosong, `Qty > 0`), `CreatePoResponse`, dan handler `CreatePurchaseOrderSlice.Handle(...)` dalam satu vertical slice mandiri tanpa port eksternal, lalu uji kasus valid (`Status == "DRAFT"`) dan kasus tidak valid (`ArgumentException`). (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))
   - *Kriteria selesai:* `dotnet run .\VerticalSlicePoHandler.cs` memverifikasi pembuatan PO valid serta penolakan input invalid dan mencetak `LULUS: VerticalSlicePoHandler`.

## Ringkasan

- **Layered Architecture klasik** sederhana di awal, tetapi membuat logika bisnis bergantung langsung pada database dan ORM sehingga sulit diuji tanpa database.
- **Clean Architecture** membalik arah dependensi melalui Dependency Rule: `Domain` dan `Application` tidak boleh mereferensikan `Infrastructure` atau `Api`.
- **Hexagonal Architecture (Ports & Adapters)** mengisolasi inti domain di balik port (`IStockLedgerPort`) dan melindungi domain dari protokol eksternal menggunakan **Anti-Corruption Layer** (`BarcodeScannerAclAdapter`).
- **Compiler .NET (`dotnet build`) tidak otomatis menegakkan aturan Clean Architecture**—MSBuild hanya menolak *circular reference*, sehingga pelanggaran arah dependensi harus dicegah dengan architecture test atau analyzer di CI.
- **Vertical Slice Architecture** ideal untuk fitur baca, laporan, dan endpoint mandiri dengan kompleksitas rendah, tanpa perlu `MediatR` maupun `AutoMapper` yang berlisensi komersial.
- Gabungkan **Hexagonal/Clean** untuk modul transaksi inti dan **Vertical Slice** untuk query/fitur sederhana di dalam satu modular monolith, lalu catat alasannya di **ADR**.

## Referensi resmi

- [Common web application architectures (.NET Application Architecture Guides)](https://learn.microsoft.com/en-us/dotnet/architecture/modern-web-apps-azure/common-web-application-architectures)
- [Minimal APIs overview in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/overview)
- [Integration tests in ASP.NET Core (`WebApplicationFactory`)](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests)
- [Hexagonal Architecture — Alistair Cockburn](https://alistair.cockburn.us/hexagonal-architecture/)
- [Bounded Context & Anti-Corruption Layer — Martin Fowler](https://martinfowler.com/bliki/BoundedContext.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur — Milestone M3](../../capstone-erp-manufaktur/README.md):

- [ ] Struktur solusi direfaktor menjadi modular monolith (`M3-F01`): satu project atau batas modul jelas per bounded context (`MasterData`, `Purchasing`, `Inventory`, `Production`, `Sales`, `Tax`, `Accounting`) dengan kontrak publik terpisah dari internal.
- [ ] Domain dan Application inti tidak memiliki `<ProjectReference>` ke `Infrastructure` atau `Api`, dan dilindungi oleh architecture test otomatis di CI.
- [ ] Integrasi eksternal (seperti adapter handheld barcode scanner gudang Surabaya) diisolasi di belakang Anti-Corruption Layer sehingga format protokol luar tidak masuk ke use case domain.
- [ ] Keputusan pemilihan pola (Hexagonal/Clean vs Vertical Slice per modul) terdokumentasi di `docs/adr/`.

---

← [34 · File, Dokumen & Notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [36 · Domain-Driven Design](../36-domain-driven-design/README.md) →
