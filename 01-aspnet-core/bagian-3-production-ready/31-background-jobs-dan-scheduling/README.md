# Modul 31 · Background jobs & scheduling

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 23 · Data access 1: ORM & migrations](../../bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md), [Modul 24 · Data access 2: relasi & performa query](../../bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md), [Modul 25 · Data access 3: transaksi, concurrency, & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Aplikasi web tidak hanya melayani request HTTP yang selesai dalam hitungan milidetik. Di sistem ERP **PT Jati Rekaan Furnitama**, ada pekerjaan berat yang berjalan di luar siklus request-response: menghitung kebutuhan material (MRP) setiap pukul 01.00 WIB, mengevaluasi reorder point untuk bahan non-MRP, dan melepas stock reservation yang menggantung lebih dari 14 hari. Jika pekerjaan seperti ini dipaksa berjalan sinkron di endpoint HTTP, client akan terkena timeout, thread pool terkuras, dan kegagalan jaringan memutus proses di tengah jalan.

Modul ini membedah cara merancang [background job](../../../05-lampiran/glosarium.md#background-job) dan scheduler yang aman di ASP.NET Core 10. Anda akan mempelajari primitif bawaan .NET (`BackgroundService`, `PeriodicTimer`, dan `Channel<T>`), membandingkannya dengan scheduler persisten seperti Hangfire dan Quartz.NET, menjaga eksekusi agar tidak ganda di lingkungan multi-instance memakai distributed lock, menangani [retry](../../../05-lampiran/glosarium.md#retry) dengan [backoff](../../../05-lampiran/glosarium.md#backoff), [DLQ](../../../05-lampiran/glosarium.md#dlq), dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown), serta mengimplementasikan aturan bisnis `BR-22`, `BR-18`, dan `BR-16` secara deterministik menggunakan `TimeProvider`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memilih antara `BackgroundService` + `PeriodicTimer`, `Channel<T>` ([queue](../../../05-lampiran/glosarium.md#queue) in-process), dan scheduler persisten (Hangfire atau Quartz.NET) sesuai kebutuhan durabilitas dan skala instance.
2. Mencegah eksekusi job ganda pada arsitektur multi-instance menggunakan distributed lock berbasis lease dan menjaga operasi batch tetap [idempotent](../../../05-lampiran/glosarium.md#idempotency).
3. Menerapkan propagasi `CancellationToken`, scope dependency injection (`IServiceScopeFactory`), strategi retry dengan exponential backoff, dan penampungan dead-letter queue agar worker tahan terhadap gangguan sementara maupun shutdown container.
4. Mengimplementasikan perhitungan kebutuhan bersih MRP (`BR-22`), evaluasi reorder point (`BR-18`), dan pembersihan stock reservation kedaluwarsa 14 hari (`BR-16`, `M2-F06`) secara teruji dengan `TimeProvider`.
5. Menguji endpoint pemicu job manual, penolakan `409 Conflict` berbasis [Problem Details](../../../05-lampiran/glosarium.md#problem-details), dan logika pelepasan reservasi menggunakan `WebApplicationFactory`.

## Konsep

### Masalah yang diselesaikan

Pada operasional **PT Jati Rekaan Furnitama**, staf PPIC (`ProductionPlanner`) membutuhkan saran produksi dan pembelian setiap pagi sebelum lantai produksi di Jepara mulai bekerja. Untuk menyusun rencana 8 minggu ke depan, sistem harus membaca ratusan sales order terbuka, memecah struktur BOM multi-level dari barang jadi seperti kursi makan (`KM-01`) hingga papan kayu jati (`JATI-PAPAN`), mengurangi stok on-hand serta work order/purchase order yang sudah berjalan, lalu menghasilkan daftar `PlannedOrder`. Di saat yang sama, gudang di Jepara dan Surabaya memiliki stock reservation dari sales order yang belum dikirim; sesuai aturan `BR-16`, reservasi yang melewati batas 14 hari harus dilepas agar stok tidak terkunci selamanya.

Menjalankan pekerjaan tersebut secara sinkron di dalam request HTTP menimbulkan empat masalah serius:

1. **Timeout dan thread starvation:** komputasi BOM multi-level dan pemindaian ribuan baris reservasi bisa memakan waktu puluhan detik hingga beberapa menit, jauh melampaui batas timeout reverse proxy atau load balancer.
2. **Eksekusi terpotong saat deploy:** jika container aplikasi di-restart saat proses masih berjalan, request HTTP yang terputus tidak memiliki mekanisme retry atau pemulihan status otomatis.
3. **Eksekusi ganda di multi-instance:** di production, aplikasi ASP.NET Core umumnya berjalan di dua atau lebih replika container di belakang load balancer. Tanpa koordinasi, kedua replika akan menjalankan jadwal pukul 01.00 WIB secara bersamaan dan menerbitkan saran `PlannedOrder` atau pelepasan stok dua kali.
4. **Ketidakpastian waktu eksekusi:** logika yang memanggil `DateTimeOffset.UtcNow` secara langsung sulit diuji secara deterministik untuk kasus batas seperti hari ke-14 atau masa sewa lock yang hampir habis.

### Primitif .NET 10: `BackgroundService`, `PeriodicTimer`, dan `Channel<T>`

ASP.NET Core menyediakan antarmuka `IHostedService` untuk menjalankan logika di luar siklus request HTTP. Dalam praktik sehari-hari, kita mewarisi kelas abstrak `BackgroundService` yang sudah mengelola `Task` latar belakang serta memicu `CancellationToken` ketika host berhenti.

Untuk pekerjaan berulang dengan interval tetap, .NET menyediakan `PeriodicTimer` (diperkenalkan sejak .NET 6 dan menjadi standar di .NET 10). Mengapa `PeriodicTimer` lebih baik daripada `Task.Delay` di dalam loop `while`?

- **Tidak ada drift dan tidak ada eksekusi bertumpuk:** `PeriodicTimer` menunggu `WaitForNextTickAsync(stoppingToken)` selesai sebelum menjadwalkan tick berikutnya. Jika satu siklus pembersihan reservasi memakan waktu lebih lama dari interval, timer tidak menumpuk eksekusi paralel secara diam-diam.
- **Alokasi memori minimal:** `Task.Delay` membuat objek `Task` dan timer internal baru pada setiap iterasi loop, sedangkan `PeriodicTimer` memakai ulang satu objek timer hingga di-dispose.
- **Shutdown lebih bersih:** saat `stoppingToken` dibatalkan, `WaitForNextTickAsync` mengembalikan `false` atau melempar `OperationCanceledException` yang dapat ditangani secara seragam tanpa membiarkan timer menggantung di memori.

Sementara itu, ketika sebuah endpoint HTTP (misalnya tombol "Jalankan MRP" di dashboard PPIC) ingin memicu pekerjaan berat tanpa membuat user menunggu, Anda membutuhkan antrean in-process memakai `System.Threading.Channels.Channel<T>`. Pola producer-consumer ini memisahkan penerima request dari worker yang mengeksekusi pekerjaan:

- Endpoint HTTP bertindak sebagai **producer** yang menulis perintah job ke `ChannelWriter<T>` lalu langsung mengembalikan `202 Accepted`.
- `BackgroundService` bertindak sebagai **consumer** yang membaca dari `ChannelReader<T>` secara berurutan atau dengan tingkat konkurensi terkontrol.
- Selalu gunakan `Channel.CreateBounded<T>(new BoundedChannelOptions(capacity) { FullMode = BoundedChannelFullMode.Wait })` alih-alih `CreateUnbounded<T>()`. Bounded channel memberi **backpressure**: jika antrean penuh karena lonjakan pemicuan manual, producer tahu kapan harus menunggu atau menolak request dengan `429 Too Many Requests` / `503 Service Unavailable` sebelum memori server habis (Out-Of-Memory).

Satu aturan hidup-mati di .NET dependency injection yang wajib diingat: `BackgroundService` selalu didaftarkan sebagai **Singleton**, sedangkan `DbContext` (seperti `ErpDbContext`) dan banyak repository bisnis berumur **Scoped**. Anda tidak boleh meng-inject `ErpDbContext` langsung ke constructor `BackgroundService`. Sebagai gantinya, inject `IServiceScopeFactory`, lalu buat scope baru (`await using var scope = _scopeFactory.CreateAsyncScope();`) pada setiap tick atau setiap item yang diambil dari `Channel<T>`.

### Scheduler persisten & distributed lock: in-process vs Hangfire dan Quartz.NET

`BackgroundService` + `PeriodicTimer` dan `Channel<T>` sangat ringan dan cocok untuk pekerjaan in-process yang sifatnya ephemeral—artinya, jika pod container mati lalu hidup kembali, pekerjaan tersebut aman untuk dijadwalkan ulang atau dipicu kembali tanpa kehilangan transaksi penting. Namun, kebutuhan produksi sering menuntut jaminan yang lebih kuat: jadwal berbasis [cron expression](../../../05-lampiran/glosarium.md#cron-expression) (misalnya tepat pukul 01.00 WIB), riwayat eksekusi yang tersimpan di database, serta jaminan bahwa job tidak hilang saat server restart.

Berikut perbandingan tiga pendekatan penjadwalan di ekosistem ASP.NET Core:

| Kriteria | `BackgroundService` + `PeriodicTimer` / `Channel<T>` | Hangfire | Quartz.NET |
|---|---|---|---|
| **Durabilitas antrean** | In-memory (hilang saat proses mati) | Persisten (SQL Server, PostgreSQL, Redis) | Persisten (ADO.NET JobStore / SQL Server) |
| **Penjadwalan Cron** | Tidak ada bawaan (hanya interval) | Bawaan (`RecurringJob.AddOrUpdate`) | Bawaan, sangat kaya (calendar, misfire policy) |
| **Koordinasi multi-instance** | Harus bangun distributed lock sendiri | Bawaan via storage lock (`DisableConcurrentExecution`) | Bawaan via clustered JobStore (`UseClustering`) |
| **Dashboard & retry manual** | Tidak ada | Dashboard web bawaan lengkap | Perlu integrasi pihak ketiga atau API sendiri |
| **Kapan dipilih** | Antrean ringan, cache warming, heartbeat | Fire-and-forget, delayed job, recurring job bisnis | Jadwal kompleks, dependency antar-job, standar enterprise |

Saat memakai cron expression untuk jadwal harian seperti `BR-22` (pukul 01.00 WIB), perhatikan zona waktu server. Container Linux dan image Docker .NET secara default berjalan di zona waktu **UTC**. Jika Anda menulis cron `0 1 * * *` tanpa menentukan `TimeZoneInfo`, job akan berjalan pukul 01.00 UTC—yaitu pukul **08.00 WIB** di Jepara, tepat saat staf gudang dan produksi sudah bekerja. Selalu konversikan atau konfigurasi zona waktu `Asia/Jakarta` secara eksplisit (misalnya `TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta")` di Linux atau `"SE Asia Standard Time"` di Windows, atau library `TimeZoneConverter` agar lintas OS).

Ketika aplikasi berjalan di dua atau lebih instance container (`pod-a` dan `pod-b`), mekanisme **distributed lock** mencegah kedua instance menjalankan job yang sama pada waktu bersamaan. Konsep dasarnya adalah **lease** (sewa berbatas waktu):

1. Worker mencoba mengambil hak milik lock dengan menyertakan `instanceId` dan durasi lease (misalnya 5 menit).
2. Jika lock kosong atau masa lease pemilik sebelumnya sudah kedaluwarsa (`now >= _lockUntil`), instance tersebut menjadi pemilik baru.
3. Jika lock masih dipegang instance lain dan belum kedaluwarsa, instance kedua langsung menolak atau melewati eksekusi (pada endpoint HTTP manual, server mengembalikan status `409 Conflict`).
4. Setelah pekerjaan selesai, pemilik melepaskan lock di blok `finally`. Jika pemilik crash sebelum sempat melepas lock, lease otomatis kedaluwarsa setelah 5 menit sehingga sistem tidak mengalami deadlock permanen.

> [!NOTE]
> **Batasan lab in-memory vs infrastruktur production:** Pada project latihan di folder [`kode/`](kode/README.md), `ErpMrpJobService` menggunakan mekanisme lock in-memory (`lock (_lockSync)` dengan `_lockOwner` dan `_lockUntil` berbasis `TimeProvider`) agar Anda dapat menjalankan dan menguji seluruh skenario secara offline tanpa perlu menyalakan Redis atau SQL Server. Di lingkungan production dengan beberapa pod/container terpisah, lock in-memory hanya melindungi thread di dalam satu proses yang sama. Anda **wajib** mengganti implementasi lock tersebut dengan adapter terpusat, seperti Redis (`SET key value NX PX ttl` / RedLock), SQL Server `sp_getapplock`, tabel `JobLeases` dengan transaksi database, atau penyimpanan cluster milik Hangfire dan Quartz.NET.

Diagram berikut memperlihatkan bagaimana dua instance (`pod-a` dan `pod-b`) berkoordinasi saat menerima pemicuan job MRP secara bersamaan maupun ketika terjadi kegagalan pada pemegang lock:

```mermaid
sequenceDiagram
    participant Scheduler as Trigger / PPIC
    participant PodA as Instance pod-a
    participant Lock as Distributed Lease Store
    participant PodB as Instance pod-b

    Scheduler->>PodA: POST /api/v1/jobs/mrp/run (X-Instance-Id: pod-a)
    PodA->>Lock: TryAcquireLock("pod-a", lease 5m)
    Lock-->>PodA: Berhasil (owner = pod-a, until = T+5m)

    Scheduler->>PodB: POST /api/v1/jobs/mrp/run (X-Instance-Id: pod-b)
    PodB->>Lock: TryAcquireLock("pod-b", lease 5m)
    Lock-->>PodB: Ditolak (masih dipegang pod-a)
    PodB-->>Scheduler: 409 Conflict (Problem Details)

    Note over PodA: Hitung MRP BR-22 & simpan PlannedOrder
    PodA->>Lock: ReleaseLock("pod-a")
    PodA-->>Scheduler: 200 OK (MrpRunResult)
```

### Retry dengan exponential backoff, Dead-Letter Queue, dan graceful shutdown

Background job jarang bebas dari gangguan sementara (*transient fault*), seperti deadlock database sesaat, timeout koneksi ke SQL Server, atau layanan eksternal yang sedang padat. Strategi penanganan kegagalan menentukan apakah sistem pulih sendiri atau justru memperburuk insiden:

1. **Klasifikasikan error terlebih dahulu:** Jangan me-retry error validasi bisnis atau bug kode (seperti `ArgumentException` atau `NullReferenceException`). Error permanen tidak akan berubah menjadi sukses meski diulang sepuluh kali. Hanya retry error transient (timeout, HTTP 503/429, SQL deadlock error `1205`).
2. **Gunakan exponential backoff + jitter:** Alih-alih mengulang seketika di dalam loop ketat yang membanjiri database, gandakan jeda antar-percobaan (misalnya 2 detik, 4 detik, 8 detik) dan tambahkan sedikit nilai acak (*jitter*) agar puluhan worker yang gagal bersamaan tidak menyerbu server pada detik yang sama (*thundering herd*).
3. **Sediakan Dead-Letter Queue (DLQ):** Setelah batas percobaan tercapai (misalnya 3–5 kali), pindahkan payload job ke [DLQ](../../../05-lampiran/glosarium.md#dlq) atau tabel `FailedJobs` lengkap dengan pesan error, stack trace, dan jumlah percobaan. Tim operasional dapat memeriksa penyebabnya dan melakukan replay manual setelah perbaikan.
4. **Terapkan graceful shutdown:** Saat Kubernetes atau orchestrator melakukan deployment baru, host mengirim sinyal `SIGTERM` yang membatalkan `stoppingToken` pada `BackgroundService`. Teruskan `CancellationToken` tersebut ke setiap pemanggilan EF Core (`ToListAsync(ct)`, `SaveChangesAsync(ct)`), HTTP client, dan `PeriodicTimer`. Secara default, `HostOptions.ShutdownTimeout` di ASP.NET Core memberi waktu 30 detik sebelum proses dimatikan paksa—cukup untuk menyelesaikan satu batch kecil dengan bersih jika token tidak diabaikan.

### Aturan bisnis ERP: MRP (`BR-22`), Reorder Point (`BR-18`), dan Reservation Expiry (`BR-16`)

Di **PT Jati Rekaan Furnitama**, modul penjadwalan bukan sekadar contoh teknis kosong, melainkan tulang punggung tiga aturan bisnis utama di Milestone M2 (`M2-F06`):

**1. Perhitungan MRP (`BR-22`) dan `LowLevelCode`**

Job malam MRP berjalan setiap pukul 01.00 WIB dengan horizon 8 minggu. Aturan krusial dalam MRP multi-level adalah urutan pemrosesan berdasarkan `LowLevelCode` (tingkat terdalam suatu item muncul di seluruh BOM): barang jadi (`LowLevelCode = 0`, seperti kursi makan `KM-01`) **harus** dihitung lebih dulu daripada bahan setengah jadi atau bahan baku (`JATI-PAPAN`). Mengapa? Karena rencana produksi `KM-01` (planned WO) langsung menciptakan kebutuhan kotor (*gross requirement*) bagi papan kayu jati yang menyusunnya.

Rumus kebutuhan bersih untuk setiap item adalah:

- `ProjectedStock = OnHand + ScheduledReceipts - GrossRequirement`
- `NetRequirement = max(0, SafetyStock - ProjectedStock)`
- Jika `NetRequirement > 0`, bulatkan ke atas ke kelipatan `OrderMultiple`, lalu pastikan tidak kurang dari `MinOrderQuantity`: `PlannedQty = max(MinOrderQuantity, ceil(NetRequirement / OrderMultiple) * OrderMultiple)`.

Mari kita telusuri skenario resmi `BR-22` pada project `kode/`:
- **Kursi makan (`KM-01`):** permintaan kotor (`GrossRequirement`) = `200` unit, stok gudang (`OnHand`) = `30` unit, WO terbuka (`ScheduledReceipts`) = `50` unit, `SafetyStock` = `20` unit, `OrderMultiple` = `10`, dan `MinOrderQuantity` = `10`.
  - `Projected = 30 + 50 - 200 = -120`
  - `NetRequirement = max(0, 20 - (-120)) = 140` unit.
  - Dibulatkan ke kelipatan `10` dan minimal `10` menghasilkan tepat **140 unit** planned WO.
- **Papan kayu jati (`JATI-PAPAN`):** setiap unit `KM-01` membutuhkan `0,025` m3 papan jati dengan faktor susut (*scrap factor*) 10% (`1.10`).
  - `GrossRequirement = 140 * 0.025 * 1.10 = 3.85` m3.
  - Dengan `OnHand = 2.0` m3, PO terbuka (`ScheduledReceipts`) = `0.5` m3, dan `SafetyStock = 1.0` m3:
  - `Projected = 2.0 + 0.5 - 3.85 = -1.35` m3.
  - `NetRequirement = max(0, 1.0 - (-1.35)) = 2.35` m3.
  - Dengan `OrderMultiple = 0.5` m3 dan `MinOrderQuantity = 1.0` m3, `ceil(2.35 / 0.5) * 0.5 = 5 * 0.5 = 2.5` m3 planned PR.

Yang tidak kalah penting: job MRP **tidak pernah** langsung menerbitkan PO atau WO resmi. Job hanya menyimpan saran dalam bentuk `PlannedOrder` agar PPIC dapat meninjau dan mengonversinya secara sadar.

```mermaid
flowchart LR
    CRON["Trigger MRP (01.00 WIB / Manual)"] --> LOCK{"Lease Lock Tersedia?"}
    LOCK -->|"Dipegang instance lain"| E409["409 Conflict / Lewati Eksekusi"]
    LOCK -->|"Berhasil akuisisi"| LLC0["Hitung LowLevelCode 0: KM-01 (140 unit)"]
    LLC0 --> LLC1["Turunkan Kebutuhan ke Bahan Baku: JATI-PAPAN (2.5 m3)"]
    LLC1 --> SAVE["Simpan PlannedOrder (Idempoten)"]
    SAVE --> REL["Release Lease Lock di finally"]
```

**2. Reorder Point (`BR-18`)**

Berbeda dengan MRP yang melihat permintaan ke depan dari BOM dan SO, metode reorder point melihat pola pemakaian historis (`avgDailyUse` 30 hari terakhir) untuk item pendukung seperti sekrup, lem, atau amplas:

- `ReorderPoint = round(avgDailyUse * LeadTimeDays + SafetyStock, 4)`
- Jika `availablePlusOpenPo < ReorderPoint`, job harian membuat saran PR.
- **Aturan anti-duplikasi:** item yang sudah dikelola MRP (`managedByMrp == true`, yaitu item yang muncul di BOM) **wajib dilewati** oleh job reorder point agar sistem tidak menyarankan pembelian ganda untuk bahan baku yang sama.

**3. Pelepasan Stock Reservation Kedaluwarsa (`BR-16`)**

Saat sales order dikonfirmasi, sistem mencadangkan stok tersedia (`ReservedQuantity`). Jika barang tidak kunjung dikirim lebih dari **14 hari**, stok tersebut mengendap sia-sia. Job harian menghitung batas waktu `cutoff = now.AddDays(-14)` dalam UTC dan melepas setiap reservasi dengan stempel waktu di bawah `cutoff` agar kembali tersedia bagi pesanan lain.

## Praktik

Project contoh untuk modul ini berada di folder [`kode/`](kode/README.md) dengan solution `ErpJobs.slnx` yang menargetkan .NET 10 (`net10.0`), `<Nullable>enable</Nullable>`, dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`.

### Langkah 1 · Memahami struktur project `ErpJobs.slnx`

Struktur folder `kode/` dirancang ringkas agar fokus pada mekanisme distributed lease, kalkulasi eksak `BR-22`, sweep reservasi `BR-16`, dan pengujian integrasi HTTP:

```text
kode/
├── ErpJobs.slnx
├── README.md
├── uji.ps1
├── src/
│   └── Belajar.JobsApi/
│       ├── Belajar.JobsApi.csproj
│       ├── ErpMrpJobService.cs
│       └── Program.cs
└── tests/
    └── Belajar.JobsApi.Tests/
        ├── Belajar.JobsApi.Tests.csproj
        └── JobsIntegrationTests.cs
```

### Langkah 2 · Mengimplementasikan lease lock, MRP (`BR-22`), dan sweep reservasi (`BR-16`)

Buka `kode/src/Belajar.JobsApi/ErpMrpJobService.cs`. Kelas ini menerima `TimeProvider` melalui constructor injection sehingga seluruh perhitungan waktu—baik masa sewa lock maupun batas kedaluwarsa 14 hari—tidak bergantung pada jam sistem secara kaku.

Perhatikan bagaimana `TryAcquireLock` memeriksa kepemilikan dan masa berlaku lease sebelum mengizinkan eksekusi, serta bagaimana `RunMrp` selalu memanggil `ReleaseLock` di dalam blok `finally`:

```csharp
// File: src/Belajar.JobsApi/ErpMrpJobService.cs
using System.Collections.Concurrent;

namespace Belajar.JobsApi;

public sealed record MrpSuggestion(string ItemCode, decimal NetRequirement, decimal PlannedQty);
public sealed record MrpRunResult(List<MrpSuggestion> Suggestions);

public sealed class ErpMrpJobService
{
    private readonly TimeProvider _time;
    private readonly ConcurrentDictionary<string, DateTimeOffset> _reservations = new();
    private string? _lockOwner;
    private DateTimeOffset _lockUntil = DateTimeOffset.MinValue;
    private readonly object _lockSync = new();

    public ErpMrpJobService(TimeProvider time)
    {
        _time = time;
        _reservations["SO-001"] = time.GetUtcNow().AddDays(-15);
        _reservations["SO-002"] = time.GetUtcNow().AddDays(-5);
    }

    public bool TryAcquireLock(string instanceId, TimeSpan lease)
    {
        lock (_lockSync)
        {
            DateTimeOffset now = _time.GetUtcNow();
            if (_lockOwner is not null && now < _lockUntil && _lockOwner != instanceId)
                return false;

            _lockOwner = instanceId;
            _lockUntil = now.Add(lease);
            return true;
        }
    }

    public void ReleaseLock(string instanceId)
    {
        lock (_lockSync)
        {
            if (_lockOwner == instanceId)
            {
                _lockOwner = null;
                _lockUntil = DateTimeOffset.MinValue;
            }
        }
    }
```

Bagian kedua dari `ErpMrpJobService.cs` menangani perhitungan `ComputePlannedQty` dengan tipe data `decimal` (bukan `double` atau `float` agar tidak terjadi galat presisi biner saat pembulatan kelipatan order), menjalankan urutan `KM-01` sebelum `JATI-PAPAN`, lalu menyediakan `SweepExpiredReservations` untuk melepas reservasi di atas 14 hari:

```csharp
// File: src/Belajar.JobsApi/ErpMrpJobService.cs
    public static decimal ComputePlannedQty(
        decimal onHand,
        decimal scheduledReceipts,
        decimal grossRequirement,
        decimal safetyStock,
        decimal orderMultiple,
        decimal minOrderQty)
    {
        decimal projected = onHand + scheduledReceipts - grossRequirement;
        decimal net = Math.Max(0m, safetyStock - projected);
        if (net == 0m) return 0m;
        decimal rounded = Math.Ceiling(net / orderMultiple) * orderMultiple;
        return Math.Max(minOrderQty, rounded);
    }

    public MrpRunResult RunMrp(string instanceId)
    {
        if (!TryAcquireLock(instanceId, TimeSpan.FromMinutes(5)))
            throw new InvalidOperationException($"Lock MRP sedang dipegang oleh {_lockOwner}");

        try
        {
            decimal km01 = ComputePlannedQty(30m, 50m, 200m, 20m, 10m, 10m);
            decimal jatiGross = km01 * 0.025m * 1.10m;
            decimal jatiPlanned = ComputePlannedQty(2.0m, 0.5m, jatiGross, 1.0m, 0.5m, 1.0m);

            return new MrpRunResult([
                new MrpSuggestion("KM-01", 140m, km01),
                new MrpSuggestion("JATI-PAPAN", 2.35m, jatiPlanned)
            ]);
        }
        finally
        {
            ReleaseLock(instanceId);
        }
    }

    public int SweepExpiredReservations()
    {
        DateTimeOffset cutoff = _time.GetUtcNow().AddDays(-14);
        int released = 0;
        foreach (var kvp in _reservations)
        {
            if (kvp.Value < cutoff && _reservations.TryRemove(kvp.Key, out _))
                released++;
        }
        return released;
    }
}
```

Perhatikan satu detail penting di `SweepExpiredReservations()`: meskipun `ConcurrentDictionary` aman diiterasi dan dimodifikasi bersamaan, syarat `kvp.Value < cutoff` memastikan `SO-001` (berusia 15 hari) dilepas dan dihapus, sedangkan `SO-002` (berusia 5 hari) tetap dipertahankan. Jika endpoint sweep dipanggil lagi semenit kemudian, tidak ada lagi entri yang dihapus (`releasedCount = 0`), sehingga operasi ini bersifat idempoten.

### Langkah 3 · Mengekspos endpoint trigger manual dan Problem Details `409`

Pada `kode/src/Belajar.JobsApi/Program.cs`, aplikasi mendaftarkan `TimeProvider.System`, `ErpMrpJobService` sebagai singleton (khusus untuk lab in-memory ini), serta `AddProblemDetails()` agar error konflik lock dikembalikan dalam format standar RFC 9457. Endpoint `POST /api/v1/jobs/mrp/run` membaca header `X-Instance-Id` untuk mensimulasikan identitas pod/worker yang memicu eksekusi:

```csharp
// File: src/Belajar.JobsApi/Program.cs
using Belajar.JobsApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ErpMrpJobService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/jobs/mrp/run", (HttpRequest req, ErpMrpJobService svc) =>
{
    string instanceId = req.Headers["X-Instance-Id"].FirstOrDefault() ?? "worker-1";
    try
    {
        return Results.Ok(svc.RunMrp(instanceId));
    }
    catch (InvalidOperationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 409, title: "Konflik lock job MRP");
    }
});

app.MapPost("/api/v1/jobs/reservations/sweep", (ErpMrpJobService svc) =>
    Results.Ok(new { releasedCount = svc.SweepExpiredReservations() }));

app.Run();

public partial class Program;
```

Deklarasi `public partial class Program;` di baris terakhir dibutuhkan agar `WebApplicationFactory<Program>` di project test dapat mereferensikan entrypoint aplikasi.

### Langkah 4 · Menulis integration test dengan `WebApplicationFactory`

File `kode/tests/Belajar.JobsApi.Tests/JobsIntegrationTests.cs` menguji tiga hal sekaligus secara end-to-end melalui HTTP in-memory:

1. Pemicuan MRP `BR-22` menghasilkan `140m` untuk `KM-01` dan `2.5m` untuk `JATI-PAPAN`.
2. Ketika `pod-a` sudah memegang lock dan `pod-b` mencoba memicu `/api/v1/jobs/mrp/run`, endpoint mengembalikan `409 Conflict`.
3. Setelah lock dilepas, endpoint `/api/v1/jobs/reservations/sweep` melepas tepat 1 reservasi kedaluwarsa (`SO-001`) dan menyisakan `SO-002`.

```csharp
// File: tests/Belajar.JobsApi.Tests/JobsIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.JobsApi.Tests;

public sealed class JobsIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public JobsIntegrationTests(WebApplicationFactory<Program> factory) => _factory = factory;

    [Fact]
    public async Task MrpBr22LockAntiGandaDanSweepReservation14HariBerjalanBenar()
    {
        var svc = _factory.Services.GetRequiredService<ErpMrpJobService>();
        HttpClient client = _factory.CreateClient();

        HttpResponseMessage res = await client.PostAsync("/api/v1/jobs/mrp/run", null);
        res.EnsureSuccessStatusCode();
        MrpRunResult mrp = (await res.Content.ReadFromJsonAsync<MrpRunResult>())!;
        Assert.Equal(140m, mrp.Suggestions.Single(s => s.ItemCode == "KM-01").PlannedQty);
        Assert.Equal(2.5m, mrp.Suggestions.Single(s => s.ItemCode == "JATI-PAPAN").PlannedQty);

        Assert.True(svc.TryAcquireLock("pod-a", TimeSpan.FromMinutes(5)));
        var conflictReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/jobs/mrp/run");
        conflictReq.Headers.Add("X-Instance-Id", "pod-b");
        HttpResponseMessage conflictRes = await client.SendAsync(conflictReq);
        Assert.Equal(HttpStatusCode.Conflict, conflictRes.StatusCode);
        svc.ReleaseLock("pod-a");

        HttpResponseMessage sweepRes = await client.PostAsync("/api/v1/jobs/reservations/sweep", null);
        sweepRes.EnsureSuccessStatusCode();
        string sweepJson = await sweepRes.Content.ReadAsStringAsync();
        Assert.Contains("\"releasedCount\":1", sweepJson);
    }
}
```

### Menjalankan dan menguji

Buka terminal PowerShell di folder modul `31-background-jobs-dan-scheduling`, lalu jalankan test dalam konfigurasi `Release`:

```powershell
dotnet test kode\ErpJobs.slnx -c Release
```

Anda juga dapat menjalankan skrip verifikasi otomatis bawaan modul:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.JobsApi -> ...\Belajar.JobsApi.dll
  Belajar.JobsApi.Tests -> ...\Belajar.JobsApi.Tests.dll
Test run for ...\Belajar.JobsApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 696 ms - Belajar.JobsApi.Tests.dll (net10.0)
```

## Konvensi & best practice production

1. **Rancang setiap job agar idempoten:** sebelum menulis hasil perhitungan MRP malam ke tabel `PlannedOrders`, hapus atau tandai ulang saran `PlannedOrder` sebelumnya yang masih berstatus `Draft` (belum dikonfirmasi menjadi PR/WO oleh PPIC) untuk periode run yang sama. Dengan begitu, jika job gagal di menit ke-3 dan di-retry ulang, tidak ada duplikasi baris saran.
2. **Suntikkan `TimeProvider`, bukan `DateTimeOffset.UtcNow`:** semua logika jadwal, cutoff kedaluwarsa (`14` hari), dan lease timeout wajib memakai `TimeProvider` agar unit test bisa memakai `FakeTimeProvider` tanpa harus menunggu waktu nyata.
3. **Catat telemetri terstruktur di setiap eksekusi job:** setiap kali worker mulai dan selesai, log minimal `JobName`, `RunId`, `InstanceId`, `DurationMs`, `ProcessedCount`, serta `FailureCount`. Pada Hangfire atau Quartz.NET, integrasikan juga dengan OpenTelemetry activity/span agar bottleneck query database selama job malam terlihat di dashboard observability.
4. **Pisahkan worker berat ke host atau replica khusus jika CPU-bound:** jika perhitungan MRP untuk ribuan BOM memakan CPU tinggi hingga memengaruhi latensi endpoint transaksi gudang dan kasir, pisahkan proses worker ke deployment terpisah dari API server utama, meski masih berbagi codebase dan database yang sama.
5. **Validasi batas ukuran batch saat sweep atau cleanup:** jangan memuat 100.000 reservasi ke memori sekaligus atau menghapusnya dalam satu transaksi raksasa yang mengunci tabel berlama-lama. Proses secara bertahap per batch (misalnya 500 baris per transaksi) dengan jeda singkat dan pengecekan `CancellationToken`.

> [!IMPORTANT]
> **Di production:** gunakan scheduler persisten seperti Hangfire (dengan SQL Server storage) atau Quartz.NET + distributed lock terpusat (Redis `SET NX PX` atau SQL Server `sp_getapplock`) agar koordinasi berjalan lintas container. Teruskan `CancellationToken` ke seluruh operasi database dan HTTP, serta simpan hasil MRP hanya sebagai `PlannedOrder` draft—jangan pernah menerbitkan PO atau WO resmi secara otomatis tanpa persetujuan PPIC.

## Kesalahan umum (anti-pattern)

### 1. Meng-inject `DbContext` (`Scoped`) langsung ke `BackgroundService` (`Singleton`)

```csharp
// File: MrpWorker.cs (salah)
public sealed class MrpWorker(ErpDbContext db) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Runtime error saat startup: Cannot consume scoped service 'ErpDbContext' from singleton!
        await db.PlannedOrders.ToListAsync(stoppingToken);
    }
}
```

Akibatnya: ASP.NET Core dependency injection langsung melempar `InvalidOperationException` saat aplikasi boot (karena validasi scope aktif di Development), atau jika validasi dimatikan, satu instance `DbContext` akan dipakai bersama lintas iterasi sehingga change tracker membengkak dan tidak thread-safe.

```csharp
// File: MrpWorker.cs (benar)
public sealed class MrpWorker(IServiceScopeFactory scopeFactory) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            await using AsyncServiceScope scope = scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<ErpDbContext>();
            // Gunakan db hanya di dalam scope iterasi ini
        }
    }
}
```

### 2. Memakai `Task.Delay` dalam loop dan menelan `OperationCanceledException`

```csharp
// File: ReservationSweepWorker.cs (salah)
protected override async Task ExecuteAsync(CancellationToken stoppingToken)
{
    while (!stoppingToken.IsCancellationRequested)
    {
        try
        {
            await SweepAsync(stoppingToken);
            await Task.Delay(TimeSpan.FromMinutes(30), stoppingToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Gagal menjalankan sweep");
            // OperationCanceledException ikut tertelan! Loop terus berputar saat shutdown.
        }
    }
}
```

Akibatnya: saat `stoppingToken` dibatalkan ketika container dimatikan, `Task.Delay` melempar `OperationCanceledException` yang langsung tertelan blok `catch (Exception)`. Loop mengulang lagi, `SweepAsync` gagal atau langsung melempar cancel lagi tanpa henti hingga `ShutdownTimeout` habis dan proses dibunuh paksa oleh Kubernetes (`SIGKILL`).

```csharp
// File: ReservationSweepWorker.cs (benar)
protected override async Task ExecuteAsync(CancellationToken stoppingToken)
{
    using var timer = new PeriodicTimer(TimeSpan.FromMinutes(30));
    try
    {
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            await SweepAsync(stoppingToken);
        }
    }
    catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
    {
        _logger.LogInformation("ReservationSweepWorker berhenti dengan bersih.");
    }
}
```

### 3. Mengandalkan lock in-memory di lingkungan multi-instance

```csharp
// File: JobRunner.cs (salah)
private static readonly SemaphoreSlim _localGate = new(1, 1);

public async Task RunNightlyMrpAsync(CancellationToken ct)
{
    if (!await _localGate.WaitAsync(0, ct)) return;
    try { await ExecuteMrpAsync(ct); }
    finally { _localGate.Release(); }
}
```

Akibatnya: `_localGate` hanya dikenal oleh satu proses OS. Jika deployment Anda memiliki 2 pod (`pod-a` dan `pod-b`), keduanya berhasil melewati `_localGate` pukul 01.00 WIB dan menjalankan MRP bersamaan, menghasilkan saran `PlannedOrder` ganda atau konflik concurrency pada tabel stok.

```csharp
// File: JobRunner.cs (benar)
public async Task<bool> RunNightlyMrpAsync(string instanceId, CancellationToken ct)
{
    // Di production, TryAcquireLock memanggil Redis SET NX PX atau SQL sp_getapplock
    if (!await _distributedLock.TryAcquireAsync("mrp-nightly", instanceId, TimeSpan.FromMinutes(5), ct))
        return false;

    try
    {
        await ExecuteMrpAsync(ct);
        return true;
    }
    finally
    {
        await _distributedLock.ReleaseAsync("mrp-nightly", instanceId, ct);
    }
}
```

> [!WARNING]
> **Jebakan:** jangan lupa memperpanjang masa lease (*lease renewal* / heartbeat) jika durasi job ternyata melebihi TTL lease awal, atau pasang TTL lease yang jauh lebih besar daripada batas timeout eksekusi job. Jika lease 5 menit habis sementara `pod-a` masih menulis ke database di menit ke-6, `pod-b` bisa mengambil alih lock dan menyebabkan kedua pod menulis bersamaan.

### 4. Memproses item MRP di luar urutan `LowLevelCode` dan menghitung ulang item MRP di Reorder Point

```csharp
// File: MrpBatch.cs (salah)
// Mengambil semua item urut abjad: JATI-PAPAN diproses sebelum KM-01!
var items = await db.Items.OrderBy(i => i.Code).ToListAsync(ct);
```

Akibatnya: saat `JATI-PAPAN` diproses lebih dulu, kebutuhan turunan dari planned WO `KM-01` (`140` unit) belum tercatat, sehingga `NetRequirement` kayu jati terhitung nol atau kurang. Sebaliknya, jika `ReorderPointJob` tidak mengecualikan item yang dikelola MRP (`managedByMrp`), sistem akan membuat saran PR dari MRP dan saran PR kedua dari reorder point untuk kayu jati yang sama.

```csharp
// File: MrpBatch.cs (benar)
// Proses berurutan dari LowLevelCode terendah (0 = barang jadi, lalu komponen)
var items = await db.Items.OrderBy(i => i.LowLevelCode).ThenBy(i => i.Code).ToListAsync(ct);
// Pada ReorderPointJob: hanya evaluasi item dengan !item.ManagedByMrp
```

## Di dunia nyata

Pada sistem ERP **PT Jati Rekaan Furnitama**, ritme harian pabrik di Jepara dan gudang distribusi di Surabaya sangat bergantung pada keandalan job latar belakang yang berjalan di luar jam kerja:

- **Pukul 01.00 WIB (MRP `BR-22`):** scheduler terdistribusi mengakuisisi lease lock lalu memproses seluruh sales order terbuka dan BOM multi-level dari barang jadi (`KM-01`, meja makan, lemari pakaian) hingga bahan baku (`JATI-PAPAN`, MDF, perangkat keras). Hasilnya disimpan sebagai `PlannedOrder` draft agar pukul 07.30 WIB staf PPIC tinggal meninjau, menyesuaikan jika ada negosiasi supplier, lalu mengonversinya menjadi PR atau WO.
- **Pukul 01.30 WIB (Reorder Point `BR-18` & Reservation Sweep `BR-16`):** job harian menghitung pemakaian rata-rata 30 hari untuk bahan habis pakai non-MRP (seperti lem kayu, amplas, dan sekrup), sekaligus menyapu stock reservation dari SO yang belum dikirim lebih dari 14 hari. Stok kayu yang tadinya terkunci oleh pesanan proyek yang tertunda langsung kembali ke `AvailableQuantity` sehingga tim Sales dapat mengalokasikannya ke pesanan baru tanpa intervensi manual kepala gudang.
- **Pemicu manual darurat:** ketika ada pesanan proyek hotel mendadak di siang hari, PPIC dapat menekan tombol "Jalankan Ulang MRP" (`POST /api/v1/jobs/mrp/run`). Jika job malam atau pemicuan dari staf PPIC lain masih memegang lock, API dengan tegas mengembalikan `409 Conflict` Problem Details alih-alih merusak data rencana produksi.

## Latihan

Seluruh latihan berikut memiliki solusi mandiri di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` yang dapat dijalankan langsung menggunakan file-based run di .NET 10 (`dotnet run .\NamaFile.cs`).

1. **[Dasar]** Implementasikan fungsi perhitungan kebutuhan bersih dan pembulatan kelipatan order MRP (`BR-22`) pada `MrpNetRequirementCalc` untuk memverifikasi hasil **140 unit** pada `KM-01` dan **2,5 m3** pada papan kayu jati (`solusi/latihan-1/README.md`).
   - *Kriteria selesai:* menjalankan `dotnet run .\solusi\latihan-1\MrpNetRequirementCalc.cs` mencetak `LULUS MrpNetRequirementCalc` tanpa exception.
2. **[Menengah]** Bangun logika evaluasi `ReorderPointJob` (`BR-18`) yang menghitung titik pesan ulang sebesar **3,8 m3** (`avgDailyUse = 0.2`, `leadDays = 14`, `safetyStock = 1.0`) dan menolak pembuatan saran PR jika item dikelola oleh MRP (`solusi/latihan-2/README.md`).
   - *Kriteria selesai:* menjalankan `dotnet run .\solusi\latihan-2\ReorderPointJob.cs` mencetak `LULUS ReorderPointJob` dan memastikan `ShouldSuggestPr(..., managedByMrp: true)` mengembalikan `false`.
3. **[Menengah]** Implementasikan `DistributedJobLease` dengan masa sewa 5 menit yang menolak worker kedua (`pod-2`) selama lease `pod-1` masih aktif, lalu mengizinkan akuisisi kembali setelah lease kedaluwarsa di menit ke-6 (`solusi/latihan-3/README.md`).
   - *Kriteria selesai:* menjalankan `dotnet run .\solusi\latihan-3\DistributedJobLease.cs` mencetak `LULUS DistributedJobLease`.
4. **[Tantangan]** Implementasikan `ReservationExpirySweeper` (`BR-16`) untuk menyaring dan melepas hanya stock reservation SO yang berusia lebih dari 14 hari terhadap waktu UTC referensi (`solusi/latihan-4/README.md`).
   - *Kriteria selesai:* menjalankan `dotnet run .\solusi\latihan-4\ReservationExpirySweeper.cs` mencetak `LULUS ReservationExpirySweeper` dengan hanya `SO-101` yang terdeteksi kedaluwarsa.

## Ringkasan

- Gunakan `BackgroundService` + `PeriodicTimer` untuk loop terjadwal in-process dan bounded `Channel<T>` untuk antrean producer-consumer yang membutuhkan backpressure, selalu dengan `IServiceScopeFactory` saat mengakses `DbContext`.
- Untuk jadwal cron persisten, riwayat eksekusi, dan eksekusi tahan restart di production, gunakan Hangfire atau Quartz.NET serta pastikan zona waktu `Asia/Jakarta` (WIB) dikonfigurasi eksplisit agar tidak keliru berjalan di UTC.
- Lindungi eksekusi job multi-instance dengan distributed lock berbasis lease (Redis/SQL Server di production; `TimeProvider`-based lease pada lab in-memory modul ini) serta jaga agar rerun selalu idempoten.
- Tangani kegagalan transient dengan exponential backoff + jitter, tampung kegagalan permanen ke dead-letter queue (DLQ), dan teruskan `CancellationToken` di seluruh rantai pemanggilan untuk mendukung graceful shutdown.
- Pada domain ERP **PT Jati Rekaan Furnitama**, MRP (`BR-22`) harus memproses item berurutan dari `LowLevelCode` terendah menggunakan tipe `decimal`, `ReorderPoint` (`BR-18`) wajib mengecualikan item MRP, dan reservation sweep (`BR-16`) melepas reservasi SO yang melewati batas 14 hari.

## Referensi resmi

- [Background tasks with hosted services in ASP.NET Core — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/host/hosted-services)
- [PeriodicTimer Class — .NET API Reference](https://learn.microsoft.com/en-us/dotnet/api/system.threading.periodictimer)
- [System.Threading.Channels in .NET — Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/core/extensions/channels)
- [TimeProvider Overview — .NET Documentation](https://learn.microsoft.com/en-us/dotnet/standard/datetime/timeprovider-overview)
- [Hangfire Official Documentation](https://docs.hangfire.io/)
- [Quartz.NET Official Documentation](https://www.quartz-scheduler.net/documentation/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur (Milestone M2)](../../capstone-erp-manufaktur/README.md):

- [ ] Job malam MRP (`BR-22`, `M2-F06`) berjalan otomatis pukul 01.00 WIB serta dapat dipicu manual oleh `ProductionPlanner`, memproses item dari `LowLevelCode` terendah dan menghasilkan planned WO `140` unit (`KM-01`) serta planned PR `2,5` m3 (`JATI-PAPAN`) sebagai `PlannedOrder` draft.
- [ ] Distributed lock mencegah dua instance aplikasi menjalankan job MRP atau reservation sweep secara bersamaan (`409 Conflict` Problem Details saat bentrok).
- [ ] Job harian `ReorderPoint` (`BR-18`) hanya menyarankan PR untuk item non-MRP dan job sweep (`BR-16`) melepas stock reservation SO yang kedaluwarsa lebih dari 14 hari.

---

← [30 · Caching](../30-caching/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) →
