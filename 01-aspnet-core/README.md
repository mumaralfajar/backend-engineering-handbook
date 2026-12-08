# Track ASP.NET Core (C#)

> **Profil industri:** Korporasi Microsoft-centric, asuransi, multifinance, manufaktur, kesehatan · **Capstone:** [Mini ERP Manufaktur](capstone-erp-manufaktur/README.md) · **Baseline:** .NET 10 LTS, C# 14, ASP.NET Core 10

Track ini membawa Anda dari nol, bahkan jika Anda belum pernah menulis C#, sampai mampu membangun, menguji, dan men-deploy backend ASP.NET Core yang siap production. Semua bagian bisa dipelajari tanpa membaca track Spring Boot atau NestJS.

---

## Apa itu ASP.NET Core

**ASP.NET Core** adalah framework open source dari Microsoft untuk membangun aplikasi web dan backend di atas platform .NET: REST API, gRPC service, aplikasi real-time, sampai halaman web server-side. Bahasa utamanya adalah **C#**, bahasa berorientasi objek dengan static typing yang dikompilasi ke Intermediate Language (IL), lalu dijalankan oleh runtime .NET (CLR) dengan JIT compiler.

### Sejarah singkat

Memahami sejarahnya penting, karena di lapangan Anda akan bertemu kode dari berbagai era:

| Tahun | Peristiwa |
|---|---|
| 2002 | ASP.NET (Web Forms) dirilis bersama **.NET Framework 1.0**. Hanya berjalan di Windows dan IIS. |
| 2009–2012 | ASP.NET MVC dan ASP.NET Web API hadir. Era ini juga banyak memakai WCF dan ASMX untuk web service. |
| 2016 | **ASP.NET Core 1.0** dan .NET Core 1.0 dirilis: ditulis ulang, modular, berjalan di Windows, Linux, dan macOS. |
| 2019 | .NET Framework 4.8 menjadi versi besar terakhir .NET Framework. Fitur baru hanya masuk ke .NET (Core). |
| 2020 | .NET 5 menyatukan nama platform: kata "Core" dihapus dari nama runtime, tetapi nama **ASP.NET Core** tetap dipakai. |
| 2020–kini | Rilis tahunan setiap November. Versi genap adalah **LTS** (didukung 3 tahun), versi ganjil **STS**. Minimal APIs hadir sejak .NET 6 (2021). |
| Nov 2025 | **.NET 10 LTS** dan C# 14 dirilis. Ini baseline track ini. |
| Nov 2026 | .NET 11 (STS) dirilis. Fitur pentingnya dibahas di callout *Yang baru di versi berikutnya*. |

### Posisi di ekosistem .NET

ASP.NET Core adalah satu bagian dari ekosistem yang lebih besar. Di sekitarnya ada **EF Core** (ORM resmi), **Aspire** (orkestrasi local development dan cloud-native, sebelumnya bernama .NET Aspire), **SignalR** (real-time), **YARP** (reverse proxy), dan library `Microsoft.Extensions.*` untuk dependency injection, configuration, logging, resilience, sampai AI. Karena semuanya dirancang oleh tim yang sama, integrasinya erat dan konvensinya konsisten.

> [!NOTE]
> Anggapan bahwa .NET itu "Windows-only" sudah usang sejak 2016. ASP.NET Core berjalan di Linux container, di-deploy ke Kubernetes, dan selama bertahun-tahun konsisten berada di jajaran atas TechEmpower Framework Benchmarks (proyek ini di-archive pada 2026). Di track ini, aplikasi akan kita jalankan di container Linux sejak Bagian V.

---

## Profil industri dan peran pekerjaan

Di Indonesia, ASP.NET Core paling sering dijumpai di:

- **Korporasi Microsoft-centric**: perusahaan yang sudah memakai Windows Server, Active Directory atau Microsoft Entra ID, Microsoft 365, dan SQL Server. Memilih .NET untuk aplikasi internal adalah keputusan yang wajar bagi mereka.
- **Asuransi dan multifinance**: sistem polis, klaim, pengajuan kredit, penagihan angsuran, dan integrasi dengan mitra.
- **Manufaktur dan distribusi**: ERP, sistem gudang, produksi, dan integrasi dengan mesin atau sistem pabrik. Domain ini menjadi studi kasus capstone track ini.
- **Kesehatan**: sistem informasi rumah sakit dan klinik, termasuk integrasi dengan platform SATUSEHAT.

