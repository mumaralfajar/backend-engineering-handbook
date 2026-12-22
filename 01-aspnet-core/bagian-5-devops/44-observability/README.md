# Modul 44 — Observability di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian V:** DevOps & operasi · **Level:** Menengah-Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md)

Di modul sebelumnya, kita mengamankan build, pengujian otomatis, SBOM, dan image container melalui pipeline CI/CD. Namun image yang lulus audit keamanan tetap bisa gagal di jam sibuk produksi ketika tidak ada visibilitas ke dalam perilaku runtime-nya. Pada sistem Mini ERP **PT Jati Rekaan Furnitama**, satu permintaan **konfirmasi SO** (Sales Order) melintasi banyak komponen: YARP API Gateway, MiniErp monolith, service gRPC `inventory-service`, SQL Server, hingga message broker RabbitMQ atau Azure Service Bus. Tanpa [observability](../../../05-lampiran/glosarium.md#observability), tim operasi hanya menerima keluhan pengguna bahwa "aplikasi lambat" tanpa tahu komponen mana yang menjadi bottleneck.

Modul ini memandu Anda membangun tiga pilar observability — [logging](../../../05-lampiran/glosarium.md#logging), [metric](../../../05-lampiran/glosarium.md#metric), dan [distributed tracing](../../../05-lampiran/glosarium.md#distributed-tracing) — menggunakan [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry) .NET 10, memisahkan [health check](../../../05-lampiran/glosarium.md#health-check) liveness dan readiness, serta merumuskan [SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo) beserta error budget. Proyek latihan di `kode/` memakai `AddInMemoryExporter` serta endpoint simulasi HTTP sebagai **lab offline** agar semua konsep bisa diuji tanpa server eksternal; di sepanjang materi, kita akan membedakannya secara eksplisit dari infrastruktur production sesungguhnya seperti OpenTelemetry Collector, Aspire Dashboard, Prometheus, Grafana, Tempo, Loki, Azure Monitor, dan cluster Kubernetes.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan peran, biaya penyimpanan, dan cara korelasi tiga pilar observability (log, metric, dan trace) untuk mendiagnosis gangguan lintas service.
2. Mengonfigurasi OpenTelemetry .NET (`OpenTelemetry.Extensions.Hosting`, `ActivitySource`, `Meter`, dan auto-instrumentation ASP.NET Core) serta menjelaskan perbedaan exporter in-memory untuk lab offline dibanding OTLP exporter menuju Collector di production.
3. Menerapkan propagasi konteks W3C Trace Context (`traceparent`) agar satu perjalanan request membawa [Trace ID](../../../05-lampiran/glosarium.md#trace-id) yang konsisten di seluruh hop.
4. Menerapkan [structured logging](../../../05-lampiran/glosarium.md#structured-logging) dan [log redaction](../../../05-lampiran/glosarium.md#log-redaction) agar kontak pribadi PIC customer tidak bocor ke log maupun atribut span.
5. Membangun endpoint eksposisi teks Prometheus untuk metric RED dan metric bisnis dengan disiplin cardinality rendah, serta memisahkan endpoint `/health/live` dan `/health/ready` (`503 Service Unavailable` saat database gagal).
6. Mengevaluasi kepatuhan SLI/SLO, menghitung error budget bulanan, dan merancang strategi alerting yang menekan alert fatigue.

## Konsep

### Masalah yang diselesaikan

Bayangkan pukul 10.15 WIB di awal bulan: bagian Sales **PT Jati Rekaan Furnitama** mengonfirmasi puluhan SO proyek hotel secara bersamaan. Beberapa staf melaporkan tombol konfirmasi berputar selama enam detik lalu gagal timeout, sementara sebagian lainnya berhasil dalam 150 milidetik. Di arsitektur monolith sederhana, Anda mungkin cukup membuka satu file log lokal. Di arsitektur terdistribusi pasca-M3, permintaan tersebut melewati YARP, MiniErp monolith, panggilan gRPC ke `inventory-service` untuk reservasi stok, query ke SQL Server, lalu publikasi event ke RabbitMQ atau Azure Service Bus.

Empat masalah operasional nyata muncul sekaligus di skenario ini:

1. **Buta lintas proses:** log monolith hanya mencatat `timeout calling inventory-service`, sedangkan log `inventory-service` menyimpan ribuan baris per menit tanpa penanda request mana yang milik SO bermasalah tersebut.
2. **Kebocoran data pribadi (PII):** ketika developer menambahkan log debug cepat seperti `logger.LogInformation("Konfirmasi SO {Payload}", request)`, nomor telepon atau email PIC customer tersimpan permanen di aggregator log dalam teks biasa, melanggar kebutuhan `NFR-09` dan prinsip minimisasi data UU PDP.
3. **Salah konfigurasi probe:** bila health check yang dipakai `livenessProbe` ikut memanggil database, gangguan restart SQL Server selama sepuluh detik akan memicu orchestrator mematikan dan me-restart seluruh Pod aplikasi secara serentak (restart loop).
4. **Alert tanpa konteks bisnis:** alarm "CPU naik 80%" sering berbunyi saat batch MRP malam berjalan normal sehingga tim mengabaikannya (alert fatigue), padahal saat error rate konfirmasi SO melonjak dari 0,1% menjadi 3%, tidak ada alarm yang berbunyi.

Observability bukan sekadar memasang tool monitoring pasif. Ia adalah sifat arsitektur yang memungkinkan Anda menjawab pertanyaan tentang kegagalan yang **belum pernah Anda prediksi sebelumnya** hanya dari data telemetry (log, metric, trace) yang dipancarkan aplikasi saat runtime.

### Tiga pilar observability dan keterbatasannya

Banyak tim pemula mengira menambah logging sebanyak mungkin sudah cukup. Kenyataannya, ketiga pilar observability punya bentuk data, rasio biaya, dan tujuan investigasi yang berbeda. Tidak ada satu pilar yang dapat menggantikan dua lainnya.

| Pilar | Bentuk data | Pertanyaan yang dijawab | Biaya & volume | Keterbatasan bila dipakai sendiri |
|---|---|---|---|---|
| Metric | Angka agregat per interval waktu (counter, histogram, gauge) | "Apakah ada masalah sekarang?" dan "Seberapa parah trennya?" | Paling murah; ukuran relatif tetap terhadap trafik | Tidak memberi tahu request spesifik mana yang gagal atau mengapa ia lambat |
| Trace | Pohon span berjangka waktu yang terhubung oleh `TraceId` | "Di hop mana waktu habis atau exception muncul?" | Sedang–tinggi; sering memerlukan sampling di trafik tinggi | Tidak cocok untuk agregasi jangka panjang bulanan tanpa sampling yang ketat |
| Log | Catatan kejadian diskrit (idealnya JSON terstruktur) | "Detail konteks bisnis dan error apa yang persis terjadi di baris kode itu?" | Paling mahal jika tidak dikontrol | Sulit disusun menjadi waterfall lintas service tanpa `TraceId` |

Pola investigasi harian di tim SRE biasanya bergerak dari **kasar ke halus**: alarm SLO berbasis **metric** membangunkan on-call engineer, grafik histogram latensi mempersempit jendela waktu dan endpoint bermasalah, filter **trace** menampilkan satu `TraceId` yang melampaui p95 (misalnya 3.200 ms di span query SQL `inventory-service`), lalu **log** yang ter-korelasi dengan `TraceId` yang sama menjelaskan detail bisnis dan parameter non-PII yang memicu masalah tersebut.

### OpenTelemetry .NET: API bawaan, auto vs manual instrumentation

Salah satu keunggulan utama ekosistem .NET adalah Anda tidak perlu mengikat kode domain ke SDK vendor monitoring tertentu (misalnya Application Insights, Datadog, atau Jaeger). Sejak .NET 5–10, API observability inti sudah menjadi bagian dari runtime BCL (Base Class Library) dan terintegrasi langsung dengan spesifikasi [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry):

- **Traces:** `System.Diagnostics.ActivitySource` dan `System.Diagnostics.Activity`. Di ekosistem OpenTelemetry, sebuah `Activity` *adalah* sebuah **span**.
- **Metrics:** `System.Diagnostics.Metrics.Meter` dengan instrumen seperti `Counter<T>`, `Histogram<T>`, dan `UpDownCounter<T>`.
- **Logs:** `Microsoft.Extensions.Logging.ILogger`.

Artinya, library domain dan modul bisnis hanya perlu bergantung pada API standar .NET tanpa menginstal exporter vendor apa pun. Keputusan ke mana data dikirim dipusatkan di *composition root* (`Program.cs` atau project `MiniErp.ServiceDefaults` di capstone).

Pada kode latihan di `kode/src/Belajar.ObsApi/Program.cs`, class `ObsTelemetry` membungkus kedua API standar tersebut sebagai singleton:

```csharp
// File: src/Belajar.ObsApi/Program.cs
public sealed class ObsTelemetry
{
    public const string SourceName = "MiniErp.ObsApi";

    public ActivitySource ActivitySource { get; } = new(SourceName, "1.0.0");
    public Meter Meter { get; }
    public Counter<long> ConfirmedOrders { get; }

    public ObsTelemetry()
    {
        Meter = new Meter(SourceName, "1.0.0");
        ConfirmedOrders = Meter.CreateCounter<long>("minierp_sales_orders_confirmed_total");
    }
}
```

Perhatikan satu detail penting: **nama `SourceName` (`MiniErp.ObsApi`) harus identik** antara pembuat `ActivitySource`/`Meter` dan registrasi `.AddSource(...)`/`.AddMeter(...)` pada `AddOpenTelemetry()`. Jika ada salah ketik satu karakter saja, SDK tidak melempar exception—span dan metric Anda hanya tidak akan pernah direkam atau di-export.

Selanjutnya, kita perlu memahami dua lapis instrumentation:

1. **Auto-instrumentation:** paket seperti `OpenTelemetry.Instrumentation.AspNetCore` (dipakai di lab ini), `OpenTelemetry.Instrumentation.Http`, `OpenTelemetry.Instrumentation.GrpcNetClient`, dan `OpenTelemetry.Instrumentation.EntityFrameworkCore` mencegat event diagnostik framework secara otomatis. Tanpa menulis satu baris `StartActivity` pun, setiap request HTTP masuk, panggilan `HttpClient`, panggilan gRPC, dan query EF Core langsung tercatat lengkap dengan durasi, route template, status code, dan propagasi header `traceparent`.
2. **Manual instrumentation:** framework tidak mengerti arti bisnis "konfirmasi SO". Anda membuat span manual (`tel.ActivitySource.StartActivity("so.confirm", ActivityKind.Server, parentContext)`) dan menempelkan tag bisnis yang aman (`so.number`, `pic.phone.masked`) serta menaikkan counter domain (`tel.ConfirmedOrders.Add(1)`).

#### Propagasi konteks dengan W3C Trace Context

Bagaimana `inventory-service` tahu bahwa request gRPC yang baru ia terima berasal dari permintaan konfirmasi SO milik YARP? Jawabannya adalah spesifikasi standar **W3C Trace Context**, khususnya header HTTP `traceparent` dan `tracestate`.

Format `traceparent` selalu terdiri dari empat segmen yang dipisahkan tanda hubung:

```text
00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
│  │                                │                │
│  │                                │                └─ trace-flags (01 = sampled)
│  │                                └─ parent-id / span-id (16 hex = 8 byte)
│  └─ trace-id (32 hex = 16 byte, sama di seluruh hop)
└─ version (00)
```

- `version` (`00`): versi spesifikasi.
- `trace-id`: 32 karakter heksadesimal (tidak boleh semuanya nol) yang tetap **sama** dari YARP sampai consumer message broker.
- `parent-id`: 16 karakter heksadesimal milik span pemanggil. Setiap hop membuat `span-id` barunya sendiri sambil menunjuk `parent-id` pengirim, sehingga backend tracing bisa merangkai pohon *parent-child* (waterfall view).
- `trace-flags`: byte flag; `01` menandakan trace dipilih untuk di-record (*sampled*).

Di .NET, gunakan `ActivityContext.TryParse(traceparent, null, out parentContext)` daripada mem-parsing string secara manual di jalur utama, karena `ActivityContext.TryParse` otomatis memvalidasi format heksadesimal, panjang segmen, nilai nol ilegal, dan flag sampling sesuai standar W3C. Parsing manual dengan regex di `ExtractTraceId` pada lab ini hanya berfungsi sebagai fallback defensif bila header tidak lengkap.

### Exporter in-memory vs OTLP Collector, Aspire Dashboard, dan Grafana LGTM

Pada `Program.cs` di folder `kode/`, OpenTelemetry dikonfigurasi memakai `AddInMemoryExporter(...)`:

```csharp
// File: src/Belajar.ObsApi/Program.cs
// Exporter in-memory: lab offline tanpa OTLP Collector. Di production ganti dengan AddOtlpExporter().
builder.Services.AddOpenTelemetry()
    .WithTracing(t => t
        .AddSource(ObsTelemetry.SourceName)
        .AddAspNetCoreInstrumentation()
        .AddInMemoryExporter(exportedActivities))
    .WithMetrics(m => m
        .AddMeter(ObsTelemetry.SourceName)
        .AddInMemoryExporter(exportedMetrics));
```

Penting untuk membedakan peran **lab offline** ini dari **arsitektur production**:

- **Di lab offline (`./kode/`):** `OpenTelemetry.Exporter.InMemory` menyimpan objek `Activity` dan `OpenTelemetry.Metrics.Metric` langsung ke koleksi `List<T>` di memori proses. Tujuannya agar `ObsIntegrationTests` bisa berjalan cepat, deterministik, dan tanpa membutuhkan Docker container OpenTelemetry Collector atau backend cloud. Kelemahannya jelas: data hilang saat proses berhenti, tidak ada batas retensi memori otomatis, dan tidak pernah boleh dipakai di production karena bisa menyebabkan memory leak.
- **Di local development interaktif (Aspire Dashboard):** [Aspire](../../../05-lampiran/glosarium.md#aspire) menyediakan dashboard OpenTelemetry ringan yang mendengarkan protokol **OTLP** (OpenTelemetry Protocol) lewat gRPC (umumnya port `4317`) dan HTTP (port `4318`). Saat menjalankan `AppHost` di capstone, environment variable `OTEL_EXPORTER_OTLP_ENDPOINT` di-inject otomatis ke seluruh service sehingga Anda langsung melihat trace waterfall, metric real-time, dan structured log. Aspire Dashboard dapat dijalankan mandiri dengan Docker untuk pengembangan lokal, namun dokumentasi resminya menegaskan bahwa dashboard ini menyimpan telemetry sementara di memori dan **bukan** pengganti backend observability jangka panjang di production.
- **Di production (OTLP Exporter + Collector + Backend):** aplikasi memanggil `AddOtlpExporter()` (paket `OpenTelemetry.Exporter.OpenTelemetryProtocol`) dan mengirim data ke **OpenTelemetry Collector**. Collector bertindak sebagai *proxy* dan *buffer*: ia menerima OTLP dari berbagai bahasa (aplikasi .NET, worker, gateway, atau service lain di ekosistem poliglot), menyaring atau menyensor atribut sensitif (*redaction processor*), menerapkan *tail-based sampling*, melakukan batching/retry saat backend sibuk, lalu meneruskannya ke backend tahan lama seperti stack **Grafana LGTM** (Loki untuk log, Grafana untuk dashboard, Tempo untuk trace, Prometheus/Mimir untuk metric) atau **Azure Monitor / Application Insights**.

```mermaid
flowchart LR
    YARP["YARP Gateway"] -->|"traceparent"| MONO["MiniErp Monolith (OTel .NET)"]
    MONO -->|"gRPC + TraceId"| INV["Inventory Service"]
    MONO --> SQL[("SQL Server")]
    MONO --> MQ["RabbitMQ / Service Bus"]
    MONO -->|"OTLP gRPC/HTTP"| COL["OpenTelemetry Collector"]
    INV -->|"OTLP gRPC/HTTP"| COL
    COL -->|"dev lokal"| ASP["Aspire Dashboard"]
    COL -->|"metric / trace / log"| LGTM["Prometheus, Tempo, Loki / Azure Monitor"]
    LGTM --> GRAF["Grafana Dashboard & Alerting"]
```

Keuntungan arsitektur OTLP + Collector adalah *decoupling* penuh: bila perusahaan memutuskan bermigrasi dari Azure Monitor ke Grafana LGTM (atau sebaliknya), Anda cukup mengubah konfigurasi exporter di Collector tanpa mengubah satu baris kode C# atau mem-build ulang image service.

> [!NOTE]
> Jika Anda bekerja di tim poliglot (misalnya ada service Java atau Node.js di samping ASP.NET Core), prinsip OpenTelemetry tetap seragam meskipun API dan nama paketnya berbeda: ASP.NET Core memakai `ActivitySource` + `AddOpenTelemetry()`, Spring Boot menggunakan Micrometer/OpenTelemetry starter dengan `Tracer` dan `Counter`, dan NestJS/Node.js menggunakan OpenTelemetry SDK dengan `TracerProvider` dan `spanProcessors`. Di production semuanya mengirim OTLP ke Collector yang sama, sementara di pengujian otomatis masing-masing dapat menukar exporter ke varian in-memory.

### Structured logging dan log redaction (kepatuhan NFR-09 & UU PDP)

Teks log bebas seperti `"SO-M44-01 dikonfirmasi oleh PIC 081234567890"` menyulitkan dua hal: pertama, mesin pencari log (Loki, Elasticsearch, atau Azure Log Analytics) tidak dapat melakukan filter cepat seperti `so.number == "SO-M44-01"` tanpa regex mahal; kedua, nomor telepon mentah ikut masuk ke indeks log.

**[Structured logging](../../../05-lampiran/glosarium.md#structured-logging)** menyimpan log sebagai objek JSON dengan pasangan key-value yang konsisten (misalnya `timestamp`, `level`, `traceId`, `spanId`, `service`, `soNumber`, `message`). Di ASP.NET Core, `ILogger` mendukung message template secara bawaan (`logger.LogInformation("SO {SoNumber} dikonfirmasi oleh {MaskedPic}", soNumber, maskedPic)`), dan saat dipadukan dengan OpenTelemetry logging atau [Serilog](../../../05-lampiran/glosarium.md#serilog), setiap baris log otomatis diperkaya dengan `TraceId` dan `SpanId` dari `Activity.Current`.

Namun, korelasi otomatis bukan alasan untuk mengabaikan **[log redaction](../../../05-lampiran/glosarium.md#log-redaction)**. Menurut kebutuhan `NFR-09` di capstone dan prinsip kehati-hatian terhadap data pribadi (UU PDP), nomor telepon, alamat email, NIK, NPWP pribadi, token Bearer, dan header `Authorization` **tidak boleh** muncul mentah di log maupun tag span. Pada modul ini, kita menerapkan pendekatan *allowlist* dan *masking*:

- Hanya menyalin field non-PII yang dibutuhkan investigasi (seperti `so.number` dan `pic.phone.masked`).
- Memakai fungsi masking `MaskPhone("081234567890")` → `"********7890"` sehingga tim support masih bisa mencocokkan empat digit terakhir tanpa pernah menyimpan nomor lengkap.
- Menulis test otomatis yang menegaskan nilai mentah `"081234567890"` tidak pernah muncul di `soSpan.TagObjects`.

### Metric RED, Prometheus exposition format, dan bahaya high cardinality

Untuk memantau layanan backend berorientasi request, kerangka **RED** (diturunkan dari Four Golden Signals) memberi tiga metric wajib per endpoint:

- **Rate:** jumlah request per detik (misalnya `http_server_request_duration_seconds_count`).
- **Errors:** proporsi request yang gagal dengan status `5xx` atau exception bisnis kritis.
- **Duration:** distribusi waktu respons dalam bentuk histogram (`p50`, `p95`, `p99`), bukan rata-rata aritmetika (*average*), karena rata-rata menyembunyikan tail latency yang justru dirasakan pelanggan terburuk.

Di samping metric teknis RED, sistem ERP membutuhkan **metric bisnis** seperti `minierp_sales_orders_confirmed_total` (total SO terkonfirmasi). Jika metric HTTP terlihat sehat (`200 OK`) tetapi `minierp_sales_orders_confirmed_total` tiba-tiba jatuh ke nol pada jam kerja, tim langsung curiga ada bug validasi bisnis atau antrean approval yang macet.

Prometheus secara tradisional bekerja dengan model **pull** (*scraping*): server Prometheus melakukan HTTP `GET /metrics` secara berkala (misalnya tiap 15 detik) ke setiap target yang terdaftar. Format teks klasik Prometheus (`text/plain; version=0.0.4`) berbasis baris dan sangat sederhana:

```text
# HELP minierp_sales_orders_confirmed_total Total SO terkonfirmasi
# TYPE minierp_sales_orders_confirmed_total counter
minierp_sales_orders_confirmed_total 1
```

Baris `# HELP` mendeskripsikan arti metric, `# TYPE` mendeklarasikan tipe (`counter`, `gauge`, `histogram`, `summary`), dan baris sampel berisi nama metric, label opsional dalam `{...}`, serta nilai numeriknya. Akhiran `_total` adalah konvensi resmi Prometheus untuk counter yang nilainya monoton naik (hanya di-reset ke nol saat proses restart).

Di production, Anda juga perlu disiplin **cardinality**: setiap kombinasi unik pasangan label pada sebuah metric menciptakan satu *time series* baru di memori TSDB (Time Series Database) Prometheus. Label ber-cardinality rendah seperti `method="POST"` atau `status_class="2xx"` aman karena jumlah kombinasinya tetap dan kecil. Sebaliknya, menempelkan `so_number`, `user_id`, `customer_id`, atau `trace_id` sebagai label metric menyebabkan ledakan jutaan time series (*cardinality explosion*) yang dapat membuat Prometheus kehabisan RAM (OOMKilled). Simpan identifier ber-cardinality tinggi hanya di **trace** dan **log**, bukan di label metric.

### Health check: liveness vs readiness vs startup probe

Di lingkungan orkestrator seperti Kubernetes (dibahas mendalam di [Modul 45](../45-kubernetes/README.md)) maupun Azure Container Apps, [health check](../../../05-lampiran/glosarium.md#health-check) bukan satu endpoint serba guna, melainkan tiga [probe](../../../05-lampiran/glosarium.md#probe) dengan konsekuensi yang sangat berbeda:

| Probe | Endpoint umum | Pertanyaan yang dijawab | Tindakan orchestrator bila gagal | Boleh cek DB/broker? |
|---|---|---|---|---|
| Startup probe | `/health/live` (atau `/health/startup`) | "Apakah proses selesai melakukan inisialisasi awal?" | Menunda liveness/readiness; restart container jika melewati `failureThreshold` | Hanya inisialisasi lokal kritis, hati-hati timeout |
| Liveness probe | `/health/live` | "Apakah proses hidup dan tidak mengalami deadlock?" | **Mematikan dan me-restart** container/Pod | **Tidak boleh** |
| Readiness probe | `/health/ready` | "Apakah instance ini sanggup melayani trafik baru sekarang?" | Menghapus IP Pod dari `EndpointSlices` / load balancer (tanpa restart) | **Ya** (dengan timeout pendek) |

```mermaid
flowchart TD
    DB["SQL Server restart 10 detik"] --> R["GET /health/ready -> 503"]
    DB --> L["GET /health/live -> 200"]
    R --> LB["Load balancer cabut Pod dari trafik sementara"]
    L --> KEEP["Proses Kestrel tetap hidup (tidak restart loop)"]
    DB_UP["SQL Server kembali normal"] --> R2["GET /health/ready -> 200"]
    R2 --> LB2["Trafik kembali mengalir mulus"]
```

Ketika SQL Server sedang melakukan failover atau restart singkat, `/health/ready` harus mengembalikan `503 Service Unavailable` agar pengguna tidak menerima error `500` dari Pod yang belum bisa menghubungi database, sementara `/health/live` tetap mengembalikan `200 OK` sehingga tidak terjadi badai restart serentak di seluruh cluster.

### SLI, SLO, error budget, dan burn-rate alerting

Istilah [SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo) memisahkan **harapan bisnis yang terukur** dari **kebisingan alert teknis**:

- **SLI (Service Level Indicator):** metrik kuantitatif pengalaman pengguna yang diukur secara nyata. Pada endpoint konfirmasi SO, dua SLI paling relevan adalah *availability* (persentase request valid tanpa error `5xx`) dan *latency* (persentase request yang selesai di bawah ambang waktu, misalnya p95 `<= 250 ms` pada simulasi lab M44 atau `< 200 ms` untuk endpoint baca di `NFR-01` capstone).
- **SLO (Service Level Objective):** target yang harus dicapai SLI dalam periode waktu tertentu. `NFR-11` di capstone menetapkan target edukasi **99,5% bulanan** untuk API.
- **Error Budget:** sisa ketidaksempurnaan yang masih *diizinkan* sebelum SLO dilanggar, yaitu `100% - SLO`. Untuk SLO `99,5%` selama 30 hari (43.200 menit), error budget Anda adalah `0,5%`, setara **216 menit (3,6 jam)** downtime atau 5 kegagalan dari setiap 1.000 request.

Error budget mengubah diskusi antara tim produk dan tim operasi menjadi berbasis data: jika error budget bulan ini masih 85%, tim leluasa merilis fitur baru dengan cepat; jika error budget sudah terbakar habis dalam dua hari pertama bulan ini, rilis fitur dibekukan sementara untuk memfokuskan sprint pada stabilitas dan perbaikan akar masalah.

Terkait **alerting**, Google SRE Workbook menekankan bahwa memicu alarm setiap kali error rate sesaat melewati `0,5%` menghasilkan terlalu banyak false positive (lonjakan 1 menit saat garbage collection atau restart Pod tidak akan menghabiskan budget bulanan). Pendekatan yang direkomendasikan di production adalah **multiwindow, multi-burn-rate alert**:

- **Burn rate** mengukur seberapa cepat error budget terbakar dibanding laju konstan selama satu bulan (`burn_rate = error_rate_aktual / (1 - SLO)`). Jika `error_rate` adalah `7,2%` pada SLO `99,5%`, burn rate-nya adalah `14,4×` — artinya seluruh budget 30 hari akan habis hanya dalam ±50 jam (bahkan 2% budget habis dalam 1 jam).
- **Multiwindow** mensyaratkan burn rate tinggi terjadi sekaligus di jendela panjang (mis. 1 jam) **dan** jendela pendek (mis. 5 menit). Syarat jendela pendek memastikan alert segera mati (*reset*) begitu insiden selesai diperbaiki, sehingga on-call engineer tidak terus dibangunkan oleh data masa lalu.

## Praktik

Pada bagian praktik ini, kita membedah proyek offline [kode/ErpObs.slnx](kode/ErpObs.slnx) beserta seluruh test integrasinya. Seluruh kode di bawah ini adalah **implementasi nyata di folder `kode/`** yang menggunakan `OpenTelemetry.Exporter.InMemory` dan toggle status database di memori (`ObsState.DbReachable`) sebagai pengganti offline bagi OpenTelemetry Collector, Prometheus server, dan SQL Server. Tidak ada Docker container eksternal yang wajib dijalankan untuk lulus pengujian modul ini.

### Langkah 1 · Memahami struktur proyek dan dependency OpenTelemetry

Struktur folder modul ini disusun ringkas agar fokus pada alur observability:

```text
44-observability/
├── kode/
│   ├── ErpObs.slnx
│   ├── README.md
│   ├── uji.ps1
│   ├── src/Belajar.ObsApi/
│   │   ├── Belajar.ObsApi.csproj
│   │   └── Program.cs
│   └── tests/Belajar.ObsApi.Tests/
│       ├── Belajar.ObsApi.Tests.csproj
│       └── ObsIntegrationTests.cs
└── solusi/
    ├── latihan-1/   # TraceparentExtractor.cs
    ├── latihan-2/   # PicContactLogRedactor.cs
    ├── latihan-3/   # ErpPrometheusMetrics.cs
    └── latihan-4/   # SloErrorBudgetCheck.cs
```

Isi file [kode/src/Belajar.ObsApi/Belajar.ObsApi.csproj](kode/src/Belajar.ObsApi/Belajar.ObsApi.csproj) mem-pin tiga paket OpenTelemetry pada versi yang seragam (`1.22.0`) dengan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`:

```xml
<!-- File: src/Belajar.ObsApi/Belajar.ObsApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="OpenTelemetry.Extensions.Hosting" Version="1.22.0" />
    <PackageReference Include="OpenTelemetry.Instrumentation.AspNetCore" Version="1.22.0" />
    <PackageReference Include="OpenTelemetry.Exporter.InMemory" Version="1.22.0" />
  </ItemGroup>
</Project>
```

Peran masing-masing paket:

- `OpenTelemetry.Extensions.Hosting`: mengintegrasikan siklus hidup `TracerProvider` dan `MeterProvider` dengan `IHost` ASP.NET Core sehingga exporter dibersihkan dengan rapi saat [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown).
- `OpenTelemetry.Instrumentation.AspNetCore`: melakukan auto-instrumentation untuk semua request HTTP masuk dan mengekstrak header `traceparent` W3C secara otomatis.
- `OpenTelemetry.Exporter.InMemory`: pengganti offline untuk lab ini. Di proyek production atau Aspire, Anda menambahkan `OpenTelemetry.Exporter.OpenTelemetryProtocol` dan (bila memakai endpoint scraping Prometheus otomatis) exporter Prometheus yang sesuai.

### Langkah 2 · Registrasi `ActivitySource`, `Meter`, dan exporter in-memory

Di awal [kode/src/Belajar.ObsApi/Program.cs](kode/src/Belajar.ObsApi/Program.cs), kita mendaftarkan state simulasi, `ObsTelemetry`, serta dua list in-memory sebagai singleton ke container DI sebelum memanggil `builder.Services.AddOpenTelemetry()`:

```csharp
// File: src/Belajar.ObsApi/Program.cs
using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Text.RegularExpressions;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;

var builder = WebApplication.CreateBuilder(args);
var state = new ObsState();
var telemetry = new ObsTelemetry();
var exportedActivities = new List<Activity>();
var exportedMetrics = new List<OpenTelemetry.Metrics.Metric>();

builder.Services.AddSingleton(state);
builder.Services.AddSingleton(telemetry);
builder.Services.AddSingleton(exportedActivities);
builder.Services.AddSingleton(exportedMetrics);

// Exporter in-memory: lab offline tanpa OTLP Collector. Di production ganti dengan AddOtlpExporter().
builder.Services.AddOpenTelemetry()
    .WithTracing(t => t
        .AddSource(ObsTelemetry.SourceName)
        .AddAspNetCoreInstrumentation()
        .AddInMemoryExporter(exportedActivities))
    .WithMetrics(m => m
        .AddMeter(ObsTelemetry.SourceName)
        .AddInMemoryExporter(exportedMetrics));
```

Dua hal yang layak diperhatikan dari potongan di atas:

1. `exportedActivities` dan `exportedMetrics` didaftarkan ke DI agar integration test bisa mengambil snapshot telemetry yang benar-benar diproses oleh pipeline OpenTelemetry SDK (bukan sekadar memverifikasi payload HTTP JSON).
2. Di production, Anda mengganti `.AddInMemoryExporter(...)` dengan `.AddOtlpExporter()` dan menambahkan `.ConfigureResource(r => r.AddService("minierp-monolith"))` serta instrumentation tambahan seperti `.AddHttpClientInstrumentation()` dan `.AddEntityFrameworkCoreInstrumentation()`.

### Langkah 3 · Endpoint health check liveness, readiness, dan toggle DB

Bagian health check memisahkan pemeriksaan hidup proses dari pemeriksaan dependency eksternal:

```csharp
// File: src/Belajar.ObsApi/Program.cs
app.MapGet("/health/live", () => Results.Ok(new { status = "Healthy" }));

app.MapGet("/health/ready", (ObsState s) =>
    s.DbReachable
        ? Results.Ok(new { status = "Ready", database = "up" })
        : Results.Json(new { status = "Unhealthy", database = "unreachable" }, statusCode: StatusCodes.Status503ServiceUnavailable));

app.MapPost("/api/v1/obs/db/toggle", (bool reachable, ObsState s) =>
{
    s.DbReachable = reachable;
    return Results.Ok(new { s.DbReachable });
});
```

Endpoint `/api/v1/obs/db/toggle` hanya ada di lab simulasi ini untuk memodelkan kondisi SQL Server mendadak tidak terjangkau tanpa harus mematikan container SQL Server sungguhan. Saat `reachable=false`, `/health/live` tetap mengembalikan `200 OK` sementara `/health/ready` mengembalikan `503 Service Unavailable`. Di production, jangan pernah mengekspos endpoint toggle seperti ini; gunakan middleware resmi `app.MapHealthChecks(...)` dengan filter tag `live` dan `ready` serta pemeriksaan koneksi `DbContext` atau pool database yang memiliki batas timeout ketat (misalnya 2–3 detik).

### Langkah 4 · Endpoint trace konfirmasi SO, propagasi W3C, dan masking PII

Endpoint `/api/v1/obs/so/trace` menunjukkan bagaimana `traceparent` dari upstream diteruskan menjadi `Activity` (span) OpenTelemetry tanpa membocorkan nomor telepon PIC:

```csharp
// File: src/Belajar.ObsApi/Program.cs
app.MapPost("/api/v1/obs/so/trace", (SoTraceRequest req, HttpRequest http, ObsState s, ObsTelemetry tel) =>
{
    string traceparent = http.Headers["traceparent"].ToString();
    string maskedPic = MaskPhone(req.PicPhone);

    ActivityContext parentContext = default;
    if (!string.IsNullOrEmpty(traceparent))
    {
        ActivityContext.TryParse(traceparent, null, out parentContext);
    }

    using Activity? span = tel.ActivitySource.StartActivity("so.confirm", ActivityKind.Server, parentContext);
    // Hanya atribut non-PII: nomor telepon mentah TIDAK PERNAH masuk ke span.
    span?.SetTag("so.number", req.SoNumber);
    span?.SetTag("pic.phone.masked", maskedPic);

    Interlocked.Increment(ref s.ConfirmedCount);
    tel.ConfirmedOrders.Add(1);

    string traceId = span?.TraceId.ToString() ?? ExtractTraceId(traceparent);
    return Results.Ok(new
    {
        traceId,
        soNumber = req.SoNumber,
        maskedPic,
        spans = new[] { "yarp", "minierp-monolith", "inventory-service", "sql-db", "service-bus" }
    });
});
```

Mari telusuri detail penting pada blok ini:

- `MaskPhone(req.PicPhone)` mengubah nomor telepon mentah menjadi `"********7890"` **sebelum** menyentuh tag span maupun respons. Bila input berpanjang `<= 4` karakter, seluruhnya disensor menjadi `"****"`.
- `ActivityContext.TryParse(traceparent, null, out parentContext)` mengekstrak `TraceId`, `ParentSpanId`, dan flag sampling sesuai standar W3C. `StartActivity("so.confirm", ActivityKind.Server, parentContext)` kemudian membuat span anak yang mewarisi `TraceId` tersebut.
- Blok `using` memastikan `span.Dispose()` dipanggil di akhir scope sehingga durasi span terukur tepat dan `Activity` segera diserahkan ke processor/exporter.
- `Interlocked.Increment(ref s.ConfirmedCount)` menjaga thread-safety untuk counter teks `/metrics`, sementara `tel.ConfirmedOrders.Add(1)` menaikkan counter `System.Diagnostics.Metrics` yang terhubung ke pipeline OpenTelemetry.
- Perhatikan secara jujur array `spans` di respons JSON (`["yarp", "minierp-monolith", "inventory-service", "sql-db", "service-bus"]`): di lab satu proses ini, daftar tersebut adalah **representasi simulasi** hop arsitektur M44 capstone. Span OpenTelemetry sesungguhnya yang tercatat di `exportedActivities` adalah span auto-instrumentation ASP.NET Core dan span manual `so.confirm`. Di sistem multi-service sungguhan (M3–M4), setiap hop tersebut benar-benar dijalankan oleh proses terpisah yang mengirim span-nya masing-masing ke Collector.

Helper `ExtractTraceId` dan `MaskPhone` di bagian bawah `Program.cs` berbunyi:

```csharp
// File: src/Belajar.ObsApi/Program.cs
static string ExtractTraceId(string header)
{
    var parts = header.Split('-');
    if (parts.Length >= 2 && Regex.IsMatch(parts[1], "^[0-9a-fA-F]{32}$")) return parts[1];
    return Guid.NewGuid().ToString("N");
}

static string MaskPhone(string phone)
    => phone.Length <= 4 ? "****" : new string('*', phone.Length - 4) + phone[^4..];
```

`ExtractTraceId` bertindak sebagai jaring pengaman hanya apabila `span` bernilai `null` (misalnya ketika tidak ada listener yang di-subscribe ke `ActivitySource` atau trace tidak terpilih oleh sampler).

### Langkah 5 · Eksposisi metric Prometheus dan evaluasi SLO

Dua endpoint terakhir menunjukkan format eksposisi teks Prometheus dan evaluasi sederhana SLO:

```csharp
// File: src/Belajar.ObsApi/Program.cs
app.MapGet("/metrics", (ObsState s) =>
{
    string body = $"""
        # HELP minierp_sales_orders_confirmed_total Total SO terkonfirmasi
        # TYPE minierp_sales_orders_confirmed_total counter
        minierp_sales_orders_confirmed_total {s.ConfirmedCount}
        """;
    return Results.Text(body, "text/plain; version=0.0.4");
});

app.MapGet("/api/v1/obs/slo", (double? successRatePct, double? p95Ms) =>
{
    double sr = successRatePct ?? 99.8;
    double lat = p95Ms ?? 110.0;
    return Results.Ok(new { successRatePct = sr, p95Ms = lat, sloMet = sr >= 99.5 && lat <= 250.0 });
});
```

Content-Type `"text/plain; version=0.0.4"` sesuai spesifikasi format teks klasik Prometheus sehingga server Prometheus dapat langsung men-scrape endpoint `/metrics` tanpa adapter. Perhatikan pula bahwa di aplikasi production berskala besar, Anda tidak perlu merakit string `/metrics` manual seperti di lab ini — gunakan exporter OpenTelemetry Prometheus atau push metric via OTLP ke Prometheus/Collector agar metric histogram, unit, dan escape karakter label ditangani otomatis sesuai spesifikasi.

### Langkah 6 · Verifikasi end-to-end dengan `WebApplicationFactory`

Alih-alih hanya menguji fungsi helper terisolasi, [kode/tests/Belajar.ObsApi.Tests/ObsIntegrationTests.cs](kode/tests/Belajar.ObsApi.Tests/ObsIntegrationTests.cs) mengangkat seluruh pipeline ASP.NET Core dan OpenTelemetry melalui `WebApplicationFactory<Program>`:

```csharp
// File: tests/Belajar.ObsApi.Tests/ObsIntegrationTests.cs
    [Fact]
    public async Task ReadinessFailSaatDbDownTraceMaskingDanPrometheusBerjalan()
    {
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);

        await client.PostAsync("/api/v1/obs/db/toggle?reachable=false", null);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.GetAsync("/health/ready")).StatusCode);
        await client.PostAsync("/api/v1/obs/db/toggle?reachable=true", null);

        string traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/obs/so/trace");
        req.Headers.Add("traceparent", $"00-{traceId}-00f067aa0ba902b7-01");
        req.Content = JsonContent.Create(new { soNumber = "SO-M44-01", picPhone = "081234567890" });
        var traceRes = await client.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, traceRes.StatusCode);

        using var doc = JsonDocument.Parse(await traceRes.Content.ReadAsStringAsync());
        Assert.Equal(traceId, doc.RootElement.GetProperty("traceId").GetString());
        Assert.Equal("********7890", doc.RootElement.GetProperty("maskedPic").GetString());

        string metrics = await (await client.GetAsync("/metrics")).Content.ReadAsStringAsync();
        Assert.Contains("minierp_sales_orders_confirmed_total 1", metrics);

        var exported = factory.Services.GetRequiredService<List<Activity>>();
        Activity[] snapshot;
        lock (exported) { snapshot = exported.ToArray(); }
        Activity soSpan = Assert.Single(snapshot, a => a.OperationName == "so.confirm");
        Assert.Equal(traceId, soSpan.TraceId.ToString());
        Assert.Equal("********7890", soSpan.GetTagItem("pic.phone.masked")?.ToString());
        Assert.DoesNotContain(soSpan.TagObjects, t => (t.Value?.ToString() ?? "").Contains("081234567890"));
    }
```

Pola `lock (exported) { snapshot = exported.ToArray(); }` patut dicontoh setiap kali Anda menguji `InMemoryExporter`: `List<Activity>` di .NET bukan koleksi thread-safe, dan middleware ASP.NET Core mengeksekusi span pada thread background berbeda. Mengambil salinan array di dalam `lock` mencegah `InvalidOperationException: Collection was modified` saat test membaca hasil. Selain itu, assertion terakhir (`Assert.DoesNotContain`) secara aktif membuktikan jaminan privasi bahwa tidak ada satu pun tag span yang memuat nomor telepon mentah `"081234567890"`.

### Menjalankan dan menguji

Dari root repository pada PowerShell, jalankan skrip pengujian otomatis [kode/uji.ps1](kode/uji.ps1):

```powershell
pwsh -NoProfile -File .\01-aspnet-core\bagian-5-devops\44-observability\kode\uji.ps1
```

Atau jalankan `dotnet test` langsung dari dalam folder `kode/`:

```powershell
Push-Location .\01-aspnet-core\bagian-5-devops\44-observability\kode
dotnet test ErpObs.slnx -c Release
Pop-Location
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.ObsApi -> ...\kode\src\Belajar.ObsApi\bin\Release\net10.0\Belajar.ObsApi.dll
  Belajar.ObsApi.Tests -> ...\kode\tests\Belajar.ObsApi.Tests\bin\Release\net10.0\Belajar.ObsApi.Tests.dll
Test run for ...\kode\tests\Belajar.ObsApi.Tests\bin\Release\net10.0\Belajar.ObsApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 747 ms - Belajar.ObsApi.Tests.dll (net10.0)
LULUS ErpObs.slnx
```

Jika ingin mencoba endpoint secara interaktif, jalankan aplikasi dengan `dotnet run --project .\01-aspnet-core\bagian-5-devops\44-observability\kode\src\Belajar.ObsApi` lalu kirim request dari terminal PowerShell kedua (sesuaikan port dengan keluaran `Now listening on:`):

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/v1/obs/so/trace" `
  -Headers @{ traceparent = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" } `
  -ContentType "application/json" `
  -Body '{"soNumber":"SO-M44-01","picPhone":"081234567890"}'

Invoke-RestMethod -Uri "http://localhost:5000/metrics"
Invoke-RestMethod -Uri "http://localhost:5000/api/v1/obs/slo?successRatePct=99.2&p95Ms=180"
```

## Konvensi & best practice production

1. **Pasang resource attributes yang konsisten.** Selalu set `service.name`, `service.version`, dan `deployment.environment` lewat `.ConfigureResource(...)` atau environment variable `OTEL_RESOURCE_ATTRIBUTES` agar trace dari staging dan production tidak tercampur di satu grafik.
2. **Gunakan OpenTelemetry Collector sebagai gerbang telemetry.** Alih-alih mengarahkan setiap microservice langsung ke vendor backend, kirim semua signal lewat OTLP (`AddOtlpExporter()`) ke Collector. Collector memberi Anda buffering memori, retry eksponensial, redaction terpusat, dan kebebasan berpindah backend tanpa mengubah kode aplikasi.
3. **Terapkan sampling secara sadar.** Pada trafik tinggi, menyimpan 100% span sukses berbiaya mahal. Gunakan head-based sampling (mis. rasio 10% di `TracerProvider`) untuk awal cepat, atau tail-based sampling di Collector agar 100% trace yang mengalami error `5xx` atau latensi di atas ambang tetap tersimpan utuh.
4. **Pisahkan tag health check dan batasi timeout.** Daftarkan pemeriksaan ringan (proses) dengan tag `live`, dan pemeriksaan dependency kritis (SQL Server, RabbitMQ) dengan tag `ready` serta timeout pendek agar endpoint `/health/ready` sendiri tidak menggantung dan menyedot thread pool.
5. **Lindungi PII di dua lapis.** Pertama di kode aplikasi (allowlist tag span dan fungsi masking seperti `MaskPhone`), kedua di Collector (`attributes`/`redaction` processor) sebagai jaring pengaman apabila ada library pihak ketiga atau developer yang keliru mencatat header sensitif.
6. **Jaga cardinality label metric.** Jangan pernah memasukkan `soNumber`, `customerId`, `traceId`, atau path mentah ber-ID (`/api/so/12345`) sebagai label metric. Gunakan route template (`/api/so/{id}`) seperti yang dilakukan auto-instrumentation ASP.NET Core secara default.

> [!IMPORTANT]
> **Di production:** pisahkan tag `live` dan `ready` pada `app.MapHealthChecks(...)` sehingga gangguan sementara di SQL Server membuat Pod berstatus NotReady (dikeluarkan dari load balancer) tanpa memicu restart loop pada `livenessProbe`, dan ganti `AddInMemoryExporter()` dengan `AddOtlpExporter()` yang mengarah ke OpenTelemetry Collector atau Azure Monitor.

## Kesalahan umum (anti-pattern)

### 1. Menyambungkan `livenessProbe` ke pengecekan database eksternal

```csharp
// Contoh salah — bukan dari proyek kode/
app.MapGet("/health/live", async (ErpDbContext db, CancellationToken ct) =>
{
    bool ok = await db.Database.CanConnectAsync(ct);
    return ok ? Results.Ok() : Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
});
```

Akibatnya: ketika SQL Server mengalami restart singkat atau gangguan jaringan 10 detik, seluruh Pod aplikasi gagal `livenessProbe` secara serentak. Orchestrator membunuh dan me-restart semua container pada saat bersamaan, menambah beban koneksi saat database baru pulih (*thundering herd*), dan mengubah gangguan 10 detik menjadi outage beberapa menit.

```csharp
// File: src/Belajar.ObsApi/Program.cs
app.MapGet("/health/live", () => Results.Ok(new { status = "Healthy" }));

app.MapGet("/health/ready", (ObsState s) =>
    s.DbReachable
        ? Results.Ok(new { status = "Ready", database = "up" })
        : Results.Json(new { status = "Unhealthy", database = "unreachable" }, statusCode: StatusCodes.Status503ServiceUnavailable));
```

### 2. Menaruh data pribadi PIC mentah ke span tag atau log

```csharp
// Contoh salah — bukan dari proyek kode/
span?.SetTag("pic.phone", req.PicPhone);
logger.LogInformation("Konfirmasi SO {SoNumber} request: {@Request}", req.SoNumber, req);
```

Akibatnya: nomor telepon, email, atau data identitas pribadi tersimpan permanen di sistem tracing dan aggregator log yang biasanya diakses lebih banyak engineer dibanding database produksi, melanggar prinsip minimisasi data `NFR-09` dan UU PDP serta berisiko tinggi bila akses dashboard bocor.

```csharp
// File: src/Belajar.ObsApi/Program.cs
string maskedPic = MaskPhone(req.PicPhone);
// ...
using Activity? span = tel.ActivitySource.StartActivity("so.confirm", ActivityKind.Server, parentContext);
// Hanya atribut non-PII: nomor telepon mentah TIDAK PERNAH masuk ke span.
span?.SetTag("so.number", req.SoNumber);
span?.SetTag("pic.phone.masked", maskedPic);
```

### 3. Menggunakan label ber-cardinality tinggi pada metric Prometheus

```csharp
// Contoh salah — bukan dari proyek kode/
tel.ConfirmedOrders.Add(1,
    new KeyValuePair<string, object?>("so_number", req.SoNumber),
    new KeyValuePair<string, object?>("pic_phone", maskedPic));
```

Akibatnya: setiap SO baru menciptakan kombinasi label unik sehingga jumlah time series di memori Prometheus tumbuh tanpa batas seiring waktu transaksi. Scraping melambat, query Grafana timeout, dan server Prometheus berisiko mengalami OOMKilled tepat saat trafik sedang puncak.

Simpan SO number di span atau log, dan biarkan metric hanya memakai label terbatas atau tanpa label:

```csharp
// File: src/Belajar.ObsApi/Program.cs
span?.SetTag("so.number", req.SoNumber);
// ...
tel.ConfirmedOrders.Add(1);
```

### 4. Membuat instance `ActivitySource` atau `Meter` baru di setiap request

```csharp
// Contoh salah — bukan dari proyek kode/
app.MapPost("/api/v1/obs/so/trace", () =>
{
    using var source = new ActivitySource("MiniErp.ObsApi");
    using var activity = source.StartActivity("so.confirm");
    return Results.Ok();
});
```

Akibatnya: setiap request memicu alokasi objek dan pendaftaran/pencabutan listener global di runtime .NET, menyebabkan overhead CPU, tekanan Garbage Collector, serta potensi hilangnya span ketika listener belum sempat terpasang penuh sebelum `StartActivity` dipanggil. Selalu jadikan `ActivitySource` dan `Meter` sebagai field `static` atau singleton DI yang berumur sepanjang siklus hidup aplikasi seperti `ObsTelemetry` di `Program.cs`.

```csharp
// File: src/Belajar.ObsApi/Program.cs
public sealed class ObsTelemetry
{
    public const string SourceName = "MiniErp.ObsApi";

    public ActivitySource ActivitySource { get; } = new(SourceName, "1.0.0");
    public Meter Meter { get; }
    public Counter<long> ConfirmedOrders { get; }

    public ObsTelemetry()
    {
        Meter = new Meter(SourceName, "1.0.0");
        ConfirmedOrders = Meter.CreateCounter<long>("minierp_sales_orders_confirmed_total");
    }
}
```

> [!WARNING]
> **Jebakan:** menyambungkan `livenessProbe` ke pengecekan database eksternal adalah anti-pattern klasik: ketika database restart selama 10 detik, seluruh Pod aplikasi ikut di-kill dan di-restart bersamaan. Hindari juga membiarkan `AddInMemoryExporter()` aktif di konfigurasi production karena tidak ada pembersihan memori otomatis di proses web yang hidup berminggu-minggu.

## Di dunia nyata

Pada operasional **PT Jati Rekaan Furnitama**, sistem Mini ERP melayani alur produksi dan penjualan lintas dua lokasi: pabrik utama dan gudang bahan baku di Jepara serta gudang distribusi di Surabaya. Pola beban trafiknya tidak datar: jam kerja pagi hingga sore didominasi konfirmasi SO toko mebel dan proyek hotel, input Goods Receipt dan Delivery Order oleh gudang, sementara pukul 01.00 WIB berjalan batch MRP harian untuk 2.000 item dan BOM multi-level.

Di lingkungan nyata seperti ini, tim membedakan dengan tegas dua tahap verifikasi:

1. **Verifikasi lokal dan CI (lab offline seperti `./kode/`):** menggunakan `WebApplicationFactory`, exporter in-memory, dan simulator kegagalan database untuk menjamin tidak ada regresi pada propagasi `TraceId`, penyensoran data pribadi PIC, format metric, maupun status `503` pada readiness endpoint di setiap pull request (mengikuti alur pipeline M43).
2. **Infrastruktur production sesungguhnya:** build dan push image non-root dengan Docker Engine/BuildKit dan penandatanganan Cosign/SBOM di GitHub Actions OIDC (M43), orkestrasi di cluster Kubernetes (M45) atau Azure Container Apps (M46), pengiriman telemetry lewat OTLP ke OpenTelemetry Collector menuju Grafana LGTM (Prometheus/Mimir, Tempo, Loki) atau Azure Monitor, serta alert berbasis burn-rate untuk menjaga target `NFR-11` (SLO 99,5% bulanan) dan melengkapi runbook insiden (`database penuh`, `broker down`, `job MRP gagal`).

Pemisahan ini juga membantu tim menghitung biaya telemetry secara realistis. Pada jam batch MRP malam, volume span query SQL bisa melonjak tajam meski pengguna akhir sedang tidur; dengan sampling yang tepat dan filter di Collector, anggaran observabilitas tetap terkendali sementara insiden konfirmasi SO pada jam kerja tetap terekam 100%.

## Latihan

Kerjakan keempat latihan mandiri di bawah ini tanpa melihat folder `solusi/` terlebih dahulu. Setiap solusi dapat dijalankan langsung dengan file-based app .NET 10 (`dotnet run .\<NamaFile>.cs`):

1. **[Dasar]** `TraceparentExtractor` — Buat fungsi `ExtractTraceId(string header)` yang memvalidasi dan mengekstrak `TraceId` W3C (32 karakter heksadesimal) dari header `traceparent` serta melempar `ArgumentException` bila format tidak valid. Bandingkan hasil Anda dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\TraceparentExtractor.cs` mencetak `LULUS: TraceparentExtractor` dan mengembalikan `4bf92f3577b34da6a3ce929d0e0e4736` untuk input contoh W3C.
2. **[Dasar]** `PicContactLogRedactor` — Buat fungsi `MaskContact(string value)` yang menyensor nomor kontak PIC sehingga hanya empat karakter terakhir yang terlihat (`********7890`), atau mengembalikan `"****"` bila panjang string `<= 4`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\PicContactLogRedactor.cs` mencetak `LULUS: PicContactLogRedactor` dan hasil masking tidak lagi mengandung prefiks `08123456`.
3. **[Menengah]** `ErpPrometheusMetrics` — Buat fungsi `FormatMetric(string name, long value)` yang memformat nama counter bisnis Mini ERP (`minierp_sales_orders_confirmed_total`) dan nilainya sesuai baris sampel eksposisi teks Prometheus, lalu perluas sendiri untuk menyertakan baris `# HELP` dan `# TYPE`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\ErpPrometheusMetrics.cs` mencetak `LULUS: ErpPrometheusMetrics` dan keluaran cocok tepat `"minierp_sales_orders_confirmed_total 15"`.
4. **[Tantangan]** `SloErrorBudgetCheck` — Buat fungsi `IsSloMet(double successPct, double p95Ms)` yang memeriksa kepatuhan SLO (`success >= 99.5%` dan `p95 <= 250.0 ms`). Sebagai tantangan tambahan, tambahkan perhitungan sisa error budget bulanan dalam menit untuk SLO `99.5%` pada bulan 30 hari (43.200 menit) serta hitung burn rate bila error rate 1 jam terakhir sebesar `2.0%`. Bandingkan bagian dasarnya dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\SloErrorBudgetCheck.cs` mencetak `LULUS: SloErrorBudgetCheck` (lulus pada `(99.7, 120.0)` dan gagal pada `(99.1, 120.0)`).

## Ringkasan

- Tiga pilar observability — log, metric, dan trace — saling melengkapi: metric mendeteksi masalah murah dan cepat, trace menunjuk hop/span lambat lintas service, dan structured log memberi konteks error bisnis lewat korelasi `TraceId`.
- OpenTelemetry .NET menumpang API bawaan runtime (`ActivitySource`/`Activity`, `Meter`/`Counter`, `ILogger`) sehingga kode domain bebas vendor lock-in; nama `SourceName` wajib sama antara pembuat dan registrasi `.AddSource()`/`.AddMeter()`.
- Header W3C `traceparent` membawa `trace-id` 32 karakter heksadesimal; gunakan `ActivityContext.TryParse(...)` agar propagasi konteks dan sampling flag akurat.
- `AddInMemoryExporter()` di `./kode/` khusus untuk pengujian dan lab offline deterministik; di production wajib diganti dengan `AddOtlpExporter()` menuju OpenTelemetry Collector dan backend tahan lama (Grafana LGTM atau Azure Monitor).
- Log redaction wajib dilakukan sebelum data memasuki log maupun tag span agar PII (seperti nomor kontak PIC) tidak melanggar `NFR-09` dan prinsip UU PDP.
- Pisahkan `/health/live` (proses Kestrel saja) dari `/health/ready` (cek dependency database, kembalikan `503 Service Unavailable` saat DB down) untuk mencegah restart loop serentak.
- Ukur keandalan memakai SLI/SLO (`99.5%` bulanan, p95 latency) dan error budget; hindari alert fatigue dengan burn-rate alert dan jaga cardinality label metric Prometheus tetap rendah.

## Referensi resmi

- [.NET Observability with OpenTelemetry (Microsoft Learn)](https://learn.microsoft.com/dotnet/core/diagnostics/observability-with-otel)
- [OpenTelemetry .NET Documentation](https://opentelemetry.io/docs/languages/dotnet/)
- [OpenTelemetry .NET Getting Started & Exporters](https://opentelemetry.io/docs/languages/dotnet/getting-started/)
- [W3C Trace Context Specification](https://www.w3.org/TR/trace-context/)
- [Health checks in ASP.NET Core (Microsoft Learn)](https://learn.microsoft.com/aspnet/core/host-and-deploy/health-checks)
- [Configure Liveness, Readiness and Startup Probes (Kubernetes)](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)
- [Prometheus Exposition Formats](https://prometheus.io/docs/instrumenting/exposition_formats/)
- [Aspire Dashboard Overview](https://aspire.dev/dashboard/overview/)
- [Alerting on SLOs — The Site Reliability Workbook (Google SRE)](https://sre.google/workbook/alerting-on-slos/)

## Checkpoint capstone

Terapkan modul ini pada [Capstone Mini ERP Manufaktur — Milestone M4](../../capstone-erp-manufaktur/README.md) (`M4-F03`, `NFR-09`, `NFR-10`, `NFR-11`):

- [ ] `MiniErp.ServiceDefaults` mendaftarkan OpenTelemetry tracing, metrics, dan logging dengan exporter OTLP untuk Aspire lokal dan Azure Monitor/OTLP Collector di production.
- [ ] Satu permintaan "konfirmasi SO" tampil sebagai satu trace utuh dengan `TraceId` seragam dari YARP → `MiniErp.Host` → `MiniErp.Inventory.Service` (gRPC) → SQL Server → message broker (`NFR-10`).
- [ ] Data pribadi kontak PIC telah di-masking di structured log dan tidak ada nilai mentah yang masuk ke tag span (`NFR-09`).
- [ ] Metric RED dan metric bisnis (seperti `minierp_sales_orders_confirmed_total`) diekspos dengan cardinality label yang aman serta tampil di dashboard.
- [ ] Endpoint `/health/live` dan `/health/ready` terpisah tag-nya; readiness mengembalikan `503 Service Unavailable` bila SQL Server tidak terjangkau.
- [ ] Dashboard dan alert berbasis SLO (`99,5%` bulanan, error budget) terdokumentasi dan diuji pada lingkungan lab (`NFR-11`).

---

← [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [45 · Kubernetes](../45-kubernetes/README.md) →
