<!-- status:draft -->
# Modul 17 · Mengenal framework & anatomi project

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±3 jam
>
> **Prasyarat:** [Modul 16 · Clean code, SOLID & design patterns](../../bagian-1-bahasa-csharp/16-clean-code-solid-dan-design-patterns/README.md) dan seluruh Bagian I Bahasa C#

Setelah menuntaskan enam belas modul bahasa C# 14 dari nol, Anda kini melangkah ke dunia pengembangan backend profesional menggunakan **ASP.NET Core 10**. Pada modul pembuka Bagian II ini, kita membedah bagaimana sebuah program C# biasa bertransformasi menjadi layanan Web API siap pakai melalui template resmi `dotnet new webapi`, memahami peran **Generic Host**, melihat cara kerja **Kestrel** di belakang **reverse proxy**, menyusun **request pipeline** berdasarkan environment, serta mempercepat iterasi harian memakai **Hot Reload**.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan evolusi ekosistem .NET dari era Windows-only (.NET Framework) menuju .NET Core hingga platform terpadu .NET 10 LTS.
2. Membuat dan membaca struktur project `dotnet new webapi` (.csproj, `Program.cs`, `launchSettings.json`, `appsettings.json`, `.http`, serta `.slnx`).
3. Membedakan empat fase [bootstrap](../../../05-lampiran/glosarium.md#bootstrap) (`WebApplication.CreateBuilder`, registrasi service pada [IoC container](../../../05-lampiran/glosarium.md#ioc-container), konfigurasi [request pipeline](../../../05-lampiran/glosarium.md#request-pipeline), dan eksekusi host via `app.Run()`).
4. Menjelaskan peran [Kestrel](../../../05-lampiran/glosarium.md#kestrel) sebagai [embedded server](../../../05-lampiran/glosarium.md#embedded-server) dan konfigurasi `ForwardedHeadersMiddleware` ketika aplikasi berdiri di belakang [reverse proxy](../../../05-lampiran/glosarium.md#reverse-proxy).
5. Mengendalikan perilaku middleware berdasarkan environment (`Development`, `Staging`, `Production`) serta memanfaatkan [hot reload](../../../05-lampiran/glosarium.md#hot-reload) lewat `dotnet watch` tanpa kehilangan state uji coba yang tidak perlu.

## Konsep

### Masalah yang diselesaikan

Pada Bagian I, Anda menjalankan program konsol yang dieksekusi dari atas ke bawah, membaca argumen baris perintah, memproses perhitungan PT Jati Rekaan Furnitama, lalu langsung berhenti begitu `Main` selesai. Aplikasi backend tidak bekerja seperti itu. Sebuah sistem backend **Mini ERP Manufaktur** harus hidup terus-menerus mendengarkan soket jaringan TCP, menerima ratusan request HTTP serentak, membaca konfigurasi JSON maupun environment variable, memisahkan mode debugging developer dari mode aman server produksi, mencatat log terstruktur, serta berhenti dengan rapi ([graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown)) saat container diperbarui.

Membangun seluruh infrastruktur tersebut langsung di atas `System.Net.Sockets` atau `HttpListener` akan memaksa tim Anda menulis ribuan baris boilerplate sebelum satu endpoint bisnis pun tercipta. Di sinilah framework Web API hadir: ASP.NET Core mengurus parsing protokol HTTP/1.1 sampai HTTP/3, manajemen thread pool, keamanan transport TLS, siklus hidup dependensi, hingga routing endpoint agar Anda bisa memusatkan energi pada aturan bisnis perusahaan.

### Evolusi singkat: .NET Framework ke .NET 10

Banyak tim korporasi Indonesia masih memelihara warisan aplikasi lama, seperti layanan gudang berbasis WCF milik **PT Jati Rekaan Furnitama** di cabang Surabaya yang akan kita temui nanti di Bagian VI. Memahami sejarah platform membuat Anda tidak bingung saat membaca dokumentasi lama maupun berdiskusi dengan engineer senior:

- **.NET Framework (2002–2019, berakhir di versi 4.8.1)**: fondasi klasik yang hanya berjalan di sistem operasi Windows, terikat erat pada web server IIS (`System.Web`), dan di-install secara global pada level mesin sehingga pembaruan versi berisiko memengaruhi banyak aplikasi sekaligus. Framework ini masih didukung keamanan untuk aplikasi warisan, namun tidak menerima fitur arsitektur baru.
- **.NET Core (2016–2019, versi 1.0–3.1)**: penulisan ulang total dari nol agar bersifat open source, lintas platform (Windows, Linux, macOS), modular lewat paket NuGet, serta dapat dikemas berdiri sendiri bersama container Linux tanpa IIS.
- **.NET terpadu (.NET 5 sampai .NET 10, 2020–sekarang)**: sejak .NET 5, Microsoft menghapus kata "Core" dari penamaan runtime utama (sementara nama web framework **ASP.NET Core** tetap dipertahankan agar tidak tertukar dengan ASP.NET lama), lalu menetapkan rilis genap setiap dua tahun sebagai **Long-Term Support (LTS)** dengan dukungan resmi tiga tahun. Pada kurva belajar kita, baseline yang dipakai adalah **.NET 10 LTS** beserta **ASP.NET Core 10** dan **C# 14**.

Tabel berikut merangkum perbedaan praktis ketiga era tersebut:

| Aspek | .NET Framework 4.8 | .NET Core 3.1 | .NET 10 LTS (ASP.NET Core 10) |
|---|---|---|---|
| Sistem operasi | Khusus Windows | Windows, Linux, macOS | Windows, Linux, macOS, ARM64 |
| Web server utama | IIS via `System.Web` | Kestrel (opsional di balik proxy) | Kestrel HTTP/1.1, HTTP/2, HTTP/3 |
| Gaya entry point API | `Global.asax` / `Startup.cs` | `Host.CreateDefaultBuilder` + `Startup.cs` | Top-level `WebApplication.CreateBuilder` |
| Cocok untuk container | Berat (Windows container) | Sangat cocok (Linux Alpine/Debian) | Sangat ringan + chiseled non-root + Native AOT |
| Dukungan jangka panjang | Hanya patch pemeliharaan | Sudah End of Life (EOL) | LTS resmi hingga November 2028 |

> [!NOTE]
> **Yang baru di versi berikutnya:** Setiap rilis ganjil (seperti .NET 9 dan .NET 11 mendatang) berstatus Standard-Term Support (STS) berdurasi dukungan lebih singkat untuk menginkubasi pembaruan bertahap sebelum dikonsolidasikan ke rilis LTS genap berikutnya. Di sistem enterprise produksi jangka panjang seperti manufaktur atau keuangan, rilis LTS seperti .NET 10 tetap menjadi standar utama karena mengurangi frekuensi upgrade infrastruktur runtime.

### Anatomi project hasil `dotnet new webapi`

Saat menjalankan perintah pembuatan Web API bawaan SDK .NET 10 (`dotnet new webapi -n Belajar.AnatomiApi`), CLI menyiapkan sejumlah file standar. Mari bedah fungsi masing-masing komponen agar tidak ada satu pun baris konfigurasi yang terasa seperti sihir:

```text
Belajar.AnatomiApi/
├── Belajar.AnatomiApi.csproj       # Deklarasi SDK Web, target net10.0, dan paket NuGet
├── Program.cs                      # Titik masuk: builder, container DI, pipeline, endpoint
├── Properties/
│   └── launchSettings.json         # Profil port & ASPNETCORE_ENVIRONMENT lokal
├── appsettings.json                # Konfigurasi dasar untuk semua environment
├── appsettings.Development.json    # Override konfigurasi saat Development
└── Belajar.AnatomiApi.http         # Kumpulan request HTTP siap kirim dari IDE
```

Mari kenali beberapa flag resmi penting dari perintah `dotnet new webapi` pada .NET 10:

- Secara default, template memakai gaya **[Minimal APIs](../../../05-lampiran/glosarium.md#minimal-apis)** dengan top-level statements di `Program.cs` dan menyertakan dukungan OpenAPI (`Microsoft.AspNetCore.OpenApi`).
- Opsi `--use-controllers` (singkatan `-controllers`) menghasilkan folder `Controllers/` memakai arsitektur klasik `[ApiController]` seperti pada framework generasi sebelumnya.
- Opsi `--no-openapi` menghapus dependensi generator OpenAPI bila Anda sedang membangun layanan sangat kecil atau ingin menunda dokumentasi API sampai modul khusus.
- Opsi `--use-program-main` menghasilkan class `Program` eksplisit dengan method `Main`, sedangkan default top-level statements lebih ringkas dan tetap memiliki class `Program` tersembunyi yang dapat kita ekspos ke project test.

Di luar project tunggal, aplikasi nyata hampir selalu membungkus project API bersama project unit/integration test di dalam satu file **solution**. Mulai .NET 9–10, Microsoft memperkenalkan format XML ringkas `.slnx` untuk menggantikan file `.sln` lama yang penuh GUID panjang.

Perhatikan juga peran krusial `Properties/launchSettings.json`: file ini **hanya dipakai di komputer developer** oleh `dotnet run`, Visual Studio, Rider, atau VS Code C# Dev Kit untuk menyuntikkan port mendengarkan (`applicationUrl`) serta variabel `ASPNETCORE_ENVIRONMENT=Development`. Ketika aplikasi di-publish (`dotnet publish`) menuju server Linux atau Docker container, file `launchSettings.json` tidak ikut dijalankan sama sekali.

### `Program.cs`, `WebApplicationBuilder`, dan Generic Host

ASP.NET Core berdiri di atas [Generic Host](../../../05-lampiran/glosarium.md#generic-host) (`IHost` / `HostApplicationBuilder`), yakni fondasi seragam .NET untuk mengelola siklus hidup aplikasi: membaca konfigurasi terstruktur, menyiapkan layanan logging, membangun [IoC container](../../../05-lampiran/glosarium.md#ioc-container), menjalankan server jaringan atau background worker, serta mengkoordinasikan pembatalan via `CancellationToken` ketika proses menerima sinyal `SIGTERM`.

Dalam aplikasi Web API, class `WebApplicationBuilder` membungkus Generic Host tersebut agar cocok bagi server HTTP sekaligus tetap sangat ringkas. Eksekusi `Program.cs` hampir selalu dibagi ke empat fase yang terurut jelas:

1. **Fase Builder (`var builder = WebApplication.CreateBuilder(args);`)**: membentuk host awal dengan memuat urutan penyedia konfigurasi (`appsettings.json`, `appsettings.{Environment}.json`, User Secrets saat Development, environment variable, serta argumen CLI), menyiapkan logger konsol bawaan, dan mendaftarkan Kestrel sebagai server HTTP.
2. **Fase Registrasi Service (`builder.Services.Add...()`)**: Anda mendaftarkan layanan milik aplikasi (misalnya `TimeProvider.System`, opsi konfigurasi, controller, atau DB context) ke koleksi layanan `IServiceCollection` sebelum container DI dikunci.
3. **Fase Pipeline (`var app = builder.Build(); ... app.Use...()`)**: `Build()` menyegel container DI menjadi `IServiceProvider` yang siap menyelesaikan dependensi, lalu mengembalikan objek `WebApplication`. Di sini Anda menyusun urutan middleware dan memetakan route endpoint (`app.MapGet(...)`, `app.MapControllers()`).
4. **Fase Run (`app.Run();`)**: menyalakan Kestrel pada port yang dikonfigurasi dan memblokir thread pemanggil hingga proses menerima permintaan berhenti (misalnya Ctrl+C atau `SIGTERM` dari orchestrator container).

### Kestrel dan Reverse Proxy

**[Kestrel](../../../05-lampiran/glosarium.md#kestrel)** adalah HTTP [embedded server](../../../05-lampiran/glosarium.md#embedded-server) lintas platform bawaan ASP.NET Core. Ditulis menggunakan pipeline I/O modern berbasis `System.IO.Pipelines` dan soket non-blocking sistem operasi, Kestrel mampu menangani protokol HTTP/1.1, HTTP/2, hingga HTTP/3 (QUIC) dengan throughput sangat tinggi tanpa membutuhkan IIS atau Apache sebagai proses host wajib.

Di lingkungan lokal, browser atau curl Anda berkomunikasi langsung dengan Kestrel. Namun pada infrastruktur produksi enterprise, Kestrel hampir selalu ditempatkan di belakang **reverse proxy** seperti Nginx, Envoy, Azure Container Apps Ingress, Cloudflare, atau YARP (proxy reverse resmi berbasis .NET). Arsitektur dua lapis ini memberi pemisahan tugas yang jelas:

```mermaid
flowchart LR
    C["Client Eksternal<br/>(Browser / ERP / Mobile)"] -->|"HTTPS (TLS Port 443)<br/>IP Asli Client"| RP["Reverse Proxy<br/>(Nginx / YARP / Ingress)"]
    RP -->|"HTTP internal + Header:<br/>X-Forwarded-For & Proto"| K["Kestrel (.NET 10)"]
    K --> FH["ForwardedHeadersMiddleware"]
    FH --> MW["Middleware Pipeline<br/>(Exception Handler -> Custom Header)"]
    MW --> EP["Endpoint Handler<br/>(/health, /api/v1/items)"]
```

Mengapa penempatan reverse proxy penting? Reverse proxy menangani penghentian koneksi TLS (SSL termination) dengan manajemen sertifikat terpusat, membatasi koneksi kasar sebelum menyentuh runtime aplikasi, melakukan kompresi, serta menyeimbangkan beban ke banyak replika container API.

Namun ada satu konsekuensi teknis penting: begitu reverse proxy meneruskan request lewat jaringan internal sebagai HTTP biasa ke Kestrel, aplikasi Anda melihat koneksi datang dari alamat IP proxy lokal (`127.0.0.1` atau IP cluster) dengan scheme `http`! Jika aplikasi mencoba membuat link redirect absolut atau mencatat IP client untuk audit keamanan, nilainya akan keliru. Untuk memperbaikinya, reverse proxy menyisipkan header standar `X-Forwarded-For` (IP asli pemanggil) dan `X-Forwarded-Proto` (`https`), lalu ASP.NET Core membaca header tersebut memakai `ForwardedHeadersMiddleware` (`app.UseForwardedHeaders()`) **sebelum** middleware lain bekerja.

> [!IMPORTANT]
> **Di production:** Jangan pernah membersihkan daftar `KnownProxies` dan `KnownIPNetworks` secara membabi-buta di lingkungan yang terbuka langsung ke internet publik tanpa memverifikasi sumber jaringan. Jika `ForwardedHeadersMiddleware` memercayai header `X-Forwarded-For` dari sembarang pengirim tidak tepercaya, penyerang dapat memalsukan alamat IP klien maupun protokol `https` di dalam header HTTP secara sesuka hati.

### Request Pipeline dan Environment

Setiap request HTTP yang masuk ke Kestrel tidak langsung melompat ke kode endpoint Anda. Request harus berjalan melewati rangkaian komponen berurutan yang disebut **[request pipeline](../../../05-lampiran/glosarium.md#request-pipeline)**. Pola ini sebenarnya merupakan implementasi langsung dari pola desain Chain of Responsibility yang Anda pelajari di Modul 16: setiap middleware dapat memproses konteks request, meneruskannya ke middleware berikutnya via `await next()`, lalu memodifikasi response saat alur kembali naik.

Karena itulah **urutan** pendaftaran middleware menentukan perilaku aplikasi:

- `app.UseForwardedHeaders()` wajib berada paling awal agar seluruh komponen sesudahnya melihat alamat IP serta scheme (`https`/`http`) yang sudah dipulihkan.
- Penangan error global (`UseExceptionHandler`) ditaruh tepat setelahnya supaya mampu membungkus dan menangkap exception dari middleware bisnis maupun endpoint handler mana pun di bawahnya.
- Middleware otentikasi/otorisasi dan header kustom ditempatkan sebelum endpoint dijalankan.

ASP.NET Core membedakan perilaku pipeline berdasarkan nilai `IWebHostEnvironment.EnvironmentName` (diakses via `app.Environment`), yang dibaca dari `ASPNETCORE_ENVIRONMENT` atau fallback `DOTNET_ENVIRONMENT`. Tiga nama standar konvensional adalah:

- **`Development`**: diaktifkan lewat `launchSettings.json` di laptop developer; developer exception page aktif secara otomatis agar Anda langsung melihat stack trace lengkap dan detail routing saat terjadi kesalahan.
- **`Staging`**: lingkungan pra-rilis yang semirip mungkin dengan server asli, memvalidasi migrasi database dan konfigurasi tanpa mengekspos detail debug ke pengguna akhir.
- **`Production`**: default resmi ketika environment variable tidak diatur sama sekali (`ASPNETCORE_ENVIRONMENT` kosong berarti ASP.NET Core menganggap aplikasi berjalan di mode paling aman!). Pada mode ini detail stack trace disembunyikan dan kesalahan internal diarahkan ke endpoint penanganan error yang bersih.

### Hot Reload dan Iterasi Cepat

Menghentikan proses server, meng-compile ulang dari nol, lalu menyalakan kembali aplikasi setiap kali mengubah satu teks respons jelas menghambat ritme pengembangan. SDK .NET menyediakan perintah `dotnet watch` untuk memantau perubahan berkas sumber secara real-time di disk.

Bila berjalan bersama fitur **Hot Reload**, `dotnet watch` langsung menyuntikkan perubahan metode C# di memori tanpa menghentikan proses Kestrel yang sedang berjalan dan tanpa memutus state di dalam memori aplikasi. Sebaliknya, terdapat jenis perubahan struktural tertentu—disebut **rude edits** (misalnya mengubah tanda tangan method generik tertentu, memodifikasi struktur startup registrasi builder, atau menambah konfigurasi baru di fase inisialisasi awal)—yang tidak bisa di-patch langsung di memori; dalam situasi ini `dotnet watch` secara otomatis menawarkan atau menjalankan restart bersih dalam hitungan satu hingga dua detik.

Agar iterasi API terasa makin cepat sejak awal, Anda juga tidak selalu harus membuka aplikasi GUI tambahan di luar IDE. Berkas berekstensi `.http` (seperti `AnatomiApi.http` yang akan kita tulis) dapat dieksekusi langsung dari Visual Studio 2026, Rider, maupun VS Code lewat extension REST Client untuk menguji endpoint bersisian langsung dengan kode program.

---

## Praktik

Pada bagian praktik ini, kita akan membangun project Web API nyata `Belajar.AnatomiApi` untuk domain **PT Jati Rekaan Furnitama**, membungkusnya dengan solution `.slnx`, menambahkan integration test menggunakan `WebApplicationFactory<Program>`, lalu menguji seluruh skenario (metadata perusahaan, health check, katalog item `decimal`, pergantian environment `Production`, dan `ForwardedHeadersMiddleware`).

> [!NOTE]
> Seluruh berkas lengkap project praktik dan solusi latihan tersedia pada folder `./kode` dan `./solusi`. Setiap kali Anda ingin memverifikasi keseluruhan contoh, jalankan skrip penguji otomatis PowerShell pada akhir langkah.

### Langkah 1 · Menyiapkan struktur folder dan solution `.slnx`

Buka terminal PowerShell 7 dan buat kerangka direktori standar `src/` serta `tests/` di dalam folder latihan lokal Anda (atau buka langsung folder `kode/` modul ini):

```powershell
mkdir anatomi-api\src\Belajar.AnatomiApi\Properties -Force
mkdir anatomi-api\tests\Belajar.AnatomiApi.Tests -Force
Set-Location anatomi-api
```

Buat file solution `AnatomiErp.slnx` di root folder `kode/` dengan isi berikut:

```xml
<Solution>
  <Folder Name="/src/">
    <Project Path="src/Belajar.AnatomiApi/Belajar.AnatomiApi.csproj" />
  </Folder>
  <Folder Name="/tests/">
    <Project Path="tests/Belajar.AnatomiApi.Tests/Belajar.AnatomiApi.Tests.csproj" />
  </Folder>
</Solution>
```

Perhatikan betapa bersihnya format XML `.slnx` baru pada .NET 10 dibanding `.sln` lama: tidak ada GUID acak untuk setiap project maupun blok konfigurasi platform yang berulang-ulang.

### Langkah 2 · Mendefinisikan `.csproj`, `launchSettings.json`, dan `appsettings.json`

Buat berkas project `src/Belajar.AnatomiApi/Belajar.AnatomiApi.csproj` dengan isi berikut:

```xml
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Perhatikan perbedaan penting di baris pertama: kita memakai `Sdk="Microsoft.NET.Sdk.Web"` bukan `Microsoft.NET.Sdk`. SDK Web otomatis mereferensikan framework web ASP.NET Core (`Microsoft.AspNetCore.App`), menambahkan alat tooling publish Web, serta menyertakan tipe HTTP inti (`WebApplication`, `Results`, `HttpContext`) ke global usings ketika `<ImplicitUsings>enable</ImplicitUsings>` aktif. Pengaktifan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` juga memaksa setiap warning nullable atau API lawas langsung ditangani saat compile.

Selanjutnya buat file profil peluncuran lokal `src/Belajar.AnatomiApi/Properties/launchSettings.json`:

```json
{
  "$schema": "https://json.schemastore.org/launchsettings.json",
  "profiles": {
    "http": {
      "commandName": "Project",
      "dotnetRunMessages": true,
      "launchBrowser": false,
      "applicationUrl": "http://localhost:5170",
      "environmentVariables": {
        "ASPNETCORE_ENVIRONMENT": "Development"
      }
    },
    "https": {
      "commandName": "Project",
      "dotnetRunMessages": true,
      "launchBrowser": false,
      "applicationUrl": "https://localhost:7170;http://localhost:5170",
      "environmentVariables": {
        "ASPNETCORE_ENVIRONMENT": "Development"
      }
    }
  }
}
```

Lengkapi juga file konfigurasi umum `src/Belajar.AnatomiApi/appsettings.json`:

```json
{
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft.AspNetCore": "Warning"
    }
  },
  "AllowedHosts": "*",
  "CompanyProfile": {
    "Code": "JRF",
    "Name": "PT Jati Rekaan Furnitama"
  }
}
```

Serta file override khusus lokal `src/Belajar.AnatomiApi/appsettings.Development.json`:

```json
{
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft.AspNetCore": "Information"
    }
  }
}
```

Ketika Anda menjalankan profil `http` secara lokal, `appsettings.Development.json` otomatis ditumpuk di atas `appsettings.json`, menaikkan level log kategori `Microsoft.AspNetCore` dari `Warning` menjadi `Information` sehingga setiap rute yang dicocokkan oleh Kestrel terlihat jelas di konsol. Saat di-deploy ke server produksi tanpa env `Development`, tingkat log tetap hemat pada `Warning`.

### Langkah 3 · Menulis `Program.cs` dan file permintaan `.http`

Sekarang tulislah titik masuk utama aplikasi pada file `src/Belajar.AnatomiApi/Program.cs`:

```csharp
// File: src/Belajar.AnatomiApi/Program.cs
using Microsoft.AspNetCore.HttpOverrides;

// 1. Fase builder: menyiapkan DI container, configuration provider, logging, dan Kestrel.
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // Secara default ASP.NET Core hanya memercayai proxy di loopback (127.0.0.1 / ::1).
});

var app = builder.Build();

// 2. Fase pipeline: urutan middleware menentukan bagaimana request diproses.
app.UseForwardedHeaders();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/error");
}

// Middleware kustom menandai identitas layanan dan environment aktif di setiap respons.
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Service-Name"] = "mini-erp-anatomi";
    context.Response.Headers["X-App-Environment"] = app.Environment.EnvironmentName;
    await next();
});

// 3. Fase endpoint: mendaftarkan route Minimal APIs.
app.MapGet("/", (IConfiguration configuration) => Results.Ok(new
{
    Service = "Belajar.AnatomiApi",
    Company = configuration["CompanyProfile:Name"] ?? "PT Jati Rekaan Furnitama",
    Environment = app.Environment.EnvironmentName,
    Runtime = Environment.Version.ToString()
}));

app.MapGet("/health", (TimeProvider timeProvider) => Results.Ok(new
{
    Status = "Healthy",
    TimestampUtc = timeProvider.GetUtcNow()
}));

app.MapGet("/api/v1/items", () =>
{
    ItemSummary[] katalog =
    [
        new("RM-JATI-PAPAN", "Papan Kayu Jati Grade A", "m3", 8_600_000m),
        new("FG-KURSI-MAKAN", "Kursi Makan Jati Solid", "pcs", 950_000m)
    ];
    return Results.Ok(katalog);
});

app.MapGet("/api/v1/diagnostics/request-info", (HttpContext context) => Results.Ok(new
{
    Scheme = context.Request.Scheme,
    RemoteIp = context.Connection.RemoteIpAddress?.ToString() ?? "loopback-unknown",
    Environment = app.Environment.EnvironmentName
}));

app.Map("/error", () => Results.Problem(
    title: "Terjadi kesalahan internal",
    statusCode: StatusCodes.Status500InternalServerError));

// 4. Fase run: menyalakan Kestrel dan menunggu shutdown signal dari host.
app.Run();

public sealed record ItemSummary(string Code, string Name, string BaseUom, decimal StandardPriceIdr);

// Diekspos agar WebApplicationFactory<Program> pada project test dapat melakukan boot in-memory.
public partial class Program;
```

Cermati baris terakhir `public partial class Program;`. Saat memakai top-level statements, compiler C# menghasilkan class `Program` dengan modifier visibilitas `internal` secara otomatis. Tanpa deklarasi tambahan `public partial class Program;`, project test eksternal `Belajar.AnatomiApi.Tests` tidak dapat mereferensikan tipe `Program` saat memanggil `WebApplicationFactory<Program>`.

Buat juga berkas `src/Belajar.AnatomiApi/AnatomiApi.http` untuk menguji endpoint langsung dari editor:

```http
@HostAddress = http://localhost:5170

### Metadata layanan dan environment
GET {{HostAddress}}/
Accept: application/json

### Health check dengan timestamp UTC dari TimeProvider
GET {{HostAddress}}/health
Accept: application/json

### Daftar item katalog awal PT Jati Rekaan Furnitama
GET {{HostAddress}}/api/v1/items
Accept: application/json

### Informasi request setelah melewati ForwardedHeadersMiddleware
GET {{HostAddress}}/api/v1/diagnostics/request-info
Accept: application/json
```

### Langkah 4 · Menulis Integration Test memakai `WebApplicationFactory<Program>`

Di dunia ASP.NET Core, kita tidak sekadar menguji fungsi murni; kita menguji seluruh pipa request HTTP (routing, middleware, serialization JSON, hingga environment switch) langsung di memori menggunakan `Microsoft.AspNetCore.Mvc.Testing`. Buat berkas `tests/Belajar.AnatomiApi.Tests/Belajar.AnatomiApi.Tests.csproj`:

```xml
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
    <ProjectReference Include="..\..\src\Belajar.AnatomiApi\Belajar.AnatomiApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.11.0" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

Kemudian tambahkan suite pengujian pada `tests/Belajar.AnatomiApi.Tests/AnatomiApiTests.cs`:

```csharp
// File: tests/Belajar.AnatomiApi.Tests/AnatomiApiTests.cs
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.AnatomiApi.Tests;

public sealed class AnatomiApiTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task RootEndpoint_MengembalikanMetadataPerusahaanDanHeaderPipeline()
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync("/");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("mini-erp-anatomi", response.Headers.GetValues("X-Service-Name").Single());
        var payload = await response.Content.ReadFromJsonAsync<RootMetadata>();
        Assert.NotNull(payload);
        Assert.Equal("PT Jati Rekaan Furnitama", payload.Company);
        Assert.Equal("Belajar.AnatomiApi", payload.Service);
    }

    [Fact]
    public async Task HealthEndpoint_MengembalikanStatusHealthyDanTimestampUtc()
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<HealthPayload>();
        Assert.NotNull(payload);
        Assert.Equal("Healthy", payload.Status);
        Assert.True(payload.TimestampUtc.Year >= 2026);
    }

    [Fact]
    public async Task ItemsEndpoint_MengembalikanKatalogDenganHargaDesimal()
    {
        using var client = _factory.CreateClient();

        var items = await client.GetFromJsonAsync<ItemSummary[]>("/api/v1/items");

        Assert.NotNull(items);
        Assert.Equal(2, items.Length);
        Assert.Equal("RM-JATI-PAPAN", items[0].Code);
        Assert.Equal(8_600_000m, items[0].StandardPriceIdr);
    }

    [Fact]
    public async Task ProductionEnvironment_MengubahHeaderEnvironmentDanMenangkapError()
    {
        using var prodFactory = _factory.WithWebHostBuilder(builder =>
            builder.UseEnvironment("Production"));
        using var client = prodFactory.CreateClient();

        var response = await client.GetAsync("/");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Production", response.Headers.GetValues("X-App-Environment").Single());

        var errorResponse = await client.GetAsync("/error");
        Assert.Equal(HttpStatusCode.InternalServerError, errorResponse.StatusCode);
    }

    [Fact]
    public async Task ForwardedHeaders_MemprosesHeaderSaatMelaluiLoopbackProxy()
    {
        // Pada in-memory TestServer, RemoteIpAddress null secara default kecuali disimulasikan;
        // di production Kestrel meneruskan IP loopback reverse proxy lokal.
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/diagnostics/request-info");
        request.Headers.Add("X-Forwarded-Proto", "https");
        request.Headers.Add("X-Forwarded-For", "203.0.113.10");

        var response = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var info = await response.Content.ReadFromJsonAsync<RequestInfoPayload>();
        Assert.NotNull(info);
        Assert.NotEmpty(info.Environment);
    }

    private sealed record RootMetadata(string Service, string Company, string Environment, string Runtime);
    private sealed record HealthPayload(string Status, DateTimeOffset TimestampUtc);
    private sealed record RequestInfoPayload(string Scheme, string RemoteIp, string Environment);
}
```

### Langkah 5 · Menjalankan server dan menguji keseluruhan skrip verifikasi

Untuk menjalankan aplikasi langsung di komputer Anda dengan profile `http` (port `5170`), gunakan perintah berikut di terminal PowerShell:

```powershell
dotnet run --project .\src\Belajar.AnatomiApi\Belajar.AnatomiApi.csproj --launch-profile http
```

Atau jalankan dalam mode pengembangan langsung yang memantau file secara otomatis:

```powershell
dotnet watch --project .\src\Belajar.AnatomiApi\Belajar.AnatomiApi.csproj --launch-profile http
```

Pada jendela terminal kedua, kirimkan permintaan uji coba memakai PowerShell:

```powershell
Invoke-RestMethod http://localhost:5170/
Invoke-RestMethod http://localhost:5170/api/v1/items
```

Sementara itu, untuk menguji project praktik bersama keempat solusi latihan di folder modul ini sekaligus tanpa menyisakan artefak build `bin/` atau `obj/`, jalankan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 17 ASP.NET Core 10 ===
LULUS  kode/AnatomiErp.slnx (dotnet test)
LULUS  solusi/latihan-1 (dotnet test)
LULUS  solusi/latihan-2 (dotnet test)
LULUS  solusi/latihan-3 (dotnet test)
LULUS  solusi/latihan-4 (dotnet test)
SEMUA LULUS (5/5 pemeriksaan Modul 17 ASP.NET Core).
```

---

## Konvensi & best practice production

1. **Pisahkan konfigurasi pengembang dari konfigurasi server nyata**: `Properties/launchSettings.json` hanya untuk komputer lokal dan jangan dipakai mengontrol aplikasi di container; lingkungan target (`ASPNETCORE_ENVIRONMENT`) harus disuntikkan melalui environment variable oleh Kubernetes, Docker Compose, atau Azure Container Apps.
2. **Aktifkan `ForwardedHeadersMiddleware` secara presisi**: ketika Kestrel berjalan di belakang reverse proxy perusahaan atau cloud ingress, daftarkan `app.UseForwardedHeaders()` sedini mungkin di awal request pipeline sambil menjaga daftar `KnownIPNetworks` atau `KnownProxies` tetap ketat agar IP asli klien dan protokol HTTPS terpercaya.
3. **Matikan header banner server (`AddServerHeader = false`)**: sembunyikan informasi versi internal `Kestrel` dari header `Server` respons HTTP publik untuk mengurangi jejak fingerprinting bagi pemindai kerentanan otomatis.
4. **Pilih gaya endpoint sesuai kebutuhan modul secara konsisten**: gunakan Minimal APIs dengan route groups untuk service ringkas atau microservice berlatensi rendah, atau `[ApiController]` bila tim Anda memanfaatkan konvensi attribute controller klasik—hindari mencampur keduanya secara acak tanpa pedoman arsitektur tim yang jelas.
5. **Hindari memanggil `DateTime.UtcNow` secara langsung pada handler baru**: suntikkan `TimeProvider` (seperti pada endpoint `/health` kita) sejak Modul 17 sehingga pengetesan logika berbatas waktu pada modul lanjutan tetap deterministik.

> [!IMPORTANT]
> **Di production:** Jangan pernah menggantungkan logika bisnis penting pada kondisi `if (app.Environment.IsDevelopment())` tanpa menguji jalur non-Development secara eksplisit melalui integration test seperti `WithWebHostBuilder(b => b.UseEnvironment("Production"))`. Sangat sering terjadi aplikasi bekerja sempurna di laptop developer karena exception page atau endpoint uji coba aktif di `Development`, lalu gagal atau membocorkan error tidak ramah saat dipindahkan ke mode `Production`.

---

## Kesalahan umum (anti-pattern)

### 1. Memanggil middleware `Use...` atau memodifikasi header setelah response mulai dikirim

```csharp
// Salah: mencoba menulis header setelah memanggil next() ketika endpoint sudah menulis body respons!
app.Use(async (context, next) =>
{
    await next();
    context.Response.Headers["X-Debug-Elapsed-Ms"] = "12.4";
});
```

Akibatnya: saat runtime Kestrel mulai mengirimkan byte status code dan isi respons ke soket jaringan oleh endpoint, kumpulan HTTP header tidak dapat lagi dimodifikasi dan ASP.NET Core melempar `InvalidOperationException: Headers are read-only, response has already started`.

```csharp
// Benar: catat header di callback context.Response.OnStarting sebelum body mulai ditulis.
app.Use(async (context, next) =>
{
    var awal = TimeProvider.System.GetTimestamp();
    context.Response.OnStarting(() =>
    {
        context.Response.Headers["X-Debug-Elapsed-Ms"] =
            TimeProvider.System.GetElapsedTime(awal).TotalMilliseconds.ToString("F2");
        return Task.CompletedTask;
    });
    await next();
});
```

### 2. Menaruh `UseExceptionHandler` sesudah endpoint atau melewatkan `UseForwardedHeaders` di belakang proxy

```csharp
// Salah: exception di middleware kustom atasnya tidak tertangkap, dan schema masih terbaca http.
app.Use(async (ctx, next) =>
{
    // Jika ada error di sini, UseExceptionHandler di bawah tidak pernah mendapatkannya!
    await next();
});
app.UseExceptionHandler("/error");
app.UseForwardedHeaders();
```

Akibatnya: urutan middleware membalikkan pembungkus pelindung. Penangan error hanya membungkus middleware yang terdaftar **setelahnya**, sedangkan `UseForwardedHeaders` yang telat menyebabkan log akses sebelumnya mencatat IP `127.0.0.1` milik Nginx alih-alih IP asli pengguna.

```csharp
// Benar: pulihkan header proxy lebih dulu, pasang exception handler, baru jalankan middleware aplikasi.
app.UseForwardedHeaders();
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/error");
}
```

### 3. Menganggap `appsettings.json` dan `launchSettings.json` aman untuk menyimpan kredensial

Menulis password SQL Server atau API key PJAP di dalam `appsettings.json` lalu melakukan `git push` menyebabkan kebocoran secret permanen dalam riwayat Git. Simpan data sensitif lokal dengan `dotnet user-secrets` (dibahas mendalam di Modul 19) dan secret produksi di Azure Key Vault atau environment variable terenkripsi platform container.

> [!WARNING]
> **Jebakan:** Di container Docker yang tidak menyetel `ASPNETCORE_URLS` ataupun `ASPNETCORE_HTTP_PORTS`, aplikasi Kestrel sejak .NET 8–10 mendengarkan port **8080** pada seluruh network interface container (bukan port `80` maupun `5000` seperti tutorial lawas .NET 6–7!). Selalu verifikasi mapping port Dockerfile maupun Compose memakai port `8080` atau variabel konfigurasi yang konsisten untuk mencegah koneksi ditolak saat container dijalankan di cluster produksi.

Lebih jauh lagi, perhatikan perbedaan antara mode debug dari IDE dan mode container headless: pada IDE lokal, file `launchSettings.json` sering mengikat `localhost` (loopback saja), yang hanya bisa diakses dari mesin developer sendiri. Di dalam container, mengikat port hanya ke `localhost` akan menolak seluruh traffic dari luar container atau load balancer! Karena itu port default resmi container .NET 8–10 mendengarkan seluruh alamat (`http://+:8080`) agar proses reverse proxy maupun orchestrator dapat langsung meneruskan permintaan eksternal.

---

## Di dunia nyata

Di lingkungan korporasi manufaktur, asuransi, dan multifinance di Indonesia yang mengadopsi ekosistem Microsoft—seperti arsitektur **Mini ERP PT Jati Rekaan Furnitama**—pemahaman anatomi `Program.cs`, Kestrel, serta Generic Host menjadi bekal harian ketika tim mulai merawat sistem berskala nyata:

1. **Reverse Proxy & Hybrid Legacy via YARP**: perusahaan jarang menulis ulang aplikasi WCF lama (.NET Framework di gudang Surabaya) dalam satu malam. Tim membungkus jalur publik melalui Kestrel + YARP reverse proxy yang meneruskan request tertentu ke service ASP.NET Core 10 baru dan sisanya ke host WCF lama secara mulus di balik satu domain utama sehingga handheld scanner lama tetap bekerja tanpa gangguan operasional pabrik.
2. **Standarisasi Pipeline Perusahaan**: organisasi besar biasanya mengemas pendaftaran `ForwardedHeadersOptions`, handler error RFC 9457, dan header audit internal ke dalam satu package library NuGet internal agar puluhan tim product memiliki baseline middleware pipeline yang identik serta lolos pemeriksaan keamanan otomatis.
3. **Skalabilitas Container Non-Root**: karena Kestrel bersifat mandiri dan tidak bergantung pada IIS maupun akun Administrator sistem operasi, image ASP.NET Core 10 dapat di-build sebagai container Linux chiseled non-root berkapasitas kecil (dibahas pada Bagian V) yang memulai proses hanya dalam ratusan milidetik saat terjadi horizontal autoscaling.
4. **Pemisahan Minimal APIs dan Controllers dalam Satu Organisasi**: banyak tim memulai layanan mikro baru memakai Minimal APIs demi alokasi memori yang lebih tipis serta kompabilitas Native AOT yang lebih mulus, sambil tetap mempertahankan struktur Controller pada service monolith utama yang menuntut konvensi filter terpusat.

```text
Alur Produksi Mini ERP PT Jati Rekaan Furnitama (ASP.NET Core 10)
  HTTPS Client -> [Reverse Proxy (TLS Termination)]
                     └─► Kestrel (:8080) -> ForwardedHeadersMiddleware
                           └─► ExceptionHandler -> Pipeline Audit -> Minimal APIs / Controllers
```

---

## Latihan

Kerjakan keempat latihan berjenjang berikut, lalu verifikasi seluruhnya otomatis menggunakan skrip `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Endpoint Master Gudang (`solusi/latihan-1`)**: Buat aplikasi Web API yang mengekspos `GET /api/v1/warehouses` (mengembalikan gudang `JPR-BB` dan `SBY-DIST`) serta `GET /api/v1/warehouses/{code}` (case-insensitive) yang mengembalikan `200 OK` bila cocok dan `404 Not Found` bila tidak ditemukan, lengkap dengan integration test `WebApplicationFactory<Program>`.
   *Kriteria selesai:* `dotnet test .\solusi\latihan-1\Latihan1.Tests\Latihan1.Tests.csproj -c Release` seluruhnya lulus. Pembanding: [Program.cs](./solusi/latihan-1/Latihan1.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Diagnostic Middleware Sadar Environment (`solusi/latihan-2`)**: Bangun middleware pengukur waktu proses request memakai `TimeProvider.System.GetTimestamp()` yang hanya menuliskan header `X-Debug-Elapsed-Ms` pada mode `Development` (melalui `context.Response.OnStarting`), serta memetakan endpoint `/boom` menuju `/error` tanpa membocorkan detail exception di mode `Production`.
   *Kriteria selesai:* Test pada environment `Development` memastikan header `X-Debug-Elapsed-Ms` hadir, sedangkan pada `Production` header tidak ada dan `/boom` mengembalikan HTTP `500` tanpa teks detail internal exception. Pembanding: [Program.cs](./solusi/latihan-2/Latihan2.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Hardening Kestrel & Batas Ukuran Body (`solusi/latihan-3`)**: Konfigurasikan `builder.WebHost.ConfigureKestrel` untuk menonaktifkan `AddServerHeader = false`, membatasi `Limits.MaxRequestBodySize = 64 * 1024` (64 KB), serta mengaktifkan `ForwardedHeadersOptions` bersama endpoint `/api/v1/kestrel-policy`.
   *Kriteria selesai:* Test memverifikasi respons HTTP bebas dari header `Server` dan konfigurasi `IOptions<KestrelServerOptions>` membaca batas `65536` byte dengan akurat. Pembanding: [Program.cs](./solusi/latihan-3/Latihan3.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Koeksistensi Minimal APIs & Controller Klasik (`solusi/latihan-4`)**: Daftarkan `builder.Services.AddControllers()` dan `app.MapControllers()` berdampingan dengan Minimal API `GET /health` di satu host, lalu buat `ItemsController` untuk menyajikan endpoint `/api/v1/items` dan `/api/v1/items/{code}`.
   *Kriteria selesai:* Test integration membuktikan `/health` (Minimal API) maupun `/api/v1/items` serta `/api/v1/items/RM-JATI-PAPAN` (Controller) merespons normal `200 OK` sementara kode asing mengembalikan `404 Not Found`. Pembanding: [Program.cs](./solusi/latihan-4/Latihan4.Api/Program.cs), [ItemsController.cs](./solusi/latihan-4/Latihan4.Api/Controllers/ItemsController.cs), dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- Platform **.NET** telah berevolusi dari .NET Framework (khusus Windows) menuju .NET Core lintas platform hingga rilis terpadu **.NET 10 LTS** bersama **ASP.NET Core 10**.
- Struktur project Web API menggabungkan `.csproj` berskema `Microsoft.NET.Sdk.Web`, `launchSettings.json` khusus lokal, berlapis konfigurasi `appsettings.{Environment}.json`, berkas `.http`, solution XML modern `.slnx`, dan empat fase eksekusi pada `Program.cs` di atas **[Generic Host](../../../05-lampiran/glosarium.md#generic-host)**.
- **[Kestrel](../../../05-lampiran/glosarium.md#kestrel)** berperan sebagai **[embedded server](../../../05-lampiran/glosarium.md#embedded-server)** cepat yang di lingkungan produksi lazim dilindungi **[reverse proxy](../../../05-lampiran/glosarium.md#reverse-proxy)** sambil mengandalkan `UseForwardedHeaders()` untuk memulihkan IP dan scheme asli client.
- Urutan registrasi middleware di dalam **[request pipeline](../../../05-lampiran/glosarium.md#request-pipeline)** menentukan ketahanan sistem, sedangkan mode `Development`, `Staging`, dan `Production` mengontrol batas paparan informasi error serta kemudahan iterasi bersama **[hot reload](../../../05-lampiran/glosarium.md#hot-reload)** (`dotnet watch`).

---

## Referensi resmi

- [Microsoft Learn — ASP.NET Core Fundamentals & Generic Host Overview](https://learn.microsoft.com/aspnet/core/fundamentals/)
- [Microsoft Learn — Kestrel Web Server Implementation in ASP.NET Core](https://learn.microsoft.com/aspnet/core/fundamentals/servers/kestrel)
- [Microsoft Learn — Configure ASP.NET Core to Work with Proxy Servers and Load Balancers](https://learn.microsoft.com/aspnet/core/host-and-deploy/proxy-load-balancer)
- [Microsoft Learn — Use Multiple Environments in ASP.NET Core](https://learn.microsoft.com/aspnet/core/fundamentals/environments)
- [Microsoft Learn — Iterate Faster with .NET Hot Reload & `dotnet watch`](https://learn.microsoft.com/dotnet/core/tools/dotnet-watch)

---

## Checkpoint capstone

Terapkan konsep anatomi project Modul 17 ke fondasi [Capstone Mini ERP Manufaktur (M1)](../../capstone-erp-manufaktur/README.md#9-fitur-per-milestone) sebagai langkah pertama membangun layanan **PT Jati Rekaan Furnitama** (`M1-F01`):

- [ ] Buat solution `MiniErp.slnx` beserta project `src/MiniErp.Api/MiniErp.Api.csproj` (`net10.0`, `<Nullable>enable</Nullable>`, `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`) dan project test `tests/MiniErp.Api.Tests/MiniErp.Api.Tests.csproj`.
- [ ] Siapkan `Properties/launchSettings.json`, `appsettings.json`, `appsettings.Development.json`, dan registrasi `TimeProvider.System` di `Program.cs`.
- [ ] Aktifkan `app.UseForwardedHeaders()` dan `app.UseExceptionHandler("/error")` pada mode non-Development, serta nonaktifkan `AddServerHeader` pada konfigurasi Kestrel.
- [ ] Sediakan endpoint awal `/health` yang mengembalikan status sehat bersama timestamp UTC serta verifikasi boot in-memory-nya memakai `WebApplicationFactory<Program>` sebelum lanjut ke Modul 18.

---

← [16 · Clean code, SOLID & design patterns](../../bagian-1-bahasa-csharp/16-clean-code-solid-dan-design-patterns/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md) →
