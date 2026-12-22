# Modul 42 — Containerization & Local Development di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian V:** DevOps & operasi · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md), [service infrastruktur lokal](../../../infra/README.md) (opsional untuk runtime container nyata)

**PT Jati Rekaan Furnitama** sudah memiliki modular monolith ERP, service `Inventory` berbasis gRPC, reverse proxy YARP, SQL Server, Redis, dan RabbitMQ. Tantangan berikutnya adalah memastikan seluruh service tersebut dapat di-build, dikemas, dan dijalankan secara konsisten dari laptop developer sampai production.

Di modul ini Anda akan mengemas ASP.NET Core 10 ke dalam [container](../../../05-lampiran/glosarium.md#container) ramping non-root (**< 150 MB**) memakai [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) [multi-stage build](../../../05-lampiran/glosarium.md#multi-stage-build) Ubuntu Chiseled, mengevaluasi `dotnet publish /t:PublishContainer`, merancang orkestrasi lokal dengan [.NET Aspire](../../../05-lampiran/glosarium.md#aspire) AppHost, serta menerapkan [health check](../../../05-lampiran/glosarium.md#health-check) dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown). Proyek di [`kode/`](kode/README.md) dan [`solusi/`](solusi/latihan-1/README.md) berfungsi sebagai **lab verifikasi offline** (test `WebApplicationFactory` in-memory dan auditor file statis) agar berjalan tanpa daemon Docker maupun akun cloud; batasnya dibanding infrastruktur nyata dijelaskan di setiap bagian.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) [multi-stage build](../../../05-lampiran/glosarium.md#multi-stage-build) .NET 10 yang memisahkan `sdk:10.0` dari `aspnet:10.0-noble-chiseled` agar ukuran [image](../../../05-lampiran/glosarium.md#image) tetap di bawah 150 MB.
2. Menjelaskan alasan teknis penggunaan Ubuntu Chiseled, user non-root (`USER $APP_UID` / UID `1654`), dan port `8080`, termasuk pilihan varian globalization (`ICU`/`tzdata`).
3. Mengonfigurasi `.dockerignore` dan urutan `COPY`/`RUN` untuk menjaga keamanan [build context](../../../05-lampiran/glosarium.md#build-context) serta memaksimalkan [build cache](../../../05-lampiran/glosarium.md#build-cache).
4. Membandingkan multi-stage `Dockerfile` dengan `dotnet publish /t:PublishContainer` beserta trade-off kontrol OS dan integrasi CI/CD.
5. Memodelkan topologi lokal Mini ERP (`sql`, `redis`, `rabbitmq`, `inventory`, `yarp`, `minierp-api`) memakai Aspire AppHost dan menilai kapan [Docker Compose](../../../05-lampiran/glosarium.md#docker-compose) tetap tepat.
6. Menguji endpoint `/health/live`, `/health/ready`, dan audit artefak lewat `WebApplicationFactory`, lalu menyelaraskan `HostOptions.ShutdownTimeout` dengan `terminationGracePeriodSeconds` Kubernetes.

## Konsep

### Masalah yang diselesaikan

Saat sistem **PT Jati Rekaan Furnitama** berkembang menjadi beberapa service plus SQL Server, Redis, RabbitMQ, dan YARP, empat masalah operasional muncul berulang kali:

1. **Environment drift ("di laptop saya jalan").** Perbedaan patch SDK, case sensitivity path Windows vs Linux, versi SQL Server, atau zona waktu (`Asia/Jakarta` vs UTC) membuat bug lolos pengujian lokal lalu gagal di staging.
2. **Image membengkak dan rentan CVE.** Memakai image `sdk:10.0` sebagai `root` menghasilkan image > 800 MB yang penuh compiler, `apt`, dan `bash`. Attack surface membesar, waktu `docker pull` saat autoscaling melambat, dan laporan scan keamanan memerah.
3. **Build lambat dan kebocoran artefak.** Tanpa `.dockerignore`, folder `bin/`, `obj/`, `.git/`, database lokal (`*.db`), dan `.env` ikut terkirim sebagai build context sehingga merusak cache dan membocorkan kredensial ke layer image.
4. **Restart kasar saat deploy.** Tanpa pemisahan [probe](../../../05-lampiran/glosarium.md#probe) liveness/readiness dan penyelarasan timeout `SIGTERM`, request Purchase Order aktif dapat terputus paksa oleh `SIGKILL` (`502 Bad Gateway`).

Containerization yang disiplin ditambah Aspire AppHost menyamakan artefak dev hingga production sesuai prinsip [12-factor app](../../../05-lampiran/glosarium.md#twelve-factor-app).

### Container, image layer, dan multi-stage build

**Container** adalah proses terisolasi di kernel Linux (namespaces dan cgroups) yang berbagi kernel host sehingga startup hanya membutuhkan ratusan milidetik hingga beberapa detik. **Image** tersusun dari [layer](../../../05-lampiran/glosarium.md#layer) filesystem read-only ber-hash. Setiap instruksi `FROM`, `COPY`, atau `RUN` menghasilkan layer yang di-cache BuildKit selama inputnya tidak berubah.

Karena menghapus file di layer berikutnya **tidak mengurangi ukuran image akhir**, kita memakai **multi-stage build**. Stage `AS build` menggunakan image SDK lengkap untuk restore dan compile Release; stage `AS final` dimulai dari runtime bersih dan hanya menyalin `/app/publish`. Compiler, source code mentah, dan cache NuGet ditinggalkan di stage pertama.

```mermaid
flowchart LR
    CTX["Build Context (tersaring .dockerignore)"] --> SDK["Stage 1: dotnet/sdk:10.0 AS build"]
    SDK --> REST["COPY .csproj dan dotnet restore"]
    REST --> PUB["COPY source dan dotnet publish -c Release"]
    PUB -->|"COPY --from=build /app/publish"| RUN["Stage 2: aspnet:10.0-noble-chiseled AS final"]
    RUN --> USR["USER $APP_UID (1654) + EXPOSE 8080"]
    USR --> K8S["Probe HTTP /health/live dan /health/ready"]
```

Berikut isi aktual `kode/Dockerfile`:

```dockerfile
# File: kode/Dockerfile
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src/Belajar.DockerApi/Belajar.DockerApi.csproj src/Belajar.DockerApi/
RUN dotnet restore src/Belajar.DockerApi/Belajar.DockerApi.csproj
COPY src/Belajar.DockerApi/ src/Belajar.DockerApi/
RUN dotnet publish src/Belajar.DockerApi/Belajar.DockerApi.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled AS final
WORKDIR /app
COPY --from=build /app/publish .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Belajar.DockerApi.dll"]
```

File `.csproj` disalin lebih dulu agar `RUN dotnet restore` membentuk layer cache terpisah. Perubahan pada `Program.cs` hanya membatalkan cache di bawah baris `COPY src/Belajar.DockerApi/ ...`; NuGet tidak mengunduh ulang dependency. Flag `--no-restore` mencegah resolusi ulang jaringan pada tahap publish.

Saat Anda mengubah satu baris logika di `Program.cs` lalu menjalankan build kedua, BuildKit mengecek kecocokan hash setiap langkah secara berurutan dari atas ke bawah:

1. `FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build` dan `WORKDIR /src` bernilai **cache hit** karena tag dasar dan direktori kerja tidak berubah.
2. `COPY src/Belajar.DockerApi/Belajar.DockerApi.csproj ...` dan `RUN dotnet restore ...` tetap **cache hit** selama isi file `.csproj` identik bit-demi-bit.
3. Begitu tiba di `COPY src/Belajar.DockerApi/ ...`, checksum `Program.cs` berubah sehingga layer tersebut dan seluruh instruksi di bawahnya dihitung ulang (**cache miss**).
4. Karena stage `AS final` dimulai dari base image bersih, ia tidak mewarisi `ENV`, `WORKDIR`, atau `USER` dari stage `build`; semuanya harus dideklarasikan eksplisit di stage akhir.

`ENTRYPOINT` wajib memakai **exec form** (JSON array), bukan shell form. Bentuk exec menempatkan `dotnet` langsung sebagai PID 1 sehingga sinyal `SIGTERM` dari Docker maupun Kubernetes diterima langsung oleh runtime .NET tanpa perantara `/bin/sh`. Pada shell form (`ENTRYPOINT dotnet Belajar.DockerApi.dll`), shell sering menahan `SIGTERM` dan tidak meneruskannya ke proses anak (`dotnet`), yang berujung pada terminasi paksa `SIGKILL` setiap kali container dihentikan.

### Ubuntu Chiseled, user non-root (`$APP_UID`), dan port 8080

Pada .NET 10, Microsoft dan Canonical memproduksi varian **Ubuntu Chiseled** di atas Ubuntu 24.04 (`noble`). Pendekatannya mirip distroless: hanya binary, sertifikat CA, dan library runtime minimum yang masuk ke image. Yang sengaja dibuang:

- **Tanpa [shell](../../../05-lampiran/glosarium.md#shell) (`/bin/sh`, `/bin/bash`).** Mengurangi risiko eksekusi shell pasca-RCE.
- **Tanpa package manager (`apt`, `dpkg`).** Menjaga container tetap immutable saat runtime.
- **Tanpa utilitas debug (`curl`, `wget`, `ps`, `ls`).** Memangkas ukuran sekitar 100 MB dibanding Ubuntu standar dan menurunkan jumlah CVE.

Konsekuensinya, tag `noble-chiseled` standar **tidak memuat `ICU` dan `tzdata`**. Untuk ERP Indonesia yang memformat Rupiah (`id-ID`) atau mengonversi waktu ke `Asia/Jakarta` (WIB), `Asia/Makassar` (WITA), atau `Asia/Jayapura` (WIT), pilih varian secara sadar:

| Base Image (.NET 10) | Shell & `apt` | ICU & `tzdata` | Kegunaan utama |
|---|---|---|---|
| `sdk:10.0` | Ada | Ada | Hanya stage `build` atau runner CI; dilarang di production. |
| `aspnet:10.0-noble` | Ada | Ada | Runtime standar jika perlu shell debug atau library OS khusus. |
| `aspnet:10.0-noble-chiseled` | Tidak | Tidak | Paling ramping (invariant globalization) untuk API murni UTC. |
| `aspnet:10.0-noble-chiseled-extra` | Tidak | Ada | Ramping non-root **dengan** `ICU` dan `tzdata` untuk WIB/`id-ID`. |
| `aspnet:10.0-noble-chiseled-aot` | Tidak | Tidak | Khusus executable Native AOT (tanpa `stdc++`, `ICU`, `tzdata`). |

Prinsip kedua adalah eksekusi non-root lewat `USER $APP_UID`. Image resmi .NET 8–10 mendefinisikan user `app` dengan UID numerik **`1654`** (nilai bawaan yang diekspos lewat environment variable `APP_UID`). Menulis `USER $APP_UID`—bukan `USER app`—wajib bagi kebijakan Kubernetes Pod Security Standards profil `restricted` dengan `securityContext.runAsNonRoot: true`, karena kubelet memverifikasi UID numerik non-nol dari metadata image tanpa membuka `/etc/passwd` di dalam container.

Karena proses non-root di Linux tidak boleh me-bind privileged port (`< 1024`), port HTTP default ASP.NET Core 8–10 bergeser dari `80` ke **`8080`** melalui environment variable bawaan image (`ASPNETCORE_HTTP_PORTS=8080`). Kita mendeklarasikan `EXPOSE 8080` dan memetakannya lewat [port publishing](../../../05-lampiran/glosarium.md#port-publishing) (`-p`) atau Service Kubernetes. Terminasi TLS ditangani oleh ingress controller, load balancer, atau reverse proxy di depan container sehingga trafik internal cluster tetap berjalan di HTTP `8080`.

Ketiadaan `ICU` dan `tzdata` pada `noble-chiseled` polos sering baru ketahuan saat kode diuji di Linux. Di Windows developer laptop, `TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta")` berhasil karena memakai data zona waktu OS host. Begitu binary yang sama dipindahkan ke container `noble-chiseled` tanpa `tzdata`, pemanggilan tersebut melempar `TimeZoneNotFoundException`—atau jika invariant globalization aktif, `new CultureInfo("id-ID")` gagal memformat pemisah ribuan dan simbol Rupiah sesuai ekspektasi. Pastikan Anda menetapkan pilihan secara eksplisit di stage `final`: pakai `noble-chiseled` murni hanya untuk service yang seluruhnya bekerja dalam UTC dan format netral budaya, atau naikkan ke `noble-chiseled-extra` jika ada konversi WIB/WITA/WIT maupun pelaporan bahasa Indonesia.

> [!NOTE]
> Untuk operasi tulis sementara (ekspor file sementara, buffer PDF, atau cache disk lokal), aktifkan `readOnlyRootFilesystem: true` dan pasang [volume](../../../05-lampiran/glosarium.md#volume) `emptyDir` khusus pada `/tmp`. Kombinasi non-root plus root filesystem read-only memastikan penyerang tidak dapat memodifikasi DLL aplikasi di `/app` walaupun berhasil menemukan celah tulis file.

### Optimasi build context dan `.dockerignore`

Saat menjalankan `docker build`, client lebih dulu mengirim seluruh direktori konteks sebagai tar stream ke BuildKit. `.dockerignore` menyaring file tidak relevan sebelum transfer dimulai:

```text
# File: kode/.dockerignore
bin/
obj/
.git/
.env
*.db
*.log
```

Alasan tiap baris:

- **`bin/` dan `obj/`:** Build lokal di Windows menulis path absolut (`C:\Users\...`) di `project.assets.json` dan assembly platform lokal yang membengkakkan konteks serta bisa memicu konflik di Linux.
- **`.git/`:** Riwayat commit tidak dipakai compiler dan terus berubah setiap checkout branch.
- **`.env`:** Melindungi password database lokal dan API key agar tidak pernah ikut ter-copy ke layer image (lihat [secret management](../../../05-lampiran/glosarium.md#secret-management) dan [environment variable](../../../05-lampiran/glosarium.md#environment-variable)).
- **`*.db` dan `*.log`:** Berubah setiap kali aplikasi dijalankan sehingga memicu invalidasi cache tanpa alasan.

Pada repository multi-service di mana `docker build` dijalankan dari root solution (agar `Directory.Packages.props` pada Central Package Management dan shared project seperti `MiniErp.ServiceDefaults` terjangkau), letakkan `.dockerignore` di root dan pakai pola rekursif `**/bin/` serta `**/obj/`. Perlu diingat bahwa `.dockerignore` berlaku global bagi seluruh stage dalam satu build context.

Pada kasus solution besar dengan sepuluh proyek saling mereferensikan, perubahan satu versi package di `Directory.Packages.props` atau penambahan satu project reference tetap memaksa `dotnet restore` berjalan ulang. Di lingkungan CI yang mendukung BuildKit, Anda dapat mempercepat restore tersebut dengan **cache mount** (`RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages dotnet restore ...`) sehingga paket yang tidak berubah tidak perlu diunduh ulang dari nuget.org. Untuk alasan keamanan, cache mount tidak pernah ikut tersimpan ke dalam layer image akhir, sehingga ukuran image produksi tetap ramping di bawah 150 MB.

### Container tanpa Dockerfile: `dotnet publish /t:PublishContainer`

Mulai .NET 8 dan matang di .NET 10, SDK .NET dapat membangun image OCI langsung lewat target MSBuild `/t:PublishContainer` tanpa `Dockerfile` dan tanpa daemon Docker saat mem-push ke registry remote. MSBuild menyusun layer output publish di atas base image resmi, menerapkan user non-root secara default pada Linux (`ContainerUser`), lalu mendorong manifest ke daemon lokal, GHCR, ACR, atau arsip tarball.

Contoh konfigurasi ilustratif `.csproj` (tidak ada di proyek lab `kode/`):

```xml
<!-- Contoh ilustrasi konfigurasi MSBuild untuk PublishContainer -->
<PropertyGroup>
  <ContainerRepository>ghcr.io/jati-rekaan/minierp-inventory</ContainerRepository>
  <ContainerImageTag>1.4.2</ContainerImageTag>
  <ContainerFamily>noble-chiseled-extra</ContainerFamily>
  <ContainerUser>1654</ContainerUser>
</PropertyGroup>
```

Perintah PowerShell:

```powershell
# Push ke daemon lokal
dotnet publish .\src\MiniErp.Inventory\MiniErp.Inventory.csproj `
  --os linux --arch x64 /t:PublishContainer

# Simpan arsip OCI tanpa daemon Docker
dotnet publish .\src\MiniErp.Inventory\MiniErp.Inventory.csproj `
  --os linux --arch x64 /t:PublishContainer `
  -p:ContainerArchiveOutputPath=.\artifacts\inventory-1.4.2.tar.gz
```

| Aspek | Multi-stage `Dockerfile` | `dotnet publish /t:PublishContainer` |
|---|---|---|
| Daemon lokal | Perlu Docker/BuildKit/Podman. | Tidak perlu untuk push registry atau arsip `.tar.gz`. |
| Pemeliharaan | Diedit di tiap `Dockerfile`. | Terpusat di MSBuild (`Directory.Build.props`). |
| Paket OS kustom | Fleksibel (`apt` di stage khusus). | Terbatas pada isi base image pilihan. |
| Repo polyglot | Standar lintas bahasa (Go, Node, Java). | Khusus proyek .NET. |
| Cache CI | BuildKit cache sangat matang (`type=gha`). | Cache NuGet + layer OCI registry. |

Kuasai multi-stage `Dockerfile` terlebih dahulu agar mudah meninjau keamanan, membaca hasil pemindaian vulnerability, dan memelihara chart Helm di tim lintas teknologi. Setelah pola tersebut dikuasai, `dotnet publish /t:PublishContainer` sangat efektif untuk memangkas duplikasi boilerplate pada solusi yang berisi banyak microservice .NET murni—terutama di runner CI ringan yang tidak memiliki akses daemon Docker karena isu keamanan socket (`/var/run/docker.sock`).

Perhatikan dua perilaku bawaan saat memakai `PublishContainer` di .NET 10: properti `ContainerUser` otomatis memilih user non-root pada image Linux resmi tanpa konfigurasi tambahan, dan opsi `--os linux --arch x64` (atau `arm64` bila cluster memakai node Graviton/ARM) memungkinkan developer Windows mem-build image Linux langsung dari laptop secara deterministik. Pastikan tag versi tidak dibiarkan jatuh ke `latest`; selalu operkan `-p:ContainerImageTag=<versi-atau-sha>` dari pipeline CI agar setiap rilis dapat ditelusuri balik ke commit Git asalnya.

### Orkestrasi lokal dengan .NET Aspire AppHost

Menjalankan SQL Server, Redis, RabbitMQ, `MiniErp.Api`, `Inventory` gRPC, dan YARP sekaligus dengan script manual rawan konflik port dan urutan startup. **Aspire AppHost** mengganti YAML Docker Compose yang panjang dengan **code-first orchestration**: satu proyek AppHost menjalankan container backing service, me-run proyek .NET lokal dengan debugger penuh, menyuntikkan [service discovery](../../../05-lampiran/glosarium.md#service-discovery) lewat `.WithReference(...)`, mengatur urutan readiness lewat `.WaitFor(...)`, dan membuka Aspire Dashboard untuk log, metric, serta trace OpenTelemetry.

```mermaid
flowchart TB
    APP["Aspire AppHost (Orkestrasi Lokal)"]
    APP --> YARP["YARP API Gateway"]
    APP --> API["MiniErp.Api (Monolith)"]
    APP --> INV["Inventory Service (gRPC)"]
    APP --> SQL["SQL Server (container)"]
    APP --> RED["Redis (container)"]
    APP --> RMQ["RabbitMQ (container)"]
    YARP --> API
    YARP --> INV
    API --> SQL
    API --> RED
    API --> RMQ
    INV --> SQL
```

Berikut gambaran konseptual AppHost (pseudo-code, tidak untuk dijalankan di lab offline `kode/`):

```csharp
// Pseudo-code, tidak untuk dijalankan (memerlukan Aspire SDK & Docker Desktop aktif)
var builder = DistributedApplication.CreateBuilder(args);

var sql = builder.AddSqlServer("sql");
var redis = builder.AddRedis("redis");
var rabbitmq = builder.AddRabbitMQ("rabbitmq");

var inventory = builder.AddProject<Projects.MiniErp_Inventory>("inventory")
    .WithReference(sql).WaitFor(sql);

var api = builder.AddProject<Projects.MiniErp_Api>("minierp-api")
    .WithReference(sql).WithReference(redis).WithReference(rabbitmq)
    .WithReference(inventory)
    .WaitFor(sql).WaitFor(rabbitmq);

builder.AddProject<Projects.MiniErp_Gateway>("yarp")
    .WithReference(api).WithReference(inventory)
    .WithExternalHttpEndpoints();

builder.Build().Run();
```

Docker Compose tetap relevan untuk tiga situasi nyata: menjalankan service non-.NET tanpa memasang CLI Aspire, menyalakan backing service statis bersama dari folder [`infra/`](../../../infra/README.md) saat Anda cukup me-run satu proyek API dari IDE, serta menjalankan smoke test ringan di pipeline CI berbasis `docker compose up --wait`.

Saat menjalankan seluruh topologi Mini ERP lewat Aspire AppHost di laptop dengan RAM 16 GB, ada tiga praktik lokal yang mencegah komputer terasa berat dan kehilangan data seed:

1. **Kelola umur container database dengan hati-hati.** Secara default container backing service dihentikan dan dibuat ulang mengikuti siklus hidup AppHost. Pada pengembangan berulang, Anda dapat memanfaatkan persistent container lifetime atau named [volume](../../../05-lampiran/glosarium.md#volume) SQL Server agar schema hasil migrasi EF Core dan data seed tidak perlu diulang setiap kali Anda me-restart debugger.
2. **Andalkan `.WaitFor(...)` bukan `Task.Delay`.** Jangan pernah menulis jeda tidur manual untuk menunggu SQL Server siap menerima koneksi. `.WaitFor(sql)` membuat AppHost memantau health check container dependency terlebih dahulu sebelum menyalakan `inventory` dan `minierp-api`.
3. **Sediakan profil layanan parsial.** Menjalankan SQL Server, Redis, RabbitMQ, Keycloak, dan tiga service sekaligus bisa menyedot 8–12 GB RAM. Biasakan memisahkan resource opsional (seperti simulator faktur pajak atau broker eksternal) dengan flag konfigurasi sehingga developer yang hanya mengerjakan modul Master Data tetap ringan bekerja.

### Health check, probe tanpa shell, dan graceful shutdown (`SIGTERM`)

Status `Up` pada container tidak menjamin kesiapan transaksi. [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes) membedakan tiga [probe](../../../05-lampiran/glosarium.md#probe):

- **Startup probe:** Melindungi service yang pemanasan awalnya lambat agar tidak di-kill terlalu dini.
- **Liveness probe (`/health/live`):** Ringan, mengecek apakah proses masih responsif tanpa mem-ping database. Jika database gangguan sementara dan liveness ikut gagal, kubelet akan me-restart seluruh pod (crash loop).
- **Readiness probe (`/health/ready`):** Mengecek dependency kritis (SQL Server, Redis, RabbitMQ). Saat gagal, IP pod dilepas dari Service tanpa membunuh container lalu dikembalikan begitu dependency pulih.

Pada `noble-chiseled`, **`HEALTHCHECK CMD curl` selalu gagal** karena tidak ada `/bin/sh` maupun `curl`. Gunakan probe HTTP native orkestrator (`httpGet` di Kubernetes atau HTTP health probe Azure Container Apps) yang mengakses port `8080` dari luar container.

Saat rolling update, alur graceful shutdown berlangsung sebagai berikut:

```mermaid
sequenceDiagram
    participant K8S as Kubernetes Control Plane
    participant SVC as Service / Load Balancer
    participant APP as ASP.NET Core (PID 1)
    participant BG as BackgroundService / In-Flight HTTP

    K8S->>SVC: Hapus IP pod dari Endpoints
    K8S->>APP: Kirim sinyal SIGTERM
    Note over K8S: Timer terminationGracePeriodSeconds (default 30s)
    APP->>APP: Picu ApplicationStopping dan tutup koneksi baru
    APP->>BG: Teruskan CancellationToken
    BG-->>APP: Selesaikan transaksi aktif dan flush log
    APP-->>K8S: Exit code 0
    Note over K8S: Jika timer habis, kirim SIGKILL
```

Waspadai **timeout race**: di .NET 6–10 nilai default `HostOptions.ShutdownTimeout` adalah **30 detik**, sama persis dengan default `terminationGracePeriodSeconds` Kubernetes (**30 detik**). Jeda propagasi jaringan beberapa detik (ketika kube-proxy atau ingress controller menghapus IP pod dari daftar backend aktif) membuat `SIGKILL` bisa menyala sebelum proses drain selesai.

Rumus praktis untuk zero-downtime rolling update adalah memberi margin di ketiga lapisan sekaligus:

- **`preStop` delay singkat (misalnya `5s`):** Menahan sinyal `SIGTERM` beberapa detik agar ingress/load balancer sempat berhenti mengirim request baru ke pod yang akan mati.
- **`HostOptions.ShutdownTimeout` (misalnya `20s`):** Batas maksimum ASP.NET Core dan seluruh `BackgroundService` untuk menuntaskan operasi aktif yang menerima `CancellationToken`.
- **`terminationGracePeriodSeconds` (misalnya `45s`):** Harus lebih besar daripada jumlah `preStop` + `ShutdownTimeout` + margin aman (5 + 20 + 20 = 45 detik) sehingga pod selalu keluar rapi dengan exit code `0`.

Di luar proyek lab minimal `kode/`, berikut contoh ilustratif konfigurasi `AddHealthChecks()` untuk `MiniErp.Api` di lingkungan production yang memisahkan tag `live` dan `ready` secara tegas:

```csharp
// Pseudo-code, tidak untuk dijalankan di kode/ (ilustrasi production dengan EF Core/SQL Server)
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddSqlServer(
        builder.Configuration.GetConnectionString("ErpDb")!,
        name: "sqlserver",
        tags: ["ready"],
        timeout: TimeSpan.FromSeconds(3));

app.MapHealthChecks("/health/live", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("live")
});
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready")
});
```

Perhatikan `timeout` pendek (3 detik) pada pengecekan dependency di `/health/ready`: jika SQL Server melambat, endpoint readiness harus cepat melaporkan `Unhealthy` (HTTP `503`) tanpa ikut menahan thread pool dalam antrean koneksi panjang.

### Batas lab offline `./kode/` vs infrastruktur production

| Komponen | Lab offline `./kode/` & `./solusi/` | Infrastruktur production nyata |
|---|---|---|
| `Dockerfile` & `.dockerignore` | Audit teks statis via `/api/v1/docker/audit`, `ChiseledDockerfileAuditor.cs`, `DockerIgnoreValidator.cs`. | Build nyata lewat BuildKit / `PublishContainer` + scan Trivy/Grype (Modul 43). |
| Anggaran `< 150 MB` | Fungsi batas pada `ImageBudget150MbGuard.cs` dengan data sampel. | Diukur dari `docker image ls` / manifest GHCR atau ACR. |
| `/health/live` & `/health/ready` | Endpoint JSON `200 OK` statis diuji via `WebApplicationFactory`. | `AddHealthChecks()` dengan tag `ready` ke SQL Server/Redis/RabbitMQ + probe `httpGet`. |
| Topologi Aspire | Daftar string resource dicek oleh `AspireAppHostTopologyCheck.cs`. | Dijalankan nyata via `aspire run` / `dotnet run --project MiniErp.AppHost`. |
| Graceful shutdown `SIGTERM` | Pembahasan alur dan anti-pattern. | Load test rolling update Kubernetes (Modul 45, error rate `< 1%`). |

## Praktik

Bagian ini menelusuri seluruh file aktual di folder [`kode/`](kode/README.md) lalu menjalankan test otomatis di PowerShell.

### Langkah 1 · Meninjau solution dan `.csproj`

Solution memakai format ringkas **.slnx**:

```xml
<!-- File: kode/ErpDocker.slnx -->
<Solution>
  <Project Path="src/Belajar.DockerApi/Belajar.DockerApi.csproj" />
  <Project Path="tests/Belajar.DockerApi.Tests/Belajar.DockerApi.Tests.csproj" />
</Solution>
```

Proyek API mengaktifkan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` tanpa dependency tambahan:

```xml
<!-- File: kode/src/Belajar.DockerApi/Belajar.DockerApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Proyek test mem-pin seluruh versi package secara eksplisit:

```xml
<!-- File: kode/tests/Belajar.DockerApi.Tests/Belajar.DockerApi.Tests.csproj -->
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
    <ProjectReference Include="..\..\src\Belajar.DockerApi\Belajar.DockerApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

### Langkah 2 · Membedah `Dockerfile` multi-stage Chiseled

Pada `kode/Dockerfile` (ditampilkan lengkap di bagian Konsep):

- Baris 1–2 menyiapkan stage `AS build` di atas `sdk:10.0`.
- Baris 3–4 menyalin `.csproj` saja lalu menjalankan `dotnet restore` demi layer cache NuGet.
- Baris 5–6 menyalin source code API dan menjalankan `dotnet publish -c Release -o /app/publish --no-restore`.
- Baris 8–10 memulai stage `AS final` berbasis `aspnet:10.0-noble-chiseled` dan menyalin `/app/publish`.
- Baris 11–13 menetapkan `USER $APP_UID`, `EXPOSE 8080`, dan exec form `ENTRYPOINT`.

### Langkah 3 · Menjaga build context dengan `.dockerignore`

`kode/.dockerignore` mengecualikan `bin/`, `obj/`, `.git/`, `.env`, `*.db`, dan `*.log`. File `Dockerfile` dan `.dockerignore` sendiri tidak masuk ke output `/app/publish`, menjaga image akhir tetap bersih.

### Langkah 4 · Menulis endpoint health dan auditor artefak

Isi lengkap `kode/src/Belajar.DockerApi/Program.cs`:

```csharp
// File: kode/src/Belajar.DockerApi/Program.cs
var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/health/live", () => Results.Ok(new { status = "ok" }));
app.MapGet("/health/ready", () => Results.Ok(new { status = "ready" }));

app.MapGet("/api/v1/docker/audit", () =>
{
    string dir = AppContext.BaseDirectory;
    string? kodeDir = FindParentContaining(dir, "Dockerfile");
    if (kodeDir is null)
    {
        return Results.NotFound();
    }

    string dockerfile = File.ReadAllText(Path.Combine(kodeDir, "Dockerfile"));
    string dockerignore = File.ReadAllText(Path.Combine(kodeDir, ".dockerignore"));

    bool chiseled = dockerfile.Contains("noble-chiseled", StringComparison.Ordinal);
    bool nonRoot = dockerfile.Contains("USER $APP_UID", StringComparison.Ordinal);
    bool multiStage = dockerfile.Contains("AS build", StringComparison.Ordinal) && dockerfile.Contains("AS final", StringComparison.Ordinal);
    bool ignoreClean = dockerignore.Contains("bin/", StringComparison.Ordinal) && dockerignore.Contains("obj/", StringComparison.Ordinal);

    return Results.Ok(new
    {
        chiseled,
        nonRoot,
        multiStage,
        ignoreClean,
        compliant = chiseled && nonRoot && multiStage && ignoreClean
    });
});

app.Run();

static string? FindParentContaining(string start, string fileName)
{
    var cur = new DirectoryInfo(start);
    while (cur is not null)
    {
        if (File.Exists(Path.Combine(cur.FullName, fileName))) return cur.FullName;
        cur = cur.Parent;
    }
    return null;
}

public partial class Program;
```

Di production, endpoint `/health/ready` harus memeriksa SQL Server, Redis, dan RabbitMQ, sedangkan `/api/v1/docker/audit` hanya merupakan utilitas lab (di dalam container Chiseled nyata ia akan mengembalikan `404 Not Found` karena `Dockerfile` tidak ada di `/app`). Baris `public partial class Program;` membuka akses bagi `WebApplicationFactory<Program>`.

### Langkah 5 · Menguji dengan `WebApplicationFactory`

```csharp
// File: kode/tests/Belajar.DockerApi.Tests/DockerIntegrationTests.cs
using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.DockerApi.Tests;

public sealed class DockerIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task HealthDanAuditChiseledDockerfileMemenuhiStandar()
    {
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);

        var auditRes = await client.GetAsync("/api/v1/docker/audit");
        Assert.Equal(HttpStatusCode.OK, auditRes.StatusCode);

        using var doc = JsonDocument.Parse(await auditRes.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("compliant").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("chiseled").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("nonRoot").GetBoolean());
    }
}
```

### Menjalankan dan menguji

Jalankan suite uji dari root modul di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.DockerApi -> ...\kode\src\Belajar.DockerApi\bin\Release\net10.0\Belajar.DockerApi.dll
  Belajar.DockerApi.Tests -> ...\kode\tests\Belajar.DockerApi.Tests\bin\Release\net10.0\Belajar.DockerApi.Tests.dll
Test run for ...\kode\tests\Belajar.DockerApi.Tests\bin\Release\net10.0\Belajar.DockerApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 512 ms - Belajar.DockerApi.Tests.dll (net10.0)
LULUS ErpDocker.slnx
```

*(Opsional jika Docker Desktop aktif)* Uji build dan perilaku image nyata:

```powershell
docker build -t belajar-dockerapi:1.0 -f .\kode\Dockerfile .\kode
docker image ls belajar-dockerapi:1.0
docker inspect belajar-dockerapi:1.0 --format '{{.Config.User}}'
docker run --rm -d --name dockerapi-cek -p 8080:8080 belajar-dockerapi:1.0
Invoke-RestMethod http://localhost:8080/health/live
Invoke-RestMethod http://localhost:8080/health/ready
docker stop dockerapi-cek
```

## Konvensi & best practice production

1. **Tetapkan anggaran ukuran dan daftar base image.** Wajibkan varian `noble-chiseled` atau `noble-chiseled-extra` dengan target **< 150 MB** per service web API.
2. **Larang tag `:latest` di manifest deployment.** Gunakan tag versi semantik/SHA commit dan sematkan digest `@sha256:...` di production agar rollback selalu deterministik.
3. **Pilih `noble-chiseled-extra` bila butuh WIB atau `id-ID`.** Hindari `TimeZoneNotFoundException` saat memanggil `TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta")`.
4. **Satu proses utama dan log ke `stdout`/`stderr`.** Jangan menulis file log ke disk container; kumpulkan log JSON terstruktur dari `stdout` (dibahas di Modul 44 bersama OpenTelemetry).
5. **Pisahkan image dari konfigurasi runtime.** Promosikan image identik dari staging ke production; suntikkan connection string dan secret melalui [environment variable](../../../05-lampiran/glosarium.md#environment-variable) atau secret vault.
6. **Gunakan ephemeral debug container.** Saat insiden di Kubernetes, jalankan `kubectl debug` alih-alih memasang `bash`/`curl` ke image produksi.
7. **Selaraskan timeout shutdown.** Pastikan `HostOptions.ShutdownTimeout` lebih pendek daripada `terminationGracePeriodSeconds` orkestrator (misalnya `20s` vs `45s`).

> [!IMPORTANT]
> **Di production:** targetkan ukuran image di bawah **150 MB** per service memakai `noble-chiseled` (atau `noble-chiseled-extra` untuk `ICU`/`tzdata`), jalankan container sebagai non-root numerik (`USER $APP_UID` / UID `1654`), dan jangan pernah menyertakan `.env` atau credential di layer image.

## Kesalahan umum (anti-pattern)

### 1. Memakai image SDK penuh sebagai `root`

```dockerfile
# File: Dockerfile (salah)
FROM mcr.microsoft.com/dotnet/sdk:10.0
WORKDIR /app
COPY . .
RUN dotnet publish -c Release -o /app/out
ENTRYPOINT ["dotnet", "/app/out/Belajar.DockerApi.dll"]
```

Akibatnya: image membengkak > 800 MB, CVE sistem operasi menumpuk, dan proses berjalan sebagai `root`.

```dockerfile
# File: kode/Dockerfile (benar)
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src/Belajar.DockerApi/Belajar.DockerApi.csproj src/Belajar.DockerApi/
RUN dotnet restore src/Belajar.DockerApi/Belajar.DockerApi.csproj
COPY src/Belajar.DockerApi/ src/Belajar.DockerApi/
RUN dotnet publish src/Belajar.DockerApi/Belajar.DockerApi.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled AS final
WORKDIR /app
COPY --from=build /app/publish .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Belajar.DockerApi.dll"]
```

### 2. Memasang `HEALTHCHECK CMD curl` pada image Chiseled

```dockerfile
# File: Dockerfile (salah)
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled AS final
COPY --from=build /app/publish /app
USER $APP_UID
HEALTHCHECK CMD curl -f http://localhost:8080/health/live || exit 1
ENTRYPOINT ["dotnet", "/app/Belajar.DockerApi.dll"]
```

Akibatnya: container selalu `unhealthy` karena `/bin/sh` dan `curl` tidak tersedia di image Chiseled.

```yaml
# File: deployment-probe.yaml (benar — ilustrasi Kubernetes)
livenessProbe:
  httpGet:
    path: /health/live
    port: 8080
readinessProbe:
  httpGet:
    path: /health/ready
    port: 8080
```

> [!WARNING]
> **Jebakan:** karena image `noble-chiseled` tidak memiliki `/bin/sh`, `curl`, maupun `wget`, `HEALTHCHECK` Docker berbasis shell dan `docker exec -it <container> bash` tidak akan berjalan. Andalkan probe HTTP native orkestrator (`httpGet` ke `/health/live` dan `/health/ready`).

### 3. Menyalin seluruh source sebelum `dotnet restore`

```dockerfile
# File: Dockerfile (salah)
COPY . .
RUN dotnet restore src/Belajar.DockerApi/Belajar.DockerApi.csproj
RUN dotnet publish src/Belajar.DockerApi/Belajar.DockerApi.csproj -c Release -o /app/publish --no-restore
```

Akibatnya: satu perubahan kecil di file `.cs` membatalkan cache layer sehingga CI mengunduh ulang semua package NuGet setiap build.

```dockerfile
# File: kode/Dockerfile (benar)
COPY src/Belajar.DockerApi/Belajar.DockerApi.csproj src/Belajar.DockerApi/
RUN dotnet restore src/Belajar.DockerApi/Belajar.DockerApi.csproj
COPY src/Belajar.DockerApi/ src/Belajar.DockerApi/
RUN dotnet publish src/Belajar.DockerApi/Belajar.DockerApi.csproj -c Release -o /app/publish --no-restore
```

### 4. File `.dockerignore` terlalu minim

```text
# File: .dockerignore (salah)
*.log
```

Akibatnya: `bin/`, `obj/`, `.git/`, `*.db`, dan rahasia `.env` terkirim ke BuildKit dan berisiko tersimpan permanen di layer image.

```text
# File: kode/.dockerignore (benar)
bin/
obj/
.git/
.env
*.db
*.log
```

### 5. Timeout shutdown tidak selaras dengan Kubernetes

```csharp
// File: Program.cs (salah — ilustrasi)
var builder = WebApplication.CreateBuilder(args);
// Default ShutdownTimeout = 30s, sama dengan default terminationGracePeriodSeconds K8s (30s).
var app = builder.Build();
app.Run();
```

Akibatnya: jeda propagasi `SIGTERM` memicu `SIGKILL` sebelum transaksi aktif selesai ditutup.

```csharp
// File: Program.cs (benar — ilustrasi dengan terminationGracePeriodSeconds: 45 di K8s)
var builder = WebApplication.CreateBuilder(args);
builder.Services.Configure<HostOptions>(options =>
{
    options.ShutdownTimeout = TimeSpan.FromSeconds(20);
});
var app = builder.Build();
app.Run();
```

## Di dunia nyata

Di perusahaan manufaktur seperti **PT Jati Rekaan Furnitama** (pabrik Jepara dan gudang Surabaya), aktivitas scan stok bahan baku, penerimaan papan jati dari supplier, pencatatan perintah kerja produksi, dan konfirmasi Sales Order berjalan sepanjang jam operasional tanpa henti. Pada kondisi seperti itu, rilis fitur ERP tidak bisa lagi bergantung pada "jendela maintenance malam minggu" atau setup manual di masing-masing laptop engineer.

Standardisasi container dan Aspire menyelesaikan tiga masalah nyata di tim internal ERP. Pertama, onboarding engineer baru turun drastis dari dua hari konfigurasi manual SQL Server, Redis, dan RabbitMQ (beserta konflik port lokal) menjadi satu perintah Aspire AppHost yang otomatis menyalakan seluruh dependency beserta dashboard log dan trace. Kedua, migrasi dari image Ubuntu/Debian penuh ke multi-stage Ubuntu Chiseled memangkas ukuran image ke kisaran 100–130 MB: proses `docker pull` saat scale-out tutup buku bulanan menjadi jauh lebih cepat, penyimpanan registry hemat, dan laporan audit keamanan berkala bersih dari ratusan CVE utilitas OS yang sebenarnya tidak pernah dipanggil aplikasi web. Ketiga, disiplin memisahkan `noble-chiseled` dan `noble-chiseled-extra` mencegah insiden klasik malam tutup buku ketika service pencetak faktur atau laporan periode WIB tiba-tiba gagal karena ketiadaan `tzdata` `Asia/Jakarta` maupun data lokalisasi Rupiah `id-ID`.

Pola serupa juga berlaku ketika tim nantinya mengintegrasikan service baru ke Kubernetes (Modul 45) maupun Azure Container Apps (Modul 46): karena setiap service sudah membawa kontrak port `8080`, user non-root numerik `1654`, probe `/health/live` serta `/health/ready`, dan batas `SIGTERM` yang selaras, tim tidak perlu merombak kode aplikasi saat berpindah dari mesin lokal ke cluster production.

## Latihan

Kerjakan tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`. Setelah lulus, bandingkan dengan README dan kode di tiap subfolder solusi.

1. **[Dasar]** **Chiseled Dockerfile Auditor** (`ChiseledDockerfileAuditor.cs`): validasi `Dockerfile` memiliki `AS build`, `noble-chiseled`, dan `USER $APP_UID`, serta menolak `Dockerfile` SDK tunggal. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\ChiseledDockerfileAuditor.cs` mencetak `LULUS: ChiseledDockerfileAuditor`.
2. **[Dasar]** **Image Budget 150 MB Guard** (`ImageBudget150MbGuard.cs`): verifikasi ukuran image positif dan di bawah `150 MB` (`118.5` lulus, `220.0` ditolak). Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\ImageBudget150MbGuard.cs` mencetak `LULUS: ImageBudget150MbGuard`.
3. **[Menengah]** **`.dockerignore` Validator** (`DockerIgnoreValidator.cs`): pastikan `bin/`, `obj/`, `.git/`, dan `.env` tercantum setelah parsing baris. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\DockerIgnoreValidator.cs` mencetak `LULUS: DockerIgnoreValidator`.
4. **[Tantangan]** **Aspire AppHost Topology Check** (`AspireAppHostTopologyCheck.cs`): pastikan seluruh resource wajib (`sql`, `redis`, `rabbitmq`, `inventory`, `yarp`) terdaftar pada topologi Mini ERP. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\AspireAppHostTopologyCheck.cs` mencetak `LULUS: AspireAppHostTopologyCheck`.

## Ringkasan

- Gunakan multi-stage build (`sdk:10.0 AS build` → `aspnet:10.0-noble-chiseled AS final`) agar image [stateless](../../../05-lampiran/glosarium.md#stateless) ramping di bawah **150 MB**.
- Pilih `noble-chiseled` untuk API murni UTC, atau `noble-chiseled-extra` bila membutuhkan `ICU` dan `tzdata` (`Asia/Jakarta` / `id-ID`).
- Selalu pakai `USER $APP_UID` (UID numerik `1654`) dan port non-privileged `8080` agar lolos kebijakan `runAsNonRoot: true` Kubernetes.
- Kecualikan `bin/`, `obj/`, `.git/`, `.env`, `*.db`, dan `*.log` di `.dockerignore`, serta jalankan `dotnet restore` dari `.csproj` sebelum menyalin sisa source code.
- Pakai `dotnet publish /t:PublishContainer` untuk service .NET murni tanpa kebutuhan paket OS tambahan; pertahankan `Dockerfile` multi-stage untuk kontrol OS dan repo polyglot.
- Gunakan Aspire AppHost untuk orkestrasi lokal code-first dan Dashboard telemetri; pakai Docker Compose untuk backing service ringan lintas bahasa.
- Hindari `HEALTHCHECK CMD curl` pada image Chiseled; gunakan probe `httpGet` orkestrator (`/health/live`, `/health/ready`) dan setel `HostOptions.ShutdownTimeout` lebih pendek dari `terminationGracePeriodSeconds`.

## Referensi resmi

- [.NET SDK container creation overview (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/containers/sdk-container-overview)
- [Containerize a .NET app with dotnet publish (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/containers/publish-as-container)
- [Configure container images reference (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/containers/container-customization)
- [Official .NET Docker images & Ubuntu Chiseled (dotnet-docker GitHub)](https://github.com/dotnet/dotnet-docker)
- [Health checks in ASP.NET Core (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks)
- [.NET Generic Host & HostOptions.ShutdownTimeout (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/extensions/generic-host)
- [Docker multi-stage builds (Docker Docs)](https://docs.docker.com/build/building/multi-stage/)
- [Docker build context & .dockerignore (Docker Docs)](https://docs.docker.com/build/concepts/context/)
- [Aspire official documentation](https://aspire.dev/)
- [Configure Liveness, Readiness and Startup Probes (Kubernetes Docs)](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)

## Checkpoint capstone

Terapkan ke [Capstone Mini ERP Manufaktur — Milestone M4 (`M4-F01`)](../../capstone-erp-manufaktur/README.md):

- [ ] Seluruh service (`MiniErp.Api`, `MiniErp.Inventory`, dan gateway YARP) memakai image multi-stage `noble-chiseled` (atau `noble-chiseled-extra` bila memakai WIB/`id-ID`) dengan `USER $APP_UID` dan `EXPOSE 8080`.
- [ ] Ukuran setiap image di bawah **150 MB** dan bebas secret/`.env`.
- [ ] `.dockerignore` mengecualikan `bin/`, `obj/`, `.git/`, `.env`, `*.db`, dan `*.log`.
- [ ] `/health/live` dan `/health/ready` aktif tanpa `HEALTHCHECK` berbasis shell.
- [ ] `HostOptions.ShutdownTimeout` lebih rendah daripada `terminationGracePeriodSeconds` orkestrator.
- [ ] Topologi lokal (`sql`, `redis`, `rabbitmq`, `inventory`, `yarp`, `minierp-api`) terdaftar di `MiniErp.AppHost`.

---

← [41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) →
