<!-- status:draft -->
# Modul 18 · Dependency Injection & IoC

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 17 · Mengenal framework & anatomi project](../17-mengenal-framework-dan-anatomi-project/README.md)

Di Modul 17 kita sudah mengenal empat fase bootstrap `Program.cs`, tetapi sejauh itu endpoint masih meng-inject `TimeProvider` dan `IConfiguration` secara bawaan saja. Begitu aplikasi **Mini ERP PT Jati Rekaan Furnitama** mulai berisi puluhan layanan pembelian, stok gudang, pajak, dan pengiriman notifikasi, Anda harus memahami bagaimana **[IoC container](../../../05-lampiran/glosarium.md#ioc-container)** ASP.NET Core membuat objek, mengatur masa hidup (`Singleton`, `Scoped`, `Transient`), memblokir bug fatal **captive dependency**, membedakan implementasi lewat **keyed services**, dan menjaga kode tetap bersih dari anti-pattern **service locator**.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan hubungan antara prinsip [IoC](../../../05-lampiran/glosarium.md#ioc), pola [dependency injection](../../../05-lampiran/glosarium.md#dependency-injection), peran registrasi `IServiceCollection`, serta resolusi runtime `IServiceProvider`.
2. Memilih serta membuktikan perbedaan ketiga [lifetime](../../../05-lampiran/glosarium.md#lifetime) layanan bawaan .NET (`Singleton`, `Scoped`, dan `Transient`) di dalam satu request HTTP maupun lintas request.
3. Mendeteksi dan memperbaiki jebakan [captive dependency](../../../05-lampiran/glosarium.md#captive-dependency) menggunakan konfigurasi validasi scope (`ValidateScopes`, `ValidateOnBuild`) serta `IServiceScopeFactory`.
4. Mendaftarkan beberapa implementasi interface yang sama dengan [keyed services](../../../05-lampiran/glosarium.md#keyed-services) (`[FromKeyedServices]`) dan merakit dependency kompleks via factory registration.
5. Menolak anti-pattern [service locator](../../../05-lampiran/glosarium.md#service-locator) dengan menerapkan [constructor injection](../../../05-lampiran/glosarium.md#constructor-injection) murni serta menata komposisi registrasi melalui extension method berpola `AddXxx()`.

## Konsep

### Masalah yang diselesaikan

Bayangkan modul Purchasing pada **PT Jati Rekaan Furnitama** membutuhkan `PurchaseRequestService`. Kelas tersebut memerlukan aturan diskon `IPricingRule`, gateway notifikasi `INotificationChannel`, repository SQL `IPurchaseRequestRepository`, dan jam sistem `TimeProvider`. Tanpa container DI, setiap endpoint atau pemanggil harus merakit seluruh pohon objek tersebut secara manual dengan operator `new` di puluhan tempat: `new PurchaseRequestService(new SqlPurchaseRequestRepository(new AppDbContext(options)), new EmailChannel(...), TimeProvider.System)`.

Begitu `EmailChannel` suatu saat memerlukan layanan HTTP client baru di constructor-nya, puluhan baris `new PurchaseRequestService(...)` di seluruh codebase ikut rusak serentak. Terlebih lagi, siapa yang bertanggung jawab memanggil `Dispose()` pada `DbContext` ketika satu request HTTP selesai, atau memastikan satu koneksi pool tetap hidup sebagai singleton tanpa kebocoran data antar pengguna? Container DI di ASP.NET Core memindahkan kendali perakitan dan pembersihan siklus hidup tersebut keluar dari kode bisnis Anda.

### Konsep IoC dan Dependency Injection

Dua istilah ini sering disebut bergantian, padahal merujuk dua tingkat konsep yang berbeda:

- **[IoC (Inversion of Control)](../../../05-lampiran/glosarium.md#ioc)**: adalah prinsip arsitektur tingkat tinggi di mana kode domain Anda **tidak lagi memanggil `new`** untuk menciptakan kolaboratornya maupun mengendalikan kapan kolaborator dihancurkan. Kendali tersebut diserahkan ("dibalikkan") kepada framework host.
- **[Dependency Injection (DI)](../../../05-lampiran/glosarium.md#dependency-injection)**: adalah mekanisme konkret untuk mewujudkan IoC. Di ASP.NET Core, mekanisme utamanya adalah **[constructor injection](../../../05-lampiran/glosarium.md#constructor-injection)**: kelas Anda cukup mendeklarasikan kontrak interface yang dibutuhkan lewat parameter constructor, lalu framework menyuntikkan implementasi nyatanya saat objek dibentuk.

Dalam ekosistem `Microsoft.Extensions.DependencyInjection`, peran dipisah tegas antara dua tipe inti:

1. **`IServiceCollection`** (fase konfigurasi di `builder.Services`): berupa daftar resep registrasi (service descriptors) yang memetakan tipe layanan (`IPricingRule`), tipe implementasi atau fungsi factory, serta lifetime sebelum aplikasi berjalan.
2. **`IServiceProvider`** (fase runtime sesudah `builder.Build()`): adalah engine container yang membaca resep tersebut, menyelesaikan rantai constructor secara rekursif, melacak objek `IDisposable`/`IAsyncDisposable`, dan memanggil `Dispose()` otomatis saat scope berakhir.

Ketika ASP.NET Core membangun pohon dependensi untuk menangani sebuah request HTTP, container bekerja layaknya pabrik otomatis: ia melihat endpoint meminta `TraceInspector`, mendeteksi constructor `TraceInspector` membutuhkan `SingletonTrace`, `ScopedTrace`, serta `TransientTrace`, lalu memeriksa masa hidup tiap descriptor secara berurutan sebelum merakit objek final dan menyuntikkannya dalam hitungan mikrodetik. Apabila satu kontrak memiliki beberapa registrasi tanpa keyed services (misalnya memakai `AddScoped` dua kali untuk interface sama), resolusi tunggal mengembalikan **registrasi terakhir**, sedangkan meminta `IEnumerable<T>` mengembalikan seluruh implementasi yang terdaftar.

Container bawaan Microsoft juga mendukung **open generic registration** (`services.AddScoped(typeof(IRepository<>), typeof(EfRepository<>))`) tanpa harus mendaftarkan puluhan kombinasi tipe entitas satu per satu, serta **`TryAddEnumerable`** agar library plugin dapat menambahkan beberapa validator berbeda untuk interface yang sama secara aman tanpa duplikasi tipe implementasi identik.

> [!NOTE]
> **Yang baru di versi berikutnya:** Sejak era .NET 8–10, container DI bawaan Microsoft tetap sengaja dirancang ringan dan cepat tanpa fitur autowiring berbasis konvensi nama folder atau property injection otomatis, namun diperkaya dengan dukungan **keyed services** bawaan (sebelumnya mengharuskan container pihak ketiga seperti Autofac) serta optimasi resolusi agar kompatibel dengan source generator maupun Native AOT pada rilis .NET modern.

### `IServiceCollection` dan Tiga Lifetime: `Singleton`, `Scoped`, `Transient`

Ketika mendaftarkan layanan ke `builder.Services`, Anda wajib memilih umur hidup ([lifetime](../../../05-lampiran/glosarium.md#lifetime)) yang tepat berdasarkan sifat state dan keamanan concurrency-nya:

| Lifetime | Method Registrasi | Dibuat Berapa Kali? | Kapan Dipakai & Contoh di Mini ERP |
|---|---|---|---|
| **Singleton** | `AddSingleton<T>()` | **Satu instans** untuk seluruh umur hidup aplikasi hingga host berhenti | Layanan **stateless** atau thread-safe mahal dibuat (`TimeProvider.System`, `IConfiguration`, `MemoryCache`, `EmailChannel`) |
| **Scoped** | `AddScoped<T>()` | **Satu instans per request HTTP** (atau per scope manual); dipakai bersama antar service dalam request yang sama | Layanan yang membawa konteks per transaksi/pengguna (`DbContext` EF Core, unit of work, `IPricingRule`, `TraceInspector`) |
| **Transient** | `AddTransient<T>()` | **Instans baru setiap kali** di-resolve oleh constructor atau endpoint mana pun, meski dalam request yang sama | Layanan ringan tanpa state yang tidak boleh berbagi state internal sama sekali (validator ringan, builder sementara, formatter) |

Perhatikan perilaku pembersihan memori otomatis (`IDisposable`): objek `Singleton` baru dibersihkan saat proses `WebApplication` dimatikan, objek `Scoped` dibersihkan tepat setelah request HTTP selesai mengirim respons, dan objek `Transient` yang mengimplementasikan `IDisposable` akan ditahan oleh scope yang membuatnya sampai scope request itu selesai—itulah sebabnya Anda tidak boleh membuat objek `Transient` bertipe `IDisposable` terus-menerus dari root `IServiceProvider` aplikasi karena akan bocor di memori hingga proses mati!

### Captive Dependency dan Scope Validation

Salah satu bug paling licin dan berbahaya pada sistem DI adalah **[captive dependency](../../../05-lampiran/glosarium.md#captive-dependency)**. Kondisi ini terjadi ketika sebuah layanan berumur **lebih panjang** (`Singleton`) langsung menerima layanan berumur **lebih pendek** (`Scoped` atau `DbContext`) lewat parameter constructor-nya.

```mermaid
flowchart LR
    subgraph Salah ["Jebakan Captive Dependency"]
        S1["Singleton Service<br/>(Hidup seumur aplikasi)"] -->|"Menahan selamanya!"| SC1["Scoped DbContext / Trace<br/>(Harusnya per-request)"]
    end

    subgraph Benar ["Solusi Aman via IServiceScopeFactory"]
        S2["Singleton / Background Worker"] -->|"CreateScope() tiap siklus"| FAC["IServiceScopeFactory"]
        FAC --> SC2["Scope Baru -> Scoped Service<br/>(Langsung di-dispose selesai tugas)"]
    end
```

Mengapa kondisi ini fatal? Karena constructor `Singleton` hanya dieksekusi **satu kali** saat aplikasi baru menyala! Layanan `Scoped` yang tertangkap di dalamnya tidak pernah diganti pada request kedua, ketiga, maupun keseribu—membuat koneksi database basi, error concurrency `DbContext` lintas thread bersamaan, dan potensi kebocoran data pengguna A terbaca di request pengguna B!

Untungnya, ASP.NET Core menyediakan fitur **scope validation**. Saat ` ASPNETCORE_ENVIRONMENT=Development`, `WebApplication.CreateBuilder` menyalakan `ValidateScopes = true` dan `ValidateOnBuild = true` secara otomatis. Namun di environment `Staging` maupun `Production`, default bawaan mematikannya demi kecepatan boot tipis! Anda sangat disarankan menyalakan keduanya secara eksplisit lewat:

```csharp
// Pseudo-code, tidak untuk dijalankan
builder.Host.UseDefaultServiceProvider(options =>
{
    options.ValidateScopes = true;
    options.ValidateOnBuild = true;
});
```

Dengan pengaturan tersebut, bila terdapat bug captive dependency maupun constructor yang belum terdaftar, `builder.Build()` (melalui `ValidateOnBuild`) langsung melempar `AggregateException` yang membungkus `InvalidOperationException` tepat pada detik aplikasi start sebelum satu pun request pelanggan menyentuh server. Lalu bagaimana jika sebuah `Singleton` (seperti background job atau monitor audit stok) memang perlu memanggil layanan `Scoped`? Jangan injeksikan layanan `Scoped` itu secara langsung; injeksikan **`IServiceScopeFactory`** (yang berstatus singleton resmi) lalu buka dan tutup scope eksplisit memakai `using var scope = scopeFactory.CreateScope();` di dalam method kerjanya.

Penting juga memahami kapan `ValidateScopes` saja bekerja dibandingkan `ValidateOnBuild`: tanpa `ValidateOnBuild = true`, error captive dependency baru muncul ketika endpoint yang meminta singleton tersebut pertama kali dipanggil di runtime! Menggabungkan `ValidateScopes = true` bersama `ValidateOnBuild = true` memaksa container menyusuri seluruh graf `ServiceDescriptor` sekaligus tepat saat startup agar tidak ada layanan tersembunyi yang lolos uji.

### Keyed Services dan Factory Registration

Dalam proyek nyata **PT Jati Rekaan Furnitama**, satu kontrak interface sering memiliki beberapa strategi implementasi sekaligus. Misalnya `INotificationChannel` punya implementasi untuk `"email"` dan `"whatsapp"`, atau `IFreightCalculator` punya tarif `"reguler"` dan `"ekspres"`. Sebelum .NET 8, membedakan dua implementasi interface yang sama memaksa tim menulis wrapper interface kosong atau mendaftarkan `IEnumerable<INotificationChannel>` lalu memfilter manual di dalam service.

Mulai .NET 8–10, container DI bawaan mendukung **[keyed services](../../../05-lampiran/glosarium.md#keyed-services)**:

- Registrasi memakai `AddKeyedSingleton<INotificationChannel, EmailChannel>("email")` (juga tersedia `AddKeyedScoped` dan `AddKeyedTransient`).
- Konsumsi pada constructor class maupun parameter Minimal APIs cukup menempelkan atribut `[FromKeyedServices("email")] INotificationChannel channel`. Container DI otomatis memilih implementasi berdasar kuncinya dengan tetap menjaga keamanan tipe dan scope validation!

Terkadang sebuah class juga tidak cukup dibuat dengan constructor polos karena perlu membaca angka dari `IConfiguration`, memilih tipe berbeda saat runtime, atau memanggil builder eksternal. Untuk kebutuhan itu kita memakai **factory registration**:

```csharp
// Pseudo-code, tidak untuk dijalankan
services.AddScoped<IPricingRule>(sp =>
{
    var config = sp.GetRequiredService<IConfiguration>();
    var percent = config.GetValue<decimal>("Pricing:DefaultDiscountPercent");
    return new ConfiguredPricingRule(percent);
});
```

Perhatikan perbedaan antara menerima `IServiceProvider sp` di **composition root** (lambda registrasi saat startup) dengan anti-pattern service locator di kelas bisnis: di dalam lambda registrasi pada Modul/Extensions startup, `IServiceProvider` sah dipakai sebagai pabrik perakit objek sehingga kelas bisnis `ConfiguredPricingRule` tetap murni, bersih, dan hanya menerima nilai konfigurasi `decimal discountPercent` lewat constructor-nya!

### Anti-Pattern Service Locator

Pola keliru **[service locator](../../../05-lampiran/glosarium.md#service-locator)** terjadi ketika sebuah kelas domain atau controller menerima `IServiceProvider` langsung di constructor-nya, lalu memanggil `serviceProvider.GetRequiredService<IPolicyThreshold>()` di dalam method bisnis:

- **Menyembunyikan kontrak kelas**: dari tanda tangan constructor `ApprovalService(IServiceProvider sp)`, pembaca maupun `ValidateOnBuild` sama sekali tidak tahu dependensi apa saja yang sebenarnya dipakai method di dalamnya. Error ketergantungan baru meledak di runtime saat branch kode tertentu tersentuh!
- **Merusak kemudahan unit test**: Anda dipaksa membuat tiruan container DI lengkap hanya untuk menguji satu fungsi approval sederhana, alih-alih cukup mengoper fake object langsung ke constructor.

Solusi benarnya selalu **explicit dependencies principle**: minta setiap kolaborator secara jujur di parameter constructor kelas Anda. Jika suatu kelas terasa memiliki terlalu banyak parameter constructor (lebih dari empat atau lima), itu tanda masalah desain SRP (Single Responsibility Principle) yang menuntut pemecahan layanan atau pengenalan Facade dari Modul 16, bukan pembenaran untuk menyembunyikan dependensi memakai `IServiceProvider`.

Selain merusak transparansi constructor, service locator juga melumpuhkan kemampuan alat analisis statis maupun `ValidateOnBuild` untuk mendeteksi layanan yang belum terdaftar. Karena pengambilan objek terjadi lewat pemanggilan generic method di tengah eksekusi fungsi, aplikasi bisa menyala mulus di CI lalu tiba-tiba gagal melempar `InvalidOperationException` berjam-jam kemudian di server produksi saat cabang logika tertentu pertama kali dieksekusi oleh pelanggan.

### Konvensi Extension Method `AddXxx()`

Menumpuk lima puluh baris `builder.Services.AddScoped<...>()` untuk modul Purchasing, Inventory, Production, dan Tax di dalam `Program.cs` akan menjadikan berkas entry point panjang dan sulit dibaca. Konvensi resmi ekosistem .NET adalah mengemas seluruh registrasi milik satu fitur atau library ke dalam **extension method pada `IServiceCollection`** bernama `Add<NamaFitur>(this IServiceCollection services)` yang selalu mengembalikan `IServiceCollection` agar panggilan dapat dirangkai secara berantai (fluent chaining).

Selain `AddScoped`/`AddSingleton`, library modul internal maupun NuGet publik juga rutin memakai keluarga **`TryAdd...`** (`TryAddScoped`, `TryAddSingleton` dari namespace `Microsoft.Extensions.DependencyInjection.Extensions`). Method `TryAdd...` hanya menambahkan registrasi jika interface target **belum pernah didaftarkan sebelumnya**, sehingga aplikasi utama selalu leluasa menimpa implementasi bawaan modul hanya dengan mendaftarkan override terlebih dahulu sebelum memanggil `AddXxx()`.

---

## Praktik

Pada bagian praktik ini, kita membangun aplikasi `Belajar.DiApi` untuk **PT Jati Rekaan Furnitama** guna membuktikan seluruh perilaku IoC container ASP.NET Core 10 secara empiris melalui kode nyata dan suite integration test `DiApiTests.cs`.

> [!NOTE]
> Seluruh berkas kode contoh dan solusi latihan lengkap tersedia pada folder `./kode` dan `./solusi`. Jalankan skrip PowerShell penguji pada akhir bagian untuk memverifikasi keseluruhan contoh dan latihan.

### Langkah 1 · Menyiapkan solution `DiErp.slnx`, `.csproj`, dan `appsettings.json`

Buat struktur direktori `kode/` dan siapkan solution `DiErp.slnx` beserta berkas konfigurasi project:

```xml
<Solution>
  <Folder Name="/src/">
    <Project Path="src/Belajar.DiApi/Belajar.DiApi.csproj" />
  </Folder>
  <Folder Name="/tests/">
    <Project Path="tests/Belajar.DiApi.Tests/Belajar.DiApi.Tests.csproj" />
  </Folder>
</Solution>
```

Simpan manifest `src/Belajar.DiApi/Belajar.DiApi.csproj` berkonfigurasi ketat:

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

Tambahkan konfigurasi tarif diskon default perusahaan pada `src/Belajar.DiApi/appsettings.json`:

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
    "Name": "PT Jati Rekaan Furnitama"
  },
  "Pricing": {
    "DefaultDiscountPercent": 5
  }
}
```

### Langkah 2 · Menyusun layanan lifetime, keyed services, factory registration, dan `AddErpDiDemo()`

Buat berkas `src/Belajar.DiApi/Modules/ErpDiExtensions.cs` untuk memisahkan seluruh definisi layanan dan registrasinya dari `Program.cs`. Perhatikan bahwa `TraceInspector` di-inject sebagai `Scoped`, tetapi ikut menerima `SingletonTrace`, `ScopedTrace`, dan `TransientTrace` lewat constructor supaya dalam satu panggilan HTTP endpoint dapat membandingkan ID instans langsung terhadap instans yang masuk ke `TraceInspector`:

```csharp
// File: src/Belajar.DiApi/Modules/ErpDiExtensions.cs
namespace Belajar.DiApi.Modules;

public sealed class SingletonTrace
{
    public Guid InstanceId { get; } = Guid.NewGuid();
}

public sealed class ScopedTrace
{
    public Guid InstanceId { get; } = Guid.NewGuid();
}

public sealed class TransientTrace
{
    public Guid InstanceId { get; } = Guid.NewGuid();
}

public sealed class TraceInspector(
    SingletonTrace singleton,
    ScopedTrace scoped,
    TransientTrace transient)
{
    public object Read(SingletonTrace directSingleton, ScopedTrace directScoped, TransientTrace directTransient) => new
    {
        SingletonMatches = singleton.InstanceId == directSingleton.InstanceId,
        SingletonId = directSingleton.InstanceId,
        ScopedMatchesWithinRequest = scoped.InstanceId == directScoped.InstanceId,
        ScopedId = directScoped.InstanceId,
        TransientDiffersWithinRequest = transient.InstanceId != directTransient.InstanceId,
        DirectTransientId = directTransient.InstanceId,
        InspectorTransientId = transient.InstanceId
    };
}

public interface INotificationChannel
{
    string ChannelName { get; }
    string FormatMessage(string pesan);
}

public sealed class EmailChannel : INotificationChannel
{
    public string ChannelName => "email";
    public string FormatMessage(string pesan) => $"[EMAIL JRF] {pesan}";
}

public sealed class WhatsAppChannel : INotificationChannel
{
    public string ChannelName => "whatsapp";
    public string FormatMessage(string pesan) => $"[WA JRF] {pesan}";
}

public interface IPricingRule
{
    decimal CalculateNetTotal(decimal grossIdr);
}

public sealed class ConfiguredPricingRule(decimal discountPercent) : IPricingRule
{
    public decimal CalculateNetTotal(decimal grossIdr)
    {
        var factor = 1m - (discountPercent / 100m);
        return Math.Round(grossIdr * factor, 0, MidpointRounding.AwayFromZero);
    }
}

public static class ErpDiServiceCollectionExtensions
{
    public static IServiceCollection AddErpDiDemo(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);

        services.AddSingleton<SingletonTrace>();
        services.AddScoped<ScopedTrace>();
        services.AddTransient<TransientTrace>();
        services.AddScoped<TraceInspector>();

        services.AddKeyedSingleton<INotificationChannel, EmailChannel>("email");
        services.AddKeyedSingleton<INotificationChannel, WhatsAppChannel>("whatsapp");

        // Factory registration membaca konfigurasi dan merakit instance sesuai environment aktif.
        services.AddScoped<IPricingRule>(sp =>
        {
            var configuration = sp.GetRequiredService<IConfiguration>();
            var percent = configuration.GetValue<decimal>("Pricing:DefaultDiscountPercent");
            return new ConfiguredPricingRule(percent);
        });

        return services;
    }
}
```

Cermati pula kelas `ConfiguredPricingRule`: seluruh perhitungan diskon dilakukan menggunakan `decimal` dan pembulatan eksplisit `MidpointRounding.AwayFromZero` sesuai aturan finansial capstone PT Jati Rekaan Furnitama.

### Langkah 3 · Merakit `Program.cs` dengan Validasi Scope Penuh

Sekarang tulis `src/Belajar.DiApi/Program.cs`. Berkat extension method `AddErpDiDemo()`, fase registrasi layanan di `Program.cs` cukup ditulis dalam satu panggilan yang sangat terbaca:

```csharp
// File: src/Belajar.DiApi/Program.cs
using Belajar.DiApi.Modules;

var builder = WebApplication.CreateBuilder(args);

// Aktifkan validasi scope dan verifikasi graf dependensi secara penuh di semua environment.
builder.Host.UseDefaultServiceProvider(options =>
{
    options.ValidateScopes = true;
    options.ValidateOnBuild = true;
});

builder.Services.AddErpDiDemo();

var app = builder.Build();

app.MapGet("/api/v1/lifetimes", (
    SingletonTrace singleton,
    ScopedTrace scoped,
    TransientTrace transient,
    TraceInspector inspector) =>
    Results.Ok(inspector.Read(singleton, scoped, transient)));

app.MapGet("/api/v1/notify/email", (
    [FromKeyedServices("email")] INotificationChannel channel) =>
    Results.Ok(new { Channel = channel.ChannelName, Preview = channel.FormatMessage("PO disetujui") }));

app.MapGet("/api/v1/notify/whatsapp", (
    [FromKeyedServices("whatsapp")] INotificationChannel channel) =>
    Results.Ok(new { Channel = channel.ChannelName, Preview = channel.FormatMessage("PO disetujui") }));

app.MapGet("/api/v1/pricing/quote", (decimal amount, IPricingRule pricingRule) =>
    Results.Ok(new
    {
        GrossIdr = amount,
        NetIdr = pricingRule.CalculateNetTotal(amount)
    }));

app.Run();

public partial class Program;
```

### Langkah 4 · Menulis Integration Test dan Pembuktian Scope Validation

Buat berkas project test `tests/Belajar.DiApi.Tests/Belajar.DiApi.Tests.csproj` beserta pengujian `tests/Belajar.DiApi.Tests/DiApiTests.cs`. Test keempat sengaja menyusun `ServiceCollection` terpisah yang melanggar aturan captive dependency (`BrokenSingletonHoldingScoped` meminta `ScopedTrace`), lalu memverifikasi bahwa `ValidateScopes = true` + `ValidateOnBuild = true` benar-benar menggagalkan startup sebelum error lolos ke runtime:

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
    <ProjectReference Include="..\..\src\Belajar.DiApi\Belajar.DiApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.11.0" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

```csharp
// File: tests/Belajar.DiApi.Tests/DiApiTests.cs
using System.Net;
using System.Net.Http.Json;
using Belajar.DiApi.Modules;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.DiApi.Tests;

public sealed class DiApiTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task Lifetimes_MembedakanSingletonScopedDanTransientDalamDanAntarRequest()
    {
        using var client = _factory.CreateClient();

        var first = await client.GetFromJsonAsync<LifetimeSnapshot>("/api/v1/lifetimes");
        var second = await client.GetFromJsonAsync<LifetimeSnapshot>("/api/v1/lifetimes");

        Assert.NotNull(first);
        Assert.NotNull(second);
        Assert.True(first.SingletonMatches);
        Assert.True(first.ScopedMatchesWithinRequest);
        Assert.True(first.TransientDiffersWithinRequest);

        Assert.Equal(first.SingletonId, second.SingletonId);
        Assert.NotEqual(first.ScopedId, second.ScopedId);
        Assert.NotEqual(first.DirectTransientId, second.DirectTransientId);
    }

    [Fact]
    public async Task KeyedServices_MenyuntikkanChannelEmailDanWhatsappSecaraTerpisah()
    {
        using var client = _factory.CreateClient();

        var email = await client.GetFromJsonAsync<ChannelPayload>("/api/v1/notify/email");
        var wa = await client.GetFromJsonAsync<ChannelPayload>("/api/v1/notify/whatsapp");

        Assert.Equal("email", email?.Channel);
        Assert.Equal("[EMAIL JRF] PO disetujui", email?.Preview);
        Assert.Equal("whatsapp", wa?.Channel);
        Assert.Equal("[WA JRF] PO disetujui", wa?.Preview);
    }

    [Fact]
    public async Task FactoryRegistration_MenghitungDiskonBerdasarkanKonfigurasi()
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync("/api/v1/pricing/quote?amount=1000000");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<QuotePayload>();
        Assert.NotNull(quote);
        Assert.Equal(1_000_000m, quote.GrossIdr);
        Assert.Equal(950_000m, quote.NetIdr);
    }

    [Fact]
    public void ScopeValidation_MenolakCaptiveDependencySaatBuildContainer()
    {
        var services = new ServiceCollection();
        services.AddScoped<ScopedTrace>();
        services.AddSingleton<BrokenSingletonHoldingScoped>();

        var exception = Assert.Throws<AggregateException>(() =>
            services.BuildServiceProvider(new ServiceProviderOptions
            {
                ValidateScopes = true,
                ValidateOnBuild = true
            }));

        Assert.Contains("ScopedTrace", exception.ToString());
    }

    private sealed class BrokenSingletonHoldingScoped(ScopedTrace scoped)
    {
        public Guid ScopedId => scoped.InstanceId;
    }

    private sealed record LifetimeSnapshot(
        bool SingletonMatches,
        Guid SingletonId,
        bool ScopedMatchesWithinRequest,
        Guid ScopedId,
        bool TransientDiffersWithinRequest,
        Guid DirectTransientId,
        Guid InspectorTransientId);

    private sealed record ChannelPayload(string Channel, string Preview);
    private sealed record QuotePayload(decimal GrossIdr, decimal NetIdr);
}
```

Cermati bagaimana keempat skenario pengujian di atas memverifikasi kontrak perilaku DI secara menyeluruh:
- Test pertama melakukan dua permintaan berturut-turut ke `/api/v1/lifetimes` dan membandingkan seluruh ID GUID: `SingletonId` harus tetap identik di kedua permintaan, `ScopedId` harus sama antara handler endpoint dan `TraceInspector` di satu request namun berbeda di request kedua, sedangkan `DirectTransientId` selalu berbeda dari `InspectorTransientId` bahkan di dalam request yang sama.
- Test kedua dan ketiga memverifikasi pemilihan implementasi via `[FromKeyedServices]` (`email` vs `whatsapp`) serta perhitungan diskon `decimal` (`1.000.000` -> `950.000`) dari factory registration berbasis `IConfiguration`.
- Test keempat menguji mekanisme pertahanan container sendiri (`ServiceProviderOptions`), membuktikan `AggregateException` (membungkus `InvalidOperationException`) langsung dilempar pada fase startup jika ada komponen `Singleton` yang nekat memegang komponen `Scoped`.

Selain melihat seluruh test hijau di konsol, biasakan menginspeksi pesan exception asli yang dihasilkan ketika `ValidateOnBuild` menolak graf dependensi Anda. Pesan diagnostik `Microsoft.Extensions.DependencyInjection` menyebutkan nama `ServiceType`, lifetime asal, serta lifetime target yang dilanggar secara sangat terperinci sehingga perbaikan dapat dilakukan dalam hitungan menit tanpa perlu menebak-nebak isi graf objek.

### Langkah 5 · Menjalankan dan Menguji Seluruh Pemeriksaan

Untuk menjalankan aplikasi `Belajar.DiApi` langsung dan mengecek perbedaan GUID lifetime antar request:

```powershell
Set-Location .\kode
dotnet run --project .\src\Belajar.DiApi\Belajar.DiApi.csproj
```

Lalu jalankan penguji otomatis lengkap untuk project contoh serta keempat solusi latihan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 18 ASP.NET Core 10 ===
LULUS  kode/DiErp.slnx (dotnet test)
LULUS  solusi/latihan-1 (dotnet test)
LULUS  solusi/latihan-2 (dotnet test)
LULUS  solusi/latihan-3 (dotnet test)
LULUS  solusi/latihan-4 (dotnet test)
SEMUA LULUS (5/5 pemeriksaan Modul 18 ASP.NET Core).
```

---

## Konvensi & best practice production

1. **Nyalakan `ValidateScopes = true` dan `ValidateOnBuild = true` secara permanen**: biaya pemeriksaan graf DI sekali saat startup hanya beberapa milidetik, sementara manfaatnya mencegah outage tersembunyi akibat dependency lupa didaftarkan atau captive dependency saat deploy ke staging dan production.
2. **Pastikan layanan `Singleton` benar-benar thread-safe atau immutable**: karena satu instans `Singleton` diakses paralel oleh ratusan thread request sekaligus, jangan pernah menaruh `List<T>`, `Dictionary<K,V>` biasa, atau property mutable per transaksi di dalam class `Singleton`. Jika tetap memerlukan cache memori bersama pada singleton, pilih struktur aman konkurensi seperti `ConcurrentDictionary<TKey, TValue>`, `IMemoryCache`, atau tipe koleksi immutable.
3. **Gunakan `Scoped` sebagai default untuk service bisnis yang berkolaborasi dengan database**: `DbContext` EF Core (Modul 23) bersifat `Scoped` dan tidak thread-safe; menyelaraskan repository serta application service sebagai `Scoped` menjaga seluruh operasi dalam satu request HTTP memakai transaksi serta change tracker yang sama secara aman.
4. **Kemas registrasi modul dalam extension method `Add<Modul>()` dengan `TryAdd...`**: saat membangun modul Purchasing atau Inventory di Mini ERP, ekspor satu method publik bersih seperti `services.AddPurchasingModule()` agar `Program.cs` tidak menjadi file ribuan baris dan unit/integration test dapat menukar dependensi tertentu secara modular. Gunakan `TryAddEnumerable` jika sebuah modul menyediakan banyak implementasi validator atau health check yang berjalan bersama-sama.
5. **Hindari memasukkan lambda registrasi raksasa ke dalam `Program.cs`**: pindahkan factory registration yang membaca konfigurasi atau merakit objek kompleks ke folder `Modules/` masing-masing domain. Selain merapikan titik masuk program, pemisahan ini juga mempermudah penulisan unit test khusus untuk memverifikasi kontrak `IServiceCollection` tiap modul secara independen.
6. **Jaga jumlah parameter constructor sebagai indikator kohesi SRP**: apabila sebuah service bisnis membutuhkan tujuh atau delapan dependensi sekaligus, hampir pasti kelas tersebut memikul terlalu banyak tanggung jawab—pecah menjadi layanan kolaborator yang lebih ramping ketimbang beralih ke service locator atau `Lazy<T>` sebagai tambalan.

> [!IMPORTANT]
> **Di production:** Jangan biarkan `ValidateOnBuild` hanya aktif di `Development`! Banyak bug registrasi terjadi justru karena class tertentu baru diaktifkan di profil `Production` (misalnya implementasi payment gateway asli atau background job production yang dilewati saat dev), lalu meledak tiga jam setelah deploy ketika endpoint jarang pakai pertama kali dipanggil pengguna. Mengaktifkan `ValidateScopes = true` dan `ValidateOnBuild = true` tanpa syarat di `UseDefaultServiceProvider` memaksa bug itu gagal seketika saat health check startup container.

---

## Kesalahan umum (anti-pattern)

### 1. Menyuntikkan `DbContext` atau layanan `Scoped` ke `Singleton` (Captive Dependency)

```csharp
// Salah: BackgroundStockChecker berumur Singleton menahan AuditBatchToken berumur Scoped!
builder.Services.AddScoped<AuditBatchToken>();
builder.Services.AddSingleton<BrokenStockChecker>();

public sealed class BrokenStockChecker(AuditBatchToken token)
{
    public Guid Run() => token.BatchId;
}
```

Akibatnya: saat validasi scope mati (seperti konfigurasi default Production jika tidak diaktifkan manual), `token` yang sama dipertahankan selamanya di memori dan dipakai lintas thread bersamaan; bila validasi aktif, `builder.Build()` langsung melempar `AggregateException` berisi `InvalidOperationException`.

```csharp
// Benar: inject IServiceScopeFactory lalu buka scope sementara pada setiap siklus kerja.
public sealed class SafeStockChecker(IServiceScopeFactory scopeFactory)
{
    public Guid Run()
    {
        using var scope = scopeFactory.CreateScope();
        var token = scope.ServiceProvider.GetRequiredService<AuditBatchToken>();
        return token.BatchId;
    }
}
```

### 2. Menggunakan `IServiceProvider` sebagai Service Locator di Service Bisnis

```csharp
// Salah: constructor tampak bersih, tetapi menyembunyikan dependensi IPolicyThreshold dan TimeProvider.
public sealed class HiddenLocatorApprovalService(IServiceProvider provider)
{
    public bool Approve(decimal amountIdr)
    {
        var threshold = provider.GetRequiredService<IPolicyThreshold>();
        return amountIdr <= threshold.MaxAutoApproveIdr;
    }
}
```

Akibatnya: unit test biasa tanpa `ServiceCollection` gagal dijalankan dengan mudah, dan kode bisnis Anda terikat mati ke infrastruktur DI framework alih-alih kontrak domain murni.

```csharp
// Benar: nyatakan seluruh kolaborator wajib secara eksplisit di constructor.
public sealed class ExplicitApprovalService(IPolicyThreshold threshold, TimeProvider timeProvider)
{
    public ApprovalDecision Evaluate(decimal totalAmountIdr) =>
        new(totalAmountIdr <= threshold.MaxAutoApproveIdr, threshold.MaxAutoApproveIdr, timeProvider.GetUtcNow());
}
```

### 3. Mendaftarkan `Transient` yang mengimplementasikan `IDisposable` lalu me-resolve-nya dari root container

Jika Anda memanggil `app.Services.GetRequiredService<HeavyDisposableHelper>()` berulang kali dalam loop tanpa scope, root `IServiceProvider` mencatat setiap instans `IDisposable` di daftar pelacakan internalnya sampai aplikasi dimatikan—memicu kebocoran memori perlahan sampai container mengalami Out Of Memory (OOM).

> [!WARNING]
> **Jebakan:** Di Minimal APIs, parameter endpoint seperti `(decimal amount, IPricingRule pricingRule)` di-resolve oleh ASP.NET Core dari **request scope** aktif hanya apabila tipe tersebut sudah terdaftar di `IServiceCollection`. Jika Anda menulis parameter kelas konkret tanpa mendaftarkannya di container (dan tidak menempelkan atribut `[AsParameters]` atau `[FromServices]`), framework bisa mengira parameter tersebut wajib datang dari JSON request body (`415 Unsupported Media Type` pada request `GET`) lalu gagal mengejutkan saat endpoint dipanggil!

---

## Di dunia nyata

Dalam arsitektur **Mini ERP PT Jati Rekaan Furnitama** maupun aplikasi korporasi besar berbasiskan ASP.NET Core 10, kedisiplinan terhadap DI & IoC menentukan ketahanan jangka panjang sistem:

1. **Komposisi Modular Monolith (`AddMasterDataModule()`, `AddPurchasingModule()`, `AddInventoryModule()`)**: di M3 Bagian IV, setiap bounded context mengekspos satu extension method publik `AddXxxModule(this IServiceCollection services, IConfiguration config)`. Seluruh implementasi internal context (`internal sealed class`) tetap tersembunyi di dalam assembly modulnya sehingga modul lain hanya mengenal interface kontrak publik yang didaftarkan di container. Pendekatan ini memaksa batas arsitektur tetap bersih tanpa memerlukan microservice terpisah lebih awal.
2. **Background Job Aman Transaksi Memakai `IServiceScopeFactory`**: job malam penghitung MRP (`BR-22`) dan pelepasan stock reservation kedaluwarsa (`BR-16`) berjalan di dalam `BackgroundService` yang berumur **singleton**. Setiap kali jam 01:00 WIB berbunyi, job membuka `AsyncServiceScope` (`await using var scope = scopeFactory.CreateAsyncScope();`) guna memperoleh `DbContext` terisolasi agar memori dan koneksi SQL Server dilepaskan tuntas selesai eksekusi malam tersebut. Tanpa pembukaan scope manual ini, transaksi antarmalam akan mencampur entity tracking dan gagal di produksi.
3. **Pertukaran Eksternal Emulator vs Production via Factory & Keyed Services**: ketika **PT Jati Rekaan Furnitama** mengirim faktur pajak ke PJAP atau memanggil WCF gudang Surabaya, env Development mengikat implementasi simulator lokal sementara Production mengikat HTTP client asli—semuanya cukup melalui sakelar registrasi `IServiceCollection` tanpa menyentuh satu baris pun kode controller maupun logika bisnis pajak `BR-24`.
4. **Integrasi Pengujian WebApplicationFactory Tanpa Mengotori Kode Produksi**: saat menjalankan test end-to-end memakai `WebApplicationFactory<Program>`, tim cukup memanggil `ConfigureTestServices` untuk mengganti gateway HTTP eksternal (seperti simulator PJAP atau email SMTP) dengan test double berumur scoped atau singleton sementara seluruh sisa graf DI produksi tetap diuji utuh sebagaimana berjalan di server asli.

```text
Komposisi Extension Method Mini ERP (ASP.NET Core 10)
  Program.cs -> builder.Services
                  ├─► .AddMasterDataModule()   (TryAddScoped + TimeProvider)
                  ├─► .AddPurchasingModule()   (Factory IPolicyThreshold)
                  ├─► .AddInventoryModule()    (IServiceScopeFactory di MRP Worker)
                  └─► .AddNotificationsModule() (Keyed: "email" | "whatsapp")
```

---

## Latihan

Kerjakan keempat latihan berjenjang di bawah ini lalu uji otomatis seluruhnya dengan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Extension Method `AddWarehouseServices()` dengan `TryAddScoped` (`solusi/latihan-1`)**: Buat interface `IWarehouseLocator`, implementasi default `DefaultWarehouseLocator` (`JPR-BB`), dan extension method `AddWarehouseServices(this IServiceCollection)` yang memakai `TryAddScoped`. Buktikan bahwa implementasi override `OverrideSurabayaLocator` (`SBY-DIST`) yang didaftarkan sebelumnya tetap menang.
   *Kriteria selesai:* `Latihan1.Tests` membuktikan endpoint `/api/v1/warehouse/default` mengembalikan `JPR-BB` secara default dan test kedua membuktikan registrasi override sebelum `AddWarehouseServices()` menghasilkan `SBY-DIST`. Pembanding: [Program.cs](./solusi/latihan-1/Latihan1.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Keyed Services Tarif Ongkos Kirim `decimal` (`solusi/latihan-2`)**: Daftarkan dua implementasi `IFreightCalculator` menggunakan `AddKeyedSingleton` dengan kunci `"reguler"` (`weightKg * 12_500m`) dan `"ekspres"` (`weightKg * 21_000m + 15_000m`), lalu suntikkan keduanya ke endpoint `/api/v1/freight/reguler` dan `/api/v1/freight/ekspres` memakai `[FromKeyedServices]`.
   *Kriteria selesai:* Test memanggil kedua endpoint dengan `weightKg=4.5` menghasilkan tepat `56250` untuk reguler dan `109500` untuk ekspres. Pembanding: [Program.cs](./solusi/latihan-2/Latihan2.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Mengatasi Captive Dependency Memakai `IServiceScopeFactory` (`solusi/latihan-3`)**: Buat layanan `Singleton` `StockAuditMonitor` yang membutuhkan `AuditBatchToken` berumur `Scoped`. Aktifkan `ValidateScopes = true` serta `ValidateOnBuild = true` dan selesaikan kebutuhan tersebut secara aman memakai `IServiceScopeFactory.CreateScope()`.
   *Kriteria selesai:* Host berhasil start tanpa `InvalidOperationException`, dan dua panggilan berturut-turut ke `/api/v1/audit/run` mengembalikan dua `BatchId` (`Guid`) berbeda. Pembanding: [Program.cs](./solusi/latihan-3/Latihan3.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Refaktor Service Locator ke Constructor Injection + Factory (`solusi/latihan-4`)**: Hindari menerima `IServiceProvider` di dalam `ApprovalService`; ganti dengan constructor injection `ApprovalService(IPolicyThreshold threshold, TimeProvider timeProvider)` serta factory registration yang membaca batas `Approval:MaxAutoApproveIdr` dari `IConfiguration`.
   *Kriteria selesai:* Test pertama menguji `ApprovalService` sebagai unit test murni tanpa DI container, sedangkan test kedua memverifikasi endpoint `/api/v1/pr/evaluate?amount=10000000` membaca limit `10000000` dari `appsettings.json`. Pembanding: [Program.cs](./solusi/latihan-4/Latihan4.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- **[IoC container](../../../05-lampiran/glosarium.md#ioc-container)** membalikkan kendali penciptaan objek: fase registrasi menyusun deskriptor pada `IServiceCollection`, lalu `IServiceProvider` merakit graf **[constructor injection](../../../05-lampiran/glosarium.md#constructor-injection)** dan mengelola pembersihan `IDisposable`.
- Pilih **[lifetime](../../../05-lampiran/glosarium.md#lifetime)** secara tepat: `Singleton` hanya untuk objek stateless/thread-safe, `Scoped` per HTTP request (seperti service bisnis dan `DbContext`), dan `Transient` untuk objek ringan tanpa berbagi state.
- Cegah **[captive dependency](../../../05-lampiran/glosarium.md#captive-dependency)** dengan selalu mengaktifkan `ValidateScopes = true` serta `ValidateOnBuild = true` di `UseDefaultServiceProvider` agar graf tidak sah gagal saat startup (`AggregateException`), dan gunakan `IServiceScopeFactory` bila komponen `Singleton` memanggil layanan `Scoped`.
- Manfaatkan **[keyed services](../../../05-lampiran/glosarium.md#keyed-services)** (`[FromKeyedServices]`) untuk memilih varian interface, factory registration untuk perakitan berbasis konfigurasi, extension method `AddXxx()` dengan `TryAdd...` demi kerapian modular, serta tolak anti-pattern **[service locator](../../../05-lampiran/glosarium.md#service-locator)**.

---

## Referensi resmi

- [Microsoft Learn — Dependency Injection in ASP.NET Core](https://learn.microsoft.com/aspnet/core/fundamentals/dependency-injection)
- [Microsoft Learn — Dependency Injection Guidelines & Scope Validation (.NET)](https://learn.microsoft.com/dotnet/core/extensions/dependency-injection-guidelines)
- [Microsoft Learn — Keyed Services in .NET Dependency Injection](https://learn.microsoft.com/aspnet/core/fundamentals/dependency-injection#keyed-services)
- [Microsoft Learn — Use Scoped Services within a BackgroundService (`IServiceScopeFactory`)](https://learn.microsoft.com/dotnet/core/extensions/scoped-service)

---

## Checkpoint capstone

Terapkan pola DI & IoC Modul 18 ke struktur layanan [Capstone Mini ERP Manufaktur (M1)](../../capstone-erp-manufaktur/README.md#9-fitur-per-milestone) milik **PT Jati Rekaan Furnitama** (`M1-F01` & `M1-F03`):

- [ ] Aktifkan `ValidateScopes = true` dan `ValidateOnBuild = true` secara global melalui `builder.Host.UseDefaultServiceProvider(...)` di `MiniErp.Api`.
- [ ] Ekstrak registrasi layanan tiap fitur awal ke extension method khusus (`AddMasterDataServices()`, `AddPurchasingServices()`) memakai `TryAddScoped` dan `TimeProvider.System`.
- [ ] Terapkan keyed services atau factory registration bila ada kontrak dengan lebih dari satu strategi (misalnya format saluran notifikasi atau aturan pembulatan diskon) tanpa menyimpan `IServiceProvider` di kelas domain.
- [ ] Tambahkan unit test pembuktian validasi graf container agar kegagalan registrasi atau captive dependency langsung terdeteksi otomatis di setiap CI build sebelum lanjut ke Modul 19.

---

← [17 · Mengenal framework & anatomi project](../17-mengenal-framework-dan-anatomi-project/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [19 · Configuration & environment](../19-configuration-dan-environment/README.md) →
