# Modul 29 · Testing lanjutan

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [Modul 28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md)

Pada aplikasi ERP **PT Jati Rekaan Furnitama** (`JRF`), bug yang lolos ke production jarang berbentuk crash sederhana; ia muncul sebagai selisih pembulatan PPN Rp1 pada faktur pajak, harga pokok persediaan yang melenceng setelah puluhan transaksi penerimaan dan pengeluaran kayu jati, stock reservation yang gagal kedaluwarsa di hari ke-14, atau webhook ekspedisi yang tiba-tiba ditolak karena perubahan satu field JSON. Unit test biasa pada method yang terisolasi tidak cukup untuk menangkap kegagalan yang lahir dari interaksi pipeline HTTP, aturan waktu, kontrak integrasi eksternal, dan batas antarmodul.

Modul ini membahas strategi pengujian berlapis di .NET 10 agar sistem tetap cepat diverifikasi di mesin lokal sekaligus akurat terhadap perilaku production. Anda akan membedah cara kerja `WebApplicationFactory<Program>` untuk menguji pipeline Minimal API dan [Problem Details](../../../05-lampiran/glosarium.md#problem-details), membedakan peran lab in-memory dari [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) (SQL Server dan Redis), mengendalikan waktu secara deterministik lewat [`TimeProvider`](../../../05-lampiran/glosarium.md#timeprovider), menegakkan [contract test](../../../05-lampiran/glosarium.md#contract-test) dan architecture test batas modul (`M2-F12`), serta mengukur ketajaman asersi test memakai [mutation testing](../../../05-lampiran/glosarium.md#mutation-testing) dengan Stryker.NET.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang piramida pengujian .NET 10 yang memisahkan [unit test](../../../05-lampiran/glosarium.md#unit-test) domain cepat, [integration test](../../../05-lampiran/glosarium.md#integration-test) `WebApplicationFactory<Program>`, dan Testcontainers (SQL Server serta Redis) sesuai risiko masing-masing lapisan.
2. Menguji endpoint Minimal API ASP.NET Core beserta model binding, DI container, serialisasi JSON, dan respons `ProblemDetails` secara end-to-end tanpa menjalankan server eksternal.
3. Mengganti ketergantungan waktu statis dengan `TimeProvider` dan menerapkan pola Test Data Builder untuk menguji aturan kedaluwarsa seperti reservation 14 hari (`BR-16`) secara deterministik dalam hitungan milidetik.
4. Membangun contract test untuk memvalidasi skema payload integrasi eksternal (webhook ekspedisi DO) dan architecture test berbasis refleksi atau `NetArchTest.Rules` agar satu modul tidak mengakses `DbContext` modul lain secara langsung (`M2-F12`).
5. Mengevaluasi kualitas asersi test suite pada aturan bisnis inti—seperti moving average (`BR-13`) dan PPN DPP nilai lain 11/12 (`BR-24`)—menggunakan mutation testing (Stryker.NET).

## Konsep

### Masalah yang diselesaikan

Saat backend ERP **PT Jati Rekaan Furnitama** berkembang dari prototipe menjadi sistem production-ready, ada lima celah pengujian yang sering membuat tim kebobolan meskipun persentase line coverage terlihat tinggi:

1. **Asersi terlalu dangkal pada aturan finansial dan stok.** Banyak developer menulis integration test yang hanya memeriksa `Assert.Equal(HttpStatusCode.OK, response.StatusCode)`. Jika rumus PPN DPP nilai lain 11/12 (`BR-24`) keliru membulatkan `dpp` atau memakai `MidpointRounding.ToEven` alih-alih `AwayFromZero`, endpoint tetap mengembalikan status `200 OK` sementara faktur pajak yang terbit selisih dengan perhitungan Coretax. Hal yang sama terjadi pada moving average (`BR-13`): jika pengeluaran terakhir seluruh stok tidak menyamakan `outVal` dengan `totalVal`, saldo kuantitas menjadi nol tetapi sisa nilai persediaan tertinggal beberapa rupiah.
2. **Ketergantungan pada jam sistem (`DateTimeOffset.UtcNow`).** Aturan bisnis seperti kedaluwarsa stock reservation 14 hari (`BR-16`) atau jatuh tempo piutang 30 hari (`BR-23`) bergantung pada waktu berjalan. Jika service memanggil `DateTimeOffset.UtcNow` secara langsung, test terpaksa menunggu, memanipulasi data di database mundur ke masa lalu, atau berakhir flaky saat dijalankan tepat di pergantian tengah malam UTC.
3. **False positive dari EF Core `InMemory` provider.** Untuk menghindari biaya menyalakan SQL Server saat test, tim sering memakai `Microsoft.EntityFrameworkCore.InMemory`. Padahal provider in-memory bukan database relasional: ia mengabaikan constraint unik, tidak menegakkan foreign key `DeleteBehavior.Restrict`, tidak mendukung `UPDLOCK` atau `RowVersion` dari Modul 25, dan tidak melempar `SqlException` saat terjadi konflik transaksi.
4. **Kontrak integrasi eksternal berubah diam-diam.** Webhook status pengiriman Delivery Order (DO) dari mitra ekspedisi mengasumsikan struktur JSON tertentu (`trackingNo`, `deliveryOrderNo`, `status`, `deliveredAtUtc`). Tanpa contract test, perubahan nama field di sisi pengirim baru ketahuan ketika staf gudang mengeluh status DO tidak kunjung berubah di dashboard.
5. **Erosi batas modul seiring bertambahnya fitur.** Di monolith berlapis, tidak ada pagar compiler yang melarang endpoint modul Sales menyuntikkan `InventoryDbContext` secara langsung. Tanpa architecture test otomatis di CI, kompromi kecil saat mengejar tenggat menumpuk menjadi spaghetti dependency yang menyulitkan pemecahan modul di fase berikutnya (`M2-F12`).

### Piramida pengujian .NET 10 dan peran masing-masing lapisan

Strategi pengujian yang sehat menyeimbangkan dua hal yang saling bertolak belakang: **kecepatan umpan balik** saat developer menulis kode, dan **tingkat kepercayaan** bahwa aplikasi tidak rusak di production. Jika semua hal diuji lewat container penuh dan end-to-end test yang lambat, developer enggan menjalankan test secara lokal. Sebaliknya, jika semua hal hanya diuji dengan unit test dan [mock](../../../05-lampiran/glosarium.md#mock), bug konfigurasi DI, serialisasi JSON, dan SQL lock tidak akan pernah tertangkap sebelum deploy.

```mermaid
flowchart TB
    U["1. Unit Test Domain (BR-13, BR-24, TimeProvider)"] --> WAF["2. Integration Test In-Memory (WebApplicationFactory<Program>)"]
    WAF --> TC["3. Integration Test Container (Testcontainers SQL Server & Redis)"]
    TC --> ARCH["4. Contract Test & Architecture Test (Batas Modul M2-F12)"]
    ARCH --> MUT["5. Mutation Testing (Stryker.NET pada Domain Inti)"]
```

Setiap lapisan memiliki tanggung jawab, biaya eksekusi, dan frekuensi jalan yang berbeda:

| Lapisan | Target yang diverifikasi | Kebutuhan infra | Kapan dijalankan |
|---|---|---|---|
| Unit test domain | Rumus `BR-13`, `BR-24`, batas waktu `TimeProvider`, validasi domain murni | Tanpa jaringan, tanpa Docker | Setiap simpan file / setiap commit lokal |
| `WebApplicationFactory<Program>` | Routing Minimal API, model binding, DI, `ProblemDetails`, serialisasi JSON | Proses .NET in-memory (`TestServer`) | Setiap build lokal dan setiap pull request |
| Testcontainers (`MsSql` & `Redis`) | Constraint unik, `UPDLOCK`, `RowVersion`, migration EF Core, TTL & lock Redis | Docker daemon aktif | Pipeline integrasi PR & pra-rilis |
| Contract & architecture test | Skema payload webhook ekspedisi, aturan dependensi antarmodul | Refleksi C# / skema JSON | Setiap pull request |
| Mutation testing (`Stryker.NET`) | Ketajaman asersi test terhadap perubahan operator & konstanta | CPU lokal / CI runner | Berkala (nightly) atau saat mengubah domain inti |

Penting untuk membedakan secara tegas antara **lab offline in-memory** dan **adapter infrastruktur nyata**. Proyek contoh di folder `./kode/` (`ErpTesting.slnx`) sengaja menggunakan `WebApplicationFactory<Program>` dengan `FixedTime` fake agar seluruh suite dapat berjalan cepat secara offline tanpa mewajibkan Docker daemon menyala di setiap lingkungan belajar. Namun, pada implementasi penuh capstone `M2` (`M2-F12`), lapisan database dan cache wajib dihubungkan ke **Testcontainers** (`Testcontainers.MsSql` dan `Testcontainers.Redis`) sehingga perilaku locking SQL Server dan TTL Redis teruji di atas engine yang sama persis dengan production.

### Integration test dengan `WebApplicationFactory<Program>`

Pada ASP.NET Core, memanggil method handler atau controller secara langsung sebagai fungsi C# biasa melewatkan hampir seluruh lapisan penting framework: pencocokan rute URL, binding parameter dari body JSON, validasi tipe, injeksi service dari container DI, serta middleware penanganan error seperti `AddProblemDetails()`. `WebApplicationFactory<Program>` dari paket `Microsoft.AspNetCore.Mvc.Testing` menyelesaikan masalah ini dengan mem-boot aplikasi Anda persis seperti `Program.cs` produksi, tetapi mengganti server jaringan Kestrel dengan `TestServer` di memori.

Saat Anda memanggil `_factory.CreateClient()`, `HttpClient` yang dihasilkan tidak mengirim paket TCP lewat kartu jaringan; ia meneruskan `HttpRequestMessage` langsung ke pipeline middleware ASP.NET Core di memori dan mengembalikan `HttpResponseMessage` asli. Hasilnya, pengujian HTTP berjalan dalam hitungan milidetik per skenario namun tetap memverifikasi seluruh konfigurasi `Program.cs`.

Agar project test (`Belajar.TestingApi.Tests`) dapat mengakses kelas `Program` dari aplikasi Minimal API yang memakai top-level statements, `Program.cs` harus mendeklarasikan `public partial class Program;` di baris paling akhir:

```csharp
// File: src/Belajar.TestingApi/Program.cs
using Belajar.TestingApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ErpPricingService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/tax/calculate", (TaxLineRequest req, ErpPricingService svc) =>
{
    try
    {
        return Results.Ok(svc.CalculatePpnBr24(req.Qty, req.UnitPrice, req.DiscountRate));
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 400);
    }
});

app.MapPost("/api/v1/inventory/moving-average", (MovingAvgRequest req, ErpPricingService svc) =>
    Results.Ok(svc.ReceiveAndIssueBr13(req.InitQty, req.InitValue, req.InQty, req.InCost, req.OutQty)));

app.Run();

public sealed record TaxLineRequest(decimal Qty, decimal UnitPrice, decimal DiscountRate);
public sealed record MovingAvgRequest(decimal InitQty, decimal InitValue, decimal InQty, decimal InCost, decimal OutQty);
public partial class Program;
```

Mengapa `partial` penting? Secara bawaan, compiler C# menghasilkan kelas `Program` yang bersifat `internal` untuk file yang memakai top-level statements. Tanpa deklarasi `public partial class Program;`, project test di assembly terpisah tidak bisa menulis `WebApplicationFactory<Program>` kecuali Anda menambahkan `InternalsVisibleTo`. Menambahkan satu baris `public partial class Program;` di akhir `Program.cs` adalah konvensi resmi ASP.NET Core.

Di sisi test, `TestingLanjutanTests` mengimplementasikan `IClassFixture<WebApplicationFactory<Program>>`. Pola fixture ini membuat xUnit mem-boot host aplikasi satu kali saja untuk seluruh method test di dalam kelas tersebut, bukan membangun ulang DI container dan pipeline di setiap `[Fact]`. Ketika Anda perlu mengganti dependency tertentu khusus untuk skenario pengujian—misalnya menyuntikkan `FixedTime` atau connection string Testcontainers—Anda dapat memanggil `_factory.WithWebHostBuilder(builder => ...)` dan mengonfigurasi ulang service di `ConfigureTestServices`. Trade-off-nya: jika Anda memakai satu fixture bersama, pastikan tidak ada state mutable di singleton yang bocor dari satu test ke test berikutnya.

### Testcontainers vs in-memory fake

Di banyak tutorial pemula, integration test database sering dicontohkan memakai EF Core `InMemory` provider atau SQLite `:memory:`. Untuk CRUD sederhana, pendekatan itu tampak menghemat waktu. Namun untuk sistem ERP yang mengandalkan konsistensi finansial dan concurrency, keduanya menyimpan celah besar:

- **Dialect dan tipe data berbeda:** SQLite tidak punya tipe `decimal(18, 4)` presisi tetap seperti SQL Server (ia menyimpannya sebagai floating-point `REAL` atau teks), dan tidak mendukung syntax `UPDLOCK`, `ROWLOCK`, atau `datetimeoffset` secara identik.
- **Constraint dan cascade path diabaikan:** EF Core `InMemory` tidak menjalankan migration DDL, sehingga error SQL Server seperti multiple cascade paths (`error 1785`) atau pelanggaran foreign key (`error 547`) tidak pernah muncul saat test.
- **Tidak ada isolasi transaksi nyata:** Menguji dua request konkuren yang memperebutkan stok barang jadi yang sama (`StockBalance`) menggunakan `InMemory` hanya menguji lock memori, bukan deadlock atau optimistic concurrency `RowVersion` di database.

[Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) (`Testcontainers.MsSql` dan `Testcontainers.Redis`) mengatasi dilema ini dengan menjalankan image Docker SQL Server dan Redis sungguhan secara terprogram dari kode C# test Anda. Siklus hidupnya dikelola oleh fixture xUnit (`IAsyncLifetime`): sebelum test pertama berjalan, `MsSqlBuilder` menyalakan container, mengeksekusi `db.Database.MigrateAsync()` agar skema database 100% identik dengan production, menjalankan test terhadap database tersebut, lalu menghapus container secara otomatis setelah selesai (berkat sidecar Ryuk bawaan Testcontainers).

Trade-off utama Testcontainers adalah kebutuhan Docker daemon yang aktif dan waktu startup awal beberapa detik per test run. Karena itu, tim production memisahkan suite menjadi dua kategori:

1. **Test cepat (offline, tanpa Docker):** unit test domain, `WebApplicationFactory<Program>` untuk validasi kontrak HTTP dan `ProblemDetails`, `TimeProvider` fake, contract test, serta architecture test. Ini dijalankan terus-menerus selama pengembangan lokal.
2. **Test integrasi penuh (dengan Testcontainers):** test repository EF Core, query SQL Server, transaksi konkuren, dan Redis cache. Ini memakai `ICollectionFixture` agar satu container dipakai ulang oleh banyak kelas test, dan diberi atribut `[Trait("Category", "Integration")]` sehingga bisa difilter di lokal maupun dijalankan wajib di pipeline CI.

### Pengujian deterministik berbasis waktu dengan `TimeProvider` dan Test Data Builder

Aturan bisnis yang bergantung pada waktu—seperti pelepasan stock reservation setelah 14 hari (`BR-16`), penentuan invoice jatuh tempo 30 hari (`BR-23`), atau masa berlaku token idempotency 24 jam (`BR-29`)—sering menjadi sumber test yang lambat atau flaky. Kesalahan klasik adalah memanggil `DateTimeOffset.UtcNow` di dalam service lalu mencoba mengujinya dengan `Task.Delay(...)` atau memundurkan tanggal data uji secara manual.

Sejak .NET 8 (dan menjadi standar di .NET 10), library dasar menyediakan kelas abstrak `System.TimeProvider`. Di production, kita mendaftarkan `TimeProvider.System` sebagai singleton di container DI (`builder.Services.AddSingleton(TimeProvider.System)`). Di dalam `ErpPricingService`, service menerima `TimeProvider` lewat constructor injection dan tidak pernah menyentuh `DateTimeOffset.UtcNow` secara langsung:

```csharp
// File: src/Belajar.TestingApi/ErpPricingService.cs
namespace Belajar.TestingApi;

public sealed record TaxLineResult(decimal LineNet, decimal DppNilaiLain, decimal Ppn, decimal Total);
public sealed record StockValuation(decimal OnHandQty, decimal TotalValue, decimal MovingAverageCost);

public sealed class ErpPricingService
{
    private readonly TimeProvider _time;

    public ErpPricingService(TimeProvider time) => _time = time;

    public TaxLineResult CalculatePpnBr24(decimal qty, decimal unitPrice, decimal discountRate)
    {
        if (qty <= 0 || unitPrice < 0 || discountRate < 0 || discountRate >= 1)
            throw new ArgumentException("Parameter baris faktur tidak valid");

        decimal lineNet = Math.Round(qty * unitPrice * (1m - discountRate), 0, MidpointRounding.AwayFromZero);
        decimal dpp = Math.Round(lineNet * 11m / 12m, 0, MidpointRounding.AwayFromZero);
        decimal ppn = Math.Round(dpp * 0.12m, 0, MidpointRounding.AwayFromZero);
        return new TaxLineResult(lineNet, dpp, ppn, lineNet + ppn);
    }

    public StockValuation ReceiveAndIssueBr13(decimal initQty, decimal initValue, decimal inQty, decimal inCost, decimal outQty)
    {
        decimal qty = initQty + inQty;
        decimal totalVal = initValue + (inQty * inCost);
        decimal avg = Math.Round(totalVal / qty, 6, MidpointRounding.AwayFromZero);

        decimal outVal = outQty == qty ? totalVal : Math.Round(outQty * avg, 4, MidpointRounding.AwayFromZero);
        decimal remQty = qty - outQty;
        decimal remVal = totalVal - outVal;
        return new StockValuation(remQty, remVal, avg);
    }

    public bool IsReservationExpired(DateTimeOffset reservedAtUtc) =>
        _time.GetUtcNow() > reservedAtUtc.AddDays(14);
}
```

Perhatikan implementasi `IsReservationExpired`: kondisi `_time.GetUtcNow() > reservedAtUtc.AddDays(14)` menggunakan operator `>` (strictly greater than). Artinya, tepat pada hari ke-14 (detik yang sama dua minggu kemudian), reservation **belum** dianggap kedaluwarsa (`false`); baru setelah melewati batas 14 hari (misalnya hari ke-15), method mengembalikan `true`. Dengan membuat turunan `FixedTime(DateTimeOffset now) : TimeProvider` di dalam test—atau memakai `FakeTimeProvider` dari paket `Microsoft.Extensions.TimeProvider.Testing` untuk skenario yang perlu memajukan waktu (`Advance`)—kita bisa menguji titik batas tepat di hari ke-14 dan hari ke-15 dalam mikrodetik tanpa ketergantungan pada jam komputer.

Selain waktu yang deterministik, test suite ERP yang sehat membutuhkan fixture data yang mudah dibaca. Saat entity seperti `PurchaseOrder` atau `SalesOrder` memiliki belasan field wajib (nomor dokumen, tanggal, supplier/customer, mata uang, daftar baris), menyalin konstruktor lengkap di setiap `[Fact]` membuat pembaca sulit melihat bagian mana yang relevan dengan skenario uji. Pola **Test Data Builder** (lihat [builder](../../../05-lampiran/glosarium.md#builder)) membungkus pembuatan objek tersebut dalam kelas fluent dengan nilai default yang valid (misalnya `qty = 10`, `unitPrice = 1_500_000m`, `discountRate = 0.05m`), sehingga setiap test cukup menimpa satu atau dua nilai yang sedang diuji batasnya (`WithDiscount(0m)` atau `WithOutQty(15m)`).

### Contract test dan architecture test untuk menjaga batas modul

Ketika aplikasi backend terhubung ke sistem eksternal atau dipecah menjadi beberapa bounded context, dua jenis pengujian struktural berikut mencegah regresi yang tidak terlihat dari unit test biasa:

**1. Contract test untuk integrasi eksternal.** Pada modul ekspedisi di **PT Jati Rekaan Furnitama**, aplikasi menerima webhook pembaruan status pengiriman DO dari simulator ekspedisi (`Simulator.Shipping`). Jika tim pengubah payload ekspedisi mengganti nama field `deliveryOrderNo` menjadi `doNumber` atau mengirim nilai `null` pada `deliveredAtUtc`, endpoint penerima bisa gagal melakukan deserialisasi atau menyimpan data tidak lengkap. Contract test memverifikasi bahwa setiap contoh payload atau skema yang disepakati memuat seluruh field wajib sebelum rilis. Pada `ErpPricingService.cs`, `CourierContractVerifier` mendefinisikan daftar field kontrak wajib:

```csharp
// File: src/Belajar.TestingApi/ErpPricingService.cs
public static class CourierContractVerifier
{
    private static readonly string[] RequiredKeys = ["trackingNo", "deliveryOrderNo", "status", "deliveredAtUtc"];

    public static bool IsValidPayload(IReadOnlyDictionary<string, object?> payload) =>
        RequiredKeys.All(k => payload.TryGetValue(k, out object? v) && v is not null);
}
```

Di proyek skala lebih besar dengan banyak consumer dan provider terpisah, contract test dapat diperluas menggunakan JSON Schema validation atau library consumer-driven contract seperti PactNet, di mana consumer menerbitkan file kontrak JSON yang diverifikasi langsung terhadap endpoint provider di CI.

**2. Architecture test untuk menjaga batas modul.** Di monolith modular (`M2-F12`), setiap modul (Sales, Purchasing, Inventory, Tax) memiliki batas data masing-masing. Aturan arsitekturnya jelas: endpoint atau handler di modul Sales tidak boleh menyuntikkan atau menyimpan referensi langsung ke `InventoryDbContext`; komunikasi antarmodul harus lewat service interface atau domain event. Mengandalkan code review manusia untuk aturan ini rentan terlewat saat sprint padat.

Dengan **architecture test**, aturan tersebut ditulis sebagai unit test otomatis. Pendekatan paling ringan tanpa dependensi tambahan adalah menggunakan **refleksi C#** (`System.Reflection`) untuk memeriksa semua field dan properti kelas target terhadap konvensi tipe terlarang (misalnya tipe berakhiran `DbContext` dari namespace modul lain). Untuk aturan yang lebih kompleks di seluruh assembly—seperti melarang namespace `*.Sales.*` mereferensikan `*.Inventory.Data.*`—Anda bisa memakai library open-source `NetArchTest.Rules` (`Types.InAssembly(...).That().ResideInNamespace(...).ShouldNot().HaveDependencyOn(...)`). Keduanya berjalan sangat cepat (puluhan milidetik) dan langsung menggagalkan build jika ada pelanggaran batas modul.

### Mengukur ketajaman test dengan mutation testing (`Stryker.NET`)

Sebuah test suite bisa memiliki line coverage 100% namun tetap rapuh. Mengapa? Karena coverage hanya mengukur *apakah sebuah baris kode pernah dieksekusi* saat test berjalan, bukan *apakah test akan gagal jika logika di baris itu salah*. Bayangkan jika baris `decimal dpp = Math.Round(lineNet * 11m / 12m, 0, MidpointRounding.AwayFromZero);` tidak sengaja diubah menjadi `11m / 10m` atau operator `>` pada `IsReservationExpired` diubah menjadi `>=`. Jika test Anda tidak memeriksa angka eksak `13_062_500m` atau tidak menguji batas tepat hari ke-14, test suite akan tetap hijau.

[Mutation testing](../../../05-lampiran/glosarium.md#mutation-testing) memecahkan titik buta ini. Tool **Stryker.NET** (`dotnet-stryker`) bekerja dengan cara memodifikasi salinan kode sumber Anda secara otomatis—disebut menghasilkan **mutan**—lalu menjalankan test suite untuk setiap mutan:

- Mengubah operator aritmetika (`+` menjadi `-`, `*` menjadi `/`).
- Mengubah operator perbandingan (`>` menjadi `>=`, `==` menjadi `!=`).
- Mengubah nilai boolean (`true` menjadi `false`) atau menghapus blok kondisi.

Jika test suite gagal saat mutan disuntikkan, mutan tersebut berstatus **killed** (bagus: test Anda mendeteksi bug buatan). Jika test suite tetap lulus, mutan berstatus **survived** (peringatan: ada cabang logika atau perhitungan yang belum diuji secara tajam). Rasio mutan yang terbunuh terhadap total mutan yang diuji menghasilkan **mutation score**.

Di production, Anda tidak perlu menjalankan Stryker.NET pada seluruh project infrastruktur atau boilerplate DTO karena prosesnya memakan waktu (ia mengompilasi ulang dan menjalankan test berkali-kali). Fokuskan konfigurasi `stryker-config.json` pada file atau folder logika bisnis kritis seperti kalkulator pajak `BR-24`, valuasi moving average `BR-13`, dan mesin aturan persetujuan/kredit.

## Praktik

Di bagian ini kita membedah isi folder [`kode/`](kode/README.md) (`ErpTesting.slnx`) yang mengimplementasikan keempat lapisan pengujian di atas dalam satu solution .NET 10 yang bersih dan bebas warning (`TreatWarningsAsErrors`).

### Langkah 1 · Memahami struktur solution dan dependency

Solution `ErpTesting.slnx` memisahkan project Web API (`src/Belajar.TestingApi`) dan project pengujian (`tests/Belajar.TestingApi.Tests`). Mari periksa file project aplikasi utama terlebih dahulu.

```xml
// File: src/Belajar.TestingApi/Belajar.TestingApi.csproj
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Project aplikasi tidak membutuhkan paket NuGet eksternal karena `TimeProvider` dan `AddProblemDetails()` sudah tersedia bawaan di framework `.NET 10` (`Microsoft.AspNetCore.App`). Sementara itu, project test menambahkan `Microsoft.AspNetCore.Mvc.Testing` yang menyediakan `WebApplicationFactory<TEntryPoint>` serta runner xUnit:

```xml
// File: tests/Belajar.TestingApi.Tests/Belajar.TestingApi.Tests.csproj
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
    <ProjectReference Include="..\..\src\Belajar.TestingApi\Belajar.TestingApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

Semua versi paket di-pin secara eksplisit sesuai standar repository agar build tetap reprodusibel di mesin developer maupun CI.

### Langkah 2 · Meninjau service domain dan verifier kontrak

Buka `src/Belajar.TestingApi/ErpPricingService.cs`. File ini memuat tiga komponen inti yang mewakili aturan bisnis ERP **PT Jati Rekaan Furnitama**:

1. **`CalculatePpnBr24`**: menghitung nilai bersih baris (`lineNet`), DPP nilai lain `11/12` (`dpp`), PPN `12%` dari DPP (`ppn`), dan total baris. Setiap tahap pembulatan rupiah penuh memakai `Math.Round(..., 0, MidpointRounding.AwayFromZero)` secara eksplisit. Jika `qty <= 0`, `unitPrice < 0`, atau `discountRate` berada di luar rentang `[0, 1)`, method melempar `ArgumentException`.
2. **`ReceiveAndIssueBr13`**: menerima stok awal (`initQty`, `initValue`), menambahkan penerimaan baru (`inQty * inCost`), menghitung harga rata-rata bergerak (`avg`) dengan presisi 6 desimal, lalu menghitung nilai barang keluar (`outVal`) dengan presisi 4 desimal. Perhatikan guard khusus `outQty == qty ? totalVal : Math.Round(outQty * avg, 4, MidpointRounding.AwayFromZero)`: ketika seluruh stok dikeluarkan habis, seluruh `totalVal` dikosongkan agar tidak menyisakan residu pembulatan saat kuantitas sudah `0`.
3. **`IsReservationExpired`**: membandingkan `_time.GetUtcNow()` terhadap `reservedAtUtc.AddDays(14)` menggunakan `TimeProvider` yang disuntikkan melalui constructor.
4. **`CourierContractVerifier`**: memvalidasi bahwa dictionary payload webhook ekspedisi memuat seluruh key wajib (`trackingNo`, `deliveryOrderNo`, `status`, `deliveredAtUtc`) dan tidak bernilai `null`.

### Langkah 3 · Mengekspos endpoint Minimal API dan Problem Details

Pada `src/Belajar.TestingApi/Program.cs` (yang sudah kita lihat lengkap di bagian Konsep), `ErpPricingService` didaftarkan sebagai singleton dengan `TimeProvider.System` sebagai implementasi waktu produksi.

Endpoint `POST /api/v1/tax/calculate` membungkus pemanggilan `CalculatePpnBr24` dalam blok `try/catch (ArgumentException)` dan mengembalikan `Results.Problem(detail: ex.Message, statusCode: 400)`. Karena `builder.Services.AddProblemDetails()` sudah aktif, respons error otomatis berformat standar RFC 9457 (`application/problem+json`). Baris terakhir `public partial class Program;` membuka akses bagi `WebApplicationFactory<Program>` dari assembly test.

### Langkah 4 · Menulis integration test, `TimeProvider` test, contract test, dan architecture test

Sekarang mari bedah `tests/Belajar.TestingApi.Tests/TestingLanjutanTests.cs` secara utuh:

```csharp
// File: tests/Belajar.TestingApi.Tests/TestingLanjutanTests.cs
using System.Net.Http.Json;
using System.Reflection;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.TestingApi.Tests;

public sealed class TestingLanjutanTests : IClassFixture<WebApplicationFactory<Program>>
{
    private sealed class FixedTime(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private readonly WebApplicationFactory<Program> _factory;

    public TestingLanjutanTests(WebApplicationFactory<Program> factory) => _factory = factory;

    [Fact]
    public async Task BR24_PpnDppNilaiLainDanBR13_MovingAverageSesuaiContoh()
    {
        HttpClient client = _factory.CreateClient();

        HttpResponseMessage taxRes = await client.PostAsJsonAsync("/api/v1/tax/calculate",
            new { qty = 10m, unitPrice = 1_500_000m, discountRate = 0.05m });
        taxRes.EnsureSuccessStatusCode();
        TaxLineResult tax = (await taxRes.Content.ReadFromJsonAsync<TaxLineResult>())!;
        Assert.Equal(14_250_000m, tax.LineNet);
        Assert.Equal(13_062_500m, tax.DppNilaiLain);
        Assert.Equal(1_567_500m, tax.Ppn);

        HttpResponseMessage mvRes = await client.PostAsJsonAsync("/api/v1/inventory/moving-average",
            new { initQty = 10m, initValue = 80_000_000m, inQty = 5m, inCost = 8_600_000m, outQty = 4m });
        mvRes.EnsureSuccessStatusCode();
        StockValuation mv = (await mvRes.Content.ReadFromJsonAsync<StockValuation>())!;
        Assert.Equal(11m, mv.OnHandQty);
        Assert.Equal(90_200_000m, mv.TotalValue);
        Assert.Equal(8_200_000m, mv.MovingAverageCost);
    }

    [Fact]
    public void TimeProviderKontrakEkspedisiDanArchitectureBoundary()
    {
        var t0 = new DateTimeOffset(2026, 6, 1, 0, 0, 0, TimeSpan.Zero);
        var svc14 = new ErpPricingService(new FixedTime(t0.AddDays(14)));
        var svc15 = new ErpPricingService(new FixedTime(t0.AddDays(15)));
        Assert.False(svc14.IsReservationExpired(t0));
        Assert.True(svc15.IsReservationExpired(t0));

        Assert.True(CourierContractVerifier.IsValidPayload(new Dictionary<string, object?>
        {
            ["trackingNo"] = "EXP-001",
            ["deliveryOrderNo"] = "DO/JRF/2026/06/00001",
            ["status"] = "DELIVERED",
            ["deliveredAtUtc"] = "2026-06-15T10:00:00Z"
        }));

        foreach (FieldInfo f in typeof(ErpPricingService).GetFields(BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Instance))
        {
            Assert.DoesNotContain("DbContext", f.FieldType.Name);
        }
    }
}
```

Perhatikan beberapa hal penting dalam test di atas:

- Pada `BR24_PpnDppNilaiLainDanBR13_MovingAverageSesuaiContoh`, test tidak berhenti pada `EnsureSuccessStatusCode()`. Ia mendeserialisasi JSON respons HTTP menjadi `TaxLineResult` dan `StockValuation`, lalu menguji nilai persis hingga satuan rupiah (`14_250_000m`, `13_062_500m`, `1_567_500m` untuk `BR-24`, serta `11m`, `90_200_000m`, `8_200_000m` untuk `BR-13`).
- Pada `TimeProviderKontrakEkspedisiDanArchitectureBoundary`, kelas nested `FixedTime` meng-override `GetUtcNow()`. Kita menguji dua titik batas sekaligus: tepat 14 hari (`Assert.False`) dan 15 hari (`Assert.True`), sehingga jika ada perubahan operator `>` menjadi `>=` (mutasi khas Stryker.NET), test langsung gagal.
- Refleksi `GetFields(BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Instance)` memeriksa bahwa `ErpPricingService` tidak menyimpan field bertipe `*DbContext` secara langsung, menjaga pemisahan antara logika domain murni dan lapisan persistensi.

### Menjalankan dan menguji

Jalankan suite pengujian dari root repository menggunakan PowerShell:

```powershell
dotnet test 01-aspnet-core/bagian-3-production-ready/29-testing-lanjutan/kode/ErpTesting.slnx
```

Anda juga dapat menjalankan skrip verifikasi yang tersedia di folder `kode/`:

```powershell
pwsh -NoProfile -File 01-aspnet-core/bagian-3-production-ready/29-testing-lanjutan/kode/uji.ps1
```

Hasil yang diharapkan pada terminal:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.TestingApi -> ...\kode\src\Belajar.TestingApi\bin\Debug\net10.0\Belajar.TestingApi.dll
  Belajar.TestingApi.Tests -> ...\kode\tests\Belajar.TestingApi.Tests\bin\Debug\net10.0\Belajar.TestingApi.Tests.dll
Test run for ...\kode\tests\Belajar.TestingApi.Tests\bin\Debug\net10.0\Belajar.TestingApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 581 ms - Belajar.TestingApi.Tests.dll (net10.0)
```

Jika menjalankan `uji.ps1`, di baris akhir akan tercetak `LULUS ErpTesting.slnx`.

## Konvensi & best practice production

Tim engineering yang memelihara sistem ERP berskala menengah hingga besar menerapkan beberapa konvensi agar test suite tetap cepat, terbaca, dan dapat dipercaya sebagai gerbang rilis:

- **Tautkan kode aturan bisnis (`BR-xx`) pada nama test.** Penamaan seperti `BR24_PpnDppNilaiLain_SesuaiContoh` atau `BR13_MovingAverage_MengosongkanNilaiSaatStokHabis` memudahkan developer baru melacak alasan keberadaan sebuah test ketika membaca spesifikasi produk.
- **Uji titik batas pembulatan dan kondisi nol.** Selalu sertakan skenario dengan angka ganjil yang memicu pembulatan `MidpointRounding.AwayFromZero` serta kasus batas seperti pengeluaran stok hingga habis (`outQty == qty`) agar akumulasi selisih pembulatan Rp1 tidak tersembunyi.
- **Pisahkan test cepat dan test container dengan trait.** Gunakan `[Trait("Category", "Integration")]` pada test yang menyalakan Testcontainers agar developer bisa menjalankan `dotnet test --filter Category!=Integration` dalam hitungan detik saat mengedit kode, sementara CI menjalankan seluruh suite tanpa filter.
- **Jaga `TimeProvider` tetap mengalir lewat DI.** Jangan pernah mencampur `TimeProvider` dengan pemanggilan `DateTimeOffset.UtcNow` atau `DateTime.Now` di dalam helper statis tersembunyi; satu panggilan statis yang tertinggal sudah cukup membuat test kedaluwarsa menjadi flaky.
- **Jangan gunakan library berlisensi komersial di jalur utama tanpa persetujuan.** Beberapa library pengujian populer seperti FluentAssertions v8 mengubah model lisensinya menjadi komersial untuk penggunaan perusahaan di atas ambang tertentu. Gunakan `Assert.*` bawaan xUnit atau library berlisensi permisif seperti Shouldly/TUnit agar tidak menimbulkan risiko kepatuhan di kemudian hari.

> [!IMPORTANT]
> **Di production:** jalankan unit test domain, architecture test batas modul, contract test, dan `WebApplicationFactory<Program>` di setiap pull request; jalankan suite Testcontainers (SQL Server dan Redis) pada pipeline integrasi sebelum merge ke branch utama; serta jadwalkan Stryker.NET secara berkala untuk memverifikasi ketajaman asersi pada paket domain inti.

## Kesalahan umum (anti-pattern)

### 1. Memakai `DateTimeOffset.UtcNow` dan `Task.Delay` di test kedaluwarsa

```csharp
// Pseudo-code, tidak untuk dijalankan
public bool IsReservationExpired(DateTimeOffset reservedAtUtc) =>
    DateTimeOffset.UtcNow > reservedAtUtc.AddSeconds(2);

[Fact]
public async Task ExpiredAfterDelay()
{
    var created = DateTimeOffset.UtcNow;
    await Task.Delay(2100);
    Assert.True(svc.IsReservationExpired(created));
}
```

Akibatnya: suite test menjadi sangat lambat saat skenario bertambah, dan rawan flaky ketika runner CI mengalami lonjakan CPU sehingga `Task.Delay` meleset beberapa milidetik. Lebih buruk lagi, aturan bisnis aslinya (14 hari) tidak pernah benar-benar diuji karena tim menggantinya menjadi 2 detik hanya demi test.

```csharp
// File: src/Belajar.TestingApi/ErpPricingService.cs (pendekatan benar)
public bool IsReservationExpired(DateTimeOffset reservedAtUtc) =>
    _time.GetUtcNow() > reservedAtUtc.AddDays(14);
```

Dengan menyuntikkan `TimeProvider` dan menggunakan `FixedTime(t0.AddDays(14))` vs `FixedTime(t0.AddDays(15))`, aturan 14 hari asli teruji secara eksak dalam kurang dari satu milidetik.

### 2. Mengandalkan EF Core `InMemory` provider untuk test transaksi dan constraint

```csharp
// Pseudo-code, tidak untuk dijalankan
var options = new DbContextOptionsBuilder<ErpDbContext>()
    .UseInMemoryDatabase("TestDb")
    .Options;
```

Akibatnya: constraint unik SQL Server, `DeleteBehavior.Restrict`, `RowVersion` concurrency token, dan query locking `UPDLOCK` tidak pernah dievaluasi. Test lulus hijau di lokal, lalu gagal di production dengan SQL error `547` atau `2601` ketika dua staf gudang memproses barang yang sama bersamaan.

```csharp
// Pseudo-code, tidak untuk dijalankan (pola benar dengan Testcontainers)
await using var sqlContainer = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2025-latest").Build();
await sqlContainer.StartAsync();

var options = new DbContextOptionsBuilder<ErpDbContext>()
    .UseSqlServer(sqlContainer.GetConnectionString())
    .Options;
```

Gunakan `Testcontainers.MsSql` untuk setiap test yang memverifikasi perilaku database relasional, migration, dan concurrency.

> [!WARNING]
> **Jebakan:** memakai EF Core `InMemory` provider sebagai pengganti SQL Server adalah sumber false positive paling umum pada test backend .NET. Ia mengabaikan aturan relasional, locking, dan tipe presisi `decimal` SQL Server secara diam-diam.

### 3. Hanya memeriksa `StatusCode == 200` tanpa memverifikasi nilai bisnis

```csharp
// Pseudo-code, tidak untuk dijalankan
HttpResponseMessage res = await client.PostAsJsonAsync("/api/v1/tax/calculate",
    new { qty = 10m, unitPrice = 1_500_000m, discountRate = 0.05m });
Assert.Equal(HttpStatusCode.OK, res.StatusCode);
```

Akibatnya: jika developer tidak sengaja mengubah tarif PPN atau menghilangkan faktor `11m / 12m` pada DPP nilai lain, test tetap lulus selama endpoint tidak melempar exception. Mutan pada Stryker.NET akan berstatus survived semua.

```csharp
// File: tests/Belajar.TestingApi.Tests/TestingLanjutanTests.cs
TaxLineResult tax = (await taxRes.Content.ReadFromJsonAsync<TaxLineResult>())!;
Assert.Equal(14_250_000m, tax.LineNet);
Assert.Equal(13_062_500m, tax.DppNilaiLain);
Assert.Equal(1_567_500m, tax.Ppn);
```

Selalu baca payload respons dan verifikasi setiap field hasil kalkulasi terhadap angka acuan spesifikasi bisnis.

### 4. Membiarkan handler satu modul menyuntikkan `DbContext` modul lain

```csharp
// Pseudo-code, tidak untuk dijalankan
public sealed class SalesOrderHandler(SalesDbContext salesDb, InventoryDbContext inventoryDb)
{
    // Mengubah tabel stok langsung dari handler Sales
}
```

Akibatnya: batas bounded context antara Sales dan Inventory runtuh. Perubahan skema internal tabel gudang langsung mematahkan modul penjualan, dan ekstraksi service di masa depan (seperti milestone M3) menjadi sangat mahal karena dependensi saling melilit.

```csharp
// File: solusi/latihan-4/ModuleBoundaryRule.cs
var hasForbidden = typeof(SampleSalesHandler)
    .GetFields(BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Instance)
    .Any(f => f.FieldType.Name.EndsWith("DbContext", StringComparison.Ordinal));

if (hasForbidden) throw new Exception("Handler Sales tidak boleh memegang DbContext modul lain langsung");
```

Pasang architecture test di CI untuk menolak secara otomatis setiap kelas handler atau service yang menyimpan field bertipe `DbContext` milik modul lain.

## Di dunia nyata

Pada operasional ERP **PT Jati Rekaan Furnitama**, perubahan kecil pada aturan bisnis atau integrasi eksternal sering terjadi mengikuti regulasi dan kebutuhan bisnis. Misalnya, penyesuaian tarif dan aturan DPP nilai lain `11/12` (`BR-24`) mengacu pada regulasi perpajakan nasional sehingga setiap perubahan di `ErpPricingService` harus langsung diverifikasi terhadap angka contoh resmi (`DPP Rp13.062.500` dan `PPN Rp1.567.500` untuk 10 meja makan seharga `Rp1.500.000` dengan diskon `5%`). Jika selisih Rp1 saja muncul di faktur penjualan, bagian pajak (`TaxStaff`) akan mengalami penolakan saat sinkronisasi ke Coretax.

Di sisi gudang Jepara dan Surabaya, perhitungan moving average (`BR-13`) berjalan setiap kali staf gudang mencatat Goods Receipt bahan baku kayu jati maupun Material Issue ke lini produksi. Dengan menggabungkan integration test `WebApplicationFactory<Program>`, pengujian batas `TimeProvider` untuk reservation 14 hari (`BR-16`), contract test webhook ekspedisi pengiriman DO, serta architecture test batas modul (`M2-F12`), tim dapat merilis pembaruan setiap hari tanpa khawatir merusak modul lain atau merusak laporan akuntansi.

## Latihan

Empat latihan berikut tersedia beserta solusinya di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`. Kerjakan secara berurutan sebelum membandingkan dengan solusi.

1. **[Dasar] Kalkulator PPN DPP nilai lain (`BR-24`)** — Implementasikan perhitungan PPN dengan DPP nilai lain `11/12` dan tarif `12%` memakai `MidpointRounding.AwayFromZero` untuk skenario 10 meja makan MM-160 seharga `Rp1.500.000` dengan diskon `5%` (`solusi/latihan-1/`).
   - *Kriteria selesai:* menjalankan `dotnet run .\PpnDppCalculator.cs` di folder solusi mencetak `LULUS PpnDppCalculator` dengan hasil eksak `dpp = 13_062_500m` dan `ppn = 1_567_500m`.
2. **[Menengah] Verifikasi valuasi moving average (`BR-13`)** — Bangun skenario penerimaan dan pengeluaran stok papan jati (stok awal 10 unit senilai `Rp80.000.000`, masuk 5 unit @ `Rp8.600.000`, keluar 4 unit) dan verifikasi harga rata-rata serta nilai persediaan tersisa (`solusi/latihan-2/`).
   - *Kriteria selesai:* menjalankan `dotnet run .\MovingAverageBuilder.cs` mencetak `LULUS MovingAverageBuilder` dengan `avg = 8_200_000m` dan `remVal = 90_200_000m`.
3. **[Menengah] Pemeriksa kontrak webhook ekspedisi DO** — Buat fungsi `HasContract` yang memvalidasi bahwa payload webhook ekspedisi memuat key wajib (`trackingNo`, `deliveryOrderNo`, `status`) dengan nilai yang tidak kosong atau `null` (`solusi/latihan-3/`).
   - *Kriteria selesai:* menjalankan `dotnet run .\CourierContractCheck.cs` mencetak `LULUS CourierContractCheck`, lulus untuk payload lengkap, dan menolak payload yang hanya berisi `trackingNo`.
4. **[Tantangan] Aturan batas modul berbasis refleksi (`M2-F12`)** — Implementasikan pengecekan refleksi C# yang memeriksa seluruh field instance pada kelas handler Sales agar tidak ada field bertipe berakhiran `DbContext` yang dipegang langsung (`solusi/latihan-4/`).
   - *Kriteria selesai:* menjalankan `dotnet run .\ModuleBoundaryRule.cs` mencetak `LULUS ModuleBoundaryRule` untuk `SampleSalesHandler` yang hanya bergantung pada `SampleSalesService`, dan melempar exception jika field `DbContext` ditambahkan.

## Ringkasan

- Piramida pengujian .NET 10 menggabungkan unit test domain yang cepat, `WebApplicationFactory<Program>` untuk menguji pipeline HTTP ASP.NET Core dan `ProblemDetails`, serta `Testcontainers` (SQL Server & Redis) untuk menguji perilaku database dan cache yang identik dengan production.
- `public partial class Program;` di akhir `Program.cs` memungkinkan project test mem-boot Minimal API secara in-memory tanpa membuka port jaringan.
- `TimeProvider` menggantikan panggilan statis `DateTimeOffset.UtcNow` sehingga aturan berbasis waktu seperti reservation 14 hari (`BR-16`) dapat diuji secara deterministik di titik batasnya dalam hitungan milidetik.
- Contract test menjaga kesepakatan skema integrasi eksternal (webhook ekspedisi DO), sedangkan architecture test berbasis refleksi atau `NetArchTest.Rules` mencegah pelanggaran batas modul (`M2-F12`) sejak dini di CI.
- Mutation testing dengan Stryker.NET mengungkap asersi test yang lemah—seperti test yang hanya mengecek status `200 OK`—sehingga aturan finansial dan stok (`BR-13`, `BR-24`) benar-benar terlindungi.

## Referensi resmi

- [Integration tests in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests)
- [TimeProvider Class (`System.TimeProvider`)](https://learn.microsoft.com/en-us/dotnet/api/system.timeprovider)
- [Testing EF Core applications (Production database vs InMemory)](https://learn.microsoft.com/en-us/ef/core/testing/)
- [Testcontainers for .NET](https://dotnet.testcontainers.org/)
- [Stryker.NET Mutation Testing](https://stryker-mutator.io/docs/stryker-net/introduction/)
- [xUnit.net Getting Started (.NET Core)](https://xunit.net/docs/getting-started/netcore/cmdline)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur (Milestone M2)](../../capstone-erp-manufaktur/README.md):

- [ ] Suite integration test `WebApplicationFactory<Program>` dan Testcontainers (SQL Server & Redis) berjalan untuk endpoint utama dan aturan `BR-13`, `BR-16`, serta `BR-24` (`M2-F12`).
- [ ] Seluruh service yang bergantung pada waktu (reservation 14 hari, jatuh tempo 30 hari, idempotency 24 jam) menyuntikkan `TimeProvider` dan memiliki test batas waktu deterministik.
- [ ] Contract test webhook ekspedisi pengiriman DO (`M2-F08`) dan architecture test batas modul (`M2-F12`) aktif di pipeline CI tanpa pelanggaran referensi `DbContext` lintas modul.
- [ ] Mutation testing Stryker.NET telah dijalankan pada paket domain inti untuk memastikan tidak ada mutan kritis yang selamat pada rumus pajak dan valuasi stok.

---

← [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [30 · Caching](../30-caching/README.md) →