Beberapa nuansa yang perlu Anda ketahui:

- **Banyak sistem lama masih berbasis .NET Framework** (Web Forms, WCF, ASMX). Memigrasikannya ke .NET modern adalah pekerjaan yang sering muncul di lowongan kerja. Karena itu ada [modul khusus modernisasi legacy](bagian-6-integrasi/48-integrasi-dan-modernisasi-legacy/README.md).
- **Pembagian industri ini kecenderungan, bukan aturan.** Ada bank dan instansi pemerintah yang memakai .NET, dan ada perusahaan manufaktur yang memakai Java.
- Pola umum di perusahaan seperti ini: aplikasi internal dengan banyak form dan approval, laporan yang di-export ke Excel atau PDF, integrasi dengan sistem pihak ketiga, dan login memakai akun kantor (SSO).

Peran yang biasa diisi lulusan track ini:

| Peran | Fokus pekerjaan |
|---|---|
| Backend Developer .NET | Membangun REST API, logika bisnis, dan akses data dengan EF Core |
| Full-stack Developer .NET | Backend ASP.NET Core ditambah UI internal (Razor Pages, Blazor, atau SPA) |
| Software Engineer ERP/sistem internal | Modul purchasing, inventory, produksi, keuangan, dan workflow approval |
| Integration Engineer | Integrasi dengan pajak, bank, mitra, dan sistem legacy |
| Platform/DevOps Engineer (jalur lanjutan) | Container, CI/CD, Azure, Kubernetes, dan observability |

---

## Apa yang Anda kuasai di akhir track

Setelah menyelesaikan seluruh bagian dan capstone, Anda mampu:

1. Menulis C# modern (C# 14) dengan benar: OOP, generics, nullable reference types, LINQ, pattern matching, dan async/await dengan `CancellationToken`.
2. Membangun REST API dengan Controllers maupun Minimal APIs, lengkap dengan validasi, ProblemDetails (RFC 9457), versioning, dan dokumentasi OpenAPI.
3. Merancang akses data dengan EF Core dan Dapper di SQL Server: migration, mencegah N+1, transaksi, optimistic concurrency dengan `rowversion`, dan idempotency key.
4. Mengamankan API dengan ASP.NET Core Identity, JWT, dan OIDC (Microsoft Entra ID, Keycloak), termasuk otorisasi berbasis policy dan resource.
5. Menulis unit test dan integration test (xUnit, `WebApplicationFactory`, Testcontainers) yang berjalan otomatis di CI.
6. Menerapkan caching (HybridCache, Redis), background job, messaging (RabbitMQ, Azure Service Bus) dengan outbox pattern, dan HTTP client yang resilient.
7. Memilih arsitektur yang tepat (Clean Architecture, Vertical Slice, modular monolith, DDD, CQRS) dan menjelaskan trade-off-nya.
8. Men-deploy aplikasi sebagai container ke Kubernetes dan Azure Container Apps dengan CI/CD GitHub Actions serta observability berbasis OpenTelemetry.
9. Mengintegrasikan aplikasi dengan layanan Indonesia (simulasi Coretax/e-Faktur, SATUSEHAT), memodernisasi sistem .NET Framework, dan menambahkan fitur AI dengan Microsoft.Extensions.AI.
10. Menyelesaikan capstone Mini ERP Manufaktur sebagai portofolio yang bisa Anda tunjukkan saat wawancara kerja.

---

## Stack dan versi

Versi persis dicek ulang di awal setiap fase penulisan. Prinsipnya: runtime memakai versi LTS sesuai praktik production.

