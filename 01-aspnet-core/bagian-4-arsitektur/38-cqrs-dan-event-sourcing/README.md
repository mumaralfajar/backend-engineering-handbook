# Modul 38 — CQRS & Event Sourcing di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 37 · Modular Monolith](../37-modular-monolith/README.md)

Di fase awal pengembangan ERP **PT Jati Rekaan Furnitama**, satu model entitas dan satu `DbContext` sudah cukup untuk melayani pencatatan stok maupun halaman laporan. Namun ketika gudang bahan baku di Jepara dan gudang distribusi di Surabaya beroperasi bersamaan, kebutuhan antara jalur penulisan transaksi dan jalur pembacaan dashboard mulai bertolak belakang. Proses penerimaan barang dari supplier menuntut validasi aturan bisnis yang ketat, penguncian baris stok agar saldo tidak rusak oleh request paralel, dan pencatatan jejak audit yang utuh. Di sisi lain, tim PPIC dan manajer produksi membutuhkan dashboard yang memuat ringkasan per SKU dalam hitungan milidetik: saldo tersedia, total penerimaan hari ini, jumlah transaksi masuk, dan nomor purchase order terakhir.

Modul ini membedah dua pola arsitektur yang sering dipasangkan namun memiliki tingkat kompleksitas berbeda: [CQRS](../../../05-lampiran/glosarium.md#cqrs) (*Command Query Responsibility Segregation*) dan [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing). Anda akan membangun pemisahan command dan query secara eksplisit di ASP.NET Core 10 tanpa bergantung pada library mediator berlisensi komersial, merancang [Read Model](../../../05-lampiran/glosarium.md#read-model) dashboard PPIC yang diperbarui lewat [Projection](../../../05-lampiran/glosarium.md#projection), memahami mekanisme *append-only event stream* beserta [Snapshot](../../../05-lampiran/glosarium.md#snapshot), serta menimbang secara jujur kapan cukup berhenti di CQRS ringan dan kapan Event Sourcing penuh benar-benar layak dibayar kompleksitasnya.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memisahkan jalur penulisan (*command*) dan jalur pembacaan (*query*) menggunakan interface handler eksplisit (`ICommandHandler<TCommand, TResult>` dan `IQueryHandler<TQuery, TResult>`) yang di-register ke dependency injection container bawaan ASP.NET Core tanpa library pihak ketiga berlisensi komersial.
2. Merancang [Read Model](../../../05-lampiran/glosarium.md#read-model) yang didenormalisasi khusus untuk kebutuhan tampilan dashboard PPIC dan memperbaruinya melalui projector dari [Domain Event](../../../05-lampiran/glosarium.md#domain-event).
3. Membedakan konsistensi transaksional langsung pada sisi tulis dengan [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency) pada sisi baca, termasuk merancang projector yang aman terhadap pengiriman event berulang ([Idempotency](../../../05-lampiran/glosarium.md#idempotency)).
4. Menerapkan model penyimpanan *append-only event stream* untuk merekonstruksi saldo stok secara deterministik melalui *replay* dan mempercepat proses rehidrasi menggunakan [Snapshot](../../../05-lampiran/glosarium.md#snapshot).
5. Mengevaluasi trade-off antara arsitektur CRUD tunggal, CQRS ringan dengan read model terpisah, dan Event Sourcing penuh agar tidak menerapkan Event Sourcing secara berlebihan pada master data yang tidak membutuhkannya.

## Konsep

### Masalah yang diselesaikan

Pada sistem ERP manufaktur yang sudah melewati tahap prototipe, beban baca dan beban tulis memiliki bentuk data, pola akses, serta kebutuhan konsistensi yang sangat berbeda. Memaksa keduanya memakai satu model tabel dan satu jalur kode yang sama menimbulkan tiga gesekan nyata di production:

1. **Ketidakcocokan bentuk data (*impedance mismatch*):** Saat staf gudang mencatat penerimaan bahan baku (`ReceiveGoodsCommand`), sistem hanya perlu memverifikasi bahwa jumlah barang bernilai positif, memastikan SKU valid, dan memperbarui saldo stok secara atomik. Sebaliknya, ketika perencana PPIC membuka dashboard pemantauan material, tampilan membutuhkan kolom agregat seperti total barang masuk hari ini, frekuensi penerimaan, dan nomor PO terakhir. Jika dashboard memaksa query langsung ke tabel transaksi mentah dengan `JOIN` dan `GROUP BY` setiap beberapa detik, query baca akan bersaing memperebutkan *lock* dan I/O dengan transaksi tulis yang sedang berlangsung.
2. **Over-fetching dan kebocoran aturan domain:** Model domain tulis penuh dengan invariant, validasi state, dan koleksi anak yang diperlukan untuk menjaga konsistensi bisnis. Memakai entity domain yang sama untuk endpoint `GET` sering memaksa developer menambahkan banyak properti navigasi atau membuka setter publik demi kebutuhan serialisasi JSON, yang justru melemahkan enkapsulasi domain.
3. **Keterbatasan audit berbasis state terakhir:** Pada tabel relasional konvensional yang hanya menyimpan kolom `OnHand = 145`, Anda tahu berapa saldo saat ini, tetapi Anda kehilangan konteks *bagaimana* saldo itu terbentuk kecuali Anda memelihara tabel histori terpisah secara disiplin.

> [!NOTE]
> Proyek latihan di folder `kode/` modul ini menggunakan penyimpanan in-memory (`ConcurrentDictionary`) dan pemanggilan projector secara langsung di dalam proses yang sama (*in-process simulation lab*) agar fokus pada mekanisme pola CQRS tanpa keharusan menyalakan database eksternal atau message broker. Di lingkungan production terdistribusi, sisi tulis dan sisi baca dipisahkan secara fisik melalui database relasional, [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern), serta message broker seperti RabbitMQ atau Azure Service Bus.

### CQRS tanpa library berbayar: Command, Query, dan Handler eksplisit

[CQRS](../../../05-lampiran/glosarium.md#cqrs) adalah prinsip desain yang memisahkan model dan jalur eksekusi untuk operasi yang mengubah state (**Command**) dari operasi yang hanya membaca data (**Query**). Prinsip ini berakar dari *Command-Query Separation* (CQS) yang dirumuskan Bertrand Meyer: sebuah method seharusnya mengubah state tanpa mengembalikan data domain yang kompleks, atau mengembalikan data tanpa mengubah state apa pun. CQRS membawa gagasan tersebut ke level arsitektur aplikasi dengan menyediakan model data, handler, bahkan bila perlu mekanisme penyimpanan yang berbeda antara sisi tulis dan sisi baca.

Dalam praktiknya, sebuah **Command** merepresentasikan niat bisnis yang spesifik, misalnya `ReceiveGoodsCommand(Sku, Quantity, PoNumber)`. Command diberi nama dengan kata kerja imperatif karena ia meminta sistem melakukan suatu perubahan dan berpotensi ditolak oleh validasi domain. Sebaliknya, sebuah **Query** seperti `GetPpicDashboardQuery(Sku)` hanya membawa parameter filter untuk mengambil proyeksi data yang sudah siap konsumsi (`PpicDashboardView`) tanpa efek samping.

Di ekosistem .NET selama bertahun-tahun, banyak tim otomatis memasang MediatR untuk mengimplementasikan CQRS. Namun, mulai **MediatR v13+**, skema lisensinya berubah menjadi lisensi komersial/ganda berbayar untuk penggunaan skala tertentu (sama seperti AutoMapper). Ketergantungan pada mediator berbasis *reflection* juga menyembunyikan alur eksekusi: saat Anda menekan *Go to Definition* pada pemanggilan `mediator.Send(cmd)` di IDE, Anda tidak langsung melompat ke implementasi handler-nya, melainkan berhenti di interface generik.

Untuk sebagian besar aplikasi ASP.NET Core—termasuk ERP **PT Jati Rekaan Furnitama**—kita tidak membutuhkan library mediator eksternal sama sekali. Cukup definisikan dua interface tipis dengan variansi generik (`in` untuk input, `out` untuk output) dan daftarkan handler-nya secara eksplisit ke DI container bawaan ASP.NET Core:

```csharp
// File: kode/src/Belajar.CqrsApi/ErpCqrsPipeline.cs
public interface ICommandHandler<in TCommand, out TResult>
{
    TResult Handle(TCommand command);
}

public interface IQueryHandler<in TQry, out TResult>
{
    TResult Handle(TQry query);
}
```

*(Catatan: pada proyek `kode/`, parameter tipe generik pada `IQueryHandler` ditulis `IQueryHandler<in TQuery, out TResult>`.)*

Mengapa pendekatan interface eksplisit ini lebih unggul untuk codebase tim? Pertama, nol biaya lisensi dan nol risiko perubahan lisensi pihak ketiga di masa depan. Kedua, endpoint Minimal API atau controller langsung menerima `ICommandHandler<ReceiveGoodsCommand, ReceiveGoodsResult>` melalui parameter injection sehingga dependensi terlihat jelas di signature endpoint dan mudah dilacak saat debugging. Ketiga, jika Anda kelak membutuhkan *cross-cutting concern* seperti logging, validasi, atau pengukuran durasi eksekusi, Anda cukup membungkus handler dengan pola *decorator* standar di DI container atau menggunakan Endpoint Filter bawaan ASP.NET Core.

Diagram berikut memperlihatkan alur pemisahan jalur tulis dan jalur baca pada sistem penerimaan barang **PT Jati Rekaan Furnitama**:

```mermaid
flowchart LR
    CMD["POST /api/v1/cqrs/goods-receipt"] --> CH["ReceiveGoodsCommandHandler"]
    CH -- "Update saldo stok" --> WS["Write Store"]
    CH -- "GoodsReceivedEvent" --> PROJ["PpicDashboardProjector"]
    PROJ --> RM["Read Model: PpicDashboardView"]
    QRY["GET /api/v1/cqrs/dashboard/ppic/{sku}"] --> QH["GetPpicDashboardQueryHandler"]
    QH --> RM
```

Perhatikan arah panah pada diagram tersebut: jalur `POST` hanya berinteraksi dengan `ReceiveGoodsCommandHandler` yang menjaga validitas mutasi pada `Write Store`, lalu memicu pembaruan ke `Read Model`. Sementara jalur `GET` melalui `GetPpicDashboardQueryHandler` hanya menyentuh `Read Model` yang sudah terstruktur sesuai kebutuhan UI PPIC, tanpa pernah membaca atau mengunci `Write Store`.

### Read Model, Projector, dan Eventual Consistency

[Read Model](../../../05-lampiran/glosarium.md#read-model) adalah representasi data yang dirancang khusus untuk melayani satu atau beberapa skenario pembacaan secepat mungkin. Berbeda dari tabel transaksi yang dinormalisasi ke bentuk normal ketiga (*3NF*) guna mencegah duplikasi data tulis, read model justru sengaja **didenormalisasi**. Kolom-kolom hasil perhitungan seperti `TotalReceivedToday`, `ReceiptCount`, dan `LastPoNumber` disimpan dalam bentuk jadi di `PpicDashboardView` agar endpoint `GET` cukup melakukan satu kali lookup berdasarkan kunci `Sku` dengan kompleksitas konstan tanpa agregasi ulang.

Komponen yang bertugas menerjemahkan event bisnis menjadi pembaruan pada read model disebut **Projector** (prosesnya disebut [Projection](../../../05-lampiran/glosarium.md#projection)). Di dalam `ErpCqrsPipeline.cs`, `PpicDashboardProjector` mendengarkan `GoodsReceivedEvent` dan memperbarui entri dashboard untuk SKU terkait secara atomik:

```csharp
// File: kode/src/Belajar.CqrsApi/ErpCqrsPipeline.cs
public sealed class PpicDashboardProjector(ErpCqrsStore store)
{
    public void Project(GoodsReceivedEvent ev)
    {
        store.ReadDashboard.AddOrUpdate(
            ev.Sku,
            _ => new PpicDashboardView(ev.Sku, ev.BalanceAfter, ev.Quantity, 1, ev.PoNumber),
            (_, existing) => existing with
            {
                CurrentStock = ev.BalanceAfter,
                TotalReceivedToday = existing.TotalReceivedToday + ev.Quantity,
                ReceiptCount = existing.ReceiptCount + 1,
                LastPoNumber = ev.PoNumber
            });
    }
}
```

Terdapat dua strategi menjalankan projector, masing-masing dengan konsekuensi arsitektural yang berbeda:

1. **Proyeksi sinkron (in-process):** Projector dipanggil langsung di dalam cakupan eksekusi command (atau di dalam transaksi database yang sama sebelum `Commit`). Keuntungannya, begitu respons HTTP `200 OK` kembali ke client, read model dijamin sudah memuat data terbaru (*strong consistency*). Kelemahannya, setiap penambahan read model baru akan memperpanjang latensi endpoint tulis dan mengikat ketersediaan jalur tulis pada keberhasilan pembaruan read model.
2. **Proyeksi asinkron (eventual consistency):** Command handler hanya menyimpan perubahan state tulis beserta catatan event ke tabel *Outbox* di dalam satu transaksi database. Worker terpisah atau message broker kemudian mengirim event tersebut ke satu atau banyak projector di latar belakang. Keuntungannya, jalur tulis tetap sangat cepat dan terisolasi dari gangguan pada sistem pelaporan atau search index. Konsekuensinya adalah [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency): ada jeda waktu—biasanya puluhan milidetik hingga beberapa detik—antara selesainya transaksi barang masuk dan munculnya angka baru di layar dashboard PPIC.

Dalam mode asinkron, pengiriman pesan di jaringan bersifat *at-least-once delivery*. Artinya, event yang sama bisa terkirim dua kali apabila worker mengalami restart tepat setelah memproses pesan namun sebelum mengirim *acknowledgement* ke broker. Jika projector sekadar menambahkan `ReceiptCount + 1` tanpa memeriksa apakah `ev.EventId` sudah pernah diproses, angka penerimaan barang di dashboard akan tercatat ganda. Oleh karena itu, projector di production wajib bersifat **idempotent**, misalnya dengan menyimpan daftar `EventId` yang telah diproses atau memanfaatkan nomor versi berurutan dari stream event.

### Event Sourcing: Append-Only Stream, Rehidrasi, dan Optimistic Concurrency

Banyak developer menyamakan CQRS dengan Event Sourcing, padahal keduanya adalah konsep yang terpisah. Anda dapat menerapkan CQRS tanpa Event Sourcing (memakai tabel relasional biasa sebagai [Source of Truth](../../../05-lampiran/glosarium.md#source-of-truth) tulis, seperti pada `Belajar.CqrsApi`), dan Anda juga bisa menggunakan Event Sourcing di sisi tulis lalu memproyeksikannya ke read model melalui CQRS.

Pada pendekatan konvensional (*state-based persistence*), database hanya menyimpan potret terakhir dari sebuah entitas. Jika stok awal SKU `RM-STL-01` adalah `100`, lalu bertambah `50`, kemudian berkurang `35`, kolom `Balance` di database langsung ditimpa menjadi `115`. Informasi bahwa pernah terjadi penambahan `50` dan pengurangan `35` hilang kecuali Anda membangun tabel audit terpisah.

Sebaliknya, [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing) menjadikan **urutan kejadian (event)** sebagai sumber kebenaran utama. State tidak pernah ditimpa (`UPDATE`) atau dihapus (`DELETE`). Setiap perubahan bisnis yang valid dicatat sebagai fakta yang tidak dapat diubah (*immutable*) ke dalam penyimpanan *append-only* bernama **Event Store**. Untuk menghitung saldo terkini suatu SKU, aplikasi membaca seluruh stream event milik SKU tersebut secara berurutan dan menerapkannya satu per satu ke state awal—proses ini disebut **rehidrasi** (*rehydration*) atau *replay*:

```mermaid
flowchart LR
    E1["v1: StockInitialized (100)"] --> E2["v2: StockAdded (+50)"]
    E2 --> E3["v3: StockDeducted (-35)"]
    E3 --> R["Replay Deterministik"]
    R --> S["Saldo Terkini: 115"]
```

Perhatikan bagaimana mekanisme ini bekerja pada kode solusi latihan 3 (`StockEventStoreReplay.cs`). Setiap event direpresentasikan sebagai `record` turunan tipe abstrak `StockEvent`, dan fungsi `replay` mengolahnya dengan `switch` expression yang deterministik tanpa efek samping eksternal (tidak memanggil `DateTime.UtcNow`, tidak menghasilkan `Guid.NewGuid()`, dan tidak melakukan panggilan jaringan):

```csharp
// File: solusi/latihan-3/StockEventStoreReplay.cs
List<StockEvent> stream =
[
    new StockInitialized(100m),
    new StockAdded(50m),
    new StockDeducted(35m)
];

decimal balance = 0m;
foreach (var ev in stream)
{
    balance = ev switch
    {
        StockInitialized init => init.OpeningQty,
        StockAdded add => balance + add.Qty,
        StockDeducted sub => balance - sub.Qty,
        _ => balance
    };
}
```

Ketika dua staf gudang secara bersamaan mencoba mengurangi stok untuk SKU yang sama, Event Sourcing melindungi konsistensi data menggunakan **Optimistic Concurrency** berbasis nomor versi stream (`ExpectedVersion`). Misalkan stream `RM-STL-01` saat ini berada di versi `3`. Kedua request membaca stream hingga versi `3` dan menghitung bahwa saldo cukup. Request pertama menulis event baru dengan syarat `ExpectedVersion == 3`; operasi berhasil dan versi stream naik menjadi `4`. Ketika request kedua mencoba menulis event-nya dengan `ExpectedVersion == 3`, Event Store menolak penulisan tersebut karena versi aktual sudah berubah menjadi `4`. Dengan mekanisme ini, Event Store menjamin tidak ada *lost update* tanpa harus mengunci tabel dalam waktu lama.

Kelebihan utama Event Sourcing meliputi:
- **Jejak audit lengkap secara alami:** Setiap perubahan memiliki konteks bisnis ("siapa, kapan, karena dokumen PO atau WO nomor berapa"), bukan sekadar perubahan angka mentah.
- **Time-travel debugging dan proyeksi ulang:** Jika tim PPIC baru meminta metrik baru enam bulan setelah sistem berjalan—misalnya rata-rata waktu tunggu antar penerimaan—Anda dapat membuat projector baru dan memutar ulang seluruh event historis dari awal untuk mengisi read model baru secara akurat.

Namun, Event Sourcing juga membawa beban teknik yang nyata:
- **Evolusi skema (*upcasting*):** Format event yang disimpan dua tahun lalu tidak boleh diubah paksa di database, sehingga aplikasi harus mampu membaca versi skema event lama (*v1*) dan mengonversinya di memori ke versi terbaru (*v2*) saat replay.
- **Query lintas aggregate sulit:** Anda tidak bisa langsung menjalankan `SELECT * FROM Events WHERE Balance < ReorderPoint` karena saldo tidak disimpan sebagai kolom tunggal di event store. Anda **wajib** memiliki read model proyeksi (CQRS) untuk kebutuhan pencarian dan filter tersebut.

### Snapshot dan Kapan TIDAK Memakai Event Sourcing

Jika sebuah SKU kayu jati atau sekrup di pabrik **PT Jati Rekaan Furnitama** mengalami 50.000 mutasi dalam dua tahun, memutar ulang seluruh 50.000 event setiap kali ada command masuk akan membuat latensi endpoint meroket dan membebani memori. Solusinya adalah [Snapshot](../../../05-lampiran/glosarium.md#snapshot).

Snapshot adalah penyimpanan berkala dari hasil agregasi state pada nomor versi tertentu (misalnya setiap 100 event, atau secara periodik di akhir hari). Saat melakukan rehidrasi, sistem cukup mengambil snapshot terakhir yang tersedia—katakanlah pada `Version = 2` dengan `Balance = 150m`—lalu hanya membaca dan memutar ulang event yang memiliki nomor versi lebih besar daripada versi snapshot tersebut (`Version > snapshot.Version`). Jika snapshot hilang atau korup, snapshot selalu bisa dihapus dan dibangun ulang dari stream event aslinya karena snapshot hanyalah cache optimasi, bukan sumber kebenaran.

```csharp
// File: solusi/latihan-4/InventorySnapshotRehydrator.cs
var snapshot = new StockSnapshot(Version: 2, Balance: 150m);
List<StoredStockEvent> stream =
[
    new(1, 100m),
    new(2, 50m),
    new(3, -30m)
];

decimal balance = snapshot.Balance;
int replayed = 0;
foreach (var ev in stream.Where(e => e.Version > snapshot.Version))
{
    balance += ev.Delta;
    replayed++;
}
```

Lantas, kapan Anda **tidak boleh** memakai Event Sourcing penuh? Jangan memaksakan Event Sourcing untuk seluruh modul di sistem ERP hanya karena terdengar canggih. Pada modul *Master Data* seperti daftar `Supplier`, `Customer`, `Warehouse`, atau `Item`, perubahan atribut seperti alamat atau nomor telepon bersifat CRUD biasa; tabel relasional plus tabel audit log sederhana jauh lebih mudah dipelihara, mudah di-query, dan ramah terhadap regulasi penghapusan data pribadi (seperti hak penghapusan data di UU PDP).

Tabel berikut merangkum kapan harus memilih masing-masing pendekatan:

| Pendekatan | Sumber Kebenaran | Kompleksitas | Cocok untuk |
|---|---|---|---|
| **CRUD Tunggal** | Tabel relasional tunggal | Rendah | Master data (`Supplier`, `Item`, `Warehouse`), konfigurasi sistem |
| **CQRS Ringan + Read Model** | Tabel relasional tulis + proyeksi read model | Menengah | Dashboard PPIC, laporan penjualan, daftar PO dengan banyak filter |
| **Full Event Sourcing + CQRS** | Append-only Event Store + snapshot + proyeksi | Tinggi | Buku besar akuntansi, mutasi saldo stok beraudit ketat, alur persetujuan kompleks |

Pada proyek `kode/` modul ini—maupun pada fitur `M3-F03` di **PT Jati Rekaan Furnitama**—kita menggunakan pola **CQRS Ringan**: state tulis tetap disimpan secara langsung (`WriteStocks`), sementara domain event (`GoodsReceivedEvent`) diterbitkan untuk memperbarui read model dashboard PPIC (`ReadDashboard`).

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek nyata di folder `kode/` yang mengimplementasikan pemisahan Command dan Query tanpa dependency mediator komersial, lengkap dengan endpoint Minimal API dan integration test menggunakan `WebApplicationFactory<Program>`.

### Langkah 1 · Memahami struktur proyek dan dependency

Struktur proyek di `kode/` sengaja dibuat ringkas agar seluruh alur CQRS terlihat dalam satu pandangan:

```text
kode/
├── ErpCqrs.slnx
├── README.md
├── uji.ps1
├── src/
│   └── Belajar.CqrsApi/
│       ├── Belajar.CqrsApi.csproj
│       ├── ErpCqrsPipeline.cs
│       └── Program.cs
└── tests/
    └── Belajar.CqrsApi.Tests/
        ├── Belajar.CqrsApi.Tests.csproj
        └── CqrsIntegrationTests.cs
```

Periksa file proyek API untuk memastikan target framework dan aturan kompilasi ketat telah aktif, serta tidak ada package pihak ketiga berlisensi komersial seperti MediatR atau AutoMapper:

```xml
<!-- File: kode/src/Belajar.CqrsApi/Belajar.CqrsApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Dengan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` dan `<Nullable>enable</Nullable>`, compiler .NET 10 akan memaksa kita menangani potensi `null` (seperti hasil pencarian SKU yang tidak ditemukan pada query dashboard) secara eksplisit sejak tahap kompilasi.

### Langkah 2 · Mendefinisikan kontrak Command, Query, dan Store in-memory

Di dalam `ErpCqrsPipeline.cs`, kita mendefinisikan kontrak handler generik beserta tipe data *immutable* (`sealed record`) untuk command, result, event, query, dan read model:

```csharp
// File: kode/src/Belajar.CqrsApi/ErpCqrsPipeline.cs
using System.Collections.Concurrent;

namespace Belajar.CqrsApi;

public interface ICommandHandler<in TCommand, out TResult>
{
    TResult Handle(TCommand command);
}

public interface IQueryHandler<in TQuery, out TResult>
{
    TResult Handle(TQuery query);
}

public sealed record ReceiveGoodsCommand(string Sku, decimal Quantity, string PoNumber);
public sealed record ReceiveGoodsResult(string EventId, string Sku, decimal UpdatedStock);
public sealed record GoodsReceivedEvent(string EventId, string Sku, decimal Quantity, decimal BalanceAfter, string PoNumber);

public sealed record GetPpicDashboardQuery(string Sku);
public sealed record PpicDashboardView(string Sku, decimal CurrentStock, decimal TotalReceivedToday, int ReceiptCount, string LastPoNumber);
```

Perhatikan penggunaan tipe `decimal` untuk `Quantity`, `UpdatedStock`, `BalanceAfter`, `CurrentStock`, dan `TotalReceivedToday`. Sesuai konvensi ERP manufaktur, kuantitas dan nilai stok tidak boleh memakai `double` atau `float` karena kesalahan pembulatan biner dapat menyebabkan selisih saldo saat rekonsiliasi stok opname.

Selanjutnya, `ErpCqrsStore` bertindak sebagai simulator penyimpanan terpisah antara sisi tulis (`WriteStocks`) dan sisi baca (`ReadDashboard`) menggunakan `ConcurrentDictionary` agar thread-safe saat diakses bersamaan oleh HTTP request paralel:

```csharp
// File: kode/src/Belajar.CqrsApi/ErpCqrsPipeline.cs
public sealed class ErpCqrsStore
{
    public ConcurrentDictionary<string, decimal> WriteStocks { get; } = new();
    public ConcurrentDictionary<string, PpicDashboardView> ReadDashboard { get; } = new();

    public ErpCqrsStore()
    {
        WriteStocks["RM-STL-01"] = 100m;
        ReadDashboard["RM-STL-01"] = new PpicDashboardView("RM-STL-01", 100m, 0m, 0, "-");
    }
}
```

Data awal menyemai SKU `RM-STL-01` dengan saldo awal `100m` di kedua penyimpanan agar pengujian integrasi dapat langsung memverifikasi penambahan stok dari nilai dasar tersebut.

### Langkah 3 · Mengimplementasikan Handler dan Projector

`ReceiveGoodsCommandHandler` bertanggung jawab memvalidasi invariant bisnis (kuantitas penerimaan harus lebih besar dari nol), memperbarui saldo pada sisi tulis secara atomik melalui `AddOrUpdate`, membuat identitas event unik, lalu meneruskan `GoodsReceivedEvent` ke `PpicDashboardProjector`:

```csharp
// File: kode/src/Belajar.CqrsApi/ErpCqrsPipeline.cs
public sealed class ReceiveGoodsCommandHandler(ErpCqrsStore store, PpicDashboardProjector projector)
    : ICommandHandler<ReceiveGoodsCommand, ReceiveGoodsResult>
{
    public ReceiveGoodsResult Handle(ReceiveGoodsCommand command)
    {
        if (command.Quantity <= 0m)
        {
            throw new ArgumentException("Jumlah penerimaan harus positif.");
        }

        decimal updated = store.WriteStocks.AddOrUpdate(
            command.Sku,
            command.Quantity,
            (_, current) => current + command.Quantity);

        string eventId = Guid.NewGuid().ToString("N");
        projector.Project(new GoodsReceivedEvent(eventId, command.Sku, command.Quantity, updated, command.PoNumber));
        return new ReceiveGoodsResult(eventId, command.Sku, updated);
    }
}

public sealed class GetPpicDashboardQueryHandler(ErpCqrsStore store)
    : IQueryHandler<GetPpicDashboardQuery, PpicDashboardView?>
{
    public PpicDashboardView? Handle(GetPpicDashboardQuery query)
        => store.ReadDashboard.GetValueOrDefault(query.Sku);
}
```

Di sisi pembacaan, `GetPpicDashboardQueryHandler` tidak memiliki dependensi ke `WriteStocks` maupun `PpicDashboardProjector`. Ia hanya membaca kamus `ReadDashboard` dan mengembalikan `PpicDashboardView?` (nullable) apabila SKU yang diminta belum pernah terdaftar.

### Langkah 4 · Mengekspos endpoint Minimal API dan registrasi DI

Pada `Program.cs`, seluruh komponen didaftarkan ke `IServiceCollection` tanpa *assembly scanning* yang tersembunyi. Karena `ErpCqrsStore` adalah penyimpanan in-memory yang harus bertahan lintas request selama aplikasi berjalan, store beserta handler didaftarkan sebagai `Singleton`:

```csharp
// File: kode/src/Belajar.CqrsApi/Program.cs
using Belajar.CqrsApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<ErpCqrsStore>();
builder.Services.AddSingleton<PpicDashboardProjector>();
builder.Services.AddSingleton<ICommandHandler<ReceiveGoodsCommand, ReceiveGoodsResult>, ReceiveGoodsCommandHandler>();
builder.Services.AddSingleton<IQueryHandler<GetPpicDashboardQuery, PpicDashboardView?>, GetPpicDashboardQueryHandler>();

var app = builder.Build();

app.MapPost("/api/v1/cqrs/goods-receipt", (
    ReceiveGoodsCommand cmd,
    ICommandHandler<ReceiveGoodsCommand, ReceiveGoodsResult> handler) =>
{
    try
    {
        return Results.Ok(handler.Handle(cmd));
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(title: "Command Invalid", detail: ex.Message, statusCode: StatusCodes.Status400BadRequest);
    }
});

app.MapGet("/api/v1/cqrs/dashboard/ppic/{sku}", (
    string sku,
    IQueryHandler<GetPpicDashboardQuery, PpicDashboardView?> handler) =>
{
    var view = handler.Handle(new GetPpicDashboardQuery(sku));
    return view is not null ? Results.Ok(view) : Results.NotFound();
});

app.Run();

public partial class Program;
```

Deklarasi `public partial class Program;` di baris terakhir diperlukan agar proyek test `Belajar.CqrsApi.Tests` dapat me-bootstrap aplikasi secara penuh di memori melalui `WebApplicationFactory<Program>`.

### Langkah 5 · Menguji alur Command ke Read Model

Integration test pada `CqrsIntegrationTests.cs` mengirimkan HTTP `POST` berisi perintah penerimaan barang sebesar `45m` untuk `RM-STL-01` dengan nomor `PO-2026-088`, lalu melakukan `GET` ke endpoint dashboard PPIC untuk memastikan read model telah terproyeksi dengan benar (`100 + 45 = 145`):

```csharp
// File: kode/tests/Belajar.CqrsApi.Tests/CqrsIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.CqrsApi.Tests;

public sealed class CqrsIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task CommandPenerimaanBarangMemproyeksikanReadModelDashboardPpic()
    {
        using var client = factory.CreateClient();

        var cmdRes = await client.PostAsJsonAsync("/api/v1/cqrs/goods-receipt", new
        {
            sku = "RM-STL-01",
            quantity = 45m,
            poNumber = "PO-2026-088"
        });
        Assert.Equal(HttpStatusCode.OK, cmdRes.StatusCode);

        var view = await client.GetFromJsonAsync<PpicDashboardView>("/api/v1/cqrs/dashboard/ppic/RM-STL-01");
        Assert.NotNull(view);
        Assert.Equal(145m, view.CurrentStock);
        Assert.Equal(45m, view.TotalReceivedToday);
        Assert.Equal(1, view.ReceiptCount);
        Assert.Equal("PO-2026-088", view.LastPoNumber);
    }
}
```

### Menjalankan dan menguji

Buka terminal PowerShell di direktori modul `38-cqrs-dan-event-sourcing`, lalu jalankan skrip pengujian atau perintah `dotnet test` secara langsung:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan langsung solution-nya dalam konfigurasi Release:

```powershell
dotnet test .\kode\ErpCqrs.slnx -c Release
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.CqrsApi -> ...\kode\src\Belajar.CqrsApi\bin\Release\net10.0\Belajar.CqrsApi.dll
  Belajar.CqrsApi.Tests -> ...\kode\tests\Belajar.CqrsApi.Tests\bin\Release\net10.0\Belajar.CqrsApi.Tests.dll
Test run for ...\kode\tests\Belajar.CqrsApi.Tests\bin\Release\net10.0\Belajar.CqrsApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 732 ms - Belajar.CqrsApi.Tests.dll (net10.0)
LULUS ErpCqrs.slnx
```

## Konvensi & best practice production

Saat memindahkan pola dari simulasi in-memory di `kode/` ke aplikasi production ASP.NET Core dengan SQL Server atau PostgreSQL, perhatikan konvensi berikut:

1. **Gunakan lifetime `Scoped` dan method `async` untuk database nyata:** Di laboratorium `kode/`, handler memakai `AddSingleton` dan method sinkron karena hanya menyentuh `ConcurrentDictionary` di memori. Di production, command dan query handler berinteraksi dengan `DbContext` atau koneksi Dapper yang ber-lifetime `Scoped`. Definisikan `Task<TResult> HandleAsync(TCommand command, CancellationToken ct)` agar thread pool ASP.NET Core tidak terblokir selama operasi I/O database berlangsung.
2. **Jaga atomisitas dengan Outbox Pattern:** Jangan pernah menulis perubahan ke tabel tulis (`SaveChangesAsync`), lalu memanggil message broker secara terpisah tanpa Outbox. Jika proses aplikasi mati di antara kedua langkah tersebut, event hilang selamanya dan read model dashboard tidak pernah diperbarui. Simpan domain event ke tabel `OutboxMessages` di dalam transaksi database yang sama dengan mutasi stok.
3. **Pastikan projector bersifat idempotent:** Setiap event wajib membawa `EventId` atau nomor urutan (`SequenceNumber` / `Version`) yang unik per stream. Projector harus memeriksa apakah `EventId` sudah pernah diterapkan (atau `ev.Version <= view.LastAppliedVersion`) sebelum memodifikasi read model, sehingga *replay* maupun *redelivery* dari message broker tidak menghasilkan angka ganda.
4. **Pisahkan kontrak event dari model domain internal:** Event yang diterbitkan ke luar modul atau disimpan permanen ke Event Store merupakan kontrak jangka panjang. Gunakan DTO/record datar yang hanya membawa tipe primitif dan value object sederhana (seperti `Guid`, `string`, `decimal`, `DateTimeOffset`), jangan pernah menserialisasi entity EF Core secara utuh ke dalam event.
5. **Lindungi stream Event Sourcing dengan Optimistic Concurrency:** Jika Anda memakai Event Store (baik tabel SQL custom dengan constraint `UNIQUE (StreamId, Version)` maupun store khusus seperti KurrentDB), selalu sertakan `ExpectedVersion` saat melakukan *append* agar dua transaksi paralel tidak menulis versi yang saling bertabrakan.

> [!IMPORTANT]
> **Di production:** Jika proyeksi read model dijalankan secara asinkron melalui Outbox dan message broker, rancang antarmuka pengguna serta kontrak API Anda untuk menerima sifat [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency). Misalnya, setelah endpoint `POST /goods-receipt` mengembalikan `202 Accepted` atau `200 OK` beserta `EventId` dan saldo tulis terbaru, UI sebaiknya langsung menampilkan data konfirmasi dari respons command tersebut alih-alih langsung menembak ulang `GET /dashboard` dan berharap proyeksi asinkronnya sudah selesai dalam nol milidetik.

## Kesalahan umum (anti-pattern)

### 1. Mencampur mutasi dan query berat di satu handler tanpa batas jelas

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public sealed class ReceiveAndGetDashboardHandler(ErpDbContext db)
{
    public async Task<PpicDashboardDto> HandleAsync(ReceiveGoodsCommand cmd)
    {
        // Mengubah tabel tulis sekaligus menjalankan query agregasi berat dengan 5 JOIN
        var stock = await db.Stocks.SingleAsync(s => s.Sku == cmd.Sku);
        stock.Add(cmd.Quantity);
        await db.SaveChangesAsync();

        return await db.StockMovements
            .Where(m => m.Sku == cmd.Sku)
            .GroupBy(m => m.Sku)
            .Select(g => new PpicDashboardDto(/* ... */))
            .SingleAsync();
    }
}
```

Akibatnya: setiap transaksi penerimaan barang yang seharusnya selesai cepat ikut terbebani oleh query agregasi laporan. Jika query laporan mengalami *timeout* atau membutuhkan *index hint* khusus, transaksi penerimaan barang ikut gagal atau menahan lock database lebih lama.

```csharp
// File: kode/src/Belajar.CqrsApi/ErpCqrsPipeline.cs (benar)
public ReceiveGoodsResult Handle(ReceiveGoodsCommand command)
{
    if (command.Quantity <= 0m)
    {
        throw new ArgumentException("Jumlah penerimaan harus positif.");
    }

    decimal updated = store.WriteStocks.AddOrUpdate(
        command.Sku,
        command.Quantity,
        (_, current) => current + command.Quantity);

    string eventId = Guid.NewGuid().ToString("N");
    projector.Project(new GoodsReceivedEvent(eventId, command.Sku, command.Quantity, updated, command.PoNumber));
    return new ReceiveGoodsResult(eventId, command.Sku, updated);
}
```

Command handler cukup mengembalikan hasil ringkas (`ReceiveGoodsResult`) yang berisi `EventId` dan `UpdatedStock`, sementara pembacaan dashboard dilayani terpisah oleh `GetPpicDashboardQueryHandler`.

### 2. Projector yang tidak idempotent saat menerima event duplikat

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public void Apply(GoodsReceivedEvent ev)
{
    var view = _views[ev.Sku];
    // Tidak memeriksa apakah ev.EventId atau ev.Version sudah pernah diproses
    view.TotalReceivedToday += ev.Quantity;
    view.ReceiptCount += 1;
}
```

Akibatnya: ketika message broker melakukan pengiriman ulang (*retry*) akibat gangguan jaringan sementara, event `GoodsReceivedEvent` yang sama diproses dua kali. Dashboard PPIC menampilkan penerimaan ganda padahal stok fisik di gudang hanya bertambah satu kali, sehingga tim PPIC salah mengambil keputusan pembelian ulang.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
public void Apply(GoodsReceivedEvent ev, long streamVersion)
{
    var view = _views[ev.Sku];
    if (streamVersion <= view.LastAppliedVersion)
    {
        return; // Abaikan event yang sudah pernah diproyeksikan
    }

    view.TotalReceivedToday += ev.Quantity;
    view.ReceiptCount += 1;
    view.LastAppliedVersion = streamVersion;
}
```

### 3. Memakai Event Sourcing tanpa snapshot pada SKU berfrekuensi tinggi

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public StockAggregate LoadStock(string sku)
{
    // Selalu membaca semua event sejak hari pertama pabrik berdiri
    var allEvents = _eventStore.ReadAllEvents(sku);
    var aggregate = new StockAggregate();
    foreach (var ev in allEvents)
    {
        aggregate.Apply(ev);
    }
    return aggregate;
}
```

Akibatnya: pada awalnya sistem terasa cepat saat event masih berjumlah puluhan. Setelah berjalan beberapa tahun dengan puluhan ribu mutasi keluar-masuk bahan baku per SKU, setiap permintaan penyesuaian stok memaksa aplikasi menarik dan memutar ulang puluhan ribu baris JSON dari database.

```csharp
// File: solusi/latihan-4/InventorySnapshotRehydrator.cs (benar)
decimal balance = snapshot.Balance;
int replayed = 0;
foreach (var ev in stream.Where(e => e.Version > snapshot.Version))
{
    balance += ev.Delta;
    replayed++;
}
```

### 4. Memaksakan Event Sourcing pada seluruh master data CRUD

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
// Membuat event SupplierPhoneChanged, SupplierAddressTypoFixed, SupplierEmailUpdated
// untuk tabel master supplier yang tidak membutuhkan rehidrasi state historis.
```

Akibatnya: tim harus menulis puluhan class event, handler upcasting, dan projector tambahan hanya untuk menampilkan daftar supplier yang sebenarnya cukup ditangani oleh satu tabel relasional `Suppliers` ditambah tabel audit log perubahan jika diperlukan.

> [!WARNING]
> **Jebakan:** Menggunakan Event Sourcing tanpa mekanisme snapshot pada SKU yang mengalami puluhan ribu mutasi per bulan akan membuat waktu replay melambat drastis saat membaca state aggregate. Sama berbahayanya, menyisipkan panggilan non-deterministik seperti `DateTime.UtcNow` atau `Random` di dalam fungsi `Apply(event)` saat replay akan menghasilkan state yang berbeda setiap kali event stream diputar ulang.

## Di dunia nyata

Di pabrik furnitur **PT Jati Rekaan Furnitama** (Jepara dan gudang distribusi Surabaya), pola CQRS ringan menjadi tulang punggung pemisahan antara operasi lantai gudang dan pemantauan produksi oleh tim PPIC. Ketika truk pengangkut kayu jati datang dan staf gudang memindai surat jalan untuk mencatat *Goods Receipt*, transaksi tersebut menyentuh modul Purchasing dan Inventory dengan aturan ketat: kuantitas tidak boleh melebihi toleransi PO dan saldo gudang tujuan diperbarui secara atomik di database relasional.

Di saat yang sama, manajer pabrik dan staf PPIC memantau dashboard yang menggabungkan saldo stok per gudang, total pemakaian bahan untuk *Work Order* hari ini, serta daftar bahan yang turun di bawah *reorder point*. Alih-alih membiarkan dashboard mengeksekusi query agregasi berat langsung ke tabel transaksi gudang yang sibuk, setiap penerimaan barang (`GoodsReceivedEvent`) dan pemakaian material (`MaterialIssued`) memicu projector untuk memperbarui tabel read model khusus dashboard PPIC. Dengan cara ini, pelaporan tetap responsif tanpa memperlambat proses penerimaan barang di gerbang gudang, sementara audit mutasi stok tetap terjaga melalui catatan `StockMovements` yang rapi tanpa perlu memaksakan Event Sourcing penuh pada master data supplier atau item.

## Latihan

Kerjakan 4 latihan berjenjang berikut tanpa melihat folder `solusi/` terlebih dahulu. Setiap latihan disusun sebagai single-file program C# yang dapat langsung Anda jalankan menggunakan perintah `dotnet run .\<NamaFile>.cs`:

1. **[Dasar] Custom CQRS Dispatcher (`solusi/latihan-1`)**
   Buat interface `ICommandHandler<in TCmd, out TRes>` dan `IQueryHandler<in TQry, out TRes>` secara mandiri tanpa library pihak ketiga, lalu hubungkan ke dictionary write dan read terpisah untuk memproses perintah penerimaan barang `RM-STL-01` sebesar `50m` di atas stok awal `100m`. Bandingkan hasil Anda dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\CustomCqrsDispatcher.cs` menyelesaikan `Debug.Assert(updated == 150m)` dan `qryHandler.Handle(new StockQuery("RM-STL-01")) == 150m`, lalu mencetak `LULUS: CustomCqrsDispatcher`.

2. **[Menengah] PPIC Read Model Projector (`solusi/latihan-2`)**
   Implementasikan `PpicProjector` yang menerima dua jenis event (`GoodsReceived` dan `MaterialIssued`) menggunakan pattern matching `switch`, lalu memproyeksikannya ke `PpicSummary(TotalIn, TotalOut, Balance)` per SKU. Bandingkan hasil Anda dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* setelah menerapkan `GoodsReceived("RM-STL-01", 80m)` dan `MaterialIssued("RM-STL-01", 30m)`, `dotnet run .\PpicReadModelProjector.cs` lulus asersi `TotalIn == 80m && TotalOut == 30m && Balance == 50m` dan mencetak `LULUS: PpicReadModelProjector`.

3. **[Menengah] Stock Event Store Replay (`solusi/latihan-3`)**
   Simpan rangkaian mutasi stok ke dalam list append-only bertipe `StockEvent` (`StockInitialized(100m)`, `StockAdded(50m)`, `StockDeducted(35m)`), lalu hitung ulang saldo akhir secara deterministik lewat loop replay. Bandingkan hasil Anda dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\StockEventStoreReplay.cs` menghasilkan saldo akhir `115m` dan mencetak `LULUS: StockEventStoreReplay`.

4. **[Tantangan] Inventory Snapshot Rehydrator (`solusi/latihan-4`)**
   Optimalkan proses rehidrasi pada `List<StoredStockEvent>` (versi 1, 2, dan 3) dengan memulai perhitungan dari `StockSnapshot(Version: 2, Balance: 150m)` sehingga hanya event dengan `Version > snapshot.Version` yang diputar ulang. Bandingkan hasil Anda dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\InventorySnapshotRehydrator.cs` memastikan jumlah event yang di-replay hanya `1` (`replayed == 1`) dengan saldo akhir `120m`, lalu mencetak `LULUS: InventorySnapshotRehydrator`.

## Ringkasan

- **CQRS memisahkan model tulis dan baca:** Command mengubah state dengan validasi invariant ketat, sedangkan Query membaca read model yang sudah dioptimalkan untuk tampilan tanpa efek samping.
- **Tanpa ketergantungan mediator berbayar:** Interface sederhana `ICommandHandler<TCommand, TResult>` dan `IQueryHandler<TQuery, TResult>` yang didaftarkan ke DI bawaan ASP.NET Core sudah cukup untuk CQRS yang bersih, mudah di-debug, dan bebas risiko perubahan lisensi komersial seperti pada MediatR v13+.
- **Read model diperbarui melalui projector:** Projector menerjemahkan domain event menjadi tampilan terdenormalisasi; jika dijalankan secara asinkron di production, projector wajib bersifat idempotent dan aplikasi harus siap menghadapi *eventual consistency*.
- **Event Sourcing menyimpan fakta yang tidak berubah:** State direkonstruksi lewat *replay* berurutan dari *append-only stream*, dilindungi oleh *optimistic concurrency* berbasis nomor versi stream.
- **Snapshot mencegah degradasi performa replay:** Dengan menyimpan potret state pada versi tertentu, rehidrasi hanya perlu memutar ulang event setelah versi snapshot tersebut.
- **Pilih kompleksitas sesuai kebutuhan:** Gunakan tabel relasional + CQRS ringan untuk mayoritas modul ERP (seperti **PT Jati Rekaan Furnitama**), dan simpan Event Sourcing penuh hanya untuk domain yang benar-benar membutuhkan jejak audit berbasis kejadian serta rekonstruksi historis.

## Referensi resmi

- [CQRS pattern — Microsoft Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs)
- [Event Sourcing pattern — Microsoft Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing)
- [Dependency injection in ASP.NET Core — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/dependency-injection)
- [Minimal APIs overview — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/overview)
- [Integration tests in ASP.NET Core (`WebApplicationFactory`) — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests)

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone · Mini ERP Manufaktur (Milestone M3)](../../capstone-erp-manufaktur/README.md) untuk mewujudkan user story **`M3-F03`**:

- [ ] Jalur command (`ReceiveGoodsCommand` / mutasi stok) dan jalur query (`GetPpicDashboardQuery`) di modul Inventory/Production dipisahkan menggunakan handler eksplisit tanpa MediatR atau AutoMapper.
- [ ] Read model dashboard PPIC dan manajer diperbarui melalui projector dari domain event tanpa memicu query `JOIN` berat pada tabel transaksi tulis.
- [ ] Integration test memverifikasi bahwa command penerimaan barang memproyeksikan perubahan ke read model dashboard PPIC secara konsisten dan akurat.

---

← [37 · Modular Monolith](../37-modular-monolith/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [39 · Microservices](../39-microservices/README.md) →
