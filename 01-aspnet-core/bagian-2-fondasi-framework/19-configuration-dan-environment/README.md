<!-- status:draft -->
# Modul 19 · Configuration & environment

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±4 jam
>
> **Prasyarat:** [Modul 18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md)

Di Modul 18 kita melihat bagaimana DI container merangkai service ERP milik **PT Jati Rekaan Furnitama** secara terstruktur. Namun aplikasi backend tidak hidup di dalam ruang hampa yang statis: batas diskon margin produksi kayu jati, alamat portal vendor eksternal, lama timeout jaringan, hingga API key rahasia mitra berbeda-beda antara laptop pengembang, server staging, dan klaster production. Apabila nilai-nilai itu ditanam langsung sebagai konstanta C# di dalam kode sumber, setiap perubahan URL vendor atau rotasi kunci API memaksa Anda mengompilasi ulang dan meluncurkan ulang seluruh biner aplikasi. Di modul ini kita mendalami arsitektur **[konfigurasi](../../../05-lampiran/glosarium.md#configuration)** .NET 10, urutan prioritas berlapis **Configuration Provider**, pola strongly-typed **[Options pattern](../../../05-lampiran/glosarium.md#options-pattern)** (`IOptions<T>`, `IOptionsSnapshot<T>`, **[IOptionsMonitor](../../../05-lampiran/glosarium.md#ioptionsmonitor)**), validasi startup **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)** (`ValidateDataAnnotations` + `IValidateOptions<T>` + `ValidateOnStart()`), pengamanan kredensial lokal dengan **[User Secrets](../../../05-lampiran/glosarium.md#user-secrets)**, serta disiplin **[Twelve-Factor App](../../../05-lampiran/glosarium.md#twelve-factor-app)** untuk layanan enterprise.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan model **[externalized configuration](../../../05-lampiran/glosarium.md#externalized-configuration)** di ASP.NET Core 10 beserta urutan prioritas **Configuration Provider** (`appsettings.json`, `appsettings.{Environment}.json`, User Secrets, **[environment variable](../../../05-lampiran/glosarium.md#environment-variable)** berpemisah `__`, dan argumen command line).
2. Memanfaatkan `IHostEnvironment` dan file `appsettings.{Environment}.json` (`Development`, `Staging`, `Production`) untuk membedakan setelan antar-lingkungan tanpa mencabang logika bisnis memakai `if`.
3. Merancang class options strongly-typed dan memilih secara tepat antara `IOptions<T>`, `IOptionsSnapshot<T>`, dan `IOptionsMonitor<T>` berdasarkan kebutuhan live reload dan lifetime scope DI.
4. Menerapkan mekanisme validasi **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)** saat aplikasi baru menyala memakai `.ValidateDataAnnotations()`, `IValidateOptions<T>`, dan `.ValidateOnStart()`.
5. Mengamankan rahasia pengembangan lokal melalui **[User Secrets](../../../05-lampiran/glosarium.md#user-secrets)** serta menerapkan konvensi **[Twelve-Factor App](../../../05-lampiran/glosarium.md#twelve-factor-app)** sehingga tidak pernah ada kredensial asli yang masuk ke repository Git.

## Konsep

### Masalah yang diselesaikan

Sistem ERP manufaktur **PT Jati Rekaan Furnitama** perlu menetapkan batas margin standar (`DefaultMarginPercent`), diskon maksimal (`MaxDiscountPercent`), alamat webhook vendor bahan baku (`VendorPortalUrl`), dan kunci otentikasi mitra (`SupplierApiKey`). Bayangkan bila pengembang membaca setiap setelan itu secara mentah lewat string dictionary `IConfiguration["ErpIntegration:TimeoutSeconds"]` yang tersebar di belasan endpoint dan background job:

1. **Salah ketik nama key baru meledak berjam-jam setelah deploy**: saat endpoint pengiriman baru dipanggil di tengah malam karena ada typo `"TimeoutSec"`, `IConfiguration["..."]` mengembalikan `null` diam-diam dan parser melempar exception di tengah transaksi pelanggan.
2. **Kebocoran secret di repositori Git**: menaruh API key atau password database di `appsettings.json` demi kepraktisan lokal membuat kredensial langsung tercatat permanen di riwayat commit Git seluruh tim dan CI/CD.
3. **Konfigurasi berubah tanpa diketahui atau tertimpa tak terduga**: pengembang sering kebingungan mengapa nilai di `appsettings.json` tiba-tiba dikalahkan oleh environment variable kontainer Docker atau `appsettings.Development.json` di laptop.

Sistem konfigurasi .NET menyelesaikan ketiga masalah itu sekaligus melalui dua lapis abstraksi: **lapis sumber pasangan key-value berurutan (`IConfiguration`)** di bawah, dan **lapis pengikatan strongly-typed beserta validasi (`IOptions<T>`)** di atasnya.

### Configuration Provider & Urutan Prioritas `WebApplication.CreateBuilder`

Ketika Anda memanggil `WebApplication.CreateBuilder(args)` di .NET 10, ASP.NET Core otomatis menyusun daftar **Configuration Provider** dalam urutan tetap. **Aturan emasnya sederhana: provider yang didaftarkan belakangan menimpa key yang sama dari provider sebelumnya (last-one-wins).**

```mermaid
flowchart LR
    P1["1. appsettings.json<br/>(Default aman & non-rahasia)"] --> P2["2. appsettings.{Env}.json<br/>(Development / Production)"]
    P2 --> P3["3. User Secrets<br/>(Hanya saat Development lokal)"]
    P3 --> P4["4. Environment Variables<br/>(Separator __ untuk nested key)"]
    P4 --> P5["5. Command Line Args<br/>(--ErpPricing:DefaultMarginPercent=35)"]
    P5 -->|"BindConfiguration + ValidateOnStart"| OPT["IOptions / Snapshot / Monitor<br/>Siap disuntikkan ke Endpoint & Service"]
```

Berikut urutan lengkap bawaan `CreateBuilder(args)` dari prioritas paling rendah hingga paling tinggi:

| Urutan Prioritas | Sumber Provider | Kapan Dipakai di Production & Lokal | Catatan Penting |
|---|---|---|---|
| **1 (Terendah)** | `appsettings.json` | Nilai default non-sensitif lintas lingkungan (currency, refresh interval) | Selalu di-commit ke Git; **dilarang** berisi password atau API key |
| **2** | `appsettings.{Environment}.json` | Penyesuaian khusus environment seperti endpoint mock di `Development` vs URL resmi `Production` | Ditentukan oleh `ASPNETCORE_ENVIRONMENT` atau `DOTNET_ENVIRONMENT` |
| **3** | **[User Secrets](../../../05-lampiran/glosarium.md#user-secrets)** (`secrets.json`) | Menyimpan API key lokal di mesin developer tanpa menyentuh folder repository | Aktif otomatis **hanya** saat `EnvironmentName == Development` |
| **4** | Environment Variables | Menyuntikkan rahasia serta override kontainer di Kubernetes, Azure, atau Docker Compose | Bagian bersarang memakai double underscore `__` (`ErpIntegration__SupplierApiKey`) |
| **5 (Tertinggi)** | Command-line Arguments | Override sekali jalan saat troubleshooting atau menjalankan script deployment CLI | Format `--Section:Key=Value` |

Mengapa environment variable di Linux/container memakai pemisah **double underscore (`__`)**? Di banyak shell Unix (`bash`, `sh`), karakter titik dua `:` tidak sah menjadi bagian nama identifier shell variable (`export ErpPricing:Currency=IDR` langsung ditolak shell). Provider environment variable .NET secara bawaan menerjemahkan setiap `__` menjadi pemisah hierarki `:`, sehingga `ErpIntegration__SupplierApiKey` memetakan dirinya persis ke section `ErpIntegration` properti `SupplierApiKey`. Selain itu, apabila konfigurasi berupa JSON array seperti daftar origin CORS (`AllowedOrigins:0`, `AllowedOrigins:1`), environment variable di Linux dapat menimpanya satu per satu dengan `AllowedOrigins__0`, `AllowedOrigins__1`.

Urutan prioritas ini memberi keleluasaan tinggi bagi engineer DevOps maupun developer: file `appsettings.json` di repository berfungsi sebagai dokumentasi skema baku dan nilai fallback aman untuk seluruh lingkungan, `appsettings.{Environment}.json` menyetel variasi perilaku per klaster (misalnya level logging `Warning` di `Production` dan `Information` di `Development`), User Secrets menyuntikkan rahasia pribadi pengembang tanpa jejak Git, dan environment variable dari orkestrator (Kubernetes Deployment, Azure Container Apps, atau pipeline CI) menimpa nilai sensitif maupun endpoint mitra saat kontainer dinyalakan.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada ekosistem **.NET 10**, model hosting modern **`HostApplicationBuilder`** (`WebApplication.CreateBuilder`) mendukung komposisi **`ConfigurationManager`** tunggal yang menggabungkan `IConfigurationBuilder` dan `IConfigurationRoot` agar sumber baru tidak lagi memicu rekonstruksi penuh seluruh provider terdahulu (hemat memori alokasi startup). Selain itu, **Configuration Binding Source Generator** resmi dapat diaktifkan lewat `<EnableConfigurationBindingGenerator>true</EnableConfigurationBindingGenerator>` untuk menghasilkan kode binding bertipe kuat tanpa refleksi runtime pada proyek **Native AOT**.

### `appsettings.{Environment}.json` dan `IHostEnvironment`

Di ASP.NET Core, nama lingkungan aktif dikendalikan oleh variabel `ASPNETCORE_ENVIRONMENT` (atau `DOTNET_ENVIRONMENT` untuk worker console). Tiga konvensi nama standarnya ialah `Development`, `Staging`, dan `Production`. **Jika variabel tersebut tidak disetel sama sekali di server container Linux, .NET secara aman mengasumsikan nilainya adalah `Production`** agar detail error stack trace pengembang tidak bocor ke publik.

Melalui service bawaan `IHostEnvironment`, Anda dapat memeriksa `environment.IsDevelopment()`, `environment.IsStaging()`, atau `environment.IsProduction()`. Meski demikian, usahakan **tidak menebarkan `if (env.IsDevelopment())` ke dalam kode domain bisnis** (seperti perhitungan margin furniture atau penentuan stok gudang); biarkan perbedaannya dinyatakan lewat konfigurasi `appsettings.{Environment}.json`, environment variable, dan registrasi implementasi DI pada startup agar logika domain tetap identik di semua lingkungan.

### Options Pattern: `IOptions<T>`, `IOptionsSnapshot<T>`, dan `IOptionsMonitor<T>`

Membaca konfigurasi memakai string mentah `config["ErpPricing:DefaultMarginPercent"]` melanggar prinsip enkapsulasi: setiap modul akhirnya bergantung langsung ke interface global `IConfiguration` beserta risiko typo key serta ketiadaan verifikasi tipe pada waktu kompilasi. Pola resmi di .NET adalah **[Options pattern](../../../05-lampiran/glosarium.md#options-pattern)**, yaitu mengikat satu sub-bagian JSON ke class POCO C# bertipe kuat (`ErpPricingOptions`), lalu menyuntikkan salah satu dari tiga interface berikut ke service Anda. Di balik layar, `.BindConfiguration(...)` mendaftarkan konfigurator otomatis dan `IConfigureOptions<T>` sehingga setiap opsi di-resolve secara terpisah oleh DI container (Interface Segregation Principle):

| Interface Options | DI Lifetime | Bereaksi Terhadap Live Reload? | Kapan Wajib Dipilih |
|---|---|---|---|
| **`IOptions<T>`** | **Singleton** | **Tidak** (nilainya dibekukan sejak pertama kali di-resolve) | Setelan statis yang memang tidak pernah berubah selama proses menyala |
| **`IOptionsSnapshot<T>`** | **Scoped** (per HTTP request) | **Ya** (membaca nilai terkini satu kali di awal tiap scope/request baru) | Endpoint controller atau Minimal API HTTP; seluruh pemanggilan dalam 1 request melihat snapshot konsisten |
| **`IOptionsMonitor<T>`** | **Singleton** | **Ya** (`.CurrentValue` selalu segar + event `.OnChange(...)`) | Singleton / `BackgroundService` worker yang berumur panjang dan harus bereaksi saat file konfigurasi berubah |

Perhatikan juga mekanisme **Named Options** ketika satu aplikasi ERP terhubung ke dua vendor logistik atau dua rekening bank sekaligus. Daripada membuat dua class options identik bernama `VendorAOptions` dan `VendorBOptions`, Anda dapat mendaftarkan dua instans kelas `ErpIntegrationOptions` dengan nama logis (`AddOptions<ErpIntegrationOptions>("KayuSupplier").BindConfiguration("Vendors:Kayu")`), lalu mengambilnya secara terarah di `IOptionsSnapshot<T>.Get("KayuSupplier")` atau `IOptionsMonitor<T>.Get("KayuSupplier")`.

Perhatikan jebakan klasik lifetime DI dari Modul 18: **jangan menyuntikkan `IOptionsSnapshot<T>` (Scoped) ke dalam service ber-lifetime Singleton**! Melakukannya akan langsung memicu error captive dependency saat `ValidateScopes = true` menyala. Untuk singleton atau hosted worker yang butuh nilai terbaru, gunakan **`IOptionsMonitor<T>`**.

### Validasi Saat Startup: DataAnnotations, `IValidateOptions<T>`, dan `ValidateOnStart()`

Mengikat konfigurasi ke POCO saja tidak otomatis menjamin datanya masuk akal—apabila operator lupa menyetel `ErpIntegration__SupplierApiKey` di Kubernetes, atau keliru menulis `DefaultMarginPercent = 10` padahal `MaxDiscountPercent = 20`, tanpa validasi dini aplikasi tetap menyala seolah sehat lalu gagal di jam sibuk.

ASP.NET Core menyediakan tiga lapis pertahanan **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)** yang saling melengkapi:

1. **`.ValidateDataAnnotations()`**: mengeksekusi atribut deklaratif seperti `[Required]`, `[Range(typeof(decimal), "5", "80")]`, `[Url]`, `[MinLength(8)]`, dan `[RegularExpression("^IDR$")]` langsung pada properti class options.
2. **`IValidateOptions<T>`**: menulis class validator khusus yang dapat menerima dependensi lain melalui DI (misalnya menyuntikkan `IHostEnvironment` untuk mewajibkan `https://` **hanya** di `Production`, sekaligus memvalidasi aturan lintas-properti `DefaultMarginPercent > MaxDiscountPercent`).
3. **`.ValidateOnStart()`**: memaksa container **StartupValidator** mengevaluasi seluruh opsi di atas tepat ketika `app.StartAsync()` / `app.Run()` berjalan sebelum server membuka port Kestrel ke publik!

Catatan penting pada perilaku runtime **.NET 10**: ketika hanya **satu** grup options yang gagal validasi pada saat startup, `StartupValidator.Validate()` melempar **`OptionsValidationException`** secara langsung. Namun bila **dua atau lebih** kelas options sekaligus memiliki kegagalan pada saat bersamaan (misalnya baik `ErpPricingOptions` maupun `ErpIntegrationOptions` sama-sama cacat), `StartupValidator` mengumpulkan seluruh kegagalan tersebut ke dalam **`AggregateException`** yang membungkus masing-masing `OptionsValidationException` di dalam `InnerExceptions` sehingga operator melihat seluruh daftar kesalahan konfigurasi sekaligus tanpa harus me-restart berkali-kali.

### User Secrets dan Konvensi 12-Factor

Saat mengembangkan aplikasi di laptop Windows, macOS, maupun Linux, sering kali tim tergoda menaruh token sandbox atau connection string ke `appsettings.Development.json`. Masalahnya, file tersebut berada di dalam working tree Git sehingga sekali Anda salah menjalankan `git add .`, kunci kredensial itu tersebar permanen ke riwayat commit repository!

Alat bantu .NET SDK **`User Secrets`** menyelesaikan hal ini dengan menyimpan file JSON rahasia di direktori profil pengguna sistem operasi di luar repository:
- Windows: `%APPDATA%\Microsoft\UserSecrets\<user_secrets_id>\secrets.json`
- Linux/macOS: `~/.microsoft/usersecrets/<user_secrets_id>/secrets.json`

Di dalam `.csproj` hanya tercatat pengenal UUID/teks `<UserSecretsId>...</UserSecretsId>` (bukan nilai rahasianya). Pada lingkungan production (Docker, Kubernetes, cloud PaaS), `User Secrets` tidak dimuat secara default karena `EnvironmentName` bukan `Development`; sebagai gantinya, aplikasi membaca seluruh rahasia dari **environment variable** atau mount volume **Kubernetes Secrets** (`builder.Configuration.AddKeyPerFile(...)`) sesuai prinsip **III. Config dalam [Twelve-Factor App](../../../05-lampiran/glosarium.md#twelve-factor-app)**:

1. **Satu artefak build untuk semua lingkungan (`build once, deploy everywhere`)**: container image Docker yang lolos pengujian Staging dipromosikan persis bit-per-bit ke klaster Production, hanya setelan environment di luar image yang berubah.
2. **Pemisahan tegas konfigurasi publik vs rahasia**: semua setelan non-sensitif (timeout default, nama currency, URL publik sandbox) terdokumentasi jelas di `appsettings.json`, sedangkan password database, signing key JWT, dan `SupplierApiKey` disuntikkan saat runtime oleh orkestrator atau layanan secret manager.
3. **Fail-fast pada ketiadaan konfigurasi wajib**: container langsung menolak start dengan exit code non-zero ketika konfigurasi kritis belum disuntikkan, mencegah pod setengah rusak lolos dari liveness/readiness check Kubernetes.

Dengan disiplin ini, Anda bisa menyalakan environment QA atau disaster recovery baru cukup dengan mengganti manifest environment variable tanpa mengompilasi ulang satu baris kode C# pun.

---

## Praktik

Pada praktik ini kita membangun project **ASP.NET Core 10** (`ConfigErp.slnx`) bernama `Belajar.ConfigApi` untuk domain ERP **PT Jati Rekaan Furnitama**, menguji urutan prioritas provider, validasi DataAnnotations + `IValidateOptions<T>` + `ValidateOnStart()`, pembaruan live reload antara `IOptions<T>`, `IOptionsSnapshot<T>`, dan `IOptionsMonitor<T>`, serta penutupan rahasia di endpoint HTTP.

> [!NOTE]
> Seluruh project lengkap dan solusi empat latihan tersedia di `./kode/ConfigErp.slnx` dan `./solusi/`. Gunakan skrip `pwsh -NoProfile -File .\kode\uji.ps1` untuk menjalankan semua test otomatis sekaligus.

### Langkah 1 · Menyiapkan `Belajar.ConfigApi.csproj`, `appsettings.json`, dan `appsettings.Development.json`

Perhatikan bagaimana `<UserSecretsId>` didaftarkan di manifest `.csproj`, sementara `appsettings.json` dasar sengaja tidak menyertakan `SupplierApiKey` agar lingkungan `Production` menolak menyala bila API key belum disuntikkan via environment variable. Untuk pengembangan lokal, `appsettings.Development.json` mengarahkan vendor portal ke URL simulator lokal dengan token placeholder non-rahasia.

Buat `kode/src/Belajar.ConfigApi/Belajar.ConfigApi.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <UserSecretsId>jati-rekaan-modul19-demo</UserSecretsId>
  </PropertyGroup>
</Project>
```

Buat `kode/src/Belajar.ConfigApi/appsettings.json` dan `appsettings.Development.json`:

```json
{
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft.AspNetCore": "Warning"
    }
  },
  "ErpPricing": {
    "Currency": "IDR",
    "DefaultMarginPercent": 25,
    "MaxDiscountPercent": 15,
    "CatalogRefreshSeconds": 30
  },
  "ErpIntegration": {
    "VendorPortalUrl": "https://vendor.jatirekaan.example",
    "TimeoutSeconds": 10
  }
}
```

```json
{
  "ErpPricing": {
    "DefaultMarginPercent": 28,
    "CatalogRefreshSeconds": 15
  },
  "ErpIntegration": {
    "VendorPortalUrl": "http://localhost:5099/vendor-mock",
    "SupplierApiKey": "dev-local-placeholder-only"
  }
}
```

Dalam JSON di atas, perhatikan pola merge hierarkis ASP.NET Core: `appsettings.Development.json` hanya menimpa properti `DefaultMarginPercent` dan `CatalogRefreshSeconds` di section `ErpPricing`, sementara properti lain seperti `Currency` (`"IDR"`) dan `MaxDiscountPercent` (`15`) tetap diwarisi utuh dari `appsettings.json` tanpa perlu ditulis ulang. Pola penggabungan per leaf key ini menjaga ukuran file override per environment tetap ramping, meskipun tetap menuntut kehati-hatian pada struktur JSON array: apabila sebuah key berupa array (`[ "A", "B" ]`) ditimpa sebagian oleh indeks tertentu pada file kedua, elemen indeks `0` tertimpa sementara elemen indeks lebih panjang dari file dasar tetap ikut terbawa. Karena alasan itulah nilai yang bervariasi per lingkungan sebaiknya dimodelkan sebagai object key-value terstruktur atau dibaca eksplisit per properti daripada array campuran.

### Langkah 2 · Menyusun Class Options, Validator Lintas Field/Environment, dan Live Reload Provider

Buat file `Options/ErpConfigOptions.cs` yang memuat dua class options (`ErpPricingOptions` memakai tipe `decimal` untuk persentase keuangan ERP dan `ErpIntegrationOptions` untuk kredensial mitra), dua implementasi `IValidateOptions<T>` (`ErpPricingCrossValidator` dan `ErpIntegrationValidator` yang menyuntikkan `IHostEnvironment`), sebuah `ReloadableMemoryConfigurationSource` yang bersih untuk menguji perubahan konfigurasi langsung di memori tanpa menulis file disk, serta method ekstensi `AddErpConfigurationOptions()` yang mengikat keduanya beserta `.ValidateOnStart()`. Memecah konfigurasi menjadi `ErpPricingOptions` (aturan margin ERP internal) dan `ErpIntegrationOptions` (kredensial eksternal) memastikan modul perhitungan harga maupun worker notifikasi vendor masing-masing hanya bergantung pada opsi yang benar-benar dibutuhkan.

```csharp
// File: src/Belajar.ConfigApi/Options/ErpConfigOptions.cs
using System.Collections.Concurrent;
using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace Belajar.ConfigApi.Options;

public sealed class ErpPricingOptions
{
    public const string SectionName = "ErpPricing";

    [Required]
    [RegularExpression("^IDR$", ErrorMessage = "Currency ERP wajib bernilai IDR.")]
    public string Currency { get; set; } = "IDR";

    [Range(typeof(decimal), "5", "80")]
    public decimal DefaultMarginPercent { get; set; } = 25m;

    [Range(typeof(decimal), "0", "40")]
    public decimal MaxDiscountPercent { get; set; } = 15m;

    [Range(5, 3600)]
    public int CatalogRefreshSeconds { get; set; } = 30;
}

public sealed class ErpIntegrationOptions
{
    public const string SectionName = "ErpIntegration";

    [Required]
    [Url]
    public string VendorPortalUrl { get; set; } = string.Empty;

    [Range(1, 120)]
    public int TimeoutSeconds { get; set; } = 10;

    [Required]
    [MinLength(8, ErrorMessage = "SupplierApiKey minimal 8 karakter dan wajib disuntikkan dari secret store/environment.")]
    public string SupplierApiKey { get; set; } = string.Empty;
}

public sealed class ErpPricingCrossValidator : IValidateOptions<ErpPricingOptions>
{
    public ValidateOptionsResult Validate(string? name, ErpPricingOptions options)
    {
        if (options.DefaultMarginPercent <= options.MaxDiscountPercent)
        {
            return ValidateOptionsResult.Fail(
                $"DefaultMarginPercent ({options.DefaultMarginPercent}) harus lebih besar dari MaxDiscountPercent ({options.MaxDiscountPercent}).");
        }

        return ValidateOptionsResult.Success;
    }
}

public sealed class ErpIntegrationValidator(IHostEnvironment environment)
    : IValidateOptions<ErpIntegrationOptions>
{
    public ValidateOptionsResult Validate(string? name, ErpIntegrationOptions options)
    {
        if (environment.IsProduction()
            && !options.VendorPortalUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            return ValidateOptionsResult.Fail(
                "VendorPortalUrl wajib menggunakan skema HTTPS saat berjalan di lingkungan Production.");
        }

        return ValidateOptionsResult.Success;
    }
}

public sealed class ReloadableMemoryConfigurationSource
    : IConfigurationSource
{
    public ReloadableMemoryConfigurationProvider Provider { get; } = new();

    public IDictionary<string, string?> InitialData { get; init; }
        = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);

    public IConfigurationProvider Build(IConfigurationBuilder builder)
    {
        foreach (var kv in InitialData)
        {
            Provider.SetInitial(kv.Key, kv.Value);
        }

        return Provider;
    }
}

public sealed class ReloadableMemoryConfigurationProvider : ConfigurationProvider
{
    private readonly ConcurrentDictionary<string, string?> _values
        = new(StringComparer.OrdinalIgnoreCase);

    public void SetInitial(string key, string? value)
    {
        _values[key] = value;
        Data[key] = value;
    }

    public void UpdateValue(string key, string? value)
    {
        _values[key] = value;
        Data = new Dictionary<string, string?>(_values, StringComparer.OrdinalIgnoreCase);
        OnReload();
    }
}

public static class ErpConfigurationExtensions
{
    public static IServiceCollection AddErpConfigurationOptions(
        this IServiceCollection services)
    {
        services.AddOptions<ErpPricingOptions>()
            .BindConfiguration(ErpPricingOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddOptions<ErpIntegrationOptions>()
            .BindConfiguration(ErpIntegrationOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddSingleton<IValidateOptions<ErpPricingOptions>, ErpPricingCrossValidator>();
        services.AddSingleton<IValidateOptions<ErpIntegrationOptions>, ErpIntegrationValidator>();
        services.TryAddSingleton(TimeProvider.System);

        return services;
    }
}
```

Perhatikan pemakaian `[Range(typeof(decimal), "5", "80")]` di atas: overload tiga argumen milik `RangeAttribute` menerima tipe `decimal` sebagai string invarian kultur sehingga validasinya presisi terhadap angka pecahan desimal tanpa mengalami konversi `double` yang mengorbankan ketelitian. Sementara itu, cara kerja `ReloadableMemoryConfigurationProvider` menunjukkan kontrak perubahan konfigurasi resmi di .NET (`IConfigurationProvider.OnReload()`): begitu key `ErpPricing:DefaultMarginPercent` berubah dan `OnReload()` dipanggil, `ConfigurationRoot` meneruskan token perubahan (`IChangeToken`) ke `IOptionsMonitorCache<T>` sehingga semua consumer `IOptionsMonitor` menerima pembaruan instan sekaligus scope DI baru membangun snapshot segar untuk `IOptionsSnapshot<T>`, sedangkan `IOptions<T>` tetap memegang nilai beku sejak aplikasi pertama kali menyala.

Perlu dicatat pula bahwa dalam `Program.cs` dan kode nyata, penggunaan **`ConfigurationManager`** di ASP.NET Core memerlukan perhatian kecil ketika memanggil metode `IConfigurationBuilder.Add(source)` dari luar ekstensi bawaan: `ConfigurationManager` mengimplementasikan `IConfigurationBuilder.Add(...)` sebagai implementasi interface eksplisit di C# (di suite test kita memanggil `((IConfigurationBuilder)builder.Configuration).Add(reloadSource)`), sementara kode aplikasi sehari-hari cukup memakai helper ekstensi seperti `AddJsonFile`, `AddInMemoryCollection`, atau `AddEnvironmentVariables`.

### Langkah 3 · Merakit Endpoint HTTP dengan Options Snapshot, Monitor, Masking Secret, dan `TimeProvider`

Sekarang buat `Program.cs` dengan dua endpoint diagnostik/kuotasi:
1. `GET /api/v1/config/summary`: membandingkan nilai `IOptions<T>`, `IOptionsSnapshot<T>`, dan `IOptionsMonitor<T>.CurrentValue`, lalu mengembalikan status keberadaan secret sebagai boolean aman (`hasSupplierApiKey`) tanpa pernah memantulkan teks mentah `SupplierApiKey` ke body JSON respons.
2. `GET /api/v1/config/quote`: menghitung kuotasi harga menggunakan `decimal` bersih bersama margin terkini dari `IOptionsSnapshot<ErpPricingOptions>` dan waktu deterministik dari `TimeProvider`.

```csharp
// File: src/Belajar.ConfigApi/Program.cs
using Belajar.ConfigApi.Options;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddErpConfigurationOptions();

var app = builder.Build();

app.MapGet("/api/v1/config/summary", (
    IHostEnvironment environment,
    IOptions<ErpPricingOptions> staticPricing,
    IOptionsSnapshot<ErpPricingOptions> scopedPricing,
    IOptionsMonitor<ErpIntegrationOptions> liveIntegration) =>
{
    var integration = liveIntegration.CurrentValue;

    return Results.Ok(new
    {
        environmentName = environment.EnvironmentName,
        currency = scopedPricing.Value.Currency,
        optionsMarginPercent = staticPricing.Value.DefaultMarginPercent,
        snapshotMarginPercent = scopedPricing.Value.DefaultMarginPercent,
        maxDiscountPercent = scopedPricing.Value.MaxDiscountPercent,
        vendorPortalUrl = integration.VendorPortalUrl,
        timeoutSeconds = integration.TimeoutSeconds,
        hasSupplierApiKey = !string.IsNullOrWhiteSpace(integration.SupplierApiKey)
    });
});

app.MapGet("/api/v1/config/quote", (
    decimal baseAmountIdr,
    IOptionsSnapshot<ErpPricingOptions> pricingSnapshot,
    TimeProvider timeProvider) =>
{
    if (baseAmountIdr <= 0m)
    {
        return Results.BadRequest(new { error = "baseAmountIdr harus lebih besar dari nol." });
    }

    var pricing = pricingSnapshot.Value;
    var marginIdr = Math.Round(
        baseAmountIdr * (pricing.DefaultMarginPercent / 100m),
        2,
        MidpointRounding.AwayFromZero);
    var finalPriceIdr = baseAmountIdr + marginIdr;

    return Results.Ok(new
    {
        currency = pricing.Currency,
        baseAmountIdr,
        defaultMarginPercent = pricing.DefaultMarginPercent,
        marginIdr,
        finalPriceIdr,
        calculatedAtUtc = timeProvider.GetUtcNow()
    });
});

app.Run();

public partial class Program;
```

### Langkah 4 · Menulis Pengujian Integrasi: Precedence, Startup Validation, Live Reload, dan `TimeProvider`

Buat `tests/Belajar.ConfigApi.Tests/ConfigApiTests.cs` guna menguji seluruh perilaku di atas secara terotomasi: masking rahasia, gagalnya startup bila cross-field ataupun aturan HTTPS `Production` dilanggar (`AggregateException` berisi dua `OptionsValidationException` sekaligus), perbedaan konkret antara `IOptions`, `IOptionsSnapshot`, dan `IOptionsMonitor` ketika `OnReload()` terjadi, serta perhitungan `decimal` dengan `FixedTimeProvider`.

```csharp
// File: tests/Belajar.ConfigApi.Tests/ConfigApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Belajar.ConfigApi.Options;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Xunit;

namespace Belajar.ConfigApi.Tests;

public sealed class ConfigApiTests
{
    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    [Fact]
    public async Task SummaryEndpoint_HidesSecretAndAppliesHigherPrecedenceOverride()
    {
        const string injectedSecret = "prod-secret-token-should-not-leak";

        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    config.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["ErpPricing:DefaultMarginPercent"] = "32",
                        ["ErpIntegration:SupplierApiKey"] = injectedSecret
                    });
                });
            });

        using var client = factory.CreateClient();
        var rawBody = await client.GetStringAsync("/api/v1/config/summary");
        Assert.DoesNotContain(injectedSecret, rawBody, StringComparison.Ordinal);

        using var doc = JsonDocument.Parse(rawBody);
        var root = doc.RootElement;
        Assert.Equal("IDR", root.GetProperty("currency").GetString());
        Assert.Equal(32m, root.GetProperty("snapshotMarginPercent").GetDecimal());
        Assert.True(root.GetProperty("hasSupplierApiKey").GetBoolean());
    }

    [Fact]
    public async Task StartupValidation_ThrowsOptionsValidationException_WhenCrossFieldOrProductionHttpsFails()
    {
        var invalidMarginBuilder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            EnvironmentName = Environments.Production
        });
        invalidMarginBuilder.Configuration.Sources.Clear();
        invalidMarginBuilder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ErpPricing:Currency"] = "IDR",
            ["ErpPricing:DefaultMarginPercent"] = "10",
            ["ErpPricing:MaxDiscountPercent"] = "20",
            ["ErpPricing:CatalogRefreshSeconds"] = "30",
            ["ErpIntegration:VendorPortalUrl"] = "http://insecure.jatirekaan.example",
            ["ErpIntegration:TimeoutSeconds"] = "10",
            ["ErpIntegration:SupplierApiKey"] = "valid-length-key"
        });
        invalidMarginBuilder.Services.AddErpConfigurationOptions();

        await using var app = invalidMarginBuilder.Build();
        var ex = await Assert.ThrowsAsync<AggregateException>(() => app.StartAsync());
        var optionErrors = ex.Flatten().InnerExceptions.OfType<OptionsValidationException>().ToList();
        Assert.Equal(2, optionErrors.Count);
        Assert.Contains(optionErrors.SelectMany(e => e.Failures), f => f.Contains("DefaultMarginPercent", StringComparison.Ordinal));
        Assert.Contains(optionErrors.SelectMany(e => e.Failures), f => f.Contains("HTTPS", StringComparison.Ordinal));
    }

    [Fact]
    public void LiveReload_DistinguishesIOptions_IOptionsSnapshot_AndIOptionsMonitor()
    {
        var reloadSource = new ReloadableMemoryConfigurationSource
        {
            InitialData = new Dictionary<string, string?>
            {
                ["ErpPricing:Currency"] = "IDR",
                ["ErpPricing:DefaultMarginPercent"] = "25",
                ["ErpPricing:MaxDiscountPercent"] = "15",
                ["ErpPricing:CatalogRefreshSeconds"] = "30",
                ["ErpIntegration:VendorPortalUrl"] = "https://vendor.jatirekaan.example",
                ["ErpIntegration:TimeoutSeconds"] = "10",
                ["ErpIntegration:SupplierApiKey"] = "test-key-12345"
            }
        };

        var builder = Host.CreateApplicationBuilder();
        builder.Configuration.Sources.Clear();
        ((IConfigurationBuilder)builder.Configuration).Add(reloadSource);
        builder.Services.AddErpConfigurationOptions();

        using var host = builder.Build();

        var rootOptions = host.Services.GetRequiredService<IOptions<ErpPricingOptions>>();
        var monitor = host.Services.GetRequiredService<IOptionsMonitor<ErpIntegrationOptions>>();
        decimal observedMargin = rootOptions.Value.DefaultMarginPercent;
        int timeoutObserved = monitor.CurrentValue.TimeoutSeconds;

        var pricingMonitor = host.Services.GetRequiredService<IOptionsMonitor<ErpPricingOptions>>();
        using var sub = pricingMonitor.OnChange(updated => observedMargin = updated.DefaultMarginPercent);

        using (var scopeBefore = host.Services.CreateScope())
        {
            var snapBefore = scopeBefore.ServiceProvider
                .GetRequiredService<IOptionsSnapshot<ErpPricingOptions>>();
            Assert.Equal(25m, snapBefore.Value.DefaultMarginPercent);
        }

        reloadSource.Provider.UpdateValue("ErpPricing:DefaultMarginPercent", "38");

        Assert.Equal(25m, rootOptions.Value.DefaultMarginPercent);
        Assert.Equal(38m, pricingMonitor.CurrentValue.DefaultMarginPercent);
        Assert.Equal(38m, observedMargin);
        Assert.Equal(10, timeoutObserved);

        using var scopeAfter = host.Services.CreateScope();
        var snapAfter = scopeAfter.ServiceProvider
            .GetRequiredService<IOptionsSnapshot<ErpPricingOptions>>();
        Assert.Equal(38m, snapAfter.Value.DefaultMarginPercent);
    }

    [Fact]
    public async Task QuoteEndpoint_ComputesDecimalPriceWithInjectedTimeProvider()
    {
        var fixedNow = new DateTimeOffset(2026, 12, 8, 9, 30, 0, TimeSpan.Zero);

        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    config.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["ErpPricing:DefaultMarginPercent"] = "25",
                        ["ErpIntegration:SupplierApiKey"] = "test-key-12345"
                    });
                });
                builder.ConfigureServices(services =>
                {
                    services.RemoveAll<TimeProvider>();
                    services.AddSingleton<TimeProvider>(new FixedTimeProvider(fixedNow));
                });
            });

        using var client = factory.CreateClient();
        var response = await client.GetAsync("/api/v1/config/quote?baseAmountIdr=2000000");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var doc = await response.Content.ReadFromJsonAsync<JsonDocument>();
        var root = doc!.RootElement;
        Assert.Equal(500000m, root.GetProperty("marginIdr").GetDecimal());
        Assert.Equal(2500000m, root.GetProperty("finalPriceIdr").GetDecimal());
        Assert.Equal(fixedNow, root.GetProperty("calculatedAtUtc").GetDateTimeOffset());
    }
}
```

### Langkah 5 · Mengelola User Secrets Lokal dan Menjalankan Suite Otomatis

Di komputer developer lokal, Anda dapat menyetel rahasia tanpa menyentuh file `appsettings.Development.json` dengan perintah CLI resmi .NET berikut dari folder `kode/src/Belajar.ConfigApi`:

```powershell
dotnet user-secrets set "ErpIntegration:SupplierApiKey" "kunci-lokal-developer-aman"
dotnet user-secrets list
```

Perintah `dotnet user-secrets set` menulis pasangan key-value berformat JSON langsung ke direktori profil pengguna lokal berdasarkan nilai `<UserSecretsId>jati-rekaan-modul19-demo</UserSecretsId>` di `.csproj`, sehingga sama sekali tidak mengubah file apa pun di dalam working tree Git Anda. Apabila Anda membutuhkan inspeksi cepat seluruh konfigurasi aktif berikut asal provider-nya saat debugging lokal, ASP.NET Core menyediakan ekstensi `IConfigurationRoot.GetDebugView()`—namun jangan pernah mengekspor keluaran mentah `GetDebugView()` di lingkungan Staging atau Production karena seluruh rahasia dari environment variable ikut tampil di dalamnya!

Untuk menguji seluruh project beserta keempat latihan secara terotomasi tanpa mengubah data User Secrets global mesin Anda, jalankan skrip PowerShell penguji:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 19 ASP.NET Core 10 ===
LULUS  kode/ConfigErp.slnx (dotnet test)
LULUS  solusi/latihan-1 (dotnet test)
LULUS  solusi/latihan-2 (dotnet test)
LULUS  solusi/latihan-3 (dotnet test)
LULUS  solusi/latihan-4 (dotnet test)
SEMUA LULUS (5/5 pemeriksaan Modul 19 ASP.NET Core).
```

---

## Konvensi & best practice production

1. **Jangan pernah mengikat logika langsung ke `IConfiguration` di class layanan bisnis**: injeksikan class strongly-typed via `IOptions<T>`, `IOptionsSnapshot<T>`, atau `IOptionsMonitor<T>` agar kontrak terpusat di satu tempat dan unit test cukup membuat instance objek POCO `Options.Create(new ErpPricingOptions { ... })`.
2. **Wajibkan `.ValidateDataAnnotations().ValidateOnStart()` pada setiap section krusial**: kesalahan URL, kunci rahasia kosong, atau persentase di luar batas harus menggagalkan container pada detik pertama startup Kubernetes, bukan saat request pelanggan masuk.
3. **Gunakan pemisah `__` pada seluruh environment variable container**: meskipun Windows dapat mentoleransi `:`, Linux container di production menolak nama variabel lingkungan berisi `:`. Biasakan standar `ErpIntegration__SupplierApiKey` sejak fase pengembangan di `docker-compose.yml` atau manifest CI/CD.
4. **Jangan pernah mengembalikan atau mencatat nilai secret ke JSON log maupun endpoint health/diagnostik**: ekspos hanya indikator boolean (`hasSupplierApiKey: true`) atau panjang/fingerprint non-sensitif pada endpoint administrasi.
5. **Terapkan aturan 12-Factor environment parity dengan default aman**: anggap `ASPNETCORE_ENVIRONMENT=Production` sebagai nilai default paling ketat (validasi `https://`, tanpa User Secrets, batas timeout konservatif), dan nyalakan kemudahan lokal secara eksplisit hanya di `appsettings.Development.json`.

> [!IMPORTANT]
> **Di production:** Jangan mengandalkan `User Secrets` ataupun menyertakan file `.env` di dalam Docker image production! Di atas klaster production, `User Secrets` tidak otomatis aktif karena `IHostEnvironment.IsDevelopment()` bernilai `false`, sementara menyematkan file `.env` atau kredensial ke dalam layer image Docker memungkinkan siapa saja yang menarik image mengekstrak seluruh rahasia lewat `docker history` atau `docker save`. Pasok rahasia hanya saat container dijalankan via **Kubernetes Secrets**, **AWS Secrets Manager / Azure Key Vault**, atau **HashiCorp Vault**.

---

## Kesalahan umum (anti-pattern)

### 1. Membaca `IConfiguration` Memakai String Mentah di Mana-Mana

```csharp
// Salah: rawan typo nama key, konversi string manual berulang, dan tanpa validasi startup!
public sealed class BrokenMarginService(IConfiguration config)
{
    public decimal GetMarginPercent()
    {
        return decimal.Parse(config["ErpPricing:Margin"] ?? "0"); // Key asli adalah DefaultMarginPercent!
    }
}
```

Akibatnya: nama key `"ErpPricing:Margin"` tidak pernah ada di JSON, namun kode tetap berjalan dengan margin `0%` tanpa satu pun peringatan kompilasi maupun startup! Pakai `IOptionsSnapshot<ErpPricingOptions>` yang divalidasi `ValidateOnStart()`.

### 2. Meng-inject `IOptionsSnapshot<T>` ke dalam Singleton

```csharp
// Salah: IOptionsSnapshot<T> ber-lifetime Scoped; menyuntikkannya ke Singleton gagal saat ValidateScopes!
public sealed class BrokenWorker(IOptionsSnapshot<ErpPricingOptions> pricing)
{
}
```

Akibatnya: container melemparkan error captive dependency ketika aplikasi dibangun dengan scope validation aktif. Ganti dengan `IOptionsMonitor<ErpPricingOptions>` dan akses `.CurrentValue` atau berlangganan `.OnChange(...)`.

### 3. Menggunakan `IValidateOptions<T>` Tanpa `.ValidateOnStart()`

Bila Anda mendaftarkan `AddSingleton<IValidateOptions<ErpPricingOptions>, ErpPricingCrossValidator>()` tetapi lupa memanggil `.ValidateOnStart()`, validator tersebut **baru dieksekusi pertama kali ketika ada endpoint yang membaca `.Value`**! Akibatnya aplikasi tampak hijau lolos readiness probe selama berjam-jam sebelum tiba-tiba melempar `OptionsValidationException` saat fitur terkait pertama kali dipakai.

### 4. Menyimpan Kredensial Asli ke `appsettings.Development.json` atau Mengaktifkan `reloadOnChange` Berlebihan

Menyimpan API key sandbox pribadi ke `appsettings.Development.json` hampir selalu berakhir ter-commit ke Git publik/tim, sementara memantau perubahan file JSON setiap saat di disk container Kubernetes yang bersifat read-only tidak memberi manfaat bila pod didesain immutable per rilis. Lebih buruk lagi, di container dengan jumlah file terbatas atau filesystem jaringan, file watcher `FileSystemWatcher` yang aktif terus-menerus pada banyak file JSON dapat menyedot inotify descriptor sistem operasi Linux secara sia-sia.

> [!WARNING]
> **Jebakan:** Di C#, `RangeAttribute` untuk angka uang dan persentase ber-presisi tinggi jangan ditulis memakai literal `double` (`[Range(5.0, 80.0)]`) apabila propertinya bertipe **`decimal`**! Konversi `double` ke `decimal` bisa gagal memvalidasi batas tepi atau memunculkan ketakcocokan presisi biner. Selalu gunakan overload **`[Range(typeof(decimal), "5", "80")]`** dengan format angka string invarian!

---

## Di dunia nyata

Pada layanan **ERP Manufaktur PT Jati Rekaan Furnitama** di Bagian IV hingga Modul 46 kelak, seluruh integrasi eksternal bergantung pada pola konfigurasi Modul 19:

1. **Integrasi Cloud Secret Store (`Azure Key Vault` / `AWS Secrets Manager`)**: cukup tambahkan satu provider ekstensi `builder.Configuration.AddAzureKeyVault(...)` pada environment non-Development; seluruh service bisnis (`OrderPricingService`, `VendorSyncClient`) tetap menerima `IOptionsSnapshot<T>` yang sama persis tanpa mengubah satu baris kode pun.
2. **Feature Rollout & Circuit Breaker Tanpa Redeploy**: parameter operasional seperti batas retry webhook vendor atau threshold diskon musiman dibaca melalui `IOptionsMonitor<T>` ketika didukung ConfigMap Kubernetes atau Azure App Configuration reloadable provider.
3. **Audit Konfigurasi Startup di Kubernetes Readiness Probe**: kombinasi `ValidateDataAnnotations()`, `IValidateOptions<T>` kontekstual `IHostEnvironment`, dan `.ValidateOnStart()` menghentikan container berkonfigurasi rusak sebelum trafik satu bit pun diarahkan ke pod baru saat rolling deployment.

```text
Alur Konfigurasi PT Jati Rekaan Furnitama (ASP.NET Core 10)
  [appsettings.json + Env.json] ─► [User Secrets (Dev) / Env Vars __ (Prod)]
                                           │
                                    BindConfiguration
                                           ▼
                      [DataAnnotations + IValidateOptions + ValidateOnStart]
                                           │
                 ┌─────────────────────────┼──────────────────────────┐
                 ▼                         ▼                          ▼
           IOptions<T>             IOptionsSnapshot<T>        IOptionsMonitor<T>
        (Static Singleton)        (Scoped HTTP Request)    (Live Worker + OnChange)
```

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji otomatis menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Precedence Provider Konfigurasi (`solusi/latihan-1`)**: Susun `PrecedenceLoader.BuildMerged` menggunakan `ConfigurationBuilder` yang menggabungkan dictionary base, override environment, dan argumen command line `--ErpPricing:DefaultMarginPercent=35`, lalu verifikasi bahwa CLI mengalahkan environment dan base.
   *Kriteria selesai:* `PrecedenceTests` lulus dan membuktikan nilai tiap key berasal dari sumber berprioritas tertinggi. Pembanding: [Program.cs](./solusi/latihan-1/Latihan1.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Options Validation & `ValidateOnStart()` (`solusi/latihan-2`)**: Buat `WarehouseOptions` dengan aturan `[Required]`, `[MinLength(3)]`, dan `[Range(typeof(decimal), "0.5", "30")]` pada `SafetyBufferDays`, daftarkan memakai `.BindConfiguration("Warehouse").ValidateDataAnnotations().ValidateOnStart()`, lalu uji startup failure di test.
   *Kriteria selesai:* `WarehouseOptionsTests` mengonfirmasi `host.StartAsync()` gagal seketika dengan `OptionsValidationException` ketika panjang `Code < 3` dan `SafetyBufferDays < 0.5`. Pembanding: [Program.cs](./solusi/latihan-2/Latihan2.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] `IOptions` vs `IOptionsSnapshot` vs `IOptionsMonitor` Live Reload (`solusi/latihan-3`)**: Buat `LiveQuotaSource` dan `LiveQuotaProvider` untuk memicu `OnReload()` saat `Quota:MaxConcurrentJobs` berubah dari `4` menjadi `12`, lalu buktikan perbedaan perilaku ketiganya di `LiveReloadOptionsTests`.
   *Kriteria selesai:* test membuktikan `IOptions` tetap mengembalikan `4`, sementara `IOptionsMonitor.CurrentValue`, callback `OnChange`, dan `IOptionsSnapshot` di scope baru berubah menjadi `12`. Pembanding: [Program.cs](./solusi/latihan-3/Latihan3.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Validator Kontekstual Environment 12-Factor (`solusi/latihan-4`)**: Implementasikan `ProductionGuardValidator : IValidateOptions<ProductionGuardOptions>` yang mengizinkan `http://localhost:5099/hook` di lingkungan `Development`, tetapi menolaknya sekaligus mensyaratkan `SigningSecret >= 16` karakter ketika environment adalah `Production`.
   *Kriteria selesai:* `ProductionGuardTests` membuktikan `Development` menyala bersih sementara `Production` gagal dengan dua pesan error validasi. Pembanding: [Program.cs](./solusi/latihan-4/Latihan4.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- ASP.NET Core memuat **Configuration Provider** secara bertahap dengan prinsip last-one-wins: `appsettings.json`, `appsettings.{Environment}.json`, **[User Secrets](../../../05-lampiran/glosarium.md#user-secrets)** (khusus `Development`), **[environment variable](../../../05-lampiran/glosarium.md#environment-variable)** berpemisah `__`, dan argumen command line.
- Pola **[Options pattern](../../../05-lampiran/glosarium.md#options-pattern)** memecah akses menjadi `IOptions<T>` (singleton statis), `IOptionsSnapshot<T>` (scoped per request dengan live reload), dan **[IOptionsMonitor](../../../05-lampiran/glosarium.md#ioptionsmonitor)** (singleton ber-`.CurrentValue` dan event `.OnChange(...)`).
- Validasi **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)** dicapai dengan menyatukan `.ValidateDataAnnotations()`, validator kustom `IValidateOptions<T>`, dan `.ValidateOnStart()`.
- Kepatuhan **[Twelve-Factor App](../../../05-lampiran/glosarium.md#twelve-factor-app)** menuntut nol rahasia di Git/Docker image serta verifikasi `User Secrets` di lokal dan secret store/environment variable di production.

---

## Referensi resmi

- [Microsoft Learn — Configuration in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/configuration/)
- [Microsoft Learn — Options Pattern in ASP.NET Core (`IOptions`, `IOptionsSnapshot`, `IOptionsMonitor`)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/configuration/options)
- [Microsoft Learn — Safe Storage of App Secrets in Development (`User Secrets`)](https://learn.microsoft.com/en-us/aspnet/core/security/app-secrets)
- [The Twelve-Factor App — III. Config](https://12factor.net/config)

---

## Checkpoint capstone

Terapkan pola konfigurasi Modul 19 ke arsitektur [Capstone ERP Manufaktur (M1)](../../capstone-erp-manufaktur/README.md#9-fitur-per-milestone) milik **PT Jati Rekaan Furnitama**:

- [ ] Pindahkan seluruh batas margin, tarif PPN/diskon `decimal`, timeout integrasi vendor, dan parameter batch ke class strongly-typed `*Options` beranotasi DataAnnotations + `.ValidateOnStart()`.
- [ ] Tambahkan validator `IValidateOptions<T>` yang membedakan syarat ketat `Production` (wajib HTTPS dan non-placeholder secret) dari `Development`.
- [ ] Pasang `<UserSecretsId>` di project API utama sehingga pengembang dapat menyetel kredensial lokal tanpa menyentuh `appsettings.Development.json` ataupun membocorkannya ke Git.
- [ ] Verifikasi via test integrasi bahwa tidak ada endpoint status/diagnostik yang memantulkan nilai rahasia mentah di respons JSON.

---

← [18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [20 · REST API: routing, DTO, pagination & versioning](../20-rest-api-routing-dto-pagination-dan-versioning/README.md) →