| Aspek | Pilihan di track ini | Dokumentasi resmi |
|---|---|---|
| Runtime | .NET 10 LTS (.NET 11 STS sebagai sisipan) | [What's new in .NET 10](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-10/overview) |
| Bahasa | C# 14 | [What's new in C# 14](https://learn.microsoft.com/dotnet/csharp/whats-new/csharp-14) |
| Framework | ASP.NET Core 10: Controllers dan Minimal APIs | [ASP.NET Core](https://learn.microsoft.com/aspnet/core/) |
| Build dan package | dotnet CLI, NuGet, Central Package Management | [.NET CLI](https://learn.microsoft.com/dotnet/core/tools/) · [NuGet](https://learn.microsoft.com/nuget/) |
| IDE | VS Code + C# Dev Kit, JetBrains Rider, atau Visual Studio | [C# di VS Code](https://code.visualstudio.com/docs/csharp/get-started) |
| Database | SQL Server | [SQL Server](https://learn.microsoft.com/sql/sql-server/) |
| Data access | EF Core 10, Dapper | [EF Core](https://learn.microsoft.com/ef/core/) · [Dapper](https://github.com/DapperLib/Dapper) |
| Cache | HybridCache, Redis | [HybridCache](https://learn.microsoft.com/aspnet/core/performance/caching/hybrid) · [Redis](https://redis.io/docs/) |
| Messaging | RabbitMQ, Azure Service Bus | [RabbitMQ](https://www.rabbitmq.com/docs) · [Service Bus](https://learn.microsoft.com/azure/service-bus-messaging/) |
| Background job | `BackgroundService`, Hangfire, Quartz.NET | [Hosted services](https://learn.microsoft.com/aspnet/core/fundamentals/host/hosted-services) · [Hangfire](https://docs.hangfire.io/) · [Quartz.NET](https://www.quartz-scheduler.net/documentation/) |
| Auth | ASP.NET Core Identity, JWT, Microsoft Entra ID, Keycloak | [Security](https://learn.microsoft.com/aspnet/core/security/) · [Entra ID](https://learn.microsoft.com/entra/identity-platform/) · [Keycloak](https://www.keycloak.org/documentation) |
| HTTP client dan resilience | `IHttpClientFactory`, Microsoft.Extensions.Http.Resilience (Polly) | [HTTP resilience](https://learn.microsoft.com/dotnet/core/resilience/http-resilience) |
| Real-time dan GraphQL | SignalR, Hot Chocolate | [SignalR](https://learn.microsoft.com/aspnet/core/signalr/introduction) · [Hot Chocolate](https://chillicream.com/docs/hotchocolate/) |
| gRPC dan gateway | Grpc.AspNetCore, YARP | [gRPC](https://learn.microsoft.com/aspnet/core/grpc/) · [YARP](https://learn.microsoft.com/aspnet/core/fundamentals/servers/yarp/yarp-overview) |
| Testing | xUnit, `WebApplicationFactory`, Testcontainers, NSubstitute | [xUnit](https://xunit.net/) · [Integration test](https://learn.microsoft.com/aspnet/core/test/integration-tests) · [Testcontainers](https://dotnet.testcontainers.org/) |
| Observability | OpenTelemetry, Serilog, Aspire Dashboard | [OpenTelemetry .NET](https://opentelemetry.io/docs/languages/dotnet/) · [Serilog](https://serilog.net/) |
| Local dev | Aspire 13 | [aspire.dev](https://aspire.dev/) |
| Cloud | Azure: Container Apps, Azure SQL, Service Bus, Key Vault; azd dan Bicep | [Container Apps](https://learn.microsoft.com/azure/container-apps/) · [azd](https://learn.microsoft.com/azure/developer/azure-developer-cli/) |
| AI/LLM | Microsoft.Extensions.AI, Microsoft Agent Framework | [Microsoft.Extensions.AI](https://learn.microsoft.com/dotnet/ai/microsoft-extensions-ai) · [Agent Framework](https://learn.microsoft.com/agent-framework/) |
| Legacy | .NET Framework → .NET 10, CoreWCF, strangler fig dengan YARP | [Upgrade ke .NET](https://learn.microsoft.com/dotnet/core/porting/) · [CoreWCF](https://github.com/CoreWCF/CoreWCF) |

> [!WARNING]
> **Jebakan:** beberapa library .NET populer sudah berubah ke lisensi komersial, misalnya MediatR, AutoMapper, MassTransit v9, dan FluentAssertions v8. Jalur utama materi ini memakai alternatif open source atau implementasi sendiri. Library tersebut tetap dibahas sebagai catatan karena Anda akan menemukannya di codebase yang sudah ada. Selalu cek lisensi sebelum menambahkan package ke project kantor.

---

## Peta track

| Bagian | Modul | Estimasi | Fase penulisan |
|---|---|---|---|
| [00 · Fondasi bersama](../00-fondasi/README.md) (lintas track) | 10 | ±43 jam | 1 |
| [I · Bahasa dari nol (C#)](bagian-1-bahasa-csharp/README.md) | 16 (01–16) | ±69 jam | 2 |
| [II · Fondasi framework](bagian-2-fondasi-framework/README.md) | 9 (17–25) | ±45 jam | 3 |
| [III · Production-ready](bagian-3-production-ready/README.md) | 9 (26–34) | ±54 jam | 4 |
| [IV · Arsitektur](bagian-4-arsitektur/README.md) | 7 (35–41) | ±54 jam | 5 |
| [V · DevOps & operasi](bagian-5-devops/README.md) | 5 (42–46) | ±33 jam | 6 |
| [VI · Integrasi](bagian-6-integrasi/README.md) | 3 (47–49) | ±24 jam | 7 |
| [VII · Topik khusus track](bagian-7-topik-khusus/README.md) | 4 (50–53) | ±23 jam | 7 |
| [Capstone · Mini ERP Manufaktur](capstone-erp-manufaktur/README.md) | 5 milestone (M1–M5) | ±90 jam | 3–7 |
| **Total** | 63 modul (10 fondasi + 53 track) + capstone | **±435 jam** (±392 jam tanpa fondasi) | |

Estimasi mencakup membaca, mengetik ulang contoh, dan mengerjakan latihan. Daftar modul lengkap beserta cakupannya ada di [SILABUS](../SILABUS.md).

### Peta belajar

```mermaid
flowchart LR
    F[00 · Fondasi bersama] --> B1[I · Bahasa C#]
    B1 --> B2[II · Fondasi framework]
    B2 --> M1([M1 · Domain inti & persistence])
    M1 --> B3[III · Production-ready]
    B3 --> M2([M2 · Security, testing, messaging])
    M2 --> B4[IV · Arsitektur]
    B4 --> M3([M3 · Modular monolith & service gRPC])
    M3 --> B5[V · DevOps & operasi]
    B5 --> M4([M4 · Container, CI/CD, deploy])
    M4 --> B6[VI · Integrasi]
    B6 --> B7[VII · Topik khusus]
    B7 --> M5([M5 · Integrasi lokal, legacy, AI, hardening])
```

Node kotak adalah bagian materi, node berujung bulat adalah milestone capstone. Setiap milestone dikerjakan setelah bagian sebelumnya selesai, sehingga capstone tumbuh bersama kemampuan Anda.

---

## Cara belajar track ini

### Urutan yang disarankan

1. **Fondasi dulu, secukupnya.** Kalau Anda sudah paham HTTP, SQL, Git, dan Docker, baca cepat modul fondasi dan kerjakan latihannya saja. Kalau belum, jangan dilewati: F05 (desain REST API) dan F06 (SQL) dipakai terus sepanjang track.
2. **Bagian I sampai II berurutan.** Jangan lompat ke ASP.NET Core sebelum nyaman dengan C#. Banyak kebingungan di dependency injection dan EF Core sebenarnya berasal dari pemahaman interface, generics, dan async yang belum kuat.
3. **Kerjakan milestone capstone tepat setelah bagiannya.** Di sinilah materi berubah dari "paham" menjadi "bisa".
4. **Bagian VII bersifat pendalaman.** Modul 53 (Razor Pages dan Blazor SSR) bersifat opsional; ambil modul ini kalau pekerjaan Anda menuntut UI internal.

### Tips khusus C# dan ASP.NET Core

- **Aktifkan nullable reference types sejak hari pertama** dan perlakukan warning sebagai error. Kebiasaan ini mencegah banyak `NullReferenceException` di production.
- **Async sampai ujung.** Jangan memanggil `.Result` atau `.Wait()` pada `Task` di kode ASP.NET Core. Teruskan `CancellationToken` dari endpoint sampai ke query database.
- **Pahami lifetime DI** (Singleton, Scoped, Transient) sebelum menulis service. Captive dependency, yaitu service Singleton yang memegang service Scoped sehingga service Scoped itu ikut hidup selamanya, adalah bug yang sulit dilacak.
- **Lihat SQL yang dihasilkan EF Core.** Aktifkan logging query sejak awal agar Anda sadar kapan terjadi N+1.
- **Biasakan membaca dokumentasi di learn.microsoft.com.** Pilih versi ASP.NET Core 10 di pemilih versi agar contoh yang Anda baca sesuai baseline.
- **Pakai `dotnet` CLI walaupun Anda memakai IDE.** Perintah yang sama dipakai di CI/CD, jadi Anda tidak bergantung pada tombol di IDE tertentu.

> [!TIP]
> Ketik ulang contoh kode, jangan copy-paste. Error compiler yang muncul karena salah ketik justru melatih Anda membaca pesan error C#, keterampilan yang dipakai setiap hari.

### Contoh rencana belajar

Dengan total ±435 jam (termasuk fondasi dan capstone):

| Waktu per minggu | Perkiraan durasi | Cocok untuk |
|---|---|---|
| 5 jam | ±87 minggu (±20 bulan) | Sambil bekerja penuh waktu, tempo santai |
| 10 jam | ±44 minggu (±10 bulan) | Sambil bekerja, konsisten di malam hari dan akhir pekan |
| 20 jam | ±22 minggu (±5 bulan) | Belajar intensif atau persiapan pindah karier |

Contoh untuk 10 jam per minggu: fondasi selesai dalam ±1 bulan, Bagian I dalam ±7 minggu, lalu Bagian II beserta M1 dalam ±6 minggu. Kalau Anda pernah memakai bahasa lain, durasi Bagian I bisa jauh lebih pendek.

---

## Prasyarat dan tools

Tidak ada prasyarat pemrograman. Anda cukup bisa memakai komputer dan bersedia mengetik perintah di terminal. Lingkungan utama materi adalah **Windows 11** dengan PowerShell; perintah bash ditampilkan bila berbeda.

Tools khusus track ini:

- **.NET 10 SDK** (SDK versi lain boleh terpasang berdampingan; `global.json` dipakai untuk mengunci versi per project).
- **IDE:** VS Code + C# Dev Kit, JetBrains Rider, atau Visual Studio.
- **Docker Desktop** untuk menjalankan database, cache, message broker, Keycloak, dan stack observability secara lokal.
- **Tool tambahan** yang dipasang saat modulnya tiba, misalnya `dotnet-ef`, Azure CLI, Azure Developer CLI (`azd`), dan `kubectl`.

Langkah instalasi lengkap ada di [panduan setup](../SETUP.md). Infrastruktur bersama dijalankan dari folder [infra](../infra/README.md) memakai Docker Compose; untuk track ini gunakan profile **`aspnet`** (SQL Server, Redis, RabbitMQ, Azurite, dan Mailpit). Keycloak, stack observability, dan Aspire Dashboard punya profile terpisah (`keycloak`, `observability`, `aspire`) yang Anda tambahkan saat modulnya tiba, misalnya `docker compose --profile aspnet --profile keycloak up -d`. Detail service dan perintahnya dijelaskan di README folder tersebut.

> [!IMPORTANT]
> **Di production:** connection string dan secret tidak pernah disimpan di `appsettings.json` yang di-commit. Selama development, materi ini memakai User Secrets dan file `.env` lokal; di production memakai Azure Key Vault dengan Managed Identity.

---

## Capstone: Mini ERP Manufaktur

Capstone track ini adalah ERP mini untuk sebuah pabrik furnitur fiktif. Fiturnya mencakup master data (item, satuan atau UoM/unit of measure, daftar bahan atau BOM/bill of materials, gudang, supplier, customer), purchasing dengan approval bertingkat, inventory multi-gudang dengan valuasi moving average dan stok opname, produksi berbasis work order dan perencanaan kebutuhan material (MRP) sederhana sebagai job malam, serta sales sampai invoice dan faktur pajak lewat simulasi Coretax. Aplikasi dilengkapi jurnal otomatis untuk piutang dan utang usaha (AR/AP), SSO Microsoft Entra ID, dashboard real-time dengan SignalR, import/export Excel, dan laporan PDF. Di tahap akhir, Anda menambahkan copilot ERP berbasis tool calling dan ekstraksi data invoice supplier dari PDF. Capstone juga melatih modernisasi: integrasi dengan service WCF lama lewat strangler fig, dan ekstraksi modul Inventory menjadi service gRPC dengan Minimal APIs.

Spesifikasi lengkap dan pembagian milestone: [capstone-erp-manufaktur/README.md](capstone-erp-manufaktur/README.md).

---

## Navigasi

- [Beranda materi](../README.md)
- [Silabus lengkap](../SILABUS.md)
- [00 · Fondasi bersama](../00-fondasi/README.md)
- Mulai track: [Bagian I · Bahasa dari nol (C#)](bagian-1-bahasa-csharp/README.md)
