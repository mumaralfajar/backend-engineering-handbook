# Modul 40 — GraphQL & Real-time di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian IV:** Arsitektur · **Level:** Menengah-Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 39 · Microservices](../39-microservices/README.md), service `redis` dari [infra](../../../infra/README.md) (untuk skenario backplane production)

Di modul sebelumnya, Anda sudah memisahkan bounded context Inventory dari monolith **PT Jati Rekaan Furnitama** menggunakan gRPC dan pola saga. Pemisahan itu menyelesaikan ketergantungan antar-service, tetapi memunculkan dua kebutuhan baru di lapisan presentasi dan pelaporan: analis PPIC dan tim purchasing membutuhkan laporan lintas modul yang fleksibel (Purchase Order beserta data supplier dan daftar baris itemnya) tanpa harus memanggil banyak endpoint REST berturut-turut, sementara kepala gudang di Jepara dan Surabaya membutuhkan notifikasi real-time begitu stok bahan baku turun di bawah reorder point atau status Work Order berubah.

Modul ini membahas dua keluarga teknologi yang menjawab kebutuhan tersebut di ekosistem ASP.NET Core: [GraphQL](../../../05-lampiran/glosarium.md#graphql) menggunakan Hot Chocolate dan pola [DataLoader](../../../05-lampiran/glosarium.md#dataloader) untuk mencegah ledakan [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1), serta komunikasi real-time menggunakan SignalR ([WebSocket](../../../05-lampiran/glosarium.md#websocket) dengan grup terisolasi dan Redis backplane) dan [Server-Sent Events](../../../05-lampiran/glosarium.md#sse) (SSE). Anda akan memahami kapan memilih masing-masing protokol, bagaimana menjaga isolasi hak akses antargudang, dan bagaimana memverifikasi jumlah query serta batas otorisasi melalui integration test otomatis.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan karakteristik, kelebihan, dan trade-off antara REST, GraphQL (Hot Chocolate), SignalR (WebSocket), dan Server-Sent Events (SSE) untuk kebutuhan pelaporan dan pembaruan real-time di sistem ERP.
2. Merancang mekanisme batching berbasis [DataLoader](../../../05-lampiran/glosarium.md#dataloader) (`BatchDataLoader`) agar eksekusi query relasi bertingkat (Purchase Order, Supplier, dan Lines) berjalan dalam jumlah query database yang konstan dan bebas [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1).
3. Mengimplementasikan isolasi grup SignalR per gudang (`warehouse:{code}`) beserta validasi klaim akses pengguna agar alert stok tidak bocor ke pengguna dari gudang lain.
4. Menjelaskan peran Redis backplane (`AddStackExchangeRedis`) saat aplikasi SignalR di-scale out ke lebih dari satu instance server.
5. Membangun endpoint SSE (`text/event-stream`) yang sesuai spesifikasi frame `event:` dan `data:` untuk feed status satu arah tanpa handshake WebSocket penuh.
6. Menguji perilaku anti-N+1, penolakan akses lintas gudang (`403 Forbidden`), dan format payload SSE secara otomatis menggunakan `WebApplicationFactory<Program>` dan xUnit.

## Konsep

### Masalah yang diselesaikan

Pada operasional **PT Jati Rekaan Furnitama**, tim purchasing di kantor pusat, analis PPIC, dan kepala gudang di Jepara maupun Surabaya mengakses data yang sama dengan pola konsumsi yang sangat berbeda.

Masalah pertama muncul di dashboard pelaporan dan analitik. Ketika manajer purchasing membuka ringkasan Purchase Order (PO), ia hanya butuh nomor PO, status, dan nama supplier. Namun ketika analis PPIC membuka laporan pemenuhan bahan baku, ia butuh nomor PO, status, kode dan nama supplier, sekaligus seluruh daftar SKU dan kuantitas pada setiap baris PO. Jika kita membangun endpoint REST tradisional, tim backend dihadapkan pada dua pilihan yang sama-sama kurang ideal: mengembalikan seluruh payload raksasa di satu endpoint (menyebabkan over-fetching di dashboard ringan), atau memecahnya menjadi `/purchase-orders`, `/suppliers/{code}`, dan `/purchase-orders/{po}/lines` (menyebabkan under-fetching dan puluhan round-trip HTTP dari browser). Lebih parah lagi, jika resolver GraphQL atau endpoint agregasi mengambil `Supplier` dan `Lines` satu per satu di dalam loop untuk setiap PO, 200 PO akan memicu `1 + 200 + 200 = 401` query ke SQL Server.

Masalah kedua muncul di lantai gudang dan produksi. Bahan baku seperti papan kayu jati, mahoni, MDF, dan hardware engsel harus segera dipesan ulang ketika saldo tersedia (`Available`) turun di bawah batas minimum (`ReorderPoint`). Jika dashboard gudang melakukan polling HTTP setiap 2 detik ke server, 50 klien yang terbuka bersamaan akan menghasilkan 25 request per detik meskipun stok tidak berubah sama sekali. Sebaliknya, jika server langsung mengirim push notification melalui SignalR ke `Clients.All` setiap kali mutasi stok terjadi, kepala gudang Surabaya akan menerima alert milik gudang Jepara—pelanggaran batas otorisasi data antarunit. Selain itu, untuk layar monitor status Work Order di lantai produksi yang hanya perlu menerima pembaruan satu arah dari server, protokol WebSocket penuh sering kali berlebihan dibanding SSE yang berjalan di atas HTTP standar.

> [!NOTE]
> Proyek latihan di folder `kode/` sengaja dirancang sebagai **simulasi in-memory** tanpa ketergantungan eksternal (tanpa SQL Server, tanpa Redis broker aktif) agar seluruh alur logika DataLoader, isolasi grup gudang, dan formatting SSE dapat dijalankan serta diuji secara deterministik lewat `dotnet test`. Pada arsitektur production seperti di [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), pola in-memory tersebut digantikan oleh Hot Chocolate `BatchDataLoader` di atas EF Core/SQL Server serta SignalR Hub sungguhan yang tersambung ke Redis backplane.

### GraphQL vs REST untuk laporan lintas modul

[GraphQL](../../../05-lampiran/glosarium.md#graphql) adalah bahasa query untuk API sekaligus runtime server-side yang mengeksekusi query tersebut terhadap schema bertipe kuat. Berbeda dengan REST yang menentukan bentuk respons di sisi server per endpoint, GraphQL memindahkan kendali pemilihan field ke sisi client melalui satu endpoint tunggal (umumnya `POST /graphql`).

```mermaid
flowchart LR
    CLIENT["Analis PPIC / Dashboard"] -->|"1. Query PO (filter, field pilihan)"| GQL["GraphQL Engine (Hot Chocolate)"]
    GQL -->|"2. Query 1: Daftar PO terfilter"| DB["Database ERP / In-Memory Store"]
    GQL -->|"3. Query 2: Batch Supplier by Code"| DB
    GQL -->|"4. Query 3: Batch PO Lines by PoNumber"| DB
    MUT["Mutasi Stok Gudang"] -->|"Available < ReorderPoint"| HUB["SignalR Hub (Group: warehouse:code)"]
    HUB -->|"WebSocket Push"| WH1["Kepala Gudang WH01"]
    WO["Update Work Order"] -->|"Stream satu arah"| SSE["SSE Endpoint (text/event-stream)"]
    SSE -->|"HTTP Chunked Stream"| MON["Monitor Produksi"]
```

Memilih GraphQL bukan berarti menggantikan seluruh endpoint REST di sistem ERP. Pada praktik arsitektur modern, REST tetap unggul untuk operasi command/mutasi transaksional yang memanfaatkan semantik HTTP (status code `201 Created`, `409 Conflict`, `422 Unprocessable Entity`, header `Idempotency-Key`, dan HTTP caching berbasis URL via `ETag` atau `Cache-Control`). GraphQL bersinar pada skenario **read-heavy dan lintas modul**, misalnya:

1. **Konsolidasi data terhubung:** Satu layar analitik membutuhkan data dari modul Purchasing (`PurchaseOrder`), Master Data (`Supplier`), dan Inventory (`StockBalance`). Tanpa GraphQL, client harus merangkai beberapa panggilan REST atau tim backend harus terus-menerus membuat endpoint Backend-for-Frontend (BFF) baru setiap kali tim UI mengubah tata letak kolom tabel.
2. **Penghapusan over-fetching pada client berbeda:** Aplikasi web manajer purchasing dan layar ringkasan eksekutif di tablet dapat memanggil schema GraphQL yang sama, tetapi masing-masing hanya meminta subset field yang benar-benar dirender di layar.
3. **Kontrak bertipe kuat dengan introspeksi:** Schema GraphQL (`.graphql` SDL) bertindak sebagai kontrak formal antara tim backend dan tim frontend, lengkap dengan validasi tipe statis sebelum query dijalankan.

Namun, GraphQL membawa trade-off operasional yang harus Anda perhitungkan sejak hari pertama:

- **HTTP caching tidak otomatis:** Karena hampir semua request GraphQL memakai method `POST` dengan body JSON ke satu URL (`/graphql`), CDN atau reverse proxy tidak bisa langsung men-cache respons berdasarkan URL seperti pada `GET /api/v1/items/RM-STL-01`. Caching harus dilakukan di level resolver, DataLoader (per-request cache), atau menggunakan Automatic Persisted Queries (APQ) via `GET`.
- **Risiko query mahal dari client:** Client bebas menyusun query nested sedalam apa pun. Tanpa pembatasan kedalaman (`MaxExecutionDepth`) dan kompleksitas biaya (`QueryComplexity`), satu query nakal seperti `po -> supplier -> pos -> lines -> item -> supplier` dapat melumpuhkan CPU server dan database.
- **Error handling berbeda:** Di GraphQL, respons HTTP sering kali tetap berstatus `200 OK` meskipun terdapat error parsial di array `"errors"` pada payload JSON. Client dan sistem monitoring harus memeriksa field `errors`, bukan hanya HTTP status code.

### Hot Chocolate, Resolver, dan DataLoader Anti-N+1

Di ekosistem .NET, **Hot Chocolate** (dikembangkan oleh ChilliCream) adalah implementasi server GraphQL yang paling matang dan terintegrasi erat dengan ASP.NET Core dependency injection, EF Core, serta sistem otorisasi .NET.

Untuk memahami mengapa [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1) terjadi di GraphQL, kita perlu melihat cara kerja [resolver](../../../05-lampiran/glosarium.md#resolver). Setiap field pada tipe GraphQL memiliki resolver—sebuah method atau delegate yang bertugas mengambil nilai field tersebut. Ketika client mengirim query:

```graphql
query {
  purchaseOrders(status: "APPROVED") {
    poNumber
    status
    supplier {
      code
      name
    }
    lines {
      sku
      qty
    }
  }
}
```

Engine GraphQL mengeksekusi pohon resolver secara bertingkat:
1. Root resolver `purchaseOrders(status: "APPROVED")` berjalan terlebih dahulu dan mengembalikan daftar 50 baris PO.
2. Untuk setiap baris PO dari 50 hasil tersebut, engine memanggil resolver `supplier` dan resolver `lines`.

Jika Anda menulis resolver `supplier` sebagai panggilan sinkron atau query database langsung seperti `db.Suppliers.FirstOrDefaultAsync(s => s.Code == parent.SupplierCode)`, maka untuk 50 PO, resolver tersebut akan menembakkan **50 query terpisah** ke database, ditambah **50 query terpisah** lagi untuk `lines`. Totalnya menjadi `1 + 50 + 50 = 101` query untuk satu request laporan saja. Apabila satu halaman menampilkan 500 PO, jumlah query melonjak menjadi 1.001 query dalam hitungan milidetik—cukup untuk menghabiskan connection pool database.

Di sinilah pola [DataLoader](../../../05-lampiran/glosarium.md#dataloader) bekerja. Alih-alih langsung mengeksekusi query saat resolver dipanggil untuk satu baris PO, DataLoader **menangguhkan eksekusi** dan mengumpulkan seluruh key yang diminta pada tingkat eksekusi yang sama ke dalam satu antrean batch. Setelah seluruh resolver pada level tersebut selesai mendaftarkan key-nya, DataLoader mengeksekusi **satu kali** pengambilan batch (misalnya `WHERE Code IN ('SUP-01', 'SUP-02')` di SQL), lalu mendistribusikan hasilnya kembali ke masing-masing resolver melalui `Task`.

Di Hot Chocolate, terdapat dua jenis DataLoader utama untuk relasi:
- **`BatchDataLoader<TKey, TValue>`**: Dipakai untuk relasi satu-ke-satu atau banyak-ke-satu, seperti `SupplierCode -> SupplierNode`. Hasilnya berupa `IReadOnlyDictionary<TKey, TValue>`.
- **`GroupedDataLoader<TKey, TValue>`**: Dipakai untuk relasi satu-ke-banyak, seperti `PoNumber -> List<PoLineNode>`, di mana satu key memetakan ke banyak item anak.

Selain melakukan batching, DataLoader secara default juga menyediakan **per-request cache**. Jika `PO-001` dan `PO-003` sama-sama berasal dari supplier `SUP-01`, DataLoader hanya meminta `SUP-01` satu kali ke database (menggunakan `Distinct()`) dan membagikan hasil `SupplierNode`-nya ke kedua PO tersebut dalam siklus request yang sama.

Pada simulasi di `kode/src/Belajar.RealtimeApi/ErpRealtimeServices.cs`, mekanisme 3-query tetap ini dimodelkan secara eksplisit di dalam `PoGraphQlDataLoaderService` agar Anda dapat melihat setiap fase query dan mengukurnya lewat properti `DbQueryCount`:

```csharp
// File: kode/src/Belajar.RealtimeApi/ErpRealtimeServices.cs
    public PoGraphQlResponse QueryPurchaseOrders(string? statusFilter)
    {
        int dbQueryCount = 0;

        // Query 1: ambil PO terfilter
        dbQueryCount++;
        var filtered = string.IsNullOrWhiteSpace(statusFilter)
            ? _pos
            : _pos.Where(p => string.Equals(p.Status, statusFilter, StringComparison.OrdinalIgnoreCase)).ToList();

        // Query 2: BatchDataLoader untuk semua Supplier sekaligus
        dbQueryCount++;
        var supplierMap = filtered.Select(p => p.SupplierCode).Distinct()
            .ToDictionary(code => code, code => _suppliers[code]);

        // Query 3: BatchDataLoader untuk semua Lines sekaligus
        dbQueryCount++;
        var lineMap = filtered.Select(p => p.PoNumber)
            .ToDictionary(po => po, po => _lines.GetValueOrDefault(po, []));

        var items = filtered.Select(p =>
            new PoGraphQlNode(p.PoNumber, p.Status, supplierMap[p.SupplierCode], lineMap[p.PoNumber])).ToList();

        return new PoGraphQlResponse(items, dbQueryCount);
    }
```

Perhatikan bagaimana `dbQueryCount` selalu bernilai tepat `3`: Query 1 mengambil header PO sesuai filter, Query 2 melakukan batch lookup `Supplier` dengan `.Distinct()` pada `SupplierCode`, dan Query 3 melakukan batch lookup seluruh `Lines` berdasarkan daftar `PoNumber`. Baik jumlah PO yang lolos filter ada 2 baris maupun 2.000 baris, jumlah query ke storage tetap 3.

### SignalR Hub, Group Authorization, dan Redis Backplane

Ketika kebutuhan bergeser dari laporan on-demand ke notifikasi real-time yang dipicu oleh kejadian di backend (seperti alert stok di bawah reorder point), kita membutuhkan saluran push dari server ke client. Di ASP.NET Core, **SignalR** adalah abstraksi tingkat tinggi di atas protokol transport real-time yang secara otomatis menegosiasikan transport terbaik yang didukung server dan client: dimulai dari [WebSocket](../../../05-lampiran/glosarium.md#websocket), lalu turun ke Server-Sent Events atau Long Polling bila jaringan korporasi/proxy memblokir WebSocket.

Konsep inti di SignalR adalah **Hub**—sebuah kelas di sisi server (turunan dari `Hub` atau `Hub<T>`) yang bertindak sebagai koordinator koneksi dan pemanggilan RPC dua arah. Di dalam Hub, setiap koneksi browser atau aplikasi desktop memiliki `Context.ConnectionId` yang unik. Namun mengirim pesan satu per satu berdasarkan `ConnectionId` sulit dikelola ketika satu pengguna membuka tiga tab browser atau satu gudang dipantau oleh lima staf sekaligus.

Karena itu, SignalR menyediakan **Group** dengan pola [Pub/Sub](../../../05-lampiran/glosarium.md#pub-sub). Kita dapat mengelompokkan koneksi berdasarkan kode gudang, misalnya `warehouse:WH01` untuk gudang Jepara dan `warehouse:WH02` untuk gudang Surabaya. Saat mutasi stok di modul Inventory menurunkan saldo `RM-STL-01` di `WH01` hingga di bawah `ReorderPoint`, server cukup memanggil `Clients.Group("warehouse:WH01").SendAsync("ReorderAlert", alert)`.

Namun, ada celah keamanan kritis yang sering terlewat: **SignalR tidak secara otomatis memvalidasi siapa yang boleh bergabung ke sebuah group**. Jika Anda mengekspos method Hub `JoinWarehouseGroup(string warehouseCode)` tanpa memeriksa klaim JWT pengguna (`Context.User`), pengguna dari gudang `WH02` bisa memanggil method tersebut dengan argumen `"WH01"` dan menyadap seluruh pergerakan stok gudang lain. Oleh karena itu, otorisasi harus dilakukan di dua tempat:
1. Saat koneksi dibuat (`OnConnectedAsync`) atau saat client meminta bergabung ke grup, periksa apakah klaim gudang pengguna cocok dengan `warehouseCode` target.
2. Pada endpoint HTTP pendukung (misalnya endpoint untuk membaca riwayat alert grup yang belum terbaca saat client baru terhubung atau reconnect), terapkan guard otorisasi yang sama dan kembalikan `403 Forbidden` jika tidak cocok.

Selanjutnya, pertimbangkan skenario **scale-out**. Pada lingkungan production, API sering dijalankan di lebih dari satu container atau node di belakang load balancer.

```mermaid
flowchart TB
    PUB["Service / Mutasi Stok"] -->|"Publish alert WH01"| APP1["Instance API 1 (SignalR Hub)"]
    APP1 -->|"Kirim ke koneksi lokal"| C1["Client A (WH01, terhubung ke Instance 1)"]
    APP1 <-->|"Pub/Sub Backplane"| REDIS["Redis Backplane"]
    REDIS <-->|"Teruskan pesan grup warehouse:WH01"| APP2["Instance API 2 (SignalR Hub)"]
    APP2 -->|"Kirim ke koneksi lokal"| C2["Client B (WH01, terhubung ke Instance 2)"]
```

Tanpa backplane, keanggotaan grup `warehouse:WH01` hanya tersimpan di memori masing-masing instance. Jika mutasi stok diproses oleh Instance 1 sementara kepala gudang terhubung ke Instance 2, Instance 1 hanya akan mengirim alert ke koneksi yang menempel padanya dan client di Instance 2 tidak pernah menerima pesan apa pun. Dengan memasang **Redis Backplane** (`builder.Services.AddSignalR().AddStackExchangeRedis(...)`), setiap pesan ke grup disebarkan melalui Redis Pub/Sub ke seluruh instance API sehingga semua koneksi di grup tersebut menerima alert yang sama.

Selain Redis backplane, di deployment multi-instance Anda juga harus memperhatikan konfigurasi **Sticky Sessions** (session affinity) pada load balancer jika client menggunakan transport selain WebSocket murni (seperti Long Polling atau negosiasi awal `/negotiate`). Tanpa sticky sessions, fase negosiasi HTTP dan koneksi transport berikutnya bisa mendarat di instance yang berbeda dan menghasilkan error `404 Connection ID not found`.

### Server-Sent Events (SSE) sebagai alternatif ringan

Tidak semua kebutuhan real-time memerlukan komunikasi dua arah penuh seperti WebSocket. Pada dashboard TV di lantai pabrik PT Jati Rekaan Furnitama yang hanya menampilkan pembaruan status Work Order (`WO-001 -> IN_PROGRESS`, `WO-002 -> COMPLETED`), client tidak pernah mengirim perintah balik melalui saluran streaming tersebut. Untuk kasus push **satu arah (server ke client)** seperti ini, [Server-Sent Events](../../../05-lampiran/glosarium.md#sse) (SSE) menawarkan alternatif yang jauh lebih sederhana.

SSE berjalan di atas koneksi HTTP standar (`GET`) dengan header respons `Content-Type: text/event-stream`. Server menjaga respons tetap terbuka dan menulis baris teks sesuai format spesifikasi W3C EventSource:
- `event: <nama-event>\n` (opsional, untuk membedakan jenis pesan di client via `eventSource.addEventListener(...)`)
- `id: <id-unik>\n` (opsional, dikirim otomatis kembali oleh browser di header `Last-Event-ID` saat reconnect)
- `retry: <milidetik>\n` (opsional, jeda tunggu browser sebelum mencoba reconnect)
- `data: <payload-json-atau-teks>\n`
- Diakhiri dengan **baris kosong ganda (`\n\n`)** sebagai penanda akhir satu event frame.

Keunggulan SSE dibanding WebSocket untuk feed satu arah antara lain:
1. **Auto-reconnect bawaan browser:** API `EventSource` di browser secara otomatis menyambung ulang jika koneksi terputus dan mengirimkan `Last-Event-ID` agar server bisa memutar ulang event yang terlewat.
2. **Ramah infrastruktur HTTP:** Tidak ada upgrade protokol ke `101 Switching Protocols`, sehingga lebih mudah melewati firewall korporasi yang ketat dan kompatibel penuh dengan HTTP/2 multiplexing (mengatasi batas klasik 6 koneksi paralel per domain pada HTTP/1.1).
3. **Dukungan native di ASP.NET Core 10:** Mulai .NET 10, ASP.NET Core menyediakan `TypedResults.ServerSentEvents` / `Results.ServerSentEvents` yang menerima `IAsyncEnumerable<SseItem<T>>` untuk menuliskan frame SSE secara aman, termasuk menangani serialisasi JSON dan `CancellationToken` saat client memutus koneksi. Untuk kasus statis atau formatter kustom sederhana, Anda juga dapat menulis payload `text/event-stream` secara langsung seperti yang dicontohkan di `Program.cs` pada folder `kode/`.

### Memilih protokol real-time dan batasan simulasi in-memory

Sebelum menulis kode, gunakan tabel perbandingan berikut untuk menentukan teknologi yang paling tepat di setiap fitur arsitektur:

| Kriteria | REST (HTTP JSON) | GraphQL (Hot Chocolate) | SignalR (WebSocket) | Server-Sent Events (SSE) |
|---|---|---|---|---|
| **Arah komunikasi** | Request-Response | Request-Response (plus Subscriptions) | Dua arah (Full-Duplex) | Satu arah (Server ke Client) |
| **Kapan dipilih** | Operasi CRUD, command, upload file, caching HTTP | Laporan lintas modul, graph relasi dalam, client beragam | Dashboard interaktif, chat, kolaborasi, alert per grup | Live log, ticker status WO, progress job panjang |
| **Risiko utama** | Over/under-fetching pada relasi kompleks | N+1 query tanpa DataLoader, query terlalu dalam | Kebocoran antar-grup, butuh backplane saat scale-out | Batas koneksi pada HTTP/1.1, proxy buffering menahan stream |
| **Scale-out multi-node** | Stateless (mudah di belakang LB) | Stateless (butuh distributed cache jika APQ) | Butuh Redis Backplane dan sticky sessions saat negosiasi | Stateless per stream, butuh event bus (Redis/RabbitMQ) di belakangnya |

Penting untuk membedakan apa yang ada di folder `kode/` modul ini dengan implementasi production di milestone M3 capstone:
- Di `kode/`, `PoGraphQlDataLoaderService` memakai list dan dictionary di memori serta penghitung `dbQueryCount` eksplisit untuk membuktikan invarian jumlah query (`== 3`). Di production, Anda menggunakan package `HotChocolate.AspNetCore` dan `HotChocolate.Data.EntityFramework`, di mana `BatchDataLoader` memanggil `IDbContextFactory<AppDbContext>` secara asynchronous.
- Di `kode/`, `WarehouseSignalRHubService` memakai `ConcurrentDictionary<string, List<StockReorderAlert>>` untuk mensimulasikan penyimpanan pesan per grup `warehouse:{code}` dan endpoint HTTP untuk memverifikasi otorisasi `403` vs `200`. Di production, Anda mendaftarkan kelas turunan `Hub`, mengaktifkan `AddStackExchangeRedis`, dan memvalidasi klaim JWT di `OnConnectedAsync`.

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek `ErpRealtime.slnx` yang ada di folder `kode/`. Proyek ini sudah siap dijalankan dan diuji tanpa memerlukan container database atau Redis eksternal.

### Langkah 1 · Memahami struktur solusi dan konfigurasi proyek

Struktur folder `kode/` terdiri dari satu proyek Web API (`Belajar.RealtimeApi`) dan satu proyek integration test (`Belajar.RealtimeApi.Tests`) yang disatukan oleh `ErpRealtime.slnx`:

```text
kode/
├── ErpRealtime.slnx
├── README.md
├── uji.ps1
├── src/
│   └── Belajar.RealtimeApi/
│       ├── Belajar.RealtimeApi.csproj
│       ├── ErpRealtimeServices.cs
│       └── Program.cs
└── tests/
    └── Belajar.RealtimeApi.Tests/
        ├── Belajar.RealtimeApi.Tests.csproj
        └── RealtimeIntegrationTests.cs
```

Mari periksa file proyek `Belajar.RealtimeApi.csproj` untuk memastikan baseline target framework dan aturan kompilasi:

```xml
<!-- File: kode/src/Belajar.RealtimeApi/Belajar.RealtimeApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Konfigurasi `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` menjaga agar setiap potensi `null` reference (seperti parameter filter opsional `string? statusFilter` atau dictionary lookup) ditangani secara eksplisit sejak tahap kompilasi.

### Langkah 2 · Menelusuri layanan DataLoader anti-N+1

Buka `kode/src/Belajar.RealtimeApi/ErpRealtimeServices.cs`. Bagian pertama file ini mendefinisikan model node GraphQL dan `PoGraphQlDataLoaderService`:

```csharp
// File: kode/src/Belajar.RealtimeApi/ErpRealtimeServices.cs
using System.Collections.Concurrent;

namespace Belajar.RealtimeApi;

public sealed record SupplierNode(string Code, string Name);
public sealed record PoLineNode(string Sku, decimal Qty);
public sealed record PoGraphQlNode(string PoNumber, string Status, SupplierNode Supplier, List<PoLineNode> Lines);
public sealed record PoGraphQlResponse(List<PoGraphQlNode> Items, int DbQueryCount);
public sealed record StockReorderAlert(string WarehouseCode, string Sku, decimal Available, decimal ReorderPoint, DateTimeOffset OccurredAt);
```

Perhatikan penggunaan `decimal` untuk `Qty`, `Available`, dan `ReorderPoint` serta `DateTimeOffset` untuk `OccurredAt` (diisi dengan `DateTimeOffset.UtcNow`). Hal ini mengikuti konvensi akurasi numerik dan waktu UTC di sistem ERP.

Di dalam `PoGraphQlDataLoaderService`, terdapat tiga sumber data simulasi (`_pos`, `_suppliers`, dan `_lines`) serta method `QueryPurchaseOrders(string? statusFilter)` yang sudah kita bahas pada bagian Konsep. Ketika `statusFilter` diisi `"APPROVED"`, hanya `PO-001` dan `PO-003` yang lolos pada Query 1. Keduanya merujuk ke supplier `"SUP-01"`, sehingga pada Query 2 `.Distinct()` memastikan `SUP-01` hanya diambil sekali. Pada Query 3, seluruh baris dari `PO-001` dan `PO-003` diambil dalam satu batch lookup. Hasilnya adalah `PoGraphQlResponse` dengan `Items.Count == 2` dan `DbQueryCount == 3`.

### Langkah 3 · Menelusuri layanan SignalR group alert per gudang

Masih di file yang sama (`ErpRealtimeServices.cs`), bagian kedua mendefinisikan `WarehouseSignalRHubService` yang mengelola penyimpanan alert terisolasi berdasarkan kunci grup `warehouse:{warehouseCode}`:

```csharp
// File: kode/src/Belajar.RealtimeApi/ErpRealtimeServices.cs
public sealed class WarehouseSignalRHubService
{
    private readonly ConcurrentDictionary<string, List<StockReorderAlert>> _groupAlerts = new();

    public StockReorderAlert PublishReorderAlert(string warehouseCode, string sku, decimal available, decimal reorderPoint)
    {
        var alert = new StockReorderAlert(warehouseCode, sku, available, reorderPoint, DateTimeOffset.UtcNow);
        var list = _groupAlerts.GetOrAdd($"warehouse:{warehouseCode}", _ => []);
        lock (list)
        {
            list.Add(alert);
        }
        return alert;
    }

    public IReadOnlyList<StockReorderAlert> ReadGroupAlerts(string warehouseCode)
    {
        if (!_groupAlerts.TryGetValue($"warehouse:{warehouseCode}", out var list))
        {
            return [];
        }
        lock (list)
        {
            return list.ToList();
        }
    }
}
```

Ada dua detail thread-safety yang penting di sini:
1. `_groupAlerts` menggunakan `ConcurrentDictionary` karena beberapa request HTTP atau consumer event dapat menerbitkan alert secara bersamaan.
2. Karena `List<StockReorderAlert>` di dalam dictionary bukan koleksi thread-safe, operasi `Add` dan `ToList()` dilindungi dengan blok `lock (list)`. Mengembalikan `list.ToList()` saat membaca membuat salinan snapshot sehingga pemanggil tidak pernah mengalami `InvalidOperationException` akibat koleksi dimodifikasi saat iterasi berlangsung.

### Langkah 4 · Menelusuri endpoint HTTP, otorisasi gudang, dan SSE

Sekarang buka `kode/src/Belajar.RealtimeApi/Program.cs` untuk melihat bagaimana kedua service tersebut didaftarkan sebagai singleton dan diekspos melalui Minimal API:

```csharp
// File: kode/src/Belajar.RealtimeApi/Program.cs
using Belajar.RealtimeApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<PoGraphQlDataLoaderService>();
builder.Services.AddSingleton<WarehouseSignalRHubService>();

var app = builder.Build();

app.MapPost("/api/v1/realtime/graphql/purchase-orders", (GraphQlPoFilterRequest req, PoGraphQlDataLoaderService gql) =>
    Results.Ok(gql.QueryPurchaseOrders(req.Status)));

app.MapPost("/api/v1/realtime/alerts/reorder", (PublishReorderRequest req, WarehouseSignalRHubService hub) =>
    Results.Ok(hub.PublishReorderAlert(req.WarehouseCode, req.Sku, req.Available, req.ReorderPoint)));

app.MapGet("/api/v1/realtime/alerts/warehouse/{warehouseCode}", (
    string warehouseCode,
    HttpRequest http,
    WarehouseSignalRHubService hub) =>
{
    string allowedWarehouse = http.Headers["X-Allowed-Warehouse"].ToString();
    if (!string.Equals(allowedWarehouse, warehouseCode, StringComparison.OrdinalIgnoreCase))
    {
        return Results.Problem(title: "Akses Gudang Ditolak", detail: "Pengguna tidak memiliki akses ke gudang ini.", statusCode: StatusCodes.Status403Forbidden);
    }
    return Results.Ok(hub.ReadGroupAlerts(warehouseCode));
});

app.MapGet("/api/v1/realtime/events/sse", () =>
{
    const string ssePayload = "event: wo-status\ndata: {\"wo\":\"WO-001\",\"status\":\"IN_PROGRESS\"}\n\n";
    return Results.Text(ssePayload, "text/event-stream");
});

app.Run();

public sealed record GraphQlPoFilterRequest(string? Status);
public sealed record PublishReorderRequest(string WarehouseCode, string Sku, decimal Available, decimal ReorderPoint);

public partial class Program;
```

Perhatikan tiga hal penting pada `Program.cs`:
- Pada endpoint `GET /api/v1/realtime/alerts/warehouse/{warehouseCode}`, kode membandingkan header `X-Allowed-Warehouse` (yang mensimulasikan klaim gudang dari token JWT di production) dengan parameter rute `warehouseCode`. Jika tidak cocok, server mengembalikan `Results.Problem(..., statusCode: StatusCodes.Status403Forbidden)` sesuai standar RFC 9457 Problem Details.
- Pada endpoint `GET /api/v1/realtime/events/sse`, payload menggunakan format `event: wo-status\ndata: ...\n\n` dengan content type `"text/event-stream"`.
- Baris terakhir `public partial class Program;` diperlukan agar proyek test `Belajar.RealtimeApi.Tests` dapat mengakses tipe `Program` untuk `WebApplicationFactory<Program>`.

### Langkah 5 · Menelusuri integration test dengan `WebApplicationFactory`

Buka `kode/tests/Belajar.RealtimeApi.Tests/RealtimeIntegrationTests.cs`. File ini menguji seluruh kontrak modul secara end-to-end di memori:

```csharp
// File: kode/tests/Belajar.RealtimeApi.Tests/RealtimeIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.RealtimeApi.Tests;

public sealed class RealtimeIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task GraphQlPurchaseOrdersMenggunakanDataLoaderBebasNPlusOne()
    {
        using var client = factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/v1/realtime/graphql/purchase-orders", new { status = "APPROVED" });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var body = await res.Content.ReadFromJsonAsync<PoGraphQlResponse>();
        Assert.NotNull(body);
        Assert.Equal(2, body.Items.Count);
        Assert.Equal(3, body.DbQueryCount);
    }

    [Fact]
    public async Task AlertGudangTerisolasiDanSseMengembalikanTextEventStream()
    {
        using var client = factory.CreateClient();

        await client.PostAsJsonAsync("/api/v1/realtime/alerts/reorder", new
        {
            warehouseCode = "WH01",
            sku = "RM-STL-01",
            available = 5m,
            reorderPoint = 20m
        });

        using var forbiddenReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/realtime/alerts/warehouse/WH01");
        forbiddenReq.Headers.Add("X-Allowed-Warehouse", "WH02");
        var forbiddenRes = await client.SendAsync(forbiddenReq);
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenRes.StatusCode);

        using var okReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/realtime/alerts/warehouse/WH01");
        okReq.Headers.Add("X-Allowed-Warehouse", "WH01");
        var okRes = await client.SendAsync(okReq);
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);

        var alerts = await okRes.Content.ReadFromJsonAsync<List<StockReorderAlert>>();
        Assert.NotNull(alerts);
        Assert.Single(alerts);

        var sseRes = await client.GetAsync("/api/v1/realtime/events/sse");
        Assert.Equal("text/event-stream", sseRes.Content.Headers.ContentType?.MediaType);
    }
}
```

Test pertama memverifikasi bahwa query untuk status `"APPROVED"` mengembalikan 2 item PO dengan `DbQueryCount` tepat `3`. Test kedua memverifikasi tiga skenario sekaligus: alert yang diterbitkan untuk `WH01` ditolak dengan `403 Forbidden` saat diminta oleh pengguna `WH02`, berhasil diakses dengan `200 OK` oleh pengguna `WH01`, dan endpoint SSE mengembalikan media type `text/event-stream`.

### Menjalankan dan menguji

Dari root folder modul (`01-aspnet-core/bagian-4-arsitektur/40-graphql-dan-real-time`), jalankan skrip uji atau `dotnet test` langsung di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan `dotnet test` secara langsung dari dalam folder `kode\`:

```powershell
dotnet test .\kode\ErpRealtime.slnx -c Release
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.RealtimeApi -> ...\bin\Release\net10.0\Belajar.RealtimeApi.dll
  Belajar.RealtimeApi.Tests -> ...\bin\Release\net10.0\Belajar.RealtimeApi.Tests.dll
Test run for ...\Belajar.RealtimeApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 711 ms - Belajar.RealtimeApi.Tests.dll (net10.0)
LULUS ErpRealtime.slnx
```

## Konvensi & best practice production

Ketika membawa pola GraphQL, SignalR, dan SSE dari lab lokal ke lingkungan production, tim backend menerapkan konvensi berikut untuk menjaga stabilitas, keamanan, dan performa:

1. **Batasi kedalaman dan kompleksitas query GraphQL:** Jangan pernah membiarkan endpoint `/graphql` menerima query dengan kedalaman tak terbatas. Di Hot Chocolate, konfigurasikan `AddMaxExecutionDepthRule(5)` (atau sesuai kedalaman domain Anda) serta aktifkan analisis biaya query (`CostOptions`) agar query siklik tidak menghabiskan thread pool atau RAM server.
2. **Matikan introspeksi GraphQL dan UI playground di environment production:** Fitur seperti Banana Cake Pop / Nitro dan schema introspection sangat membantu saat development, tetapi di production dapat memetakan seluruh struktur domain internal Anda bagi pihak luar. Batasi dengan `if (app.Environment.IsDevelopment())` atau izinkan hanya untuk role developer internal.
3. **Gunakan `IDbContextFactory<T>` bersama `BatchDataLoader` di EF Core:** `DbContext` standar bersifat *not thread-safe* dan scoped per HTTP request. Karena resolver GraphQL sering berjalan paralel untuk beberapa field sekaligus, gunakan `AddDbContextFactory<AppDbContext>` dan buat `DbContext` berumur pendek (`await using var db = await dbFactory.CreateDbContextAsync(ct)`) di dalam setiap `BatchDataLoader`.
4. **Pisahkan kontrak pesan SignalR dengan strongly-typed Hub (`Hub<T>`):** Hindari pemanggilan `Clients.Group(...).SendAsync("NamaMethodString", payload)` yang rawan salah ketik. Definisikan interface seperti `IWarehouseClient` (`Task ReceiveReorderAlert(StockReorderAlert alert);`) dan warisi `Hub<IWarehouseClient>` agar compiler memeriksa nama method dan tipe argumennya secara statis.
5. **Matikan proxy buffering untuk SSE di reverse proxy:** Jika ASP.NET Core berada di belakang Nginx, YARP, atau ingress controller Kubernetes, proxy sering menampung respons chunked hingga buffer penuh sebelum meneruskannya ke browser. Untuk SSE, set header `Cache-Control: no-cache` dan `X-Accel-Buffering: no` agar event langsung terkirim begitu ditulis oleh server.
6. **Pertahankan batas koneksi dan backpressure:** Pada SignalR maupun SSE, koneksi bertahan lama (long-lived connection). Pantau metrik jumlah koneksi aktif, atur `KeepAliveInterval` dan `ClientTimeoutInterval` secara sadar, dan selalu teruskan `CancellationToken` (`HttpContext.RequestAborted`) agar server segera membebaskan resource saat tab browser ditutup.

> [!IMPORTANT]
> **Di production:** Selalu validasi klaim gudang pengguna di `OnConnectedAsync` maupun saat bergabung ke grup SignalR, pasang `BatchDataLoader` untuk setiap relasi nested GraphQL agar lonjakan data tidak memicu badai query ke SQL Server, dan wajibkan Redis backplane (`AddStackExchangeRedis`) begitu layanan real-time dijalankan lebih dari satu instance.

## Kesalahan umum (anti-pattern)

### 1. Memuat relasi nested GraphQL di dalam resolver tanpa DataLoader

```csharp
// Ilustrasi anti-pattern (salah)
public sealed class PurchaseOrderType
{
    // Dipanggil terpisah untuk setiap baris PO!
    public async Task<SupplierNode?> GetSupplierAsync(
        [Parent] PoHeader po,
        AppDbContext db,
        CancellationToken ct)
    {
        return await db.Suppliers
            .Where(s => s.Code == po.SupplierCode)
            .Select(s => new SupplierNode(s.Code, s.Name))
            .FirstOrDefaultAsync(ct);
    }
}
```

Akibatnya: Untuk daftar berisi 100 PO, resolver ini menembakkan 100 query SQL terpisah ke tabel `Suppliers` (`1 + 100` query, ditambah lagi jika ada relasi `Lines`). Selain memicu latensi tinggi, jika dua field resolver berjalan paralel pada `DbContext` yang sama, EF Core akan melempar `InvalidOperationException` (*A second operation was started on this context instance before a previous operation completed*).

```csharp
// Perbaikan menggunakan BatchDataLoader (benar)
public sealed class SupplierByCodeDataLoader(
    IDbContextFactory<AppDbContext> dbFactory,
    IBatchScheduler batchScheduler,
    DataLoaderOptions options)
    : BatchDataLoader<string, SupplierNode>(batchScheduler, options)
{
    protected override async Task<IReadOnlyDictionary<string, SupplierNode>> LoadBatchAsync(
        IReadOnlyList<string> keys,
        CancellationToken cancellationToken)
    {
        await using var db = await dbFactory.CreateDbContextAsync(cancellationToken);
        return await db.Suppliers
            .Where(s => keys.Contains(s.Code))
            .Select(s => new SupplierNode(s.Code, s.Name))
            .ToDictionaryAsync(s => s.Code, cancellationToken);
    }
}
```

### 2. Mengirim broadcast SignalR ke `Clients.All` untuk alert gudang

```csharp
// Ilustrasi anti-pattern (salah)
public async Task BroadcastReorderAlert(StockReorderAlert alert)
{
    // Semua pengguna yang terhubung (termasuk gudang lain) menerima alert ini!
    await Clients.All.SendAsync("ReorderAlert", alert);
}
```

Akibatnya: Kepala gudang Surabaya (`WH02`) dan bahkan staf sales yang kebetulan membuka dashboard akan menerima informasi stok kritis milik gudang Jepara (`WH01`). Selain mengotori UI dengan notifikasi yang tidak relevan, ini adalah kebocoran data lintas otorisasi.

```csharp
// Perbaikan menargetkan grup spesifik gudang (benar)
public async Task BroadcastReorderAlert(StockReorderAlert alert)
{
    string groupName = $"warehouse:{alert.WarehouseCode}";
    await Clients.Group(groupName).SendAsync("ReorderAlert", alert);
}
```

> [!WARNING]
> **Jebakan:** Mengirim broadcast SignalR ke `Clients.All` untuk alert gudang membocorkan informasi stok antargudang atau cabang ke pengguna yang tidak berhak. Selalu targetkan `Clients.Group($"warehouse:{warehouseCode}")` dan jangan pernah bergantung pada filter di sisi frontend (JavaScript) untuk menyembunyikan pesan yang sudah terlanjur dikirim lewat WebSocket.

### 3. Mengizinkan client bergabung ke grup SignalR tanpa memverifikasi klaim akses

```csharp
// Ilustrasi anti-pattern (salah)
public sealed class WarehouseHub : Hub
{
    public async Task JoinWarehouse(string warehouseCode)
    {
        // Percaya begitu saja pada parameter yang dikirim client
        await Groups.AddToGroupAsync(Context.ConnectionId, $"warehouse:{warehouseCode}");
    }
}
```

Akibatnya: Pengguna yang hanya berwenang di `WH01` dapat memodifikasi payload WebSocket di DevTools browser untuk memanggil `JoinWarehouse("WH02")` dan menyadap alert gudang lain (celah *Broken Access Control* / IDOR).

```csharp
// Perbaikan memvalidasi klaim pengguna di server (benar)
public sealed class WarehouseHub : Hub
{
    public async Task JoinWarehouse(string warehouseCode)
    {
        string? allowedWarehouse = Context.User?.FindFirst("warehouse_code")?.Value;
        if (!string.Equals(allowedWarehouse, warehouseCode, StringComparison.OrdinalIgnoreCase))
        {
            throw new HubException("Akses gudang ditolak.");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, $"warehouse:{warehouseCode}");
    }
}
```

### 4. Lupa mengakhiri frame Server-Sent Events (SSE) dengan baris kosong ganda (`\n\n`)

```csharp
// Ilustrasi anti-pattern (salah)
app.MapGet("/api/v1/realtime/events/sse", () =>
{
    // Hanya satu \n di akhir — browser menunggu batas frame yang tidak pernah tiba!
    const string payload = "event: wo-status\ndata: {\"wo\":\"WO-001\",\"status\":\"IN_PROGRESS\"}\n";
    return Results.Text(payload, "text/event-stream");
});
```

Akibatnya: Menurut spesifikasi Server-Sent Events, sebuah event baru dianggap lengkap dan di-dispatch ke listener `EventSource` di browser setelah server mengirim baris kosong (`\n\n` atau `\r\n\r\n`). Jika hanya ada satu `\n`, browser terus menahan pesan di buffer internalnya dan handler UI tidak pernah terpanggil.

```csharp
// File: kode/src/Belajar.RealtimeApi/Program.cs
app.MapGet("/api/v1/realtime/events/sse", () =>
{
    const string ssePayload = "event: wo-status\ndata: {\"wo\":\"WO-001\",\"status\":\"IN_PROGRESS\"}\n\n";
    return Results.Text(ssePayload, "text/event-stream");
});
```

## Di dunia nyata

Pada sistem ERP manufaktur seperti **PT Jati Rekaan Furnitama** yang mengoperasikan pabrik utama di Jepara dan gudang distribusi di Surabaya, kebutuhan akses data tidak pernah seragam.

Di ruang kantor pusat, analis PPIC dan manajer purchasing bekerja dengan laporan agregasi yang menyentuh tiga domain sekaligus: header PO dari modul Purchasing, profil vendor dari Master Data, dan daftar item beserta sisa kuantitas penerimaan dari Inventory. Sebelum memakai GraphQL dengan DataLoader, tim sering menghadapi keluhan klasik: menambah satu kolom saja di tabel laporan web memaksa tim backend mengubah DTO REST, memperbarui Swagger, dan me-deploy ulang controller, atau sebaliknya halaman menjadi lambat karena frontend melakukan puluhan panggilan API berantai. Dengan satu endpoint GraphQL yang dipasangi `BatchDataLoader`, perubahan tampilan tabel di sisi frontend tidak lagi memerlukan perubahan endpoint backend, sementara beban SQL Server tetap terkendali di jumlah query yang konstan.

Sementara itu, di lantai gudang dan area produksi, pengguna tidak membuka tabel analitik statis—mereka membutuhkan kesadaran situasional (*situational awareness*) yang cepat. Ketika operator forklift mencatat penerimaan atau pengeluaran papan kayu jati yang membuat stok tersedia jatuh di bawah `ReorderPoint`, alert SignalR harus muncul di layar Kepala Gudang wilayah terkait dalam hitungan detik agar Purchase Request darurat segera dibuat sebelum lini produksi berhenti. Pemisahan grup `warehouse:JEPARA` dan `warehouse:SURABAYA` memastikan tim di Surabaya tidak terganggu oleh alert bahan baku mentah di Jepara, sementara Redis backplane menjaga sistem tetap konsisten ketika aplikasi di-scale menjadi beberapa container saat jam sibuk tutup buku atau pengiriman massal.

Untuk layar monitor besar (TV dashboard) di area perakitan yang hanya menampilkan progres `WorkOrder` dari `RELEASED` menjadi `IN_PROGRESS` dan `COMPLETED`, SSE menjadi pilihan yang pragmatis. Perangkat monitor tidak membutuhkan saluran dua arah, sehingga penggunaan `text/event-stream` dengan reconnect otomatis membuat tampilan tetap pulih sendiri meskipun koneksi Wi-Fi pabrik sempat terputus sesaat.

## Latihan

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/` terlebih dahulu. Setiap latihan berupa file C# mandiri (single-file program .NET 10) yang dapat dijalankan langsung dengan `dotnet run .\<NamaFile>.cs`. Setelah selesai, bandingkan pekerjaan Anda dengan implementasi dan penjelasan di folder `solusi/`.

1. **[Dasar] PO DataLoader Batcher**
   Buat program C# mandiri yang mensimulasikan pengambilan 3 Purchase Order (`PO-1`, `PO-2`, `PO-3`) beserta data supplier dan jumlah baris PO menggunakan pola batching (kumpulkan key supplier yang unik lalu muat sekaligus, dan muat seluruh lines sekaligus). Pastikan total penghitung query tetap `3` (`Debug.Assert(queries == 3)`).
   - *Kriteria selesai:* Program berhasil dijalankan dengan `dotnet run` tanpa assertion error, mencetak `LULUS: PoDataLoaderBatcher`, dan hasilnya sesuai dengan [solusi/latihan-1](solusi/latihan-1/README.md).

2. **[Dasar] Warehouse Group Auth Guard**
   Implementasikan fungsi `CanJoinGroup(string userWarehouseClaim, string groupName)` yang hanya mengembalikan `true` apabila `groupName` cocok secara *case-insensitive* dengan format `warehouse:{userWarehouseClaim}`. Verifikasi bahwa pengguna dengan klaim `WH01` diizinkan masuk ke `warehouse:WH01` tetapi ditolak untuk `warehouse:WH02`.
   - *Kriteria selesai:* Kedua skenario `Debug.Assert` lulus, program mencetak `LULUS: WarehouseGroupAuthGuard`, dan logikanya sesuai dengan [solusi/latihan-2](solusi/latihan-2/README.md).

3. **[Menengah] Reorder Alert Broadcaster**
   Implementasikan fungsi `CheckAndAlert(string wh, string sku, decimal available, decimal reorderPoint, Action<string> sendToGroup)` yang hanya menerbitkan alert ke grup `warehouse:{wh}` apabila `available < reorderPoint`. Uji dengan dua kasus: satu SKU di bawah reorder point (harus mengirim alert) dan satu SKU di atas reorder point (tidak boleh mengirim alert).
   - *Kriteria selesai:* Hanya 1 alert yang terkirim untuk kasus di bawah reorder point ke grup `warehouse:WH01`, program mencetak `LULUS: ReorderAlertBroadcaster`, dan sesuai dengan [solusi/latihan-3](solusi/latihan-3/README.md).

4. **[Tantangan] SSE Event Formatter**
   Implementasikan fungsi `FormatSse(string eventName, string jsonData)` yang menghasilkan payload Server-Sent Events valid sesuai spesifikasi `event:` dan `data:` serta diakhiri baris kosong ganda (`\n\n`). Verifikasi awalan dan akhiran string menggunakan `Debug.Assert`.
   - *Kriteria selesai:* Payload diawali `event: wo-status\n`, diakhiri `\n\n`, program mencetak `LULUS: SseEventFormatter`, dan sesuai dengan [solusi/latihan-4](solusi/latihan-4/README.md).

## Ringkasan

- **GraphQL untuk pelaporan lintas modul:** Gunakan GraphQL (Hot Chocolate) saat client yang beragam membutuhkan query fleksibel pada graph relasi antar-modul, sambil tetap mempertahankan REST untuk operasi command/mutasi transaksional.
- **DataLoader menghilangkan N+1 query:** `BatchDataLoader` dan `GroupedDataLoader` mengumpulkan key dari seluruh resolver pada tingkat yang sama lalu mengeksekusinya dalam satu batch query, menjaga jumlah query database tetap konstan (misalnya tepat `3` query untuk PO + Supplier + Lines).
- **SignalR Group menjaga isolasi data:** Selalu kirim notifikasi real-time spesifik konteks ke `Clients.Group($"warehouse:{code}")`, bukan `Clients.All`, dan validasi klaim akses pengguna di server sebelum mengizinkan koneksi bergabung ke grup.
- **Redis Backplane wajib untuk scale-out:** Ketika SignalR berjalan di lebih dari satu instance server, aktifkan Redis backplane (`AddStackExchangeRedis`) agar pesan grup tersinkronisasi ke seluruh instance.
- **SSE untuk streaming satu arah yang ringan:** Pilih Server-Sent Events (`text/event-stream`, dengan akhir frame `\n\n` dan `Results.ServerSentEvents` di ASP.NET Core 10) untuk feed status satu arah seperti monitor Work Order tanpa overhead WebSocket penuh.
- **Perlindungan production:** Selalu batasi kedalaman/kompleksitas query GraphQL, matikan introspeksi publik di production, gunakan `IDbContextFactory` pada DataLoader EF Core, dan matikan proxy buffering (`X-Accel-Buffering: no`) untuk SSE.

## Referensi resmi

- [ChilliCream Hot Chocolate Documentation (GraphQL for .NET)](https://chillicream.com/docs/hotchocolate/v15)
- [Hot Chocolate DataLoader Documentation](https://chillicream.com/docs/hotchocolate/v15/fetching-data/dataloader)
- [Microsoft Learn — Overview of ASP.NET Core SignalR](https://learn.microsoft.com/en-us/aspnet/core/signalr/introduction)
- [Microsoft Learn — Set up a Redis backplane for ASP.NET Core SignalR](https://learn.microsoft.com/en-us/aspnet/core/signalr/redis-backplane)
- [Microsoft Learn — SignalR Groups and User Management](https://learn.microsoft.com/en-us/aspnet/core/signalr/groups)
- [Microsoft Learn — Server-Sent Events in ASP.NET Core (`TypedResults.ServerSentEvents`)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/responses#server-sent-events)
- [MDN Web Docs — Using Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)

## Checkpoint capstone

Terapkan konsep dan pola dari modul ini ke [Capstone Mini ERP Manufaktur (Milestone M3)](../../capstone-erp-manufaktur/README.md):

- [ ] **M3-F06 (Dashboard Real-time SignalR):** Alert stok di bawah reorder point dan pembaruan status Work Order muncul di dashboard maksimal 2 detik setelah mutasi pemicu (`NFR-04`), dikirim khusus ke grup SignalR `warehouse:{code}` dan hanya dapat diikuti oleh pengguna yang memiliki akses ke gudang tersebut.
- [ ] **M3-F07 (Laporan GraphQL Lintas Modul):** Query GraphQL daftar Purchase Order beserta `Supplier` dan `Lines` berjalan menggunakan Hot Chocolate + `BatchDataLoader` dengan jumlah query SQL yang konstan (bebas N+1), serta dibuktikan melalui integration test.
- [ ] **Kesiapan Scale-out & Keamanan:** SignalR Hub terkonfigurasi dengan Redis backplane untuk deployment multi-instance, serta endpoint GraphQL memiliki batas kedalaman query (`MaxExecutionDepth`) di konfigurasi production.

---

← [39 · Microservices](../39-microservices/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [41 · Performance & Scalability](../41-performance-dan-scalability/README.md) →
