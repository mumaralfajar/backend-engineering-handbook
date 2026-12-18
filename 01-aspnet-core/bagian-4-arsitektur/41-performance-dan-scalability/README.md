# Modul 41 — Performance & Scalability di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 40 — GraphQL & Real-time](../40-graphql-dan-real-time/README.md)

Saat sistem mini ERP **PT Jati Rekaan Furnitama** mulai dipakai penuh oleh gudang Jepara, gudang distribusi Surabaya, tim PPIC, dan portal penjualan, masalah performa hampir selalu muncul bukan karena satu baris kode yang lambat di laptop developer, melainkan karena kombinasi alokasi memori berulang, konkurensi tanpa batas, dan perebutan koneksi database. Proses MRP malam hari yang mem-parse puluhan ribu baris Bill of Materials (BOM) bisa memicu jeda Garbage Collector (GC) yang panjang, sementara lonjakan request dari handheld scanner gudang dan dashboard manajer dapat membuat [thread pool](../../../05-lampiran/glosarium.md#thread-pool) kehabisan worker thread atau membuat SQL Server kewalahan menerima ratusan koneksi serentak.

Modul ini membekali Anda dengan disiplin rekayasa performa di .NET 10 dan ASP.NET Core 10: mengukur sebelum menebak dengan BenchmarkDotNet serta `dotnet-*` CLI tools, memangkas alokasi heap memakai `ReadOnlySpan<char>` dan `ArrayPool<T>`, menjaga responsivitas lewat async yang benar dan [backpressure](../../../05-lampiran/glosarium.md#backpressure) menggunakan `SemaphoreSlim`, menghitung batas aman [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling), memahami trade-off [Native AOT](../../../05-lampiran/glosarium.md#native-aot) untuk layanan ringan, serta memverifikasi SLA persentil (p50, p95, p99) melalui [load test](../../../05-lampiran/glosarium.md#load-test) k6.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengukur baseline performa aplikasi .NET 10 menggunakan BenchmarkDotNet, `dotnet-counters`, `dotnet-trace`, dan `dotnet-dump` sebelum melakukan optimasi kode.
2. Mengurangi tekanan Garbage Collector pada jalur kode panas (hot path) dengan mengganti alokasi string berulang menjadi slicing berbasis `ReadOnlySpan<char>` dan buffer `ArrayPool<T>`.
3. Menerapkan pola async non-blocking dan mekanisme [backpressure](../../../05-lampiran/glosarium.md#backpressure) berbasis `SemaphoreSlim` untuk mencegah thread pool starvation dan mengevaluasi tail latency (`p50`, `p95`, `p99`).
4. Menghitung dan membatasi ukuran [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling) database sesuai kapasitas inti CPU agar horizontal scaling tidak melumpuhkan server database.
5. Menilai kesiapan layanan untuk dikompilasi dengan [Native AOT](../../../05-lampiran/glosarium.md#native-aot) serta merancang skrip [load test](../../../05-lampiran/glosarium.md#load-test) k6 guna mendokumentasikan perbandingan performa sebelum dan sesudah optimasi.

## Konsep

### Masalah yang diselesaikan

Di fase awal pengembangan, target utama tim backend adalah kebenaran fungsional: endpoint mengembalikan status HTTP yang tepat, aturan domain terjaga, dan integration test lulus. Namun ketika sistem masuk ke beban production di **PT Jati Rekaan Furnitama**, tiga gejala klasik mulai terasa:

1. **Throughput turun saat impor BOM atau sinkronisasi katalog:** Ketika modul PPIC mengimpor 50.000 baris BOM berformat `FG-CHAIR-01|RM-STL-01|4.5`, pemakaian `string.Split('|')` menciptakan ratusan ribu objek array dan string sementara di heap. Garbage Collector harus bekerja lebih sering, mengonsumsi CPU yang seharusnya dipakai melayani request HTTP.
2. **Tail latency melonjak di jam sibuk:** Saat 100+ request masuk bersamaan untuk memeriksa stok atau mengirim batch notifikasi, kode yang memanggil `.Result` atau melepas `Task.WhenAll` tanpa batas konkurensi langsung memicu antrean di thread pool atau membanjiri downstream service. Rata-rata latency (mean) mungkin tampak wajar, tetapi persentil ke-95 (p95) dan ke-99 (p99) melampaui batas SLA 150 ms.
3. **Database menjadi bottleneck saat scale-out:** Menambah jumlah instance container aplikasi (horizontal scaling) dari 2 menjadi 8 tanpa membatasi `Max Pool Size` justru membuat total koneksi ke SQL Server membengkak hingga ratusan koneksi aktif. Alih-alih lebih cepat, database melambat akibat perebutan lock dan context switching.

> [!NOTE]
> Proyek contoh di folder `kode/` (`Belajar.PerfApi` dan `Belajar.PerfApi.Tests`) adalah **simulasi in-memory offline** yang berjalan di dalam satu proses melalui `WebApplicationFactory<Program>`. `AsyncBackpressureRunner` menggunakan `Task.Delay(2)` untuk mensimulasikan I/O downstream yang terikat konkurensi, dan `SqlPoolAdvisor` menghitung rekomendasi secara deterministik tanpa terhubung ke SQL Server atau PostgreSQL sungguhan. Di production yang terdistribusi, angka aktual tetap wajib diukur terhadap database, jaringan, dan load generator nyata seperti k6.

```mermaid
flowchart LR
    REQ["100+ Concurrent Requests"] --> SEM["SemaphoreSlim (Backpressure)"]
    SEM --> SPAN["Zero-Alloc Span Parser"]
    SPAN --> POOL["SQL Connection Pool (Max Cap)"]
    POOL --> DB["Database Server"]
```

### Mengukur sebelum mengoptimalkan: BenchmarkDotNet dan `dotnet-*` CLI tools

Aturan pertama rekayasa performa adalah **jangan pernah menebak bottleneck**. Menurut Hukum Amdahl, mengoptimalkan bagian kode yang hanya menyumbang 2% dari total waktu eksekusi hampir tidak memberi dampak pada latency endpoint secara keseluruhan, sementara kompleksitas kode justru meningkat. Karena itu, setiap perubahan optimasi harus diawali dan diakhiri dengan pengukuran terukur.

Untuk **micro-benchmark** di level method (misalnya membandingkan `string.Split` melawan `ReadOnlySpan<char>.IndexOf`), gunakan **BenchmarkDotNet**. BenchmarkDotNet menangani pemanasan JIT (Just-In-Time compiler), menjalankan puluhan iterasi hingga hasil stabil secara statistik, menyingkirkan outlier, dan menampilkan kolom `Mean`, `Error`, `StdDev`, `Gen0`/`Gen1`/`Gen2`, serta `Allocated` (jumlah byte yang dialokasikan di managed heap per pemanggilan). Mengukur fungsi C# hanya dengan satu kali `Stopwatch` di mode Debug hampir selalu menghasilkan data yang menyesatkan karena JIT belum mengoptimalkan loop dan alokasi GC belum terisolasi.

Untuk **observasi proses yang sedang berjalan** (baik di staging maupun container production Linux), ekosistem .NET menyediakan serangkaian diagnostic CLI tools resmi:

| Tool | Fungsi utama | Metrik / keluaran kunci | Kapan dipakai |
|---|---|---|---|
| `dotnet-counters` | Pemantauan metrik real-time ringan | `cpu-usage`, `gc-heap-size`, `gen-0-gc-count`, `threadpool-queue-length`, `http-request-duration` | Langkah pertama saat menduga lonjakan CPU, GC, atau thread pool starvation |
| `dotnet-trace` | Pengambilan trace performa tanpa restart proses | File `.nettrace` / `.speedscope.json` untuk flame graph CPU | Menemukan method mana yang paling banyak memakan waktu CPU atau memblokir thread |
| `dotnet-dump` | Pengambilan dan analisis memory dump | Jumlah objek per tipe, akar referensi (GC roots), ukuran LOH | Menyelidiki kebocoran memori (memory leak) atau heap yang terus membengkak |
| `dotnet-gcdump` | Snapshot ringan isi heap tanpa dump penuh | Grafik tipe objek yang bertahan di memori | Audit cepat alokasi memori di container dengan disk terbatas |

Saat membaca hasil pengukuran latency, hindari bergantung pada nilai rata-rata (average/mean). Jika 95 request selesai dalam 10 ms tetapi 5 request selesai dalam 800 ms, rata-ratanya terlihat "aman" di angka ~49 ms, padahal 1 dari 20 pengguna mengalami jeda hampir satu detik. Karena itu, tim backend memakai **persentil**:

- **p50 (median):** Separuh request lebih cepat dari angka ini; menggambarkan pengalaman pengguna tipikal.
- **p95:** 95% request selesai di bawah angka ini; sering dijadikan batas SLA operasional (di modul ini targetnya `<= 150 ms`).
- **p99:** 99% request selesai di bawah angka ini; sangat sensitif terhadap jeda GC Gen2, lock contention, dan antrean thread pool.

### Garbage Collector dan zero-allocation dengan `Span<T>` dan `ArrayPool<T>`

Managed heap di .NET dikelola oleh Garbage Collector (GC) yang membagi objek ke dalam tiga generasi ditambah Large Object Heap (LOH) untuk objek berukuran 85.000 byte atau lebih:

- **Gen0:** Objek berumur pendek (variabel lokal, hasil `string.Split`, DTO sementara). Koleksi Gen0 sangat cepat (sub-milidetik hingga beberapa milidetik), tetapi bila laju alokasi terlalu tinggi, GC harus berjalan terus-menerus.
- **Gen1:** Penyangga bagi objek yang selamat dari koleksi Gen0.
- **Gen2 dan LOH:** Objek berumur panjang (cache statis, singleton) dan array besar. Koleksi Gen2 bersifat *full GC* yang dapat menjeda eksekusi thread aplikasi (stop-the-world pause) jauh lebih lama sehingga merusak p99 latency.

Pada skenario parsing teks seperti membaca file atau stream BOM di **PT Jati Rekaan Furnitama**, memanggil `line.Trim().Split('|')` terlihat ringkas, tetapi setiap baris membuat minimal empat objek baru di heap: satu string hasil `Trim()`, satu array `string[]`, dan tiga substring di dalam array tersebut. Jika satu batch berisi 50.000 baris, kita menciptakan sekitar 200.000 objek sementara hanya untuk membaca teks sebelum validasi angka dilakukan.

`ReadOnlySpan<char>` menyelesaikan masalah ini karena `Span<T>` dan `ReadOnlySpan<T>` adalah `ref struct` yang merepresentasikan irisan (slice) memori yang berdekatan—baik di heap, stack, maupun unmanaged memory—**tanpa menyalin data atau mengalokasikan objek baru**. Operasi `span.Trim()`, `span.IndexOf('|')`, dan `span[..firstSep]` hanya menggeser pointer dan panjang irisan di register atau stack.

Perhatikan implementasi aktual pada `SpanBomParser` di `kode/`:

```csharp
// File: src/Belajar.PerfApi/ErpPerfServices.cs
public sealed class SpanBomParser
{
    public ParsedBomLine ParseLine(string line)
    {
        ReadOnlySpan<char> span = line.AsSpan().Trim();
        int firstSep = span.IndexOf('|');
        if (firstSep <= 0) throw new ArgumentException("Format BOM tidak valid");

        ReadOnlySpan<char> finishedSku = span[..firstSep];
        ReadOnlySpan<char> rest = span[(firstSep + 1)..];
        int secondSep = rest.IndexOf('|');
        if (secondSep <= 0) throw new ArgumentException("Format BOM tidak valid");

        ReadOnlySpan<char> componentSku = rest[..secondSep];
        ReadOnlySpan<char> qtySpan = rest[(secondSep + 1)..];
        if (!decimal.TryParse(qtySpan, out decimal qty) || qty <= 0m)
        {
            throw new ArgumentException("Kuantitas BOM harus angka positif");
        }

        return new ParsedBomLine(finishedSku.ToString(), componentSku.ToString(), qty);
    }
}
```

Perhatikan trade-off penting pada kode di atas:

1. **Eliminasi alokasi perantara:** `Trim()`, pencarian dua pemisah `'|'`, dan `decimal.TryParse(qtySpan, ...)` berjalan dengan **nol alokasi heap**. Bahkan jika baris ternyata tidak valid (misalnya kuantitas bernilai negatif atau bukan angka), `ArgumentException` dilempar sebelum satu pun substring sempat dialokasikan.
2. **Materialisasi akhir untuk DTO:** Pemanggilan `finishedSku.ToString()` dan `componentSku.ToString()` tetap mengalokasikan dua string pada akhir method karena `ParsedBomLine` adalah record yang akan diserialisasikan ke JSON oleh endpoint HTTP. Jika Anda menulis loop agregasi atau validasi batch yang tidak perlu menyimpan string hasil ke DTO, Anda cukup memproses `ReadOnlySpan<char>` di dalam loop sehingga alokasi heap benar-benar mendekati nol.
3. **Keterbatasan `ref struct`:** Karena `ReadOnlySpan<char>` hanya boleh hidup di stack, Anda tidak bisa menyimpannya sebagai field di class biasa, tidak bisa memasukkannya ke dalam ekspresi lambda yang menangkap state heap, dan tidak bisa mempertahankannya melewati batas `await`. Untuk buffer berukuran besar yang harus melewati operasi `async` (misalnya membaca stream file Excel/CSV ribuan baris), gunakan `ArrayPool<byte>.Shared.Rent(...)` atau `Memory<T>`, dan pastikan selalu mengembalikannya dengan `Return(...)` di blok `finally`.

### Thread pool starvation, async yang benar, dan backpressure dengan `SemaphoreSlim`

ASP.NET Core memproses request HTTP dan kelanjutan operasi `async` menggunakan .NET **Thread Pool**. Jumlah worker thread awal di thread pool disesuaikan dengan jumlah core CPU. Ketika kode menjalankan operasi I/O (kueri database, panggilan HTTP ke service lain) dengan `await` yang benar, thread pool mengembalikan worker thread ke pool sambil menunggu I/O selesai di level sistem operasi. Satu server dengan 8 core dapat melayani ribuan request bersamaan dengan sangat sedikit thread.

Masalah muncul dalam dua bentuk yang berlawanan:

- **Sync-over-async (`.Result`, `.Wait()`, `.GetAwaiter().GetResult()`):** Thread yang seharusnya bebas malah tertahan diam menunggu `Task` selesai. Jika puluhan request masuk bersamaan dan semuanya memblokir thread, seluruh worker thread di thread pool habis terpakai. Fenomena ini disebut **thread pool starvation**. Thread pool memang memiliki mekanisme *hill-climbing* untuk menambah thread baru saat antrean menumpuk, tetapi penambahan itu sengaja lambat (sekitar 1–2 thread per detik) agar sistem tidak kebanjiran thread. Akibatnya, request sederhana seperti `/health` pun ikut tertahan di antrean hingga timeout.
- **Unbounded concurrency (`Task.WhenAll` tanpa batas):** Menjalankan 1.000 `Task` async sekaligus memang tidak memblokir thread, tetapi mengirimkan 1.000 koneksi serentak ke database atau service eksternal. Downstream yang lambat akan merespons makin lambat, antrean memori membengkak, dan seluruh sistem mengalami *cascading failure*.

Solusinya adalah **backpressure** menggunakan `SemaphoreSlim` untuk membatasi jumlah operasi yang boleh berjalan bersamaan (*max concurrency*):

```csharp
// File: src/Belajar.PerfApi/ErpPerfServices.cs
public sealed class AsyncBackpressureRunner
{
    public async Task<AsyncBatchSummary> RunBatchAsync(int taskCount, int maxConcurrency = 16)
    {
        using var gate = new SemaphoreSlim(maxConcurrency, maxConcurrency);
        var durationsMs = new ConcurrentBag<double>();

        var tasks = Enumerable.Range(0, taskCount).Select(async _ =>
        {
            await gate.WaitAsync();
            try
            {
                var sw = Stopwatch.StartNew();
                await Task.Delay(2);
                sw.Stop();
                durationsMs.Add(sw.Elapsed.TotalMilliseconds);
            }
            finally
            {
                gate.Release();
            }
        });

        await Task.WhenAll(tasks);

        double[] sorted = durationsMs.OrderBy(x => x).ToArray();
        double p50 = Percentile(sorted, 50);
        double p95 = Percentile(sorted, 95);
        double p99 = Percentile(sorted, 99);
        return new AsyncBatchSummary(sorted.Length, p50, p95, p99, p95 <= 150.0);
    }

    private static double Percentile(double[] sorted, int p)
    {
        if (sorted.Length == 0) return 0.0;
        int idx = (int)Math.Ceiling((p / 100.0) * sorted.Length) - 1;
        return sorted[Math.Clamp(idx, 0, sorted.Length - 1)];
    }
}
```

Beberapa detail teknis pada `AsyncBackpressureRunner` di atas patut dicermati:

1. **`await gate.WaitAsync()`:** Menunggu giliran secara asynchronous tanpa memblokir worker thread. Jika 100 tugas masuk dan `maxConcurrency = 16`, maksimal hanya 16 tugas yang aktif pada satu waktu; 84 sisanya menunggu dengan ringan hingga salah satu slot dilepas.
2. **`try ... finally { gate.Release(); }`:** Pelepasan semaphore **wajib** berada di blok `finally`. Jika operasi di dalam `try` melempar exception dan `Release()` terlewat, satu slot semaphore hilang permanen hingga akhirnya seluruh batch mengalami deadlock.
3. **Koleksi aman thread (`ConcurrentBag<double>`):** Karena beberapa task berjalan paralel di thread pool dan menulis hasil durasi secara bersamaan, `List<double>` biasa tidak aman (bisa korup atau melempar exception). `ConcurrentBag<double>` aman untuk penulisan konkuren sebelum diurutkan untuk menghitung persentil.
4. **Kalkulasi persentil nearest-rank:** Method `Percentile` mengurutkan sampel lalu mengambil indeks `Ceiling((p / 100.0) * N) - 1` yang dijaga dengan `Math.Clamp`. Untuk 100 sampel, p95 mengambil elemen ke-95 (indeks 94), lalu memverifikasi apakah `p95 <= 150.0` ms.

### Connection pooling dan batas kapasitas database

Membuka koneksi baru ke SQL Server atau PostgreSQL membutuhkan handshake TCP, negosiasi TLS, dan autentikasi kredensial—proses yang memakan waktu puluhan milidetik dan membebani CPU database. Karena itu, driver database di .NET (`Microsoft.Data.SqlClient` dan `Npgsql`) mengaktifkan **connection pooling** secara default. Saat aplikasi memanggil `connection.Close()` atau keluar dari blok `await using var conn`, koneksi fisik tidak ditutup; ia dikembalikan ke pool untuk dipakai ulang oleh request berikutnya yang memakai connection string yang identik.

Namun, pengaturan default `Max Pool Size=100` di driver sering menjadi jebakan saat arsitektur beralih ke **horizontal scaling**. Bayangkan **PT Jati Rekaan Furnitama** men-deploy 8 pod ASP.NET Core di belakang load balancer untuk menangani jam sibuk. Jika masing-masing pod diizinkan membuka hingga 100 koneksi, database server berpotensi menerima `8 × 100 = 800` koneksi serentak. Database dengan 8 atau 16 vCPU akan menghabiskan sebagian besar siklus CPU untuk context switching, manajemen memori per sesi, dan penyelesaian lock/deadlock, bukan mengeksekusi query.

Di `Belajar.PerfApi`, `SqlPoolAdvisor` merangkum heuristik batas aman per instance aplikasi:

```csharp
// File: src/Belajar.PerfApi/ErpPerfServices.cs
public sealed class SqlPoolAdvisor
{
    public SqlPoolRecommendation Recommend(int cpuCores)
    {
        int raw = Math.Max(10, cpuCores * 4);
        int capped = Math.Min(raw, 40);
        return new SqlPoolRecommendation(cpuCores, capped, 40);
    }
}
```

Rumus `Math.Min(Math.Max(10, cpuCores * 4), 40)` menetapkan tiga aturan praktis:

- **Batas bawah 10:** Bahkan pada container kecil (1–2 vCPU), pool minimal menyediakan 10 koneksi agar request paralel tidak langsung antre hanya karena 2–3 query lambat.
- **Skala proporsional (`cpuCores * 4`):** Jumlah koneksi aktif yang efisien biasanya sebanding dengan kapasitas I/O dan core CPU yang tersedia.
- **Hard cap 40 per instance:** Melindungi database saat aplikasi di-scale out ke banyak replica. Jika Anda men-deploy 5 replica dengan batas 40, total koneksi maksimal ke database terkendali di angka 200—masih dalam batas sehat untuk server database menengah.

### Native AOT, horizontal scaling, dan load testing dengan k6

Sejak .NET 8 dan semakin matang di .NET 10, ASP.NET Core mendukung **Native AOT** (`<PublishAot>true</PublishAot>`). Alih-alih mengirimkan Intermediate Language (IL) yang harus dikompilasi oleh JIT saat aplikasi menyala, Native AOT mengompilasi aplikasi dan runtime-nya langsung menjadi biner kode mesin native saat proses publish.

Dampaknya terasa jelas pada microservice ringan yang sering melakukan scale-out atau cold-start di container (misalnya service `Inventory` yang diekstrak dari monolith pada Milestone M3):

- **Startup sangat cepat:** Tidak ada fase JIT warmup, sehingga container siap menerima trafik dalam hitungan puluhan milidetik.
- **Konsumsi RAM lebih kecil:** JIT compiler dan metadata IL yang tidak terpakai ikut dipangkas (trimmed) oleh linker.

Namun Native AOT bukan solusi gratis untuk semua aplikasi. Ia memiliki trade-off arsitektural yang ketat:

- **Tidak ada reflection dinamis atau `Reflection.Emit`:** Serializer dan router harus memakai source generator yang bekerja pada waktu kompilasi, seperti `JsonSerializerContext` untuk `System.Text.Json` dan Minimal API Request Delegate Generator.
- **Kompatibilitas library pihak ketiga:** Banyak library ORM atau reflection-heavy (termasuk beberapa fitur dinamis EF Core yang belum sepenuhnya AOT-friendly untuk semua skenario query kompleks) masih lebih nyaman dijalankan di mode JIT standar atau ReadyToRun (R2R). Karena itu, gunakan Native AOT secara selektif pada service yang paling diuntungkan dari startup cepat dan footprint memori kecil.

Selain optimasi di level proses, [scalability](../../../05-lampiran/glosarium.md#scalability) horizontal menuntut aplikasi bersifat **stateless**:

- Jangan menyimpan status sesi pengguna, keranjang, atau lock bisnis hanya di memori lokal (`IMemoryCache` / `ConcurrentDictionary`) jika ada lebih dari satu instance di belakang load balancer. Gunakan Redis atau database bersama agar request kedua dari pengguna yang sama bisa dilayani oleh instance mana saja.
- Verifikasi ketahanan arsitektur dengan **k6**, load testing tool berbasis skrip JavaScript yang ringan dan dapat dijalankan dari terminal maupun CI pipeline. Dalam skrip k6, Anda mendefinisikan Virtual Users (VU), durasi skenario (smoke, load, stress, atau spike), serta `thresholds` seperti `http_req_duration: ['p(95)<150']` dan `http_req_failed: ['rate<0.01']`. Jika threshold gagal terpenuhi, k6 keluar dengan exit code non-zero sehingga regresi performa bisa langsung terdeteksi sebelum kode masuk ke production.

## Praktik

Pada bagian ini, kita menelusuri proyek `kode/ErpPerf.slnx` yang membungkus ketiga komponen utama modul—`SpanBomParser`, `AsyncBackpressureRunner`, dan `SqlPoolAdvisor`—ke dalam Minimal API `Belajar.PerfApi` serta memverifikasinya lewat `Belajar.PerfApi.Tests`.

### Langkah 1 · Memeriksa struktur project dan konfigurasi build

Proyek latihan terletak di `01-aspnet-core/bagian-4-arsitektur/41-performance-dan-scalability/kode/` dengan dua project di dalam `ErpPerf.slnx`:

- `src/Belajar.PerfApi/Belajar.PerfApi.csproj` (API ASP.NET Core .NET 10 dengan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`).
- `tests/Belajar.PerfApi.Tests/Belajar.PerfApi.Tests.csproj` (proyek xUnit yang memakai `Microsoft.AspNetCore.Mvc.Testing` untuk menjalankan API secara in-memory).

```xml
<!-- File: src/Belajar.PerfApi/Belajar.PerfApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

### Langkah 2 · Meninjau layanan performa di `ErpPerfServices.cs`

Di dalam `src/Belajar.PerfApi/ErpPerfServices.cs`, kita mendefinisikan tiga DTO record (`ParsedBomLine`, `AsyncBatchSummary`, `SqlPoolRecommendation`) beserta tiga service stateless yang didaftarkan sebagai singleton:

1. `SpanBomParser` memvalidasi dan memecah string BOM `FinishedSku|ComponentSku|Qty` memakai `ReadOnlySpan<char>`. Jika pemisah `'|'` hilang atau muncul di posisi pertama (`<= 0`), atau jika kuantitas bukan `decimal` positif, method melempar `ArgumentException`.
2. `AsyncBackpressureRunner` membatasi eksekusi batch `taskCount` operasi async dengan `SemaphoreSlim(maxConcurrency, maxConcurrency)`, mencatat durasi tiap operasi lewat `Stopwatch`, dan mengembalikan ringkasan persentil `P50Ms`, `P95Ms`, `P99Ms`, serta flag `WithinSla` (`p95 <= 150.0`).
3. `SqlPoolAdvisor` menerima jumlah `cpuCores` dan mengembalikan rekomendasi `Max Pool Size` yang dibatasi pada `HardCap = 40`.

### Langkah 3 · Mengekspos endpoint Minimal API di `Program.cs`

Ketiga service tersebut didaftarkan ke DI container dan dipetakan ke tiga endpoint HTTP di `Program.cs`:

```csharp
// File: src/Belajar.PerfApi/Program.cs
using Belajar.PerfApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<SpanBomParser>();
builder.Services.AddSingleton<AsyncBackpressureRunner>();
builder.Services.AddSingleton<SqlPoolAdvisor>();

var app = builder.Build();

app.MapPost("/api/v1/perf/bom/parse-span", (ParseBomRequest req, SpanBomParser parser) =>
{
    try
    {
        return Results.Ok(parser.ParseLine(req.Line));
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(title: "Format BOM Invalid", detail: ex.Message, statusCode: StatusCodes.Status400BadRequest);
    }
});

app.MapPost("/api/v1/perf/benchmark/async-batch", async (int? tasks, AsyncBackpressureRunner runner) =>
    Results.Ok(await runner.RunBatchAsync(tasks ?? 100)));

app.MapGet("/api/v1/perf/pool/recommendation", (int? cpuCores, SqlPoolAdvisor advisor) =>
    Results.Ok(advisor.Recommend(cpuCores ?? 8)));

app.Run();

public sealed record ParseBomRequest(string Line);

public partial class Program;
```

Perhatikan baris terakhir `public partial class Program;`. Deklarasi parsial ini wajib ada pada Minimal API dengan top-level statements agar `WebApplicationFactory<Program>` di proyek test dapat mereferensikan entry point `Program`. Sementara itu, `ArgumentException` dari `SpanBomParser` diterjemahkan menjadi `Results.Problem` berstatus `400 Bad Request` sehingga client menerima format RFC 9457 Problem Details yang konsisten.

### Langkah 4 · Memverifikasi perilaku dan SLA lewat integration test

File `PerfIntegrationTests.cs` menguji seluruh alur secara end-to-end menggunakan `WebApplicationFactory<Program>` dalam satu test terpadu:

```csharp
// File: tests/Belajar.PerfApi.Tests/PerfIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.PerfApi.Tests;

public sealed class PerfIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task SpanParserBatchAsyncDanSqlPoolBerjalanSesuaiSla()
    {
        using var client = factory.CreateClient();

        var bomRes = await client.PostAsJsonAsync("/api/v1/perf/bom/parse-span", new { line = "FG-CHAIR-01|RM-STL-01|4.5" });
        Assert.Equal(HttpStatusCode.OK, bomRes.StatusCode);
        var bom = await bomRes.Content.ReadFromJsonAsync<ParsedBomLine>();
        Assert.NotNull(bom);
        Assert.Equal(4.5m, bom.Qty);

        var batchRes = await client.PostAsync("/api/v1/perf/benchmark/async-batch?tasks=100", null);
        Assert.Equal(HttpStatusCode.OK, batchRes.StatusCode);
        var summary = await batchRes.Content.ReadFromJsonAsync<AsyncBatchSummary>();
        Assert.NotNull(summary);
        Assert.Equal(100, summary.Completed);
        Assert.True(summary.WithinSla);

        var poolRes = await client.GetFromJsonAsync<SqlPoolRecommendation>("/api/v1/perf/pool/recommendation?cpuCores=16");
        Assert.NotNull(poolRes);
        Assert.Equal(40, poolRes.RecommendedMaxPoolSize);
    }
}
```

### Menjalankan dan menguji

Jalankan pengujian dalam konfigurasi `Release` menggunakan PowerShell dari root modul (`01-aspnet-core/bagian-4-arsitektur/41-performance-dan-scalability`) atau langsung memanggil skrip `uji.ps1`:

```powershell
dotnet test .\kode\ErpPerf.slnx -c Release
pwsh -NoProfile -File .\kode\uji.ps1
```

Selalu jalankan uji performa atau benchmark di konfigurasi `-c Release`, bukan `Debug`, karena mode `Debug` menonaktifkan optimasi JIT dan menyisipkan metadata tambahan yang membuat alokasi serta latency tidak mencerminkan perilaku production.

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.PerfApi -> ...\bin\Release\net10.0\Belajar.PerfApi.dll
  Belajar.PerfApi.Tests -> ...\bin\Release\net10.0\Belajar.PerfApi.Tests.dll
Test run for ...\Belajar.PerfApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 835 ms - Belajar.PerfApi.Tests.dll (net10.0)
LULUS ErpPerf.slnx
```

Untuk mencoba endpoint secara manual saat runtime, jalankan API dari folder `kode/` lalu kirim request dari terminal PowerShell kedua:

```powershell
dotnet run --project .\kode\src\Belajar.PerfApi\Belajar.PerfApi.csproj -c Release
```

## Konvensi & best practice production

1. **Ukur baseline sebelum dan sesudah perubahan:** Setiap tiket optimasi performa harus menyertakan angka baseline (`p50`, `p95`, `p99`, RPS, dan `Allocated` bytes/req) sebelum kode diubah, serta angka verifikasi setelah perubahan agar tim tahu apakah optimasi benar-benar efektif.
2. **Jangan pernah menjalankan BenchmarkDotNet atau load test pada konfigurasi `Debug`:** Selalu gunakan `-c Release` dan pastikan tidak ada debugger yang terpasang saat mengambil metrik.
3. **Terapkan `CancellationToken` di seluruh jalur async:** Teruskan `HttpContext.RequestAborted` (atau parameter `CancellationToken ct`) dari endpoint hingga ke `SemaphoreSlim.WaitAsync(ct)` dan kueri database. Jika client sudah memutus koneksi karena timeout, server tidak perlu membuang resource menyelesaikan pekerjaan yang hasilnya tidak akan dibaca.
4. **Batasi konkurensi ke downstream dan ukuran payload:** Selain `SemaphoreSlim` untuk pekerjaan internal, gunakan `IHttpClientFactory` dengan timeout eksplisit dan batasi ukuran body request agar satu payload raksasa tidak memicu alokasi LOH massal.
5. **Jaga konsistensi connection string untuk connection pooling:** Variasi satu spasi atau urutan parameter pada connection string menciptakan pool terpisah di memori aplikasi. Simpan connection string secara terpusat di konfigurasi dan atur `Max Pool Size` sesuai hasil perhitungan kapasitas database.
6. **Gunakan BenchmarkDotNet / source generator untuk jalur panas, bukan optimasi prematur di seluruh codebase:** Terapkan `Span<T>` dan `ArrayPool<T>` pada parser, serializer, atau loop berfrekuensi tinggi yang terbukti panas di profiler; untuk logika bisnis biasa, keterbacaan kode tetap lebih utama.

> [!IMPORTANT]
> **Di production:** Selalu ukur baseline dengan k6 dan BenchmarkDotNet sebelum melakukan optimasi, lalu simpan bukti perbandingan sebelum/sesudah (`p50`, `p95`, `p99`, throughput RPS, dan alokasi memori) di dokumentasi performa (`docs/performance/`).

## Kesalahan umum (anti-pattern)

### 1. Memanggil `.Result` atau `.Wait()` di dalam endpoint ASP.NET Core

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapPost("/api/v1/perf/benchmark/async-batch", (int? tasks, AsyncBackpressureRunner runner) =>
{
    var summary = runner.RunBatchAsync(tasks ?? 100).Result;
    return Results.Ok(summary);
});
```

Akibatnya: Worker thread di thread pool tertahan diam menunggu `Task` selesai. Ketika puluhan request datang bersamaan, seluruh worker thread habis terpakai (thread pool starvation), antrean request membengkak, dan latency melonjak drastis hingga memicu HTTP 503 atau request timeout.

```csharp
// File: src/Belajar.PerfApi/Program.cs
app.MapPost("/api/v1/perf/benchmark/async-batch", async (int? tasks, AsyncBackpressureRunner runner) =>
    Results.Ok(await runner.RunBatchAsync(tasks ?? 100)));
```

> [!WARNING]
> **Jebakan:** Menggunakan `.Result` atau `Task.Wait()` di dalam endpoint ASP.NET Core pada beban tinggi cepat menghabiskan seluruh worker thread di ThreadPool dan membuat latency melonjak hingga request timeout.

### 2. Memakai `string.Split()` dan `Trim()` berulang di dalam loop parsing besar

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public static ParsedBomLine ParseWithSplit(string line)
{
    string[] parts = line.Trim().Split('|');
    if (parts.Length != 3) throw new ArgumentException("Format BOM tidak valid");
    decimal qty = decimal.Parse(parts[2]);
    return new ParsedBomLine(parts[0], parts[1], qty);
}
```

Akibatnya: Setiap pemanggilan mengalokasikan string hasil `Trim()`, satu array `string[]`, dan tiga substring di managed heap bahkan sebelum validasi format selesai. Pada batch puluhan ribu baris BOM, laju alokasi memicu koleksi GC Gen0/Gen1 yang padat dan menaikkan penggunaan CPU.

```csharp
// File: src/Belajar.PerfApi/ErpPerfServices.cs
ReadOnlySpan<char> span = line.AsSpan().Trim();
int firstSep = span.IndexOf('|');
if (firstSep <= 0) throw new ArgumentException("Format BOM tidak valid");

ReadOnlySpan<char> finishedSku = span[..firstSep];
ReadOnlySpan<char> rest = span[(firstSep + 1)..];
int secondSep = rest.IndexOf('|');
if (secondSep <= 0) throw new ArgumentException("Format BOM tidak valid");

ReadOnlySpan<char> componentSku = rest[..secondSep];
ReadOnlySpan<char> qtySpan = rest[(secondSep + 1)..];
if (!decimal.TryParse(qtySpan, out decimal qty) || qty <= 0m)
{
    throw new ArgumentException("Kuantitas BOM harus angka positif");
}

return new ParsedBomLine(finishedSku.ToString(), componentSku.ToString(), qty);
```

### 3. Melepas `Task.WhenAll` tanpa batas konkurensi dan melupakan `finally` pada `SemaphoreSlim`

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public async Task ProcessUnboundedAsync(IEnumerable<string> items)
{
    var tasks = items.Select(async item =>
    {
        await _httpClient.PostAsJsonAsync("https://inventory.internal.test/sync", item);
    });
    await Task.WhenAll(tasks);
}
```

Akibatnya: Jika `items` berisi 5.000 SKU, aplikasi menembakkan 5.000 koneksi HTTP bersamaan, menghabiskan socket/ephemeral port OS dan membanjiri service `Inventory`. Sebaliknya, jika Anda memakai `SemaphoreSlim` tetapi memanggil `gate.Release()` tanpa blok `finally`, satu exception saja akan membocorkan slot semaphore secara permanen hingga proses macet total.

```csharp
// File: src/Belajar.PerfApi/ErpPerfServices.cs
using var gate = new SemaphoreSlim(maxConcurrency, maxConcurrency);
var durationsMs = new ConcurrentBag<double>();

var tasks = Enumerable.Range(0, taskCount).Select(async _ =>
{
    await gate.WaitAsync();
    try
    {
        var sw = Stopwatch.StartNew();
        await Task.Delay(2);
        sw.Stop();
        durationsMs.Add(sw.Elapsed.TotalMilliseconds);
    }
    finally
    {
        gate.Release();
    }
});

await Task.WhenAll(tasks);
```

### 4. Membiarkan `Max Pool Size` default saat aplikasi di-scale out

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
// Connection string tanpa Max Pool Size eksplisit (default 100 per instance)
string connStr = "Server=sql-prod.internal.test;Database=MiniErp;User Id=erp_app;Password=ganti-dengan-secret-anda;";
```

Akibatnya: Saat beban naik dan orchestrator menambah jumlah container API dari 2 menjadi 10 instance, total koneksi potensial ke database mencapai 1.000 koneksi. Database menghabiskan memori dan CPU untuk mengelola koneksi berlebihan alih-alih mengeksekusi query, sehingga latency justru memburuk seiring penambahan instance.

```csharp
// File: src/Belajar.PerfApi/ErpPerfServices.cs
public sealed class SqlPoolAdvisor
{
    public SqlPoolRecommendation Recommend(int cpuCores)
    {
        int raw = Math.Max(10, cpuCores * 4);
        int capped = Math.Min(raw, 40);
        return new SqlPoolRecommendation(cpuCores, capped, 40);
    }
}
```

## Di dunia nyata

Di lingkungan ERP manufaktur seperti **PT Jati Rekaan Furnitama**, tantangan performa tidak datang secara merata sepanjang hari, melainkan berbentuk lonjakan terpola (*bursty workload*):

- **Pagi hari (07.30–09.00 WIB) di gudang Jepara dan Surabaya:** Puluhan staf gudang menyalakan handheld scanner secara bersamaan untuk mencatat *Goods Receipt* dari truk kayu jati dan memproses *Delivery Order* proyek hotel. Di titik ini, pembatasan ukuran connection pool dan penghindaran sync-over-async menjaga agar API transaksi tidak macet saat database sibuk memperbarui saldo stok.
- **Tengah hari (11.30–13.30 WIB) dari tim Sales dan PPIC:** Impor massal daftar BOM dari file ekspor CAD/Excel untuk desain kursi dan meja baru masuk ke sistem. Penggunaan `ReadOnlySpan<char>` pada parser mencegah lonjakan alokasi heap yang bisa memicu jeda GC Gen2 dan ikut memperlambat endpoint transaksi gudang yang berbagi proses atau host yang sama.
- **Malam hari (batch MRP terjadwal):** Job MRP membaca ratusan ribu mutasi dan meledakkan struktur BOM multi-level untuk menghasilkan saran *Purchase Request*. Karena job ini berjalan paralel, `SemaphoreSlim` memastikan pekerja MRP tidak menghabiskan seluruh slot database sehingga portal laporan manajemen yang diakses direktur tetap responsif di bawah ambang p95 `150 ms`.

Di tim backend profesional, setiap rilis besar ke staging diikuti eksekusi skrip k6 otomatis. Jika hasil p95 bergeser melewati batas SLA atau metrik `gc-heap-size` dari `dotnet-counters` menunjukkan tren naik tanpa turun (*memory leak*), rilis ditahan dan tim mengambil trace dengan `dotnet-trace` untuk menemukan akar masalah sebelum kode menyentuh production.

## Latihan

Kerjakan keempat latihan berjenjang berikut tanpa melihat folder `solusi/` terlebih dahulu. Setiap latihan berdiri sendiri sebagai single-file program .NET 10 yang bisa dijalankan langsung dengan `dotnet run .\<NamaFile>.cs`.

1. **[Dasar]** Buat program `SpanBomLineParser.cs` yang mem-parse string BOM `"FG-CHAIR-01|RM-STL-01|4.5"` menggunakan `ReadOnlySpan<char>` dan `IndexOf('|')` tanpa `string.Split`, lalu memvalidasi komponen hasil (`FG-CHAIR-01`, `RM-STL-01`, `4.5m`). Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* Perintah `dotnet run .\SpanBomLineParser.cs` di folder latihan berjalan tanpa error dan mencetak `LULUS: SpanBomLineParser`.

2. **[Menengah]** Buat program `AsyncBackpressureRunner.cs` yang menjalankan 100 operasi `Task` secara paralel dengan batasan konkurensi maksimal 16 menggunakan `SemaphoreSlim(16, 16)`, `await gate.WaitAsync()`, blok `try ... finally { gate.Release(); }`, dan `Interlocked.Increment` tanpa `.Result` atau `.Wait()`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Perintah `dotnet run .\AsyncBackpressureRunner.cs` menyelesaikan tepat 100 operasi (`Debug.Assert(completed == 100)`) dan mencetak `LULUS: AsyncBackpressureRunner`.

3. **[Menengah]** Buat program `PercentileSlaCalculator.cs` yang menerima array sampel latency `[10, 20, 25, 40, 55, 70, 85, 100, 120, 145]`, mengurutkannya, menghitung persentil p95 dengan rumus nearest-rank, dan memverifikasi bahwa hasilnya memenuhi ambang SLA `<= 150.0` ms. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Perintah `dotnet run .\PercentileSlaCalculator.cs` lulus `Debug.Assert(p95 <= 150.0)` dan mencetak `LULUS: PercentileSlaCalculator`.

4. **[Tantangan]** Buat program `SqlPoolSizingGuard.cs` yang memvalidasi konfigurasi `Max Pool Size` berdasarkan jumlah `cpuCores` menggunakan aturan batas aman `Math.Min(Math.Max(10, cpuCores * 4), 40)`, sehingga konfigurasi `16` untuk `4` core diterima sedangkan `250` untuk `4` core ditolak. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Perintah `dotnet run .\SqlPoolSizingGuard.cs` lulus kedua `Debug.Assert` (`ValidatePoolSize(4, 16)` bernilai `true` dan `ValidatePoolSize(4, 250)` bernilai `false`) dan mencetak `LULUS: SqlPoolSizingGuard`.

## Ringkasan

- Selalu ukur baseline performa menggunakan BenchmarkDotNet (untuk micro-benchmark alokasi dan kecepatan method) serta `dotnet-counters`, `dotnet-trace`, dan `dotnet-dump` (untuk proses berjalan) sebelum mengoptimalkan kode.
- Nilai rata-rata latency menyembunyikan masalah pengguna; pantau selalu persentil `p50`, `p95`, dan `p99` untuk memastikan tail latency tetap berada di dalam SLA.
- `ReadOnlySpan<char>` dan `ArrayPool<T>` memangkas alokasi heap sementara pada hot path seperti parsing teks ribuan baris, sehingga mengurangi frekuensi dan jeda Garbage Collector.
- Hindari sync-over-async (`.Result` / `.Wait()`) yang memicu thread pool starvation, dan batasi konkurensi operasi paralel dengan `SemaphoreSlim` (`WaitAsync` + `finally { Release(); }`) sebagai mekanisme backpressure.
- Atur `Max Pool Size` connection string secara eksplisit dan proporsional terhadap kapasitas database agar horizontal scaling tidak memicu saturasi koneksi.
- Pertimbangkan Native AOT hanya untuk microservice yang membutuhkan cold-start cepat dan footprint RAM kecil serta siap memakai source generator tanpa reflection dinamis.
- Verifikasi setiap optimasi dengan load test k6 dan arsipkan bukti perbandingan sebelum/sesudah di `docs/performance/`.

## Referensi resmi

- [Performance best practices in ASP.NET Core (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/performance/performance-best-practices)
- [Diagnostics tools for .NET (`dotnet-counters`, `dotnet-trace`, `dotnet-dump`)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/tools-overview)
- [Memory and spans (`Span<T>`, `ReadOnlySpan<T>`, `Memory<T>`)](https://learn.microsoft.com/en-us/dotnet/standard/memory-and-spans/)
- [ASP.NET Core support for Native AOT](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/native-aot)
- [SQL Server Connection Pooling (ADO.NET)](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/sql-server-connection-pooling)
- [BenchmarkDotNet Official Documentation](https://benchmarkdotnet.org/articles/overview.html)
- [Grafana k6 Load Testing Documentation](https://grafana.com/docs/k6/latest/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur — Milestone M3](../../capstone-erp-manufaktur/README.md) untuk mewujudkan fitur `M3-F08`:

- [ ] Jalankan BenchmarkDotNet pada jalur panas aplikasi (misalnya parser atau mapper yang sering dipanggil) dan verifikasi alokasi memori dalam mode `Release`.
- [ ] Pastikan tidak ada pemanggilan `.Result` atau `.Wait()` di endpoint atau background worker, serta terapkan `SemaphoreSlim` untuk operasi batch paralel.
- [ ] Atur `Max Pool Size` pada konfigurasi koneksi database capstone sesuai kapasitas target deployment.
- [ ] Jalankan load test k6 pada skenario utama M3 dan simpan laporan perbandingan performa sebelum/sesudah optimasi (`p50`, `p95`, `p99`, dan throughput) di `docs/performance/`.

---

← [40 · GraphQL & Real-time](../40-graphql-dan-real-time/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [42 · Containerization & Local Development](../../bagian-5-devops/42-containerization-dan-local-development/README.md) →
