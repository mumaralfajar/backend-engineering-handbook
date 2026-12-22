# Modul 51 — Aspire Lanjutan & Cloud-Native .NET

> **Track:** ASP.NET Core (C#) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 50 · EF Core lanjutan](../50-ef-core-lanjutan/README.md), [Modul 44 · Observability](../../bagian-5-devops/44-observability/README.md), [Modul 45 · Kubernetes](../../bagian-5-devops/45-kubernetes/README.md), [Modul 46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md)

Di modul sebelumnya, Anda memperkuat lapisan data **PT Jati Rekaan Furnitama** lewat fitur lanjutan EF Core. Namun sistem ERP modern tidak berhenti pada satu API dan satu database. Begitu solusi mencakup `MiniErp.Host`, `MiniErp.Inventory.Service` (gRPC), YARP Gateway, SQL Server, Redis, RabbitMQ, simulator PJAP Coretax, adapter WCF gudang Surabaya, dan worker OCR Python, tantangannya berpindah ke orkestrasi: bagaimana seluruh komponen hidup dalam urutan benar, saling menemukan tanpa alamat hardcoded, mengirim telemetri terpusat, dan berpindah dari laptop ke cloud tanpa menulis ulang topologi.

Modul ini membahas [Aspire](../../../05-lampiran/glosarium.md#aspire) dari sisi production: grafik dependency AppHost dan `WaitFor(...)`, `ServiceDefaults` ([OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry), [resilience](../../../05-lampiran/glosarium.md#resilience), [service discovery](../../../05-lampiran/glosarium.md#service-discovery), [health check](../../../05-lampiran/glosarium.md#health-check)), target deployment Azure Container Apps (`azd`) vs [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes), serta orkestrasi polyglot. Proyek lokal `./kode/` adalah validator topologi offline (tanpa Docker atau cloud); di sepanjang materi kita membedakan kode yang benar-benar diuji lokal dari contoh konseptual AppHost production.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang grafik dependency AppHost berbasis `WithReference` dan `WaitFor` untuk mencegah startup race condition dan kegagalan `CrashLoopBackOff`, sekaligus memvalidasi kelengkapan dependency dari definisi topologi.
2. Menjelaskan komponen `AddServiceDefaults()` beserta urutan eksekusi pipeline `AddStandardResilienceHandler()` (total request timeout, retry, circuit breaker, dan attempt timeout) serta menyelaraskan batas waktunya terhadap timeout ingress/gateway.
3. Membedakan endpoint liveness (`/alive`) dan readiness (`/health`), termasuk konsekuensi operasional saat keduanya tertukar serta alasan keamanan di balik pembatasan eksposur default di luar environment `Development`.
4. Membandingkan target deployment dari satu model AppHost yang sama — `azd` ke Azure Container Apps versus manifest/Helm di Kubernetes — dari sisi pengelolaan secret, operasional cluster, autoscaling, dan profil tim.
5. Mengintegrasikan layanan non-.NET (simulator PJAP berbasis Node.js dan worker OCR berbasis Python) ke dalam topologi Aspire lengkap dengan kontrak health check dan pengiriman telemetri terpusat.
6. Menguji aturan validasi topologi Aspire dan kesiapan `ServiceDefaults` secara otomatis menggunakan `WebApplicationFactory<Program>` di `./kode/` serta menyelesaikan empat latihan terstruktur di `./solusi/`.

## Konsep

### Masalah yang diselesaikan

Saat engineer baru bergabung di tim backend **PT Jati Rekaan Furnitama**, menjalankan alur ERP lengkap (sales order Jepara, stok gudang Surabaya, faktur pajak Coretax simulasi) biasanya menuntut banyak langkah manual: menyalakan Docker Compose untuk SQL Server dan RabbitMQ, menjalankan script Node.js simulator PJAP, mengaktifkan virtual environment Python worker OCR, lalu menyalin enam connection string ke `appsettings.Development.json`.

Ketika seluruh layanan dinyalakan serentak, masalah kedua muncul: [container](../../../05-lampiran/glosarium.md#container) SQL Server butuh beberapa detik untuk siap menerima koneksi TDS, sementara .NET API boot kurang dari satu detik. Tanpa koordinasi kesiapan, API gagal konek saat startup atau berulang kali masuk `CrashLoopBackOff` di Kubernetes.

Masalah ketiga adalah ketidakkonsistenan konfigurasi lintas service: sebagian sudah mengirim [distributed tracing](../../../05-lampiran/glosarium.md#distributed-tracing) via OTLP, sebagian belum; satu `HttpClient` memakai [timeout](../../../05-lampiran/glosarium.md#timeout) pendek tanpa [retry](../../../05-lampiran/glosarium.md#retry), sementara yang lain memakai default 100 detik tanpa [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker).

Aspire menyatukan ketiganya dalam pendekatan kode-pertama: **AppHost** mendeskripsikan topologi dan urutan kesiapan sebagai grafik C#, **Service Defaults** memusatkan [observability](../../../05-lampiran/glosarium.md#observability), resilience, service discovery, dan health check, serta **Deployment Target** menerjemahkan grafik yang sama ke Azure Container Apps atau Kubernetes.

> [!NOTE]
> `./kode/` (`ErpAspire.slnx`) adalah **validator topologi offline** berbasis Minimal API — bukan AppHost live yang mem-boot container atau cloud resource (`NFR-14`). Contoh AppHost live diberi label `// Pseudo-code, tidak untuk dijalankan`.

### AppHost sebagai grafik dependency kode-pertama

Secara arsitektural, **AppHost** adalah project orchestrator yang hanya berperan saat development, pengujian integrasi terdistribusi, atau saat menghasilkan manifest deployment. AppHost **tidak** ikut berjalan sebagai proxy lalu lintas di production; perannya adalah membangun Directed Acyclic Graph (DAG) yang menyatakan resource apa saja yang ada, endpoint dan parameter koneksi apa yang diekspos, serta resource mana yang harus menunggu resource lain sebelum mulai berjalan.

Di dalam AppHost, ada dua metode yang sering dikira melakukan hal yang sama, padahal tanggung jawabnya berbeda tajam:

| Metode | Fungsi utama | Efek jika dilewatkan |
|---|---|---|
| `WithReference(target)` | Menyuntikkan metadata koneksi (connection string atau informasi service discovery) ke environment variable resource pemanggil. | Pemanggil tidak tahu alamat atau kredensial target kecuali di-hardcode secara manual. |
| `WaitFor(target)` | Menunda start resource pemanggil sampai target mencapai status sehat (`WaitType.WaitForHealthy`) atau `Running` bila tidak ada health check. | Pemanggil langsung boot lebih dulu dan gagal terhubung saat container target masih inisialisasi. |

Memasang `WithReference(sql)` saja hanya memberi tahu `MiniErp.Api` *di mana* SQL Server berada, bukan *kapan* SQL Server siap menerima query. Sebaliknya, memasang `WaitFor(sql)` tanpa `WithReference(sql)` membuat API menunggu dengan tertib tetapi tetap gagal karena tidak memiliki connection string. Di production maupun lokal, keduanya hampir selalu dipakai berpasangan.

Perilaku `WaitFor` memiliki tiga nuansa penting:

1. **Default `WaitType.WaitForHealthy`:** Bila target memiliki health check (bawaan integrasi resmi atau `.WithHttpHealthCheck("/health")`), pemanggil ditahan sampai statusnya `Healthy`.
2. **Fallback ke `Running`:** Tanpa health check, `WaitFor` hanya menunggu proses berstatus `Running`, yang pada database/broker belum menjamin port siap melayani koneksi.
3. **`WaitForCompletion`:** Dipakai untuk job migrasi satu kali agar API baru menyala setelah proses selesai dengan exit code `0`.

```mermaid
flowchart LR
    AH["Aspire AppHost (DAG)"]
    SQL["sqlserver (container)"]
    RDS["redis (container)"]
    RMQ["rabbitmq (message broker)"]
    PJAP["pjap-sim (node-simulator)"]
    OCR["ocr-worker (python-worker)"]
    WCF["wcf-sim (legacy SOAP)"]
    INV["minierp-inventory (gRPC)"]
    API["minierp-api (ServiceDefaults)"]
    GW["minierp-gateway (YARP)"]

    AH --> SQL
    AH --> RDS
    AH --> RMQ
    AH --> PJAP
    AH --> OCR
    AH --> WCF
    SQL -->|"WithReference + WaitFor"| INV
    SQL -->|"WithReference + WaitFor"| API
    RDS -->|"WithReference + WaitFor"| API
    RMQ -->|"WithReference + WaitFor"| API
    PJAP -->|"WaitFor"| API
    OCR -->|"WaitFor"| API
    WCF -->|"WaitFor"| INV
    INV -->|"WithReference + WaitFor"| API
    API -->|"WithReference + WaitFor"| GW
```

Selain urutan start, AppHost yang matang juga mengelola dua edge case klasik:

- **Siklus dependency (circular dependency):** Bila `service-a` menunggu `service-b` dan `service-b` menunggu `service-a`, DAG tidak lagi asiklik dan orchestrator mengalami deadlock saat start. Jika dua layanan benar-benar harus saling memanggil, putuskan ketergantungan startup-nya: biarkan keduanya start sejajar, lalu andalkan retry dan kesiapan runtime (`AddStandardResilienceHandler`) untuk komunikasi dua arah.
- **Persistent vs session lifetime:** Saat development harian, membangun ulang container SQL Server beserta seed 100.000 baris stok setiap kali menekan `F5` membuang waktu. Memberikan persistent lifetime dan volume data pada database lokal menjaga state tetap hidup antar-sesi, sedangkan untuk test otomatis di CI tetap gunakan instance bersih agar tidak terjadi polusi data antar-test.

### Service Defaults: OpenTelemetry, resilience, dan service discovery

Salah satu sumber technical debt terbesar pada arsitektur multi-service adalah *configuration drift*: setiap developer menyalin boilerplate logging, telemetry, dan `HttpClient` ke repository atau project baru, lalu enam bulan kemudian tidak ada dua service yang perilakunya identik. Aspire memotong masalah ini lewat satu project bersama — biasanya bernama `MiniErp.ServiceDefaults` — yang mengekspos dua extension method konvensional: `builder.AddServiceDefaults()` untuk registrasi DI dan `app.MapDefaultEndpoints()` untuk memetakan endpoint operasional.

Tiga pilar teknis yang diaktifkan `AddServiceDefaults()` saling terkait erat:

1. **[OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry) (OTel):** Mengonfigurasi [structured logging](../../../05-lampiran/glosarium.md#structured-logging), distributed tracing (ASP.NET Core, `HttpClient`, gRPC), dan metric runtime .NET secara vendor-neutral. Saat berjalan di lokal, exporter OTLP otomatis diarahkan ke Aspire Dashboard; di production, environment variable `OTEL_EXPORTER_OTLP_ENDPOINT` cukup diarahkan ke OpenTelemetry Collector, Azure Monitor, atau stack Grafana/Tempo/Prometheus/Loki tanpa mengubah satu baris kode aplikasi.
2. **Service discovery:** Mengizinkan `HttpClient` memanggil nama logis seperti `https+http://minierp-inventory` alih-alih `https://localhost:7142`. Saat development, AppHost menyuntikkan pemetaan service ke environment variable; di Kubernetes, DNS internal `Service` atau service mesh menyelesaikan alamatnya; di Azure Container Apps, resolusi internal environment ACA mengambil alih. Konsekuensinya, kode bisnis tetap sama di tiga lingkungan.
3. **Standard HTTP resilience (`AddStandardResilienceHandler()`):** Menggunakan Polly di bawah kap (`Microsoft.Extensions.Http.Resilience`) untuk membungkus setiap `HttpClient` dengan pipeline berlapis agar gangguan transient tidak menumpuk menjadi outage penuh.

Memahami **urutan lapisan dan angka default** `AddStandardResilienceHandler()` sangat krusial sebelum membawanya ke production:

| Strategi (luar ke dalam) | Default resmi .NET | Peran dalam pipeline |
|---|---|---|
| `TotalRequestTimeout` | 30 detik | Batas waktu total satu panggilan dari sudut pandang pemanggil, mencakup seluruh attempt dan jeda backoff retry. |
| `Retry` | Maksimal 3 kali retry (`MaxRetryAttempts = 3`) | Mengulang panggilan saat terjadi kegagalan sementara (total bisa 4 request: 1 awal + 3 retry) dengan exponential backoff dan jitter. |
| `CircuitBreaker` | `SamplingDuration` 30 detik | Memutus sementara panggilan ke dependency yang terus gagal agar kegagalan tidak merambat dan thread pool tidak habis. |
| `AttemptTimeout` | 10 detik | Batas waktu untuk **setiap** percobaan tunggal sebelum dianggap timeout dan diserahkan ke retry/circuit breaker. |

```mermaid
sequenceDiagram
    participant C as MiniErp.Api
    participant T as TotalRequestTimeout (30s)
    participant R as Retry (max 3)
    participant CB as CircuitBreaker (30s window)
    participant A as AttemptTimeout (10s)
    participant S as PJAP Simulator

    C->>T: Kirim HTTP request
    T->>R: Mulai budget waktu total
    R->>CB: Attempt 1
    CB->>A: Jika sirkuit Closed/Half-Open
    A->>S: POST /api/v1/tax-invoices
    S--xA: Timeout / HTTP 503
    A-->>CB: Catat kegagalan attempt
    CB-->>R: Boleh retry?
    R->>CB: Attempt 2 (setelah backoff + jitter)
    CB->>A: Kirim ulang
    A->>S: POST /api/v1/tax-invoices
    S-->>A: 202 Accepted
    A-->>C: Respons sukses
```

Dua aturan krusial sebelum menyetel pipeline ini:

- **Invarian durasi:** `TotalRequestTimeout >= AttemptTimeout`, dan `SamplingDuration` circuit breaker wajib minimal **dua kali** `AttemptTimeout` (default 30 detik aman untuk `AttemptTimeout` 10 detik). Pelanggaran langsung memicu exception validasi options saat startup.
- **Kesesuaian dengan [idempotency](../../../05-lampiran/glosarium.md#idempotency):** Retry otomatis hanya aman bagi operasi idempotent (`GET`, `PUT`, atau `POST` ber-header `Idempotency-Key` seperti pengiriman faktur PJAP). Untuk `POST` finansial tanpa idempotency key, matikan retry atau alihkan ke alur asynchronous berbasis outbox.

### Health check: membedakan liveness (`/alive`) dan readiness (`/health`)

Orchestrator modern seperti Kubernetes dan Azure Container Apps mengandalkan dua sinyal terpisah agar tidak salah mengambil keputusan saat terjadi gangguan dependency:

- **Liveness (`/alive`):** Menjawab pertanyaan *"Apakah proses ini masih hidup dan event loop/thread pool-nya tidak macet?"*. Dalam template `ServiceDefaults`, endpoint ini hanya menjalankan check yang bertag `"live"` — biasanya pemeriksaan ringan di dalam proses itu sendiri (`self`) tanpa menyentuh database, cache, atau broker. Jika `/alive` gagal berulang kali, orchestrator **me-restart** container.
- **Readiness (`/health`):** Menjawab pertanyaan *"Apakah instance ini siap menerima lalu lintas pengguna saat ini?"*. Endpoint ini menjalankan seluruh health check yang terdaftar, termasuk koneksi ke SQL Server, Redis, dan RabbitMQ. Jika `/health` gagal, orchestrator **tidak** me-restart container; ia cukup mencabut pod/revisi itu dari rotasi load balancer sementara waktu sampai dependency pulih.

Trade-off desain paling tajam terletak pada dependency **opsional** versus **kritikal**. Bila Anda memasukkan Redis (dipakai hanya untuk cache non-kritikal) atau API eksternal pihak ketiga seperti PJAP ke dalam check `/health`, satu gangguan pada PJAP akan membuat seluruh pod `MiniErp.Api` dicabut dari load balancer — artinya seluruh fitur ERP (pembelian, stok, penjualan, produksi) ikut lumpuh padahal hanya pengiriman faktur pajak yang sedang tertunda. Aturan praktisnya: masukkan hanya dependency yang *tanpa keberadaannya service tidak dapat melayani request inti*, dan pantau dependency sekunder melalui metric/alerting atau health check ber-tag terpisah untuk diagnostik operator.

Sisi keamanan juga tidak boleh diabaikan. Secara default, `MapDefaultEndpoints()` dalam template `ServiceDefaults` hanya memetakan `/health` dan `/alive` ketika `app.Environment.IsDevelopment()` bernilai `true`. Tujuannya adalah mencegah penyerang memetakan topologi internal, nama database, atau pesan error koneksi dari endpoint publik. Di production, bila platform orchestrator memerlukan endpoint probe HTTP, letakkan probe pada port internal terpisah (management port) yang tidak di-expose oleh ingress publik, batasi detail responsnya menjadi sekadar `Healthy`/`Unhealthy` (tanpa stack trace atau versi server), dan terapkan pembatasan jaringan atau autentikasi untuk endpoint diagnostik rinci.

### Model deployment: `azd` (Azure Container Apps) vs Kubernetes

Nilai jual utama Aspire di tahap deployment adalah Anda tidak perlu menulis ulang daftar service, variabel lingkungan, dan relasi port setiap kali berpindah target. Dari model AppHost yang sama, ekosistem Aspire mendukung dua jalur utama yang relevan untuk **PT Jati Rekaan Furnitama**:

1. **Azure Developer CLI (`azd`) ke Azure Container Apps (ACA):** Perintah `azd init` membaca struktur AppHost dan `azd up` mem-build image, mendorongnya ke container registry, menghasilkan infrastruktur deklaratif (Bicep), serta mem-deploy container ke ACA lengkap dengan ingress, revisi, dan integrasi Managed Identity ke Azure Key Vault.
2. **Manifest / Helm untuk Kubernetes:** Menggunakan integrasi hosting Kubernetes (`Aspire.Hosting.Azure.Kubernetes` atau perintah publish manifest/Helm), topologi AppHost diterjemahkan menjadi `Deployment`, `Service`, `ConfigMap`, `Ingress`, dan konfigurasi probe untuk dijalankan di AKS maupun cluster Kubernetes lokal/on-premise (misalnya untuk menghubungkan langsung ke jaringan pabrik Jepara atau server gudang Surabaya).

| Aspek evaluasi | `azd` + Azure Container Apps | Kubernetes (manifest / Helm + Argo CD) |
|---|---|---|
| Beban operasional tim | Rendah; control plane, TLS ingress, dan scale-to-zero dikelola penuh oleh cloud provider. | Tinggi; tim harus mengelola upgrade cluster, RBAC, NetworkPolicy, Helm chart, dan observability agent. |
| Portabilitas & on-premise | Terikat ke ekosistem Azure (Bicep, ACA environment, Azure Monitor). | Sangat tinggi; berjalan di AKS, EKS, GKE, maupun cluster on-premise pabrik. |
| Manajemen secret | Alami lewat Managed Identity + Azure Key Vault (tanpa menyimpan secret di cluster). | Memakai Kubernetes Secret (base64, bukan enkripsi) ditambah External Secrets Operator / Vault / CSI driver. |
| Kontrol jaringan & legacy | Membutuhkan integrasi VNet/VPN untuk menjangkau sistem WCF di jaringan lokal pabrik. | Lebih fleksibel untuk hybrid cluster, sidecar khusus, atau aturan traffic routing granular. |
| Cocok untuk siapa | Tim backend kecil–menengah yang ingin fokus ke fitur bisnis ERP (jalur M4 capstone). | Organisasi dengan tim platform khusus, kebutuhan kepatuhan lokasi data ketat, atau multi-cloud. |

Satu detail konseptual penting: **AppHost tidak berjalan di production**. Saat Anda menjalankan `azd up` atau `aspire publish` / `aspire deploy`, AppHost hanya dievaluasi pada saat build/CI untuk merender artefak deployment (Bicep, Helm chart, atau manifest YAML). Di server production, hanya container aplikasi (`MiniErp.Api`, `MiniErp.Inventory.Service`, dll.) beserta dependency cloud/cluster-nya yang aktif. Karena itu, jangan pernah meletakkan logika bisnis runtime, migration runner tak terkontrol, atau secret production hardcoded di `Program.cs` milik AppHost.

### Orkestrasi polyglot: simulator Node.js dan worker Python

Ekosistem ERP korporasi dan SaaS di Indonesia hampir tidak pernah 100% satu bahasa. Pada **PT Jati Rekaan Furnitama**:

- Layanan inti (`MiniErp.Host`, `MiniErp.Inventory.Service`, `MiniErp.Gateway`) berjalan di **.NET 10**.
- Simulator PJAP Coretax (`pjap-sim`) sering ditulis ringan dengan **Node.js** agar mudah meniru webhook asynchronous dan menyuntikkan skenario gagal (`/_sim/scenario`).
- Layanan ekstraksi dokumen / OCR invoice supplier (`ocr-worker`) lazimnya memanfaatkan ekosistem **Python** (misalnya library dokumen atau inference lokal).
- Sistem gudang lama Surabaya (`wcf-sim`) menggunakan **WCF / CoreWCF** berbasis SOAP.

Tanpa dukungan polyglot, setiap kali developer ingin menguji integrasi lintas bahasa, ia harus keluar dari debugger Visual Studio / Rider dan membuka terminal tambahan secara manual. Melalui paket hosting Aspire (`Aspire.Hosting.JavaScript` dan `Aspire.Hosting.Python`), AppHost mendaftarkan runtime non-.NET sebagai node kelas satu di dalam DAG yang sama:

- `AddNodeApp(...)` mengelola path script, paket npm, port dinamis, serta environment variable yang disuntikkan via `WithReference`.
- `AddPythonApp(...)` (atau varian server ASGI seperti `AddUvicornApp`) mengelola virtual environment (`venv`/`uv`) dan siklus hidup proses Python.
- Keduanya dapat diberi `.WithHttpHealthCheck("/health")` atau `"/healthz"` agar layanan .NET bisa memanggil `.WaitFor(pjapSim)` sebelum mengirim request.
- Aspire secara otomatis menyuntikkan variabel lingkungan standar OpenTelemetry (`OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SERVICE_NAME`) ke proses Node.js maupun Python. Selama aplikasi non-.NET tersebut memasang SDK OpenTelemetry bahasanya masing-masing, seluruh trace dari `MiniErp.Api` ke `pjap-sim` atau `ocr-worker` terhubung dalam **satu waterfall trace** di Aspire Dashboard.

Batas tanggung jawab tetap perlu jelas: layanan non-.NET **tidak** mendapatkan keajaiban `AddServiceDefaults()` secara otomatis karena `ServiceDefaults` adalah library .NET. Artinya, tim yang memelihara `pjap-sim` (Node.js) dan `ocr-worker` (Python) wajib mengimplementasikan sendiri endpoint health check (`/health` atau `/healthz`), graceful shutdown (`SIGTERM`), timeout/retry pada klien HTTP mereka, serta konfigurasi OpenTelemetry SDK masing-masing.

## Praktik

Pada bagian praktik ini, kita membedah proyek nyata di `./kode/ErpAspire.slnx`. Sekali lagi, seluruh kode yang berjalan di folder `./kode/` adalah **simulasi dan validator topologi offline** — tidak membutuhkan Docker Desktop, SQL Server, Redis, RabbitMQ, Node.js, Python, atau akun Azure untuk lulus pengujian.

### Langkah 1 · Memeriksa struktur solusi `ErpAspire.slnx`

Solusi modul ini memakai format `.slnx` modern .NET 10 dengan dua project: satu Web API minimal dan satu project test xUnit.

```text
kode/
├── ErpAspire.slnx
├── uji.ps1
├── src/
│   └── Belajar.AspireApi/
│       ├── Belajar.AspireApi.csproj
│       └── Program.cs
└── tests/
    └── Belajar.AspireApi.Tests/
        ├── Belajar.AspireApi.Tests.csproj
        └── AspireIntegrationTests.cs
```

Kedua project mengaktifkan pengaturan kualitas yang seragam dengan standar capstone (`Nullable` aktif dan `TreatWarningsAsErrors` aktif) agar potensi null dereference dan warning terdeteksi sejak compile time:

```xml
<!-- File: src/Belajar.AspireApi/Belajar.AspireApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Perhatikan bahwa project ini sengaja tidak menarik paket `Aspire.Hosting.*` ke dalam API validator supaya proses restore dan test tetap ringan dan bebas dependency container runtime.

### Langkah 2 · Membedah `AspireManifestService` dan batasannya

Seluruh logika API validator ada di `src/Belajar.AspireApi/Program.cs`:

```csharp
// File: src/Belajar.AspireApi/Program.cs
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<AspireManifestService>();

var app = builder.Build();

app.MapPost("/api/aspire/validate", (AspireTopologyRequest req, AspireManifestService svc) =>
    Results.Ok(svc.ValidateTopology(req)));

app.MapGet("/api/aspire/defaults-check", (bool otel, bool resilience, bool health, AspireManifestService svc) =>
    Results.Ok(svc.ValidateServiceDefaults(otel, resilience, health)));

app.Run();

public partial class Program;

public sealed record AspireResourceDef(string Name, string Kind, List<string> WaitFor);

public sealed record AspireTopologyRequest(List<AspireResourceDef> Resources);

public sealed class AspireManifestService
{
    public object ValidateTopology(AspireTopologyRequest req)
    {
        var names = req.Resources.Select(r => r.Name).ToHashSet();
        var missingDeps = new List<string>();
        foreach (var r in req.Resources)
        {
            foreach (var dep in r.WaitFor)
            {
                if (!names.Contains(dep))
                {
                    missingDeps.Add($"{r.Name}->{dep}");
                }
            }
        }
        var hasSimulators = req.Resources.Any(r => r.Kind is "node-simulator" or "python-worker");
        return new
        {
            valid = missingDeps.Count == 0,
            missingDeps,
            polyglotEnabled = hasSimulators,
        };
    }

    public object ValidateServiceDefaults(bool otel, bool resilience, bool health) =>
        new { productionReady = otel && resilience && health };
}
```

Mari kita tinjau baris demi baris dari sudut pandang senior engineer:

1. **Kontrak input berbasis record:** `AspireResourceDef` memodelkan setiap node dalam grafik AppHost dengan tiga atribut inti: `Name`, `Kind` (seperti `"container"`, `"project"`, `"node-simulator"`, `"python-worker"`), dan daftar `WaitFor`.
2. **Registrasi `Singleton`:** `AspireManifestService` bersifat stateless (tidak menyimpan state mutable per request), sehingga aman didaftarkan sebagai singleton tanpa risiko race condition.
3. **Pengecekan integritas `WaitFor`:** `ValidateTopology` membangun `HashSet<string>` berisi seluruh nama resource yang terdaftar agar pencarian `names.Contains(dep)` berjalan dalam kompleksitas `O(1)`. Bila ada resource yang menunggu target tak terdaftar, format `"source->target"` dikumpulkan ke `missingDeps` dan `valid` bernilai `false`.
4. **Deteksi polyglot:** `hasSimulators` bernilai `true` apabila terdapat minimal satu resource dengan `Kind` berupa `"node-simulator"` atau `"python-worker"`.
5. **Validasi `ServiceDefaults`:** `ValidateServiceDefaults` mensyaratkan ketiga flag (`otel`, `resilience`, `health`) aktif secara bersamaan agar `productionReady` bernilai `true`.

Yang sama pentingnya untuk disadari adalah **empat batasan validator sederhana ini** dibandingkan orchestrator production:

- **Belum mendeteksi siklus dependency:** Bila `api` menunggu `worker` dan `worker` menunggu `api`, kedua nama ada di `HashSet` sehingga `missingDeps` kosong dan `valid` tetap `true` — padahal sistem sungguhan akan deadlock saat start. Untuk mendeteksinya diperlukan DFS tiga warna (unvisited/visiting/visited) atau topological sort (Kahn's algorithm).
- **Nama duplikat tertutup diam-diam:** Memanggil `.ToHashSet()` tanpa memeriksa keunikan lebih dulu membuat dua resource bernama `"sqlserver"` terlihat sah, padahal di AppHost asli nama resource duplikat langsung melempar exception.
- **Tidak memvalidasi allowlist `Kind` maupun self-dependency:** Sebuah resource bisa menulis `waitFor: ["dirinya-sendiri"]` atau `kind: "tidak-dikenal"` dan tetap lolos.
- **Cek `ServiceDefaults` bersifat deklaratif:** Endpoint `GET /api/aspire/defaults-check` hanya memeriksa tiga parameter query boolean. Ia tidak membuktikan bahwa OTLP endpoint dapat dijangkau, tidak menguji nilai `SamplingDuration >= 2 × AttemptTimeout`, dan tidak memverifikasi bahwa `/health` dan `/alive` terpasang dengan tag berbeda.

Catatan kejujuran seperti ini penting: validator ringan cocok untuk *preflight check* cepat di unit test/CI atau modul belajar, tetapi verifikasi runtime sesungguhnya tetap membutuhkan smoke test dan integration test di environment menyerupai production.

### Langkah 3 · Memverifikasi dengan `WebApplicationFactory` integration test

Project test menggunakan versi dependency yang di-pin secara eksplisit (`Microsoft.AspNetCore.Mvc.Testing` `10.0.15`, `Microsoft.NET.Test.Sdk` `18.12.1`, `xunit` `2.9.3`, `xunit.runner.visualstudio` `3.1.5`) untuk menjalankan HTTP pipeline penuh di memori tanpa membuka port TCP eksternal:

```csharp
// File: tests/Belajar.AspireApi.Tests/AspireIntegrationTests.cs
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.AspireApi.Tests;

public sealed class AspireIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public AspireIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task AspireTopologyValidatesWaitForPolyglotAndServiceDefaults()
    {
        var res = await _client.PostAsJsonAsync("/api/aspire/validate", new
        {
            resources = new[]
            {
                new { name = "sqlserver", kind = "container", waitFor = Array.Empty<string>() },
                new { name = "pjap-sim", kind = "node-simulator", waitFor = Array.Empty<string>() },
                new { name = "minierp-api", kind = "project", waitFor = new[] { "sqlserver", "pjap-sim" } },
            },
        });
        var json = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(json.GetProperty("valid").GetBoolean());
        Assert.True(json.GetProperty("polyglotEnabled").GetBoolean());

        var def = await _client.GetFromJsonAsync<JsonElement>("/api/aspire/defaults-check?otel=true&resilience=true&health=true");
        Assert.True(def.GetProperty("productionReady").GetBoolean());
    }
}
```

Perhatikan deklarasi `public partial class Program;` di baris 14 `Program.cs`. Tanpa baris itu, Minimal API dengan top-level statements membuat class `Program` bersifat `internal` sehingga `WebApplicationFactory<Program>` dari project test tidak bisa mengaksesnya.

### Langkah 4 · Menjembatani validator ke AppHost Aspire sesungguhnya

Untuk melihat bagaimana struktur `AspireResourceDef` di `./kode/` diterjemahkan menjadi AppHost nyata pada capstone M5, berikut contoh konseptual C# (bukan file yang dieksekusi di `./kode/`):

```csharp
// Pseudo-code, tidak untuk dijalankan
var builder = DistributedApplication.CreateBuilder(args);

var sqlPassword = builder.AddParameter("sql-password", secret: true);
var sql = builder.AddSqlServer("sqlserver", password: sqlPassword)
    .WithDataVolume()
    .AddDatabase("minierp-db");

var redis = builder.AddRedis("redis");
var rabbitmq = builder.AddRabbitMQ("rabbitmq");

var pjapSim = builder.AddNodeApp("pjap-sim", "../tools/simulators/pjap/server.js")
    .WithHttpEndpoint(env: "PORT")
    .WithHttpHealthCheck("/health");

var ocrWorker = builder.AddPythonApp("ocr-worker", "../tools/simulators/ocr", "app.py")
    .WithHttpEndpoint(env: "PORT")
    .WithHttpHealthCheck("/healthz");

builder.AddProject<Projects.MiniErp_Api>("minierp-api")
    .WithReference(sql)
    .WaitFor(sql)
    .WithReference(redis)
    .WaitFor(redis)
    .WithReference(rabbitmq)
    .WaitFor(rabbitmq)
    .WithReference(pjapSim)
    .WaitFor(pjapSim)
    .WithReference(ocrWorker)
    .WaitFor(ocrWorker)
    .WithHttpHealthCheck("/health");

builder.Build().Run();
```

Lihat bagaimana setiap node pada test JSON di Langkah 3 berkorespondensi langsung satu-banding-satu dengan builder API Aspire:

- `AddParameter(..., secret: true)` menjaga agar password database tidak pernah ditulis literal di kode; saat lokal dibaca dari User Secrets atau input dashboard, saat `azd up` dipetakan ke parameter aman/Key Vault.
- `WithReference` dan `WaitFor` selalu berpasangan sehingga `minierp-api` tidak hanya tahu alamat resource, tetapi juga menunggu health check masing-masing resource selesai.
- `pjapSim` dan `ocrWorker` memperlihatkan kontrak polyglot yang sama persis dengan latihan 4 (`/health` untuk Node.js, `/healthz` untuk Python).

### Menjalankan dan menguji

Dari root modul `51-aspire-lanjutan-dan-cloud-native-dotnet`, jalankan script pengujian bawaan melalui PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Script tersebut menjalankan `dotnet test ErpAspire.slnx -c Release` di folder `./kode/`. Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.AspireApi -> ...\kode\src\Belajar.AspireApi\bin\Release\net10.0\Belajar.AspireApi.dll
  Belajar.AspireApi.Tests -> ...\kode\tests\Belajar.AspireApi.Tests\bin\Release\net10.0\Belajar.AspireApi.Tests.dll
Test run for ...\Belajar.AspireApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 838 ms - Belajar.AspireApi.Tests.dll (net10.0)
LULUS ErpAspire.slnx
```

(Angka durasi di mesin Anda akan sedikit bervariasi.)

## Konvensi & best practice production

1. **Selaraskan timeout resilience dengan ingress/gateway.** Jika gateway memotong request pada 25 detik, jangan biarkan `TotalRequestTimeout` di default 30 detik. Sisakan margin: misalnya gateway 30 detik, `TotalRequestTimeout` 20 detik, `AttemptTimeout` 5 detik, `SamplingDuration` minimal 10 detik.
2. **Pin versi package dan image container.** Gunakan `Directory.Packages.props` tanpa wildcard dan pin tag image eksplisit (atau digest SHA-256). Hindari `:latest` karena perubahan diam-diam dari registry dapat merusak rilis tanpa perubahan commit.
3. **Pisahkan konfigurasi dari secret.** Gunakan [secret management](../../../05-lampiran/glosarium.md#secret-management) berbasis `AddParameter(..., secret: true)`, User Secrets saat development, Azure Key Vault + Managed Identity di ACA, dan External Secrets Operator / CSI driver di Kubernetes.
4. **Batasi detail endpoint health.** `/alive` hanya mengecek liveness proses, `/health` hanya dependency kritikal. Jangan mengekspos nama host, versi server, atau exception internal ke internet publik.
5. **Terapkan scrubbing PII dan sampling di OpenTelemetry.** Pastikan header `Authorization`, NIK, dan NPWP tidak masuk ke span attribute atau structured log (kepatuhan UU PDP / `NFR-09`), dan gunakan sampling agar biaya ingestion terkendali.
6. **Jaga `ServiceDefaults` tetap ramping.** Batasi isinya pada telemetry, health, resilience, dan service discovery; jangan menaruh DTO domain atau EF Core di dalamnya.

> [!IMPORTANT]
> **Di production:** Simpan parameter koneksi dan secret AppHost di Azure Key Vault atau Kubernetes Secret saat melakukan `azd up`, jangan pernah menanam password production di `appsettings.json` AppHost. Perlakukan AppHost semata sebagai alat orkestrasi dan generator manifest pada waktu build/deploy — bukan tempat menyimpan kredensial atau logika bisnis runtime.

> [!CAUTION]
> **Keamanan:** Jangan memanggil `app.MapHealthChecks("/health")` secara terbuka ke publik dengan response writer verbose yang membeberkan nama host SQL Server, alamat RabbitMQ, atau exception autentikasi. Di production, ikat endpoint diagnostik ke port manajemen internal atau batasi aksesnya melalui aturan ingress/network policy.

## Kesalahan umum (anti-pattern)

### 1. Melupakan `.WaitFor(...)` pada service API di AppHost

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
var sql = builder.AddSqlServer("sqlserver").AddDatabase("minierp-db");

builder.AddProject<Projects.MiniErp_Api>("minierp-api")
    .WithReference(sql);
```

Akibatnya: `minierp-api` langsung menyala bersamaan dengan container SQL Server. Karena database masih menjalankan skrip inisialisasi selama beberapa detik pertama, migrasi awal atau request pertama gagal dengan `SqlException`. Di Kubernetes atau orchestrator container, pola ini membuat pod berulang kali mati dan masuk siklus `CrashLoopBackOff`.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
var sql = builder.AddSqlServer("sqlserver").AddDatabase("minierp-db");

builder.AddProject<Projects.MiniErp_Api>("minierp-api")
    .WithReference(sql)
    .WaitFor(sql)
    .WithHttpHealthCheck("/health");
```

> [!WARNING]
> **Jebakan:** Lupa menambahkan `.WaitFor(db)` pada service API di AppHost membuat container API langsung crash berkali-kali (`CrashLoopBackOff`) saat pertama kali dijalankan sebelum SQL Server siap menerima koneksi. Ingat juga bahwa `WaitFor` hanya menunggu *saat startup*; bila SQL Server mengalami restart di tengah operasional, aplikasi tetap membutuhkan resilience dan retry koneksi di runtime.

### 2. Menyamakan liveness probe (`/alive`) dengan readiness probe (`/health`)

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapHealthChecks("/alive"); // tanpa filter tag "live", ikut mengecek SQL Server & Redis
app.MapHealthChecks("/health");
```

Akibatnya: Ketika SQL Server mengalami lonjakan beban atau failover selama 20 detik, seluruh pod `MiniErp.Api` melaporkan `/alive` gagal. Kubernetes langsung me-restart semua pod secara serentak (cascading restart storm). Saat SQL Server akhirnya pulih, puluhan pod yang sedang cold-start serentak membombardir database dengan koneksi baru dan menjatuhkannya lagi.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
// Di AddServiceDefaults(): check "self" diberi tag "live"
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), ["live"]);

// Pemetaan terpisah: liveness hanya tag "live", readiness mengecek semua dependency kritikal
app.MapHealthChecks("/health");
app.MapHealthChecks("/alive", new HealthCheckOptions
{
    Predicate = r => r.Tags.Contains("live"),
});
```

### 3. Memakai retry default pada operasi non-idempotent atau melewati timeout gateway

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
builder.Services.AddHttpClient("PjapLegacyClient")
    .AddStandardResilienceHandler(); // default: 3 retry, 30s total, 10s attempt
// Sementara gateway/ingress punya timeout 15 detik dan endpoint POST tidak memakai Idempotency-Key
```

Akibatnya: Ketika simulator PJAP melambat menjadi 12 detik, gateway sudah memutus koneksi client pada detik ke-15 dengan `504 Gateway Timeout`, sedangkan `HttpClient` di backend terus melakukan retry hingga detik ke-30. Jika server tujuan sebenarnya sudah menerima request pertama sebelum timeout jaringan, retry mengirim faktur pajak atau mutasi stok kedua kali tanpa perlindungan duplikasi.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
builder.Services.AddHttpClient("PjapClient", client =>
    {
        client.BaseAddress = new Uri("https+http://pjap-sim");
    })
    .AddStandardResilienceHandler(options =>
    {
        // Diselaraskan di bawah batas timeout ingress 25 detik
        options.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(20);
        options.AttemptTimeout.Timeout = TimeSpan.FromSeconds(5);
        options.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(15); // >= 2 x AttemptTimeout
        // Pastikan setiap POST selalu menyertakan Idempotency-Key di handler/client
        options.Retry.MaxRetryAttempts = 2;
    });
```

### 4. Silent fallback ke target lokal saat deployment target tidak dikenal

Lihat perbandingan sederhana dengan kasus pada pemetaan target deploy (Latihan 3). Pola berikut berbahaya jika dipakai di pipeline CI/CD production:

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
static string ResolveDeployTarget(string mode) => mode switch
{
    "azd" => "azure-container-apps",
    "k8s" => "kubernetes-manifest",
    _ => "local-apphost", // salah ketik "aks" atau "prod-k8s" diam-diam dianggap lokal!
};
```

Akibatnya: Salah ketik satu huruf di variabel environment pipeline CI (misalnya `DEPLOY_TARGET=k8`) tidak menggagalkan build, melainkan diam-diam memakai konfigurasi lokal — berisiko melewati validasi TLS, Key Vault, dan resource limit production.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
static string ResolveDeployTarget(string mode) => mode switch
{
    "azd" => "azure-container-apps",
    "k8s" => "kubernetes-manifest",
    "local" => "local-apphost",
    _ => throw new ArgumentException($"Target deploy tidak dikenal: '{mode}'", nameof(mode)),
};
```

Catatan penting: di `./solusi/latihan-3/AspireDeployTargetMapper.cs`, fungsi `MapTarget` tetap memakai fallback `_ => "local-apphost"` agar sesuai dengan ruang lingkup latihan dasar; di kode pipeline production, selalu gunakan *fail-fast* dengan exception eksplisit.

## Di dunia nyata

Di pabrik furnitur menengah seperti **PT Jati Rekaan Furnitama** (pabrik dan gudang bahan baku di Jepara, gudang distribusi di Surabaya), tantangan cloud-native paling nyata biasanya bukan soal menangani jutaan request per detik seperti marketplace raksasa, melainkan **mengelola kompleksitas integrasi dengan tim engineering yang ramping**.

Skenario harian yang langsung terbantu oleh pola modul ini antara lain:

- **Onboarding dan pengujian regresi lokal yang konsisten:** Sebelum rilis modul penjualan dan pajak baru, tim QA dan developer perlu memverifikasi alur end-to-end: penerbitan invoice, pemotongan stok gudang Surabaya lewat adaptor WCF/CoreWCF, pengiriman faktur pajak ke simulator PJAP Coretax, dan ekstraksi PDF tagihan supplier lewat worker OCR Python. Dengan AppHost yang lengkap (`M5-F08`), satu perintah menghidupkan seluruh topologi lokal beserta dashboard OpenTelemetry untuk menelusuri trace lintas .NET, Node.js, dan Python dalam satu tampilan.
- **Menjaga isolasi saat simulator gagal:** Selama pengujian resilience, tim mengaktifkan skenario timeout atau error `500` pada endpoint `/_sim/scenario` milik simulator PJAP. Berkat `ServiceDefaults` dan pemisahan `/alive` dari `/health`, `MiniErp.Api` tetap melayani pembuatan PO dan pengecekan stok bahan baku kayu jati sementara permintaan pengiriman faktur pajak ditahan oleh circuit breaker dan diproses ulang lewat mekanisme asynchronous.
- **Keputusan realistis antara `azd` dan Kubernetes:** Jika tim infrastruktur internal hanya terdiri dari satu atau dua orang engineer, menjalankan Azure Container Apps melalui `azd up` (topologi M4) memangkas beban patching cluster dan manajemen ingress secara drastis. Sebaliknya, ketika manajemen mewajibkan sebagian beban kerja berjalan dekat jaringan pabrik Jepara atau terhubung langsung ke server SQL lokal gudang Surabaya dengan kontrol jaringan ketat, mengekspor manifest Kubernetes/Helm dari AppHost yang sama memberi jalan keluar tanpa harus membongkar struktur service dan kode bisnis.

## Latihan

Kerjakan keempat latihan berikut secara mandiri sebelum membandingkannya dengan solusi di `./solusi/`. Setiap file solusi berupa C# file-based app yang dapat dijalankan dengan `dotnet run <NamaFile>.cs` (atau sesuaikan nama file dari dalam subfolder masing-masing).

1. **[Dasar] AppHost Dependency Order (`solusi/latihan-1`)**
   Tulis skrip `AppHostDependencyOrder.cs` yang memvalidasi bahwa setiap resource di `WaitFor` (`sqlserver`, `redis`) benar-benar terdaftar di daftar resource AppHost sebelum deployment dijalankan. Sebagai peningkatan opsional, tambahkan deteksi nama duplikat dan deteksi siklus `A -> B -> A` menggunakan DFS tiga warna. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\AppHostDependencyOrder.cs` di folder `solusi/latihan-1` mencetak `LULUS AppHostDependencyOrder` tanpa error, dan melemparkan exception jika salah satu dependency `WaitFor` dihapus dari himpunan resource.

2. **[Menengah] Service Defaults Checker (`solusi/latihan-2`)**
   Tulis skrip `ServiceDefaultsChecker.cs` yang memastikan `otel`, `resilience`, dan `health` wajib ketiganya bernilai `true` agar layanan dianggap siap production. Sebagai pengembangan lanjutan, tambahkan pengecekan invarian resilience: `totalTimeout >= attemptTimeout` dan `samplingDuration >= 2 × attemptTimeout`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\ServiceDefaultsChecker.cs` mencetak `LULUS ServiceDefaultsChecker` dan mengembalikan `false` saat salah satu dari tiga pilar `ServiceDefaults` dinonaktifkan.

3. **[Menengah] Aspire Deploy Target Mapper (`solusi/latihan-3`)**
   Tulis skrip `AspireDeployTargetMapper.cs` yang memetakan mode deployment `"azd"` menjadi `"azure-container-apps"` dan `"k8s"` menjadi `"kubernetes-manifest"` (dengan default `"local-apphost"` pada versi latihan). Coba ubah versi pengembangan Anda menjadi *fail-fast* yang menolak mode asing dengan `ArgumentException`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\AspireDeployTargetMapper.cs` mencetak `LULUS AspireDeployTargetMapper` serta memetakan `"azd"` dan `"k8s"` dengan tepat.

4. **[Tantangan] Polyglot Resource Registry (`solusi/latihan-4`)**
   Tulis skrip `PolyglotResourceRegistry.cs` yang mendaftarkan simulator Node.js (`pjap-sim`, runtime `"node"`, health path `"/health"`) dan worker Python (`ocr-worker`, runtime `"python"`, health path `"/healthz"`), lalu validasi bahwa seluruh health path diawali `"/"`. Tantangan lanjutannya: kirimkan daftar resource tersebut bersama `sqlserver` dan `minierp-api` ke endpoint `POST /api/aspire/validate` pada `Belajar.AspireApi` dan pastikan `valid` maupun `polyglotEnabled` bernilai `true`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\PolyglotResourceRegistry.cs` mencetak `LULUS PolyglotResourceRegistry`, dan payload JSON gabungan yang dikirim ke `/api/aspire/validate` menghasilkan `{"valid":true,"missingDeps":[],"polyglotEnabled":true}`.

## Ringkasan

- Aspire menyatukan resource, `WithReference`, `WaitFor`, dan layanan polyglot dalam satu AppHost kode-pertama yang hanya aktif saat development, test, atau publish — bukan proxy runtime production.
- `WaitFor` menunggu status `Healthy` secara default dan turun ke `Running` tanpa health check; selalu pasang health check eksplisit pada database, broker, dan simulator.
- `AddServiceDefaults()` mencegah configuration drift dengan memusatkan OpenTelemetry, service discovery, `AddStandardResilienceHandler()`, dan health check.
- Selaraskan `TotalRequestTimeout` (30s), `AttemptTimeout` (10s), `MaxRetryAttempts` (3), dan `SamplingDuration` (30s, wajib ≥ 2× `AttemptTimeout`) di bawah timeout ingress; lindungi `POST` dengan `Idempotency-Key`.
- Pisahkan `/alive` (tag `"live"`, tanpa dependency eksternal) dari `/health` (dependency kritikal) dan batasi eksposur detail `/health` di luar `Development`.
- Pilih `azd` (Azure Container Apps) untuk beban operasional rendah atau Kubernetes/Helm untuk portabilitas hybrid; simpan secret di Key Vault atau Kubernetes Secret, bukan `appsettings.json` AppHost.
- `./kode/ErpAspire.slnx` adalah validator topologi offline untuk menguji kontrak `WaitFor`, polyglot, dan `ServiceDefaults` tanpa Docker atau cloud (belum mengecek siklus DAG maupun probing HTTP nyata).

## Referensi resmi

- [Aspire documentation](https://aspire.dev/)
- [Aspire Service Defaults](https://aspire.dev/fundamentals/service-defaults)
- [Aspire Deployment overview](https://aspire.dev/deployment/)
- [Build resilient HTTP apps (.NET)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [Azure Container Apps overview](https://learn.microsoft.com/azure/container-apps/overview)
- [Health checks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks)
- [Kubernetes liveness, readiness, and startup probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [OpenTelemetry documentation](https://opentelemetry.io/docs/)

## Checkpoint capstone

Terapkan pola modul ini ke [Capstone Mini ERP Manufaktur — Milestone M5](../../capstone-erp-manufaktur/README.md) (`M5-F08`, `NFR-10`, `NFR-14`):

- [ ] Seluruh service (`MiniErp.Host`, `MiniErp.Inventory.Service`, `MiniErp.Gateway`), infrastruktur (`sqlserver`, `redis`, `rabbitmq`), serta simulator (`pjap-sim`, `wcf-sim`, worker OCR) terdaftar dalam grafik AppHost dengan pasangan `WithReference` dan `WaitFor`.
- [ ] Validator topologi dan pemeriksaan `ServiceDefaults` (`otel`, `resilience`, `health`) lulus di pipeline pengujian otomatis lokal (`pwsh -NoProfile -File .\kode\uji.ps1`).
- [ ] Batas timeout `AddStandardResilienceHandler()` telah diselaraskan di bawah timeout ingress/gateway, dan operasi `POST` lintas service membawa `Idempotency-Key` bila retry aktif.
- [ ] Endpoint `/alive` hanya mengecek liveness proses (tag `"live"`), `/health` memverifikasi dependency kritikal saja, dan secret production tidak tersimpan di `appsettings.json` AppHost.
- [ ] Dokumentasi target deployment (`azd` untuk Azure Container Apps maupun opsi manifest Kubernetes) siap dipakai tanpa akun cloud saat pengujian lokal.

---

← [50 · EF Core lanjutan](../50-ef-core-lanjutan/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [52 · Workflow & approval engine](../52-workflow-dan-approval-engine/README.md) →
