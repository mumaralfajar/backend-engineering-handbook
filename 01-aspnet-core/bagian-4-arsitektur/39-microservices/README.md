# Modul 39 — Microservices di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±10 jam
>
> **Prasyarat:** [Modul 38 — CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md)

Setelah menata ulang aplikasi menjadi [modular monolith](../../../05-lampiran/glosarium.md#modular-monolith) dan memisahkan jalur baca-tulis lewat CQRS, pertanyaan arsitektur berikutnya di **PT Jati Rekaan Furnitama** adalah kapan sebuah modul perlu dipecah menjadi service yang berjalan dan di-deploy terpisah. Modul ini membahas ekstraksi bertahap modul `Inventory` menjadi [microservices](../../../05-lampiran/glosarium.md#microservices) di ASP.NET Core 10 menggunakan [gRPC](../../../05-lampiran/glosarium.md#grpc) untuk komunikasi internal, [API gateway](../../../05-lampiran/glosarium.md#api-gateway) YARP sebagai pintu masuk tunggal, serta [service discovery](../../../05-lampiran/glosarium.md#service-discovery) di .NET Aspire.

Memecah aplikasi melewati batas jaringan langsung menghilangkan kenyamanan transaksi database tunggal. Karena itu, bagian inti modul ini membedah bagaimana transaksi lintas service dikelola dengan pola [Saga](../../../05-lampiran/glosarium.md#saga), mekanisme kompensasi, [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern), dan [idempotency key](../../../05-lampiran/glosarium.md#idempotency-key) agar [eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency) tetap aman saat salah satu service sedang mati atau mengalami kegagalan di tengah proses.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengevaluasi kapan sebuah [bounded context](../../../05-lampiran/glosarium.md#bounded-context) di modular monolith layak diekstrak menjadi microservice terpisah beserta konsekuensi biaya operasionalnya.
2. Merancang komunikasi internal sinkron berbasis kontrak `.proto` dengan gRPC serta memvalidasi kompatibilitas skema melalui contract test di sisi client dan server.
3. Mengonfigurasi routing [reverse proxy](../../../05-lampiran/glosarium.md#reverse-proxy) YARP untuk memisahkan trafik API publik menuju monolith dan service `Inventory`, serta menghubungkannya dengan service discovery .NET Aspire.
4. Mengimplementasikan alur Saga konfirmasi Sales Order dengan langkah kompensasi eksplisit ketika finalisasi gagal setelah reservasi stok berhasil.
5. Mengimplementasikan outbox lokal dan idempotency key agar permintaan yang tertahan saat service tujuan offline dapat dikirim ulang tanpa menimbulkan reservasi ganda.
6. Menguji skenario offline-then-flush, replay idempoten, kompensasi Saga, dan resolusi rute YARP menggunakan `WebApplicationFactory` di ASP.NET Core 10.

## Konsep

### Masalah yang diselesaikan

Pada fase awal pertumbuhan ERP **PT Jati Rekaan Furnitama**, seluruh domain—mulai dari Master Data, Purchasing, Inventory, Production, hingga Sales—berada dalam satu proses aplikasi. Ketika batas modul sudah rapi seperti pada modular monolith, sebagian besar tim belum membutuhkan microservices. Namun, seiring berjalannya operasional pabrik di Jepara dan gudang distribusi di Surabaya, muncul tekanan yang berbeda pada modul `Inventory`.

Pemindai barcode di gudang, pembaruan saldo stok real-time dari lantai produksi, dan pengecekan ketersediaan stok saat Sales Order dibuat menghasilkan pola beban yang jauh lebih padat dibandingkan modul lain. Selain itu, tim yang menangani logika gudang membutuhkan siklus rilis yang lebih cepat tanpa harus menunggu pengujian regresi seluruh modul akuntansi dan pajak.

Masalahnya, jika `Inventory` diekstrak menjadi proses dan database terpisah, `Sales` tidak lagi bisa melakukan `JOIN` ke tabel `StockBalances` atau membungkus pengurangan stok dan penyimpanan Sales Order dalam satu `BEGIN TRANSACTION ... COMMIT` SQL Server. Jika `Sales` memanggil `Inventory` lewat jaringan, tiga kegagalan baru langsung muncul: jaringan bisa lambat atau putus di tengah jalan, service `Inventory` bisa sedang restart saat Sales Order dikonfirmasi, dan langkah lanjutan di `Sales` bisa gagal setelah `Inventory` terlanjur mengurangi stok. Modul ini menyelesaikan keempat tantangan tersebut: ekstraksi bertahap tanpa memutus client, kontrak biner yang ketat lewat gRPC, routing terpusat lewat YARP, dan konsistensi data lintas batas service lewat Saga serta outbox.

### Dekomposisi bertahap: dari Modular Monolith ke Service terpisah

Kesalahan terbesar saat mengadopsi microservices adalah melompat langsung ke arsitektur terdistribusi sebelum batas domainnya stabil. Jika kode di monolith masih saling memanggil kelas internal dan melakukan query lintas tabel secara bebas, memecahnya ke beberapa container hanya mengubah "spageti di dalam satu proses" menjadi "distributed monolith" yang jauh lebih lambat dan sulit di-debug.

Di ekosistem .NET, ada satu jebakan penting yang perlu Anda ingat sejak Modul 35: compiler .NET (`dotnet build`) tidak otomatis menolak `<ProjectReference>` yang melanggar aturan ketergantungan arsitektur Clean atau Hexagonal, maupun referensi silang antarmodul yang seharusnya dilarang. Batas antarmodul harus ditegakkan secara eksplisit menggunakan architecture test (seperti NetArchTest atau ArchUnitNET) atau Roslyn analyzer di pipeline CI. Selain itu, saat memisahkan handler antarmodul sebelum ekstraksi, jalur utama di kurikulum ini memakai explicit handler dan dispatcher tanpa library komersial seperti `MediatR` atau `AutoMapper` (yang telah beralih ke skema lisensi berbayar untuk penggunaan komersial di atas ambang tertentu), sehingga ketergantungan antarmodul benar-benar terlihat jelas di constructor dan signature method.

```mermaid
flowchart LR
    CLIENT["Client / Staf Sales"] --> YARP["YARP API Gateway"]
    YARP -- "/api/v1/sales/**" --> MONO["MiniErp Monolith"]
    YARP -- "/api/v1/inventory/**" --> INV["Inventory Service (Minimal API + gRPC)"]
    MONO -- "gRPC ReserveStock (.proto)" --> INV
    MONO -- "Outbox + Eventual Consistency" --> INV
```

Ketika batas modul `Inventory` sudah terisolasi—artinya tidak ada modul lain yang mengakses tabel stok secara langsung—barulah ekstraksi bisa dilakukan secara bertahap dengan pola strangler:

1. **Database-per-service:** `Inventory` memiliki schema atau instance database sendiri. Modul `Sales` hanya menyimpan salinan data referensi yang relevan (seperti `Sku` dan `ItemName` yang disinkronkan lewat event), bukan foreign key lintas database.
2. **Pemisahan host:** Endpoint HTTP untuk stok (`/api/v1/inventory/**`) dipindahkan ke project baru berbasis Minimal APIs yang sekaligus mengekspos endpoint gRPC internal.
3. **Gateway di depan:** Client tidak perlu mengubah URL dasarnya karena YARP berdiri di depan dan mengarahkan request berdasarkan prefix path.

Trade-off dari langkah ini sangat nyata. Keuntungannya adalah isolasi kegagalan (lonjakan trafik pemindai gudang tidak menjatuhkan endpoint pembuatan invoice), kebebasan deployment independen, dan penskalaan selektif pada service `Inventory`. Biayanya adalah latensi jaringan menggantikan pemanggilan memori, kebutuhan observability terdistribusi (correlation ID dan distributed tracing), manajemen skema kontrak antarservice, serta hilangnya transaksi ACID tunggal lintas modul.

### Komunikasi internal dengan gRPC dan contract testing Protobuf

Setelah `Inventory` berdiri sebagai service terpisah, modul `Sales` di monolith tetap membutuhkan komunikasi sinkron untuk operasi tertentu, misalnya meminta reservasi stok saat Sales Order dikonfirmasi secara langsung. Untuk jalur internal antarservice di dalam cluster yang sama, REST dengan JSON bukan satu-satunya pilihan.

gRPC menggunakan HTTP/2 sebagai transport dan Protocol Buffers (Protobuf) sebagai format serialisasi biner. Dibandingkan JSON berbasis teks, Protobuf jauh lebih ringkas di jaringan dan lebih cepat di-parse karena tidak membuang byte untuk nama field di setiap payload. Yang lebih penting lagi bagi tim backend adalah kontrak eksplisit dalam file `.proto`: tipe data, nama field, dan nomor tag didefinisikan secara statis sehingga kode client dan server di-generate dari sumber kebenaran yang sama.

Meski demikian, kontrak `.proto` yang di-copy ke dua repository atau dua project berbeda bisa mengalami penyimpangan versi saat tim `Inventory` dan tim `Sales` melakukan deployment pada jadwal yang berbeda. Jika tim `Inventory` mengganti nomor tag field, mengubah tipe data secara tidak kompatibel, atau menghapus field yang masih dibaca monolith tanpa masa transisi, deserialisasi di runtime akan gagal secara diam-diam (membaca nilai default seperti `0` atau string kosong) atau memicu error parsing.

Aturan evolusi kontrak Protobuf yang wajib dijaga meliputi:

- **Jangan pernah memakai ulang nomor tag field yang sudah dihapus.** Selalu tandai nomor tag dan nama field lama dengan kata kunci `reserved` agar tidak tertimpa di masa depan.
- **Penambahan field baru harus bersifat opsional secara semantik** sehingga client versi lama tetap bisa memproses response tanpa crash, dan server versi baru bisa menangani request dari client lama yang belum mengirim field tersebut.
- **Jalankan contract test otomatis** di sisi client maupun server untuk memverifikasi bahwa seluruh field wajib yang dibutuhkan pemanggil (`sku`, `qty`, `idempotency_key`) benar-benar tersedia dan kompatibel pada kontrak yang disediakan server.

Perlu dicatat bahwa di proyek latihan `./kode/` pada modul ini, fokus utama ditempatkan pada logika Saga, Outbox, Idempotency, dan YARP routing secara in-memory sehingga tidak memerlukan sertifikat TLS HTTP/2 atau proses gRPC terpisah untuk bisa dijalankan langsung lewat `dotnet test`. Sementara itu, latihan ke-4 di `./solusi/latihan-4/` mendemonstrasikan mekanisme contract check terhadap daftar field kontrak `.proto` tersebut. Di implementasi production dengan `Grpc.AspNetCore`, kontrak `.proto` dikompilasi oleh `Grpc.Tools` menjadi kelas C# strongly-typed, dilengkapi deadline (`CallOptions.WithDeadline`) agar panggilan gRPC tidak menggantung selamanya saat service tujuan melambat.

### API Gateway dengan YARP dan Service Discovery di .NET Aspire

Membiarkan frontend, aplikasi mobile gudang, atau mitra eksternal memanggil langsung alamat masing-masing microservice menciptakan ketergantungan yang rapuh. Setiap kali port berubah, service dipecah lagi, atau kebijakan autentikasi dan rate limiting diperbarui, seluruh client harus ikut diubah.

Di ekosistem .NET, Microsoft menyediakan **YARP (Yet Another Reverse Proxy)** sebagai library reverse proxy yang berjalan langsung di atas middleware ASP.NET Core. Karena berbasis ASP.NET Core, YARP terintegrasi mulus dengan pipeline autentikasi, rate limiter, CORS, dan telemetry OpenTelemetry yang sudah Anda konfigurasi sebelumnya, tanpa perlu mempelajari bahasa konfigurasi terpisah seperti Nginx atau Envoy untuk kebutuhan routing aplikasi.

YARP memetakan request masuk menggunakan dua konsep utama:

- **Routes:** Menentukan pola pencocokan request masuk (misalnya path prefix `/api/v1/inventory/{**catch-all}` atau `/api/v1/sales/{**catch-all}`), header, atau metode HTTP, lalu menunjuk ke satu `ClusterId`.
- **Clusters:** Mendefinisikan kumpulan server tujuan (`Destinations`) lengkap dengan kebijakan load balancing, health check aktif maupun pasif, serta transformasi header sebelum request diteruskan.

Ketika jumlah service bertambah saat development lokal maupun di environment container, menuliskan alamat IP atau nomor port secara statis di `appsettings.json` menjadi sumber kesalahan. Di sinilah [.NET Aspire](../../../05-lampiran/glosarium.md#aspire) berperan sebagai stack orkestrasi untuk aplikasi terdistribusi .NET. Di project `AppHost`, Anda mendeklarasikan service mana saja yang berjalan dan saling bergantung:

```csharp
// Pseudo-code, tidak untuk dijalankan: contoh orkestrasi Aspire AppHost
var inventory = builder.AddProject<Projects.Inventory_Api>("inventory-service");
var monolith = builder.AddProject<Projects.MiniErp_Api>("monolith")
    .WithReference(inventory);
var gateway = builder.AddProject<Projects.ApiGateway>("gateway")
    .WithReference(inventory)
    .WithReference(monolith);
```

Dengan `.WithReference(inventory)`, Aspire menyuntikkan konfigurasi **service discovery** ke `monolith` dan `gateway`. Kode aplikasi cukup memanggil alamat logis seperti `http+https://inventory-service` tanpa pernah meng-hardcode nomor port `localhost:5123`. Saat di-deploy ke Kubernetes atau Azure Container Apps pada Modul 45–46 nanti, abstraksi nama service yang sama dipetakan secara alami ke DNS internal cluster.

### Transaksi terdistribusi: Saga, kompensasi, Outbox, dan Idempotency

Ketika `Sales` harus mengonfirmasi pesanan pelanggan yang membutuhkan reservasi stok di `Inventory`, Anda berhadapan dengan operasi yang melintasi dua database berbeda. Protokol transaksi terdistribusi seperti Two-Phase Commit (2PC) jarang dipakai di arsitektur microservices modern karena mengunci resource di kedua database selama fase persiapan, menurunkan throughput secara drastis, dan rentan macet jika koordinator mati di tengah jalan.

Sebagai gantinya, microservices menggunakan pola **Saga**: serangkaian transaksi lokal yang dijalankan secara berurutan. Setiap langkah hanya mengunci dan melakukan commit di databasenya sendiri. Jika langkah berikutnya gagal, Saga tidak melakukan rollback database lintas jaringan, melainkan menjalankan **langkah kompensasi** (transaksi baru yang membalikkan efek bisnis dari langkah sebelumnya).

Ada dua gaya koordinasi Saga:

1. **Orchestration:** Satu koordinator (misalnya `SalesReservationSagaService` di monolith) memegang kendali alur: memesan stok ke `Inventory`, menjalankan finalisasi di `Sales`, dan jika finalisasi gagal, secara eksplisit memanggil `ReleaseReservation` ke `Inventory`. Alurnya mudah dilacak di satu tempat, dengan risiko koordinator menjadi titik pusat logika jika tidak dijaga tetap tipis.
2. **Choreography:** Setiap service bereaksi terhadap domain event dari broker tanpa koordinator pusat. Cocok untuk alur sederhana yang sangat longgar, tetapi sulit dilacak begitu jumlah langkah bertambah lebih dari tiga atau empat service.

Pada modul ini, kita memakai pendekatan orchestration dengan tiga kondisi kegagalan nyata yang harus ditangani dengan benar:

```mermaid
sequenceDiagram
    participant Client
    participant Sales as Sales Saga (Monolith)
    participant Outbox as Outbox Lokal
    participant Inv as Inventory Service

    Client->>Sales: ConfirmSalesOrder(SO, Sku, Qty)
    alt Inventory sedang offline
        Sales->>Outbox: Simpan OutboxReservationItem (PendingReservation)
        Sales-->>Client: Status = PendingReservation
        Note over Sales,Inv: Saat Inventory kembali online
        Sales->>Inv: FlushPendingOutbox + IdempotencyKey
        Inv-->>Sales: Sukses (tepat 1x reservasi)
    else Inventory online tapi post-reserve gagal
        Sales->>Inv: TryReserveIdempotent(key, Sku, Qty)
        Inv-->>Sales: Stok terpotong
        Note over Sales: Finalisasi SO gagal (SimulatePostReserveFailure)
        Sales->>Inv: Kompensasi ReleaseReservation (+Qty)
        Sales-->>Client: Status = ReservationFailed (stok utuh)
    end
```

Perhatikan tiga mekanisme pertahanan yang bekerja bersama di diagram di atas:

- **Outbox untuk ketahanan saat service mati:** Jika `Inventory` sedang offline saat Sales Order dikonfirmasi, request tidak langsung ditolak dengan HTTP 500 dan tidak pula dicoba ulang dalam loop blocking yang menghabiskan thread pool. Intensi reservasi disimpan ke outbox lokal dan order diberi status `PendingReservation`. Begitu `Inventory` kembali online, worker melakukan flush terhadap item outbox yang belum berstatus `Processed`.
- **Idempotency Key untuk mencegah eksekusi ganda:** Jaringan bersifat tidak pasti; ACK dari `Inventory` bisa hilang setelah stok terpotong, atau proses flush bisa terpanggil dua kali bersamaan. Dengan menyertakan kunci deterministik seperti `reserve:{SoNumber}:{Sku}`, sisi penerima dapat memeriksa apakah kunci tersebut sudah pernah diproses. Jika sudah pernah sukses, request ulang langsung mengembalikan hasil sukses tanpa memotong stok kedua kalinya.
- **Kompensasi untuk kegagalan parsial:** Jika pemotongan stok di `Inventory` berhasil tetapi langkah finalisasi di `Sales` gagal (misalnya batas kredit customer baru saja terlampaui atau error penyimpanan dokumen), Saga mengembalikan stok sebesar `Qty` yang sama dan menandai status order menjadi `ReservationFailed`.

### Simulasi in-memory di lab vs infrastruktur terdistribusi di production

Agar materi mudah dipelajari dan diuji secara offline tanpa harus menjalankan beberapa instance SQL Server, message broker, dan server gRPC sekaligus, project contoh di `./kode/` menyimulasikan seluruh interaksi tersebut di dalam satu host ASP.NET Core Minimal API. Penting bagi Anda untuk membedakan dengan tegas mana bagian yang berupa simulasi lab dan mana yang harus diganti saat menuju production:

| Komponen | Simulasi lab di `./kode/` | Implementasi production |
|---|---|---|
| Penyimpanan stok & status SO | `ConcurrentDictionary` di memori proses | Database relasional terpisah per service (SQL Server / PostgreSQL) dengan EF Core |
| Outbox pesan | `ConcurrentDictionary<string, OutboxReservationItem>` di memori | Tabel `OutboxMessages` di database lokal, ditulis dalam satu transaksi ACID bersama entitas `SalesOrder` |
| Pelacakan idempotency | `HashSet<string> _processedKeys` di memori (hilang saat restart) | Tabel `ProcessedIdempotencyKeys` dengan unique constraint atau Redis dengan TTL yang terukur |
| Transport antarservice | Pemanggilan method langsung di dalam `SalesReservationSagaService` | Panggilan gRPC (`Grpc.AspNetCore`) lewat HTTP/2 dengan deadline, retry berbatas, dan circuit breaker |
| Gateway & routing | `YarpRoutePolicy` yang mengembalikan nama cluster sebagai string | Middleware `Yarp.ReverseProxy` sungguhan yang mem-forward request HTTP dan melakukan load balancing |
| Orkestrasi & discovery | Konfigurasi tunggal di `Program.cs` | .NET Aspire `AppHost` saat development dan Kubernetes / Azure Container Apps di production |

Dengan memahami pemetaan ini, Anda tidak akan tertipu menganggap `HashSet<string>` atau `ConcurrentDictionary` di memori sudah cukup aman untuk sistem produksi. Di production, restart container akan menghapus seluruh isi memori, dan dua instance monolith yang berjalan paralel tidak berbagi `HashSet` yang sama.

## Praktik

Pada bagian praktik ini, kita membedah implementasi lengkap di folder `kode/` yang menyimulasikan Saga reservasi stok, outbox offline, idempotency, kompensasi, serta kebijakan routing YARP.

### Langkah 1 · Memahami struktur solusi dan konfigurasi project

Solusi modul ini didefinisikan di `kode/ErpMicro.slnx` dengan dua project: `Belajar.MicroApi` sebagai host API simulasi dan `Belajar.MicroApi.Tests` sebagai integration test berbasis `WebApplicationFactory<Program>`.

```xml
<!-- File: kode/src/Belajar.MicroApi/Belajar.MicroApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Perhatikan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` dan `<Nullable>enable</Nullable>` yang aktif sejak awal. Setiap potensi nullability atau warning compiler akan langsung menggagalkan build sehingga kualitas kode tetap terjaga.

### Langkah 2 · Merancang kontrak data dan state Saga di `SalesReservationSagaService`

Buka `kode/src/Belajar.MicroApi/ErpMicroServices.cs`. Di bagian atas file, kontrak request, hasil Saga, dan item outbox dimodelkan sebagai `sealed record` yang immutable:

```csharp
// File: kode/src/Belajar.MicroApi/ErpMicroServices.cs
using System.Collections.Concurrent;

namespace Belajar.MicroApi;

public sealed record ConfirmOrderRequest(string SoNumber, string Sku, decimal Qty, bool SimulatePostReserveFailure);

public sealed record SagaOrderResult(string SoNumber, string Status, decimal InventoryAvailable);

public sealed record OutboxReservationItem(string IdempotencyKey, string SoNumber, string Sku, decimal Qty, bool Processed);

public sealed class SalesReservationSagaService
{
    private readonly ConcurrentDictionary<string, decimal> _inventoryStock = new();
    private readonly ConcurrentDictionary<string, string> _orderStatuses = new();
    private readonly ConcurrentDictionary<string, OutboxReservationItem> _outbox = new();
    private readonly HashSet<string> _processedKeys = [];
    private bool _inventoryOnline = true;

    public SalesReservationSagaService()
    {
        _inventoryStock["FG-BOLT-10"] = 100m;
    }

    public bool SetInventoryOnline(bool online)
    {
        _inventoryOnline = online;
        return _inventoryOnline;
    }
```

Beberapa detail penting pada struktur awal ini:

- Kuantitas stok memakai tipe `decimal` (bukan `double` atau `float`) mengikuti standar presisi domain ERP agar perhitungan stok pecahan (seperti `0.025 m3` papan jati) tidak mengalami galat pembulatan biner.
- Flag `SimulatePostReserveFailure` pada `ConfirmOrderRequest` disediakan khusus untuk menguji skenario kegagalan parsial setelah reservasi berhasil tanpa harus mematikan proses atau menyuntikkan fault eksternal secara manual.
- `SetInventoryOnline` memungkinkan simulasi pemutusan koneksi ke service `Inventory` secara deterministik di tengah integration test.

### Langkah 3 · Mengimplementasikan alur konfirmasi, Outbox offline, dan kompensasi

Masih di file yang sama, method `ConfirmSalesOrder`, `FlushPendingOutbox`, dan `TryReserveIdempotent` menangani tiga jalur eksekusi utama Saga:

```csharp
// File: kode/src/Belajar.MicroApi/ErpMicroServices.cs
    public SagaOrderResult ConfirmSalesOrder(ConfirmOrderRequest req)
    {
        string idempotencyKey = $"reserve:{req.SoNumber}:{req.Sku}";
        if (!_inventoryOnline)
        {
            _orderStatuses[req.SoNumber] = "PendingReservation";
            _outbox[idempotencyKey] = new OutboxReservationItem(idempotencyKey, req.SoNumber, req.Sku, req.Qty, false);
            return new SagaOrderResult(req.SoNumber, "PendingReservation", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        if (!TryReserveIdempotent(idempotencyKey, req.Sku, req.Qty))
        {
            _orderStatuses[req.SoNumber] = "ReservationFailed";
            return new SagaOrderResult(req.SoNumber, "ReservationFailed", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        if (req.SimulatePostReserveFailure)
        {
            // Kompensasi Saga: lepas reservasi agar stok kembali utuh
            _inventoryStock[req.Sku] = _inventoryStock.GetValueOrDefault(req.Sku) + req.Qty;
            _orderStatuses[req.SoNumber] = "ReservationFailed";
            return new SagaOrderResult(req.SoNumber, "ReservationFailed", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        _orderStatuses[req.SoNumber] = "Confirmed";
        return new SagaOrderResult(req.SoNumber, "Confirmed", _inventoryStock.GetValueOrDefault(req.Sku));
    }

    public int FlushPendingOutbox()
    {
        if (!_inventoryOnline) return 0;

        int flushed = 0;
        foreach (var kv in _outbox.ToArray())
        {
            if (kv.Value.Processed) continue;

            if (TryReserveIdempotent(kv.Value.IdempotencyKey, kv.Value.Sku, kv.Value.Qty))
            {
                _orderStatuses[kv.Value.SoNumber] = "Confirmed";
                _outbox[kv.Key] = kv.Value with { Processed = true };
                flushed++;
            }
        }
        return flushed;
    }

    public string GetOrderStatus(string soNumber) => _orderStatuses.GetValueOrDefault(soNumber, "NotFound");

    private bool TryReserveIdempotent(string key, string sku, decimal qty)
    {
        if (!_processedKeys.Add(key))
        {
            return true;
        }
        decimal available = _inventoryStock.GetValueOrDefault(sku);
        if (qty <= 0m || available < qty)
        {
            _processedKeys.Remove(key);
            return false;
        }
        _inventoryStock[sku] = available - qty;
        return true;
    }
```

Perhatikan bagaimana `TryReserveIdempotent` menangani dua kondisi tepi sekaligus:

1. Jika `key` sudah pernah masuk ke `_processedKeys` (`_processedKeys.Add(key)` mengembalikan `false`), method langsung mengembalikan `true` tanpa memotong stok lagi. Inilah inti idempotency saat `FlushPendingOutbox` dipanggil berulang kali atau terjadi replay pesan.
2. Jika `qty <= 0m` atau stok tersedia kurang dari `qty`, kunci tersebut **wajib dihapus kembali** (`_processedKeys.Remove(key)`) sebelum mengembalikan `false`. Jika tidak dihapus, percobaan berikutnya setelah stok diisi ulang oleh Goods Receipt akan dianggap sudah pernah diproses dan langsung mengembalikan `true` palsu tanpa memotong stok.

Pada `FlushPendingOutbox`, iterasi dilakukan di atas `_outbox.ToArray()` agar aman dari modifikasi koleksi saat entri outbox diperbarui menjadi `kv.Value with { Processed = true }`.

### Langkah 4 · Menentukan kebijakan routing gateway di `YarpRoutePolicy`

Di bagian bawah `ErpMicroServices.cs`, `YarpRoutePolicy` memodelkan aturan pemetaan prefix path ke nama cluster tujuan di API Gateway:

```csharp
// File: kode/src/Belajar.MicroApi/ErpMicroServices.cs
public sealed class YarpRoutePolicy
{
    public string ResolveCluster(string path)
    {
        if (path.StartsWith("/api/v1/inventory", StringComparison.OrdinalIgnoreCase))
        {
            return "inventory-cluster";
        }
        if (path.StartsWith("/api/v1/sales", StringComparison.OrdinalIgnoreCase)
            || path.StartsWith("/api/v1/micro", StringComparison.OrdinalIgnoreCase))
        {
            return "monolith-cluster";
        }
        throw new ArgumentException($"Rute YARP tidak dikenal: {path}");
    }
}
```

Semua path yang berawalan `/api/v1/inventory` diarahkan ke `inventory-cluster`, sedangkan `/api/v1/sales` dan `/api/v1/micro` tetap mengarah ke `monolith-cluster`. Path yang tidak terdaftar langsung ditolak dengan `ArgumentException` agar tidak ada routing liar (fail-closed).

### Langkah 5 · Mengekspos endpoint simulasi di Minimal API

Seluruh layanan didaftarkan sebagai singleton di `kode/src/Belajar.MicroApi/Program.cs` karena state simulasi disimpan di memori selama lifecycle host berjalan, lalu diekspos melalui lima endpoint Minimal API:

```csharp
// File: kode/src/Belajar.MicroApi/Program.cs
using Belajar.MicroApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<SalesReservationSagaService>();
builder.Services.AddSingleton<YarpRoutePolicy>();

var app = builder.Build();

app.MapPost("/api/v1/micro/inventory/toggle", (bool online, SalesReservationSagaService saga) =>
    Results.Ok(new { InventoryOnline = saga.SetInventoryOnline(online) }));

app.MapPost("/api/v1/micro/sales-orders/confirm", (ConfirmOrderRequest req, SalesReservationSagaService saga) =>
    Results.Ok(saga.ConfirmSalesOrder(req)));

app.MapPost("/api/v1/micro/outbox/flush", (SalesReservationSagaService saga) =>
    Results.Ok(new { FlushedCount = saga.FlushPendingOutbox() }));

app.MapGet("/api/v1/micro/sales-orders/{soNumber}/status", (string soNumber, SalesReservationSagaService saga) =>
    Results.Ok(new { SoNumber = soNumber, Status = saga.GetOrderStatus(soNumber) }));

app.MapGet("/api/v1/micro/yarp/resolve", (string path, YarpRoutePolicy yarp) =>
    Results.Ok(new { Path = path, Cluster = yarp.ResolveCluster(path) }));

app.Run();

public partial class Program;
```

Deklarasi `public partial class Program;` di baris terakhir diperlukan agar project test `Belajar.MicroApi.Tests` dapat me-bootstrap aplikasi secara in-memory menggunakan `WebApplicationFactory<Program>`.

### Langkah 6 · Memverifikasi skenario end-to-end dengan `WebApplicationFactory`

File `kode/tests/Belajar.MicroApi.Tests/MicroIntegrationTests.cs` menguji tiga alur kritis secara berurutan: offline-then-flush, kompensasi Saga saat post-reserve gagal, dan resolusi rute YARP.

```csharp
// File: kode/tests/Belajar.MicroApi.Tests/MicroIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.MicroApi.Tests;

public sealed class MicroIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task OfflineInventoryMasukPendingLaluFlushIdempotenDanKompensasiBerjalan()
    {
        using var client = factory.CreateClient();

        await client.PostAsync("/api/v1/micro/inventory/toggle?online=false", null);
        var pendingRes = await client.PostAsJsonAsync("/api/v1/micro/sales-orders/confirm", new
        {
            soNumber = "SO-M39-01",
            sku = "FG-BOLT-10",
            qty = 20m,
            simulatePostReserveFailure = false
        });
        Assert.Equal(HttpStatusCode.OK, pendingRes.StatusCode);
        var pendingBody = await pendingRes.Content.ReadFromJsonAsync<SagaOrderResult>();
        Assert.Equal("PendingReservation", pendingBody!.Status);

        await client.PostAsync("/api/v1/micro/inventory/toggle?online=true", null);
        var flushRes = await client.PostAsync("/api/v1/micro/outbox/flush", null);
        using var flushDoc = JsonDocument.Parse(await flushRes.Content.ReadAsStringAsync());
        Assert.Equal(1, flushDoc.RootElement.GetProperty("flushedCount").GetInt32());

        var compRes = await client.PostAsJsonAsync("/api/v1/micro/sales-orders/confirm", new
        {
            soNumber = "SO-M39-02",
            sku = "FG-BOLT-10",
            qty = 30m,
            simulatePostReserveFailure = true
        });
        var compBody = await compRes.Content.ReadFromJsonAsync<SagaOrderResult>();
        Assert.Equal("ReservationFailed", compBody!.Status);
        Assert.Equal(80m, compBody.InventoryAvailable);
    }

    [Fact]
    public async Task YarpRouteResolverMemetakanClusterTujuan()
    {
        using var client = factory.CreateClient();
        var res = await client.GetAsync("/api/v1/micro/yarp/resolve?path=/api/v1/inventory/stock");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        Assert.Equal("inventory-cluster", doc.RootElement.GetProperty("cluster").GetString());
    }
}
```

Perhatikan angka stok pada `Assert.Equal(80m, compBody.InventoryAvailable);`: stok awal `FG-BOLT-10` adalah `100m`. Setelah `SO-M39-01` berhasil di-flush (`-20m`), stok tersisa `80m`. Ketika `SO-M39-02` memesan `30m` namun `simulatePostReserveFailure` bernilai `true`, kompensasi mengembalikan `30m` sehingga stok kembali tepat ke `80m` dan status order berakhir di `ReservationFailed`.

### Menjalankan dan menguji

Jalankan seluruh rangkaian test dari direktori modul `39-microservices` menggunakan PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan langsung `dotnet test` di dalam folder `kode`:

```powershell
dotnet test .\kode\ErpMicro.slnx -c Release
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 693 ms - Belajar.MicroApi.Tests.dll (net10.0)
LULUS ErpMicro.slnx
```

## Konvensi & best practice production

Saat membawa pola dari modul ini ke lingkungan production, tim backend profesional menerapkan konvensi berikut agar sistem terdistribusi tetap dapat diobservasi dan dipulihkan ketika terjadi gangguan parsial:

1. **Pisahkan kontrak publik dari model internal:** File `.proto` dan DTO integrasi ditempatkan pada project atau package kontrak tersendiri (misalnya `MiniErp.Inventory.Contracts`). Service `Inventory` bebas merefaktor entity internal EF Core atau struktur tabelnya selama kontrak `.proto` tetap kompatibel ke belakang.
2. **Terapkan deadline dan resilience policy pada setiap panggilan antarservice:** Jangan pernah memanggil gRPC atau HTTP client tanpa `Deadline` / `Timeout`. Kombinasikan dengan retry berbatas (hanya untuk operasi idempoten atau kegagalan transien) dan [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker) agar service yang sedang lambat tidak menguras seluruh thread dan koneksi di monolith.
3. **Propagasi Correlation ID dan Trace Context:** Setiap request yang masuk lewat YARP harus membawa atau menghasilkan `traceparent` (standar W3C Trace Context via OpenTelemetry) yang diteruskan melalui metadata gRPC dan header pesan outbox. Tanpa trace ID yang sama, melacak mengapa satu Sales Order gagal di `Inventory` di antara ribuan baris log menjadi sangat sulit.
4. **Pastikan operasi kompensasi juga bersifat idempoten:** Sama seperti operasi reservasi, langkah kompensasi `ReleaseReservation` dapat mengalami kegagalan jaringan dan perlu dicoba ulang. Gunakan kunci kompensasi terpisah (misalnya `release:{SoNumber}:{Sku}`) agar stok tidak bertambah dua kali lipat jika permintaan kompensasi terkirim ulang.

> [!IMPORTANT]
> **Di production:** Jangan melakukan pemanggilan sinkron berantai ke service lain di dalam transaksi database lokal atau tanpa timeout dan outbox. Selalu simpan intensi Saga beserta `Idempotency-Key` ke tabel outbox di database lokal dalam satu transaksi ACID sebelum mengirim pesan atau memanggil service tujuan.

## Kesalahan umum (anti-pattern)

### 1. Memanggil service eksternal sebelum commit transaksi lokal (Dual Write)

```csharp
// Pseudo-code (salah)
await _inventoryGrpcClient.ReserveStockAsync(req.Sku, req.Qty, ct);
_dbContext.SalesOrders.Add(order);
await _dbContext.SaveChangesAsync(ct); // Bagaimana jika SaveChanges gagal atau timeout?
```

Akibatnya: Jika `ReserveStockAsync` berhasil di `Inventory`, lalu proses monolith crash atau `SaveChangesAsync` gagal karena constraint database, stok di `Inventory` sudah berkurang sementara Sales Order tidak pernah ada di database `Sales`. Tidak ada catatan outbox untuk memicu kompensasi maupun rekonsiliasi.

```csharp
// Pseudo-code (benar)
await using var tx = await _dbContext.Database.BeginTransactionAsync(ct);
order.MarkPendingReservation();
_dbContext.SalesOrders.Add(order);
_dbContext.OutboxMessages.Add(OutboxMessage.CreateReserveStock(order.Number, req.Sku, req.Qty));
await _dbContext.SaveChangesAsync(ct);
await tx.CommitAsync(ct);
// Worker terpisah membaca OutboxMessages dan memanggil Inventory secara idempoten.
```

### 2. Melakukan retry tanpa Idempotency Key

```csharp
// File: simulasi konsep yang salah (tidak untuk dijalankan)
public bool ReserveWithoutIdempotency(string sku, decimal qty)
{
    decimal available = _inventoryStock.GetValueOrDefault(sku);
    if (available < qty) return false;
    _inventoryStock[sku] = available - qty; // Setiap retry langsung memotong stok lagi!
    return true;
}
```

Akibatnya: Saat terjadi timeout jaringan setelah server `Inventory` memproses permintaan tetapi sebelum response sampai ke monolith, mekanisme retry di client akan mengirim ulang request yang sama. Tanpa pemeriksaan `IdempotencyKey`, stok terpotong dua atau tiga kali untuk satu Sales Order yang sama.

```csharp
// File: kode/src/Belajar.MicroApi/ErpMicroServices.cs (benar)
private bool TryReserveIdempotent(string key, string sku, decimal qty)
{
    if (!_processedKeys.Add(key))
    {
        return true;
    }
    decimal available = _inventoryStock.GetValueOrDefault(sku);
    if (qty <= 0m || available < qty)
    {
        _processedKeys.Remove(key);
        return false;
    }
    _inventoryStock[sku] = available - qty;
    return true;
}
```

### 3. Mengubah nomor tag field `.proto` tanpa `reserved` dan tanpa Contract Test

```protobuf
// Kontrak v2 yang salah: memakai ulang tag 2 dan mengubah nama tanpa reserved
message ReserveStockRequest {
  string sku = 1;
  int32 warehouse_id = 2; // Sebelumnya tag 2 adalah qty!
  string idempotency_key = 3;
}
```

Akibatnya: Monolith yang masih memakai kontrak v1 tetap mengirim `qty` pada tag nomor `2`. Server `Inventory` v2 akan menafsirkan byte tersebut sebagai `warehouse_id`, menghasilkan data korup tanpa error kompilasi maupun error HTTP.

```protobuf
// Kontrak v2 yang benar: pertahankan tag lama dan tandai field usang sebagai reserved
message ReserveStockRequest {
  reserved 2;
  reserved "legacy_qty";
  string sku = 1;
  string decimal_qty = 4;
  string idempotency_key = 3;
  string warehouse_code = 5;
}
```

> [!WARNING]
> **Jebakan:** Menggunakan protokol HTTP atau gRPC tanpa contract test pada file `.proto` membuat perubahan field atau nomor tag di `Inventory` diam-diam merusak deserialisasi di monolith saat kedua service di-deploy pada waktu yang berbeda.

### 4. Berbagi database yang sama antar microservice (Shared Database Anti-Pattern)

```csharp
// Pseudo-code (salah): Service Sales melakukan query langsung ke tabel milik Inventory
var stock = await _salesDbContext.Database
    .SqlQuery<decimal>($"SELECT OnHandQty FROM inventory.StockBalances WHERE Sku = {sku}")
    .SingleAsync(ct);
```

Akibatnya: Kedua service tampak terpisah di level container, tetapi tetap terkunci di level skema database. Setiap migrasi tabel `StockBalances` oleh tim `Inventory` berisiko mematahkan query milik `Sales`, dan keduanya tetap berebut lock serta koneksi pada server database yang sama.

```csharp
// Pseudo-code (benar): Sales memanggil kontrak API/gRPC atau membaca proyeksi lokal dari event
var stockSummary = await _inventoryGrpcClient.GetAvailableStockAsync(
    new GetStockRequest { Sku = sku },
    deadline: DateTime.UtcNow.AddSeconds(2),
    cancellationToken: ct);
```

## Di dunia nyata

Pada sistem ERP manufaktur seperti milik **PT Jati Rekaan Furnitama** yang mengoperasikan pabrik di Jepara dan gudang distribusi di Surabaya, keputusan memecah modul ke microservices tidak diambil secara serentak untuk seluruh sistem. Modul Master Data, Purchasing, Accounting, dan Tax tetap nyaman berada di modular monolith karena frekuensinya bersifat administratif dan sangat bergantung pada konsistensi relasional yang ketat.

Sebaliknya, modul `Inventory` berinteraksi langsung dengan perangkat pemindai barcode di gudang Surabaya, pencatatan pemakaian bahan baku (kayu jati, mahoni, MDF, sekrup, lem) di lantai produksi Jepara, serta pengecekan ketersediaan stok oleh Staf Sales saat menerima pesanan proyek hotel. Dengan mengekstrak `Inventory` di belakang YARP, tim dapat me-restart atau men-scale `Inventory` saat jam sibuk pengiriman tanpa mengganggu staf finance yang sedang melakukan proses tutup periode bulanan atau menerbitkan faktur pajak.

Ketika jaringan internet antar cabang Jepara dan Surabaya mengalami gangguan sesaat, pola Outbox dan `PendingReservation` memastikan pesanan dari Staf Sales tetap tercatat rapi dan tidak hilang. Begitu koneksi pulih, worker memproses antrean outbox dengan idempotency key sehingga saldo stok di gudang tidak pernah terpotong ganda. Pola yang sama persis inilah yang digunakan pada sistem e-commerce dan manufaktur berskala menengah hingga enterprise untuk menjaga keandalan transaksi tanpa mengorbankan otonomi deployment.

## Latihan

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/` terlebih dahulu, lalu verifikasi solusi referensi dengan `dotnet run .\<NamaFile>.cs` di dalam masing-masing folder `solusi/latihan-N/`:

1. **[Dasar] Sales Order Reservation Saga:** Implementasikan fungsi Saga konfirmasi Sales Order dengan dua skenario: ketika langkah lanjutan gagal (`postStepOk: false`), jalankan kompensasi untuk mengembalikan stok dan kembalikan status `ReservationFailed`; ketika berhasil (`postStepOk: true`), kurangi stok dan kembalikan `Confirmed`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\SoReservationSaga.cs` di folder `solusi/latihan-1` atau proyek Anda mencetak `LULUS: SoReservationSaga` dan seluruh `Debug.Assert` terpenuhi tanpa exception.

2. **[Menengah] Offline Inventory Outbox:** Buat mekanisme antrean outbox yang mencatat permintaan reservasi dengan status `PendingReservation` saat service `Inventory` offline (`inventoryUp = false`), lalu melakukan `Flush()` ketika service kembali online menggunakan `HashSet<string>` sebagai pelacak idempotency key agar pemanggilan `Flush()` kedua tidak mengurangi stok dua kali. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\OfflineInventoryOutbox.cs` mencetak `LULUS: OfflineInventoryOutbox`, stok tetap utuh saat offline, dan setelah dua kali `Flush()` stok berkurang tepat satu kali (`100m` menjadi `70m`).

3. **[Dasar] YARP Gateway Router:** Buat fungsi `ResolveCluster(string path)` yang memetakan prefix `/api/v1/inventory` ke `"inventory-cluster"`, prefix `/api/v1/sales` ke `"monolith-cluster"`, dan melempar `ArgumentException` untuk rute yang tidak dikenal. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\YarpGatewayRouter.cs` mencetak `LULUS: YarpGatewayRouter` dengan kedua `Debug.Assert` lulus.

4. **[Tantangan] gRPC Proto Contract Check:** Buat fungsi `IsContractCompatible(IEnumerable<string> requiredByClient, IEnumerable<string> providedByServer)` untuk memvalidasi bahwa seluruh field kontrak `.proto` yang dibutuhkan monolith (`sku`, `qty`, `idempotency_key`) tersedia di kontrak server `Inventory`, dan gagal ketika ada field yang hilang atau berubah nama (misalnya `legacy_qty`). Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\GrpcProtoContractCheck.cs` mencetak `LULUS: GrpcProtoContractCheck` dan mengembalikan `false` untuk kontrak yang tidak kompatibel.

## Ringkasan

- Microservices bukan titik awal yang tepat untuk semua sistem; ekstrak hanya bounded context yang memiliki alasan skalabilitas, isolasi kegagalan, atau siklus rilis yang berbeda—seperti modul `Inventory` pada ERP **PT Jati Rekaan Furnitama**.
- Batas modul di modular monolith harus ditegakkan lebih dulu dengan architecture test atau Roslyn analyzer karena compiler .NET tidak otomatis menolak `<ProjectReference>` yang melanggar aturan arsitektur.
- gRPC dan Protobuf menyediakan kontrak biner yang efisien untuk komunikasi internal antarservice, tetapi menuntut disiplin evolusi skema (`reserved` tag) dan contract test otomatis.
- YARP bertindak sebagai reverse proxy sekaligus API gateway di atas pipeline ASP.NET Core untuk merutekan request berdasarkan prefix path, sementara .NET Aspire menyediakan service discovery berbasis nama logis.
- Transaksi lintas microservice menghindari 2PC dan menggantinya dengan pola Saga berlangkah kompensasi, outbox lokal untuk menghadapi downtime service tujuan, serta idempotency key agar replay tidak memicu efek ganda.
- Simulasi in-memory pada `kode/` mempermudah pengujian logika Saga dan routing secara lokal, sedangkan implementasi production wajib memindahkan state outbox dan idempotency key ke database persisten serta memakai panggilan gRPC dan middleware YARP sesungguhnya.

## Referensi resmi

- [Microsoft Learn — .NET Microservices: Architecture for Containerized .NET Applications](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/)
- [Microsoft Learn — gRPC services with C# and ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/grpc/)
- [Microsoft Learn — YARP (Yet Another Reverse Proxy) Documentation](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/servers/yarp/yarp-overview)
- [Microsoft Learn — .NET Aspire Overview and Service Discovery](https://learn.microsoft.com/en-us/dotnet/aspire/get-started/aspire-overview)
- [Azure Architecture Center — Saga distributed transactions pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga)
- [Protocol Buffers Documentation — Updating A Message Type](https://protobuf.dev/programming-guides/proto3/#updating)

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone Mini ERP Manufaktur (M3)](../../capstone-erp-manufaktur/README.md), khususnya fitur `M3-F04` dan `M3-F05`:

- [ ] Ekstrak modul `Inventory` menjadi service terpisah (Minimal APIs + gRPC) di belakang YARP dengan routing `/api/v1/inventory/**` terarah ke `inventory-cluster`.
- [ ] Hubungkan pemanggilan reservasi stok dari monolith ke service `Inventory` melalui kontrak `.proto` yang dilengkapi contract test otomatis.
- [ ] Implementasikan Saga konfirmasi Sales Order (`M3-F05`) dengan status `PendingReservation`, penyimpanan outbox persisten saat `Inventory` offline, idempotency key, dan kompensasi `ReleaseReservation` menjadi `ReservationFailed` bila finalisasi gagal.
- [ ] Daftarkan monolith, `inventory-service`, dan gateway di orkestrasi lokal (.NET Aspire `AppHost`) menggunakan nama service logis tanpa hardcode port.

---

← [38 · CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [40 · GraphQL & Real-time](../40-graphql-dan-real-time/README.md) →
