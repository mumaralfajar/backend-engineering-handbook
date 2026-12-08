<!-- status:draft -->
# Modul 21 · Validation, error handling & dokumentasi API

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam

Pada modul sebelumnya kamu sudah membangun routing [Minimal APIs](../../../05-lampiran/glosarium.md#minimal-apis), memisahkan model persistence dari [DTO](../../../05-lampiran/glosarium.md#dto), menerapkan pagination yang stabil, dan mengelola API versioning. Namun API produksi tidak hanya melayani permintaan yang benar. Klien pasti mengirimkan SKU yang salah format, tanggal jatuh tempo sebelum tanggal mulai, anggaran yang tidak masuk akal, atau memicu error domain seperti konflik data dan pelanggaran aturan bisnis. Tanpa strategi validasi berlapis, pemetaan error terstandar, dan dokumentasi kontrak yang selalu sinkron dengan kode, konsumen API terpaksa menebak arti respons error mentah.

Studi kasus **PT Jati Rekaan Furnitama** pada modul ini memperlihatkan kebutuhan produksi nyata. Endpoint pendaftaran material baku (`POST /api/v1/materials`) memvalidasi format SKU, rentang harga `decimal`, dan aturan penyimpanan bahan berbahaya memakai fitur validasi bawaan .NET 10. Endpoint pembuatan work order (`POST /api/v1/work-orders`) membutuhkan validasi lintas-field lebih kaya lewat `FluentValidation`, sementara seluruh kegagalan domain maupun error tak terduga dipetakan seragam ke format [RFC 9457](../../../05-lampiran/glosarium.md#rfc-9457) (`application/problem+json`) memakai [IExceptionHandler](../../../05-lampiran/glosarium.md#iexceptionhandler) dan diterbitkan ke spesifikasi [OpenAPI](../../../05-lampiran/glosarium.md#openapi) beserta [Scalar UI](../../../05-lampiran/glosarium.md#scalar-ui).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, kamu mampu:

1. Mengaktifkan [validation](../../../05-lampiran/glosarium.md#validation) otomatis pada Minimal APIs .NET 10 via `AddValidation()` bersama [DataAnnotations](../../../05-lampiran/glosarium.md#data-annotations) dan `IValidatableObject`, serta mengetahui kapan menonaktifkannya per endpoint memakai `.DisableValidation()`.
2. Merancang validator aturan kompleks menggunakan [FluentValidation](../../../05-lampiran/glosarium.md#fluentvalidation) (`AbstractValidator<T>`) dan mengintegrasikannya secara bersih melalui `IEndpointFilter` generik.
3. Membangun rantai [IExceptionHandler](../../../05-lampiran/glosarium.md#iexceptionhandler) berlapis untuk mengubah domain exception menjadi status kode HTTP yang konsisten (`404`, `409`, `422`) dan menyanitasi error `500` agar detail internal tidak bocor ke luar.
4. Menyeragamkan seluruh respons error ke standar [Problem Details](../../../05-lampiran/glosarium.md#problem-details) RFC 9457 menggunakan `IProblemDetailsService` dan `CustomizeProblemDetails` sehingga setiap payload menyertakan `traceId`.
5. Menghasilkan dokumen OpenAPI native dengan `Microsoft.AspNetCore.OpenApi` serta menyajikan halaman dokumentasi interaktif menggunakan `Scalar.AspNetCore`.

## Konsep

### 1. Batas kepercayaan dan dua lapis validasi backend

Setiap payload HTTP yang masuk ke server merupakan input tidak tepercaya. Klien dapat mengirimkan JSON cacat, angka melebihi kapasitas, string kosong, maupun data sah secara sintaksis yang tetap melanggar aturan operasional pabrik. Sebelum kode bisnis menyentuh struktur data apa pun, aplikasi wajib menegakkan tiga tahap pemeriksaan berurutan agar setiap jenis kegagalan ditangani tepat pada batas yang semestinya:

- **Deserialisasi dan binding tipe (transport layer)**: mengurai JSON masuk menjadi record C#. Ketika klien mengirimkan string non-numerik untuk field `decimal` atau JSON tidak lengkap, layer binding langsung menghentikan eksekusi sebelum logika handler disentuh. Bila layanan `AddProblemDetails()` aktif bersama `UseStatusCodePages()`, kegagalan parsing ini pun ikut dikembalikan dalam format `application/problem+json` secara otomatis alih-alih halaman teks mentah.
- **Validasi sintaktis (input validation)**: memeriksa struktur, panjang string, pola regex, batas nilai `Range`, dan keterkaitan antarkolom pada objek permintaan itu sendiri. Contohnya memastikan `Sku` cocok dengan pola `^JRF-[A-Z0-9]{4}$` atau `DueDateUtc > StartDateUtc`. Lapisan ini menghasilkan `400 Bad Request` dengan daftar field bermasalah di properti `errors`.
- **Invariant bisnis ([invariant](../../../05-lampiran/glosarium.md#invariant))**: memeriksa aturan domain yang bergantung pada kondisi penyimpanan atau aturan kapasitas operasional perusahaan, misalnya menolak pendaftaran material dengan SKU kembar (`409 Conflict`), menolak work order kilat yang melampaui kapasitas 200 unit per batch (`422 Unprocessable Content`), atau melaporkan work order yang tidak ditemukan (`404 Not Found`).

Memisahkan ketiga lapisan tersebut membuat endpoint handler tetap ramping, menghilangkan blok `if/else` berulang di setiap rute, dan memudahkan tim mengganti library validasi maupun memodifikasi aturan domain tanpa mematahkan kontrak error klien.

```mermaid
flowchart TD
  Req["HTTP Request JSON"] --> BuiltIn{"Filter .NET 10 AddValidation()"}
  BuiltIn -- "Gagal DataAnnotations" --> PD400A["400 ProblemDetails + errors (traceId)"]
  BuiltIn -- "Lolos / .DisableValidation()" --> FlFilter{"IEndpointFilter FluentValidation"}
  FlFilter -- "Gagal aturan lintas-field" --> PD400B["400 ProblemDetails + errors (traceId)"]
  FlFilter -- "Lolos" --> Handler["Endpoint Handler + ManufacturingStore"]
  Handler -- "Throw DomainException / Crash" --> ExMid["UseExceptionHandler Middleware"]
  ExMid --> DomEx{"DomainExceptionHandler"}
  DomEx -- "404 / 409 / 422" --> WritePD["IProblemDetailsService -> application/problem+json"]
  DomEx -- "Bukan domain (return false)" --> FallEx["FallbackExceptionHandler (500 tersanitasi)"]
  FallEx --> WritePD
  Handler -- "Sukses" --> OkRes["200 OK / 201 Created + Location"]
```

### 2. Validasi bawaan Minimal APIs .NET 10 vs FluentValidation

Selama beberapa rilis sebelumnya, pengembang Minimal APIs harus menulis endpoint filter manual bahkan hanya untuk memeriksa atribut `[Required]` atau `[Range]` karena validasi otomatis hanya dimiliki controller MVC (`[ApiController]`). Mulai .NET 10, ASP.NET Core menyediakan dukungan validasi bawaan langsung di Minimal APIs lewat `builder.Services.AddValidation()`. Saat proyek dikompilasi, source generator C# memindai seluruh parameter handler endpoint dan menghasilkan resolver validasi teroptimasi yang mengevaluasi atribut [DataAnnotations](../../../05-lampiran/glosarium.md#data-annotations) maupun method `Validate` dari `IValidatableObject` sebelum logika bisnis dijalankan. Pendekatan source generation ini kompatibel penuh dengan Native AOT serta pemangkasan biner karena menghindari pemindaian refleksi lambat saat runtime, dan langsung membalas `400 Bad Request` dalam format `HttpValidationProblemDetails` lengkap dengan kamus `errors`.

Lantas kapan kita tetap memilih [FluentValidation](../../../05-lampiran/glosarium.md#fluentvalidation)? Atribut DataAnnotations menempel langsung pada model request sehingga mulai terasa kaku ketika aturan validasi membutuhkan komposisi aturan kondisional (`When(...)`), pemisahan pesan galat untuk skenario kompleks, pemanggilan validator secara asynchronous yang menerima `CancellationToken`, atau ketika pengembang ingin menjaga DTO request bebas dari dependensi validasi dan menguji aturan bisnis input lewat unit test `TestValidate` secara murni. Selain itu, pendaftaran `AddValidatorsFromAssemblyContaining<Program>()` mendaftarkan setiap validator dengan lifetime `Scoped` secara default sehingga validator kelak aman menyuntikkan service berumur request bila diperlukan. Untuk menghindari validasi ganda atau bentrok antara aturan bawaan `.NET 10` dan `FluentValidation` pada endpoint tertentu, panggil `.DisableValidation()` di definisi endpoint Minimal API lalu pasang `IEndpointFilter` yang mengeksekusi `IValidator<T>`.

### 3. ProblemDetails RFC 9457, traceId, dan konsistensi status kode

Sebelum standar RFC 7807 yang kini diperbarui menjadi [RFC 9457](../../../05-lampiran/glosarium.md#rfc-9457), setiap layanan REST sering menciptakan struktur JSON error sendiri (`{ error: "..." }`, `{ success: false, msg: "..." }`). Fragmentasi ini memaksa aplikasi frontend maupun mitra webhook menulis parser error berbeda-beda untuk tiap microservice. RFC 9457 menstandarkan media type `application/problem+json` beserta lima anggota inti:

- `type`: URI penanda jenis masalah (misalnya `https://errors.jatirekaan.id/conflict`), berfungsi sebagai pengenal mesin yang stabil meskipun teks terjemahan pada `title` atau `detail` berubah sewaktu-waktu.
- `title`: ringkasan singkat yang selalu konsisten untuk kategori masalah yang sama sehingga mudah dikelompokkan dalam dasbor pemantauan log.
- `status`: status kode HTTP numerik (`400`, `404`, `409`, `422`, `500`) yang disalin persis dari status kode respons HTTP agar payload mandiri ketika diteruskan lewat antrean atau gateway.
- `detail`: penjelasan spesifik insiden saat ini bagi pengembang atau operator tanpa menyertakan detail rahasia sistem internal.
- `instance`: pengidentifikasi permintaan yang gagal, misalnya `POST /api/v1/work-orders`.

Selain lima field baku tersebut, `ProblemDetails` memperbolehkan field ekstensi (extension members). Untuk error validasi, subkelas `HttpValidationProblemDetails` menambahkan properti `errors` berisi peta nama field ke daftar pesan galat. Di ASP.NET Core, `builder.Services.AddProblemDetails(options => ...)` memungkinkan pengisian otomatis ekstensi `traceId` yang mengambil `Activity.Current?.Id ?? context.HttpContext.TraceIdentifier` melalui `CustomizeProblemDetails` di satu titik terpusat. Dengan sinkronisasi W3C Trace Context ini, nomor `traceId` yang diterima operator pabrik langsung cocok dengan `trace_id` di log OpenTelemetry server.

Menentukan status kode HTTP secara konsisten juga sama pentingnya dengan struktur JSON agar proxy, SDK klien, dan mekanisme retry berperilaku benar:

| Kondisi | Status kode HTTP | Alasan semantik |
| :--- | :--- | :--- |
| Format field, tipe, atau batas dasar salah | `400 Bad Request` | Struktur payload gagal validasi awal |
| Entitas atau nomor order tidak ditemukan | `404 Not Found` | Resource dengan kunci tersebut tidak ada |
| SKU atau nomor work order sudah ada | `409 Conflict` | Melanggar keunikan data di state saat ini |
| Format valid, tetapi melanggar aturan bisnis | `422 Unprocessable Content` | Anggaran terlampaui atau kapasitas kilat penuh |
| Kegagalan infrastruktur tak terduga | `500 Internal Server Error` | Bug internal atau DB putus (wajib disanitasi) |

### 4. Rantai IExceptionHandler dan IProblemDetailsService

Di proyek klasik, penangkapan error global biasa dibuat lewat custom middleware yang menelan `Exception` di dalam blok `try/catch` lalu memanggil `WriteAsJsonAsync`. Pendekatan manual tersebut rawan membocorkan `exception.StackTrace`, sering melewati kustomisasi `ProblemDetailsOptions`, serta sulit dipecah menjadi modul tanggung jawab yang terpisah antara error domain dan kegagalan infrastruktur.

ASP.NET Core memperkenalkan [IExceptionHandler](../../../05-lampiran/glosarium.md#iexceptionhandler) yang dieksekusi berurutan oleh middleware `app.UseExceptionHandler()` sesuai urutan pendaftaran pada container DI. Handler pertama yang menangani jenis exception tertentu mengembalikan `true` agar pemrosesan berhenti; jika exception bukan cakupannya, handler mengembalikan `false` sehingga eksekusi mengalir ke handler berikutnya mengikuti pola [Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility). Di PT Jati Rekaan Furnitama, `DomainExceptionHandler` didaftarkan sebelum `FallbackExceptionHandler`. Keduanya wajib memanggil `IProblemDetailsService.TryWriteAsync(...)` — bukan `httpContext.Response.WriteAsJsonAsync(...)` langsung — agar seluruh aturan global di `CustomizeProblemDetails` (`traceId`, `instance`, serta negosiasi header `Accept` untuk `application/problem+json`) selalu dijalankan secara seragam.

Yang tidak kalah krusial: `FallbackExceptionHandler` wajib menuliskan pesan generik pada `Detail` sambil mencatat exception asli lengkap beserta stack trace hanya ke `ILogger`. Membocorkan string seperti `"Koneksi internal ERP-DB-CLUSTER-01 terputus"` ke klien HTTP membuka celah informasi topologi internal dan nama host bagi penyerang.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada ekosistem .NET 10, paket dokumentasi lama Swashbuckle tidak lagi disertakan di template default karena digantikan paket resmi `Microsoft.AspNetCore.OpenApi` yang membangun spesifikasi dokumen saat runtime atau saat build tanpa bergantung pada refleksi lambat, mendukung penuh AOT serta trim-safe metadata dari endpoint `.WithSummary()`, `.Produces<T>()`, dan validasi `.NET 10`. Untuk tampilan UI interaktifnya, `Scalar.AspNetCore` menjadi pasangan modern ringan yang langsung membaca endpoint `/openapi/v1.json`.

### 5. OpenAPI native dan Scalar UI di ASP.NET Core 10

Dokumentasi API yang ditulis terpisah di wiki atau spreadsheet hampir selalu usang dalam hitungan minggu. Dengan `Microsoft.AspNetCore.OpenApi`, metadata tipe permintaan/respons, kode status `201`/`400`/`404`/`409`/`422`/`500`, deskripsi operasi, serta aturan skema dari DataAnnotations langsung dirangkai menjadi dokumen JSON pada `/openapi/v1.json`. Kita dapat menyesuaikan dokumen pada level global lewat `AddDocumentTransformer` (misalnya mengisi `Info.Title`, `Info.Version`, atau skema autentikasi) maupun per endpoint lewat `AddOperationTransformer` tanpa mengubah logika bisnis handler.

Untuk menguji dan mengeksplorasi spesifikasi tersebut secara visual saat pengembangan, `app.MapScalarApiReference()` dari paket `Scalar.AspNetCore` menyajikan halaman interaktif modern di `/scalar/v1`. Halaman dokumentasi ini menampilkan contoh payload serta mengizinkan pengiriman request uji langsung dari browser. Karena halaman dokumentasi memperlihatkan seluruh daftar endpoint internal dan skema payload, pendaftaran `MapOpenApi()` dan `MapScalarApiReference()` sebaiknya dibatasi hanya pada `app.Environment.IsDevelopment()` (atau dilindungi autentikasi gateway di staging) agar permukaan serang produksi tetap minimal.

Pada level endpoint, metode seperti `.Produces<MaterialResponse>(StatusCodes.Status201Created)`, `.ProducesValidationProblem()`, dan `.ProducesProblem(StatusCodes.Status409Conflict)` memberi tahu pembangkit dokumen OpenAPI status kode apa saja yang sah dikembalikan handler. Tanpa deklarasi respons tersebut, spesifikasi JSON hanya mencatat `200 OK` default sehingga generator kode TypeScript/C# tidak mengetahui struktur payload `ProblemDetails` yang mungkin diterima saat request gagal.

## Praktik

Mari bangun aplikasi **Belajar.ValidationApi** di dalam [ValidationErp.slnx](kode/ValidationErp.slnx) untuk PT Jati Rekaan Furnitama dengan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` agar setiap peringatan nullable atau kode tidak terpakai langsung terdeteksi sejak kompilasi awal.

### Langkah 1: Menyiapkan csproj dengan paket OpenAPI, Scalar, dan FluentValidation

Tambahkan paket `FluentValidation` (`12.2.0`), `FluentValidation.DependencyInjectionExtensions` (`12.2.0`), `Microsoft.AspNetCore.OpenApi` (`10.0.15`), dan `Scalar.AspNetCore` (`3.4.4`) pada [Belajar.ValidationApi.csproj](kode/src/Belajar.ValidationApi/Belajar.ValidationApi.csproj):

```xml
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="FluentValidation" Version="12.2.0" />
    <PackageReference Include="FluentValidation.DependencyInjectionExtensions" Version="12.2.0" />
    <PackageReference Include="Microsoft.AspNetCore.OpenApi" Version="10.0.15" />
    <PackageReference Include="Scalar.AspNetCore" Version="3.4.4" />
  </ItemGroup>
</Project>
```

Pada proyek test [Belajar.ValidationApi.Tests.csproj](kode/tests/Belajar.ValidationApi.Tests/Belajar.ValidationApi.Tests.csproj), sertakan `Microsoft.AspNetCore.Mvc.Testing` (`10.0.15`), `Microsoft.NET.Test.Sdk` (`18.11.0`), `xunit` (`2.9.3`), dan `xunit.runner.visualstudio` (`3.1.5`).

### Langkah 2: Hierarki domain exception dan model request manufaktur

Definisikan hierarki exception bisnis yang membawa kode error mesin stabil (`ErrorCode`) pada [DomainExceptions.cs](kode/src/Belajar.ValidationApi/Domain/DomainExceptions.cs):

```csharp
// File: src/Belajar.ValidationApi/Domain/DomainExceptions.cs
namespace Belajar.ValidationApi.Domain;

public abstract class ManufacturingDomainException(
    string errorCode,
    string message) : Exception(message)
{
    public string ErrorCode { get; } = errorCode;
}

public sealed class DomainNotFoundException(string resource, string key)
    : ManufacturingDomainException(
        "RESOURCE_NOT_FOUND",
        $"{resource} dengan kunci '{key}' tidak ditemukan.")
{
    public string Resource { get; } = resource;
    public string Key { get; } = key;
}

public sealed class DomainConflictException(string resource, string key)
    : ManufacturingDomainException(
        "RESOURCE_CONFLICT",
        $"{resource} dengan kunci '{key}' sudah terdaftar.")
{
    public string Resource { get; } = resource;
    public string Key { get; } = key;
}

public sealed class BusinessRuleViolationException(string errorCode, string message)
    : ManufacturingDomainException(errorCode, message);
```

Selanjutnya bangun model permintaan, respons, dan penyimpanan `ManufacturingStore` berbasis `TimeProvider` pada [ManufacturingModels.cs](kode/src/Belajar.ValidationApi/Domain/ManufacturingModels.cs). Perhatikan perbedaan eksplisit antara `CreateMaterialRequest` (memakai DataAnnotations dan `IValidatableObject` agar divalidasi oleh `AddValidation()` .NET 10) dan `CreateWorkOrderRequest` (tanpa atribut validasi agar ditangani penuh oleh FluentValidation). Pada `CreateMaterialRequest`, properti `UnitCostIdr` dibatasi memakai `[Range(typeof(decimal), "1000", "500000000")]` supaya harga nol atau negatif langsung tertolak, sementara `Validate(...)` memastikan bahan baku berbahaya (`IsHazardous == true`) tidak pernah melampaui masa simpan gudang 90 hari.

Di sisi penyimpanan domain, `ManufacturingStore` melakukan normalisasi huruf kapital pada kode SKU dan nomor work order, mengunci operasi penulisan dengan `ConcurrentDictionary.TryAdd` agar konkurensi duplikat selalu melempar `DomainConflictException` (`409`), lalu mengevaluasi batas anggaran produksi (`BudgetLimitIdr`) dan kapasitas prioritas kilat (`RushOrder`) memakai `decimal` presisi basis 10 sebelum mengonversi jam jatuh tempo ke UTC:

```csharp
// File: src/Belajar.ValidationApi/Domain/ManufacturingModels.cs
using System.Collections.Concurrent;
using System.ComponentModel.DataAnnotations;

namespace Belajar.ValidationApi.Domain;

public sealed record CreateMaterialRequest : IValidatableObject
{
    [Required(ErrorMessage = "SKU bahan baku wajib diisi.")]
    [RegularExpression(
        @"^JRF-[A-Z0-9]{4}$",
        ErrorMessage = "Format SKU wajib 'JRF-' diikuti 4 huruf kapital atau angka.")]
    public string Sku { get; init; } = string.Empty;

    [Required(ErrorMessage = "Nama bahan baku wajib diisi.")]
    [StringLength(80, MinimumLength = 3, ErrorMessage = "Nama bahan baku harus 3-80 karakter.")]
    public string Name { get; init; } = string.Empty;

    [Range(typeof(decimal), "1000", "500000000", ErrorMessage = "Harga satuan harus di antara Rp 1.000 dan Rp 500.000.000.")]
    public decimal UnitCostIdr { get; init; }

    public bool IsHazardous { get; init; }

    [Range(1, 365, ErrorMessage = "Maksimum hari simpan harus antara 1 dan 365 hari.")]
    public int MaxStorageDays { get; init; } = 180;

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (IsHazardous && MaxStorageDays > 90)
        {
            yield return new ValidationResult(
                "Bahan berbahaya hanya boleh disimpan maksimal 90 hari di gudang PT Jati Rekaan Furnitama.",
                [nameof(MaxStorageDays), nameof(IsHazardous)]);
        }
    }
}

public sealed record MaterialResponse(
    string Sku,
    string Name,
    decimal UnitCostIdr,
    bool IsHazardous,
    int MaxStorageDays,
    DateTimeOffset CreatedAtUtc);

// Tanpa DataAnnotations agar seluruh aturan ditangani oleh FluentValidation.
public sealed record CreateWorkOrderRequest(
    string OrderNumber,
    string MaterialSku,
    int Quantity,
    decimal BudgetLimitIdr,
    DateTimeOffset StartDateUtc,
    DateTimeOffset DueDateUtc,
    bool RushOrder);

public sealed record WorkOrderResponse(
    string OrderNumber,
    string MaterialSku,
    int Quantity,
    decimal EstimatedTotalIdr,
    DateTimeOffset StartDateUtc,
    DateTimeOffset DueDateUtc,
    DateTimeOffset CreatedAtUtc);

public sealed class ManufacturingStore(TimeProvider timeProvider)
{
    private readonly ConcurrentDictionary<string, MaterialResponse> _materials = new(
        [
            KeyValuePair.Create(
                "JRF-KAYU",
                new MaterialResponse(
                    "JRF-KAYU",
                    "Kayu Jati Perhutani Grade A",
                    1_250_000m,
                    false,
                    365,
                    new DateTimeOffset(2026, 1, 10, 2, 0, 0, TimeSpan.Zero))),
            KeyValuePair.Create(
                "JRF-PERN",
                new MaterialResponse(
                    "JRF-PERN",
                    "Pernis Poliuretan Semi-Matte",
                    420_000m,
                    true,
                    60,
                    new DateTimeOffset(2026, 1, 10, 2, 30, 0, TimeSpan.Zero))),
        ],
        StringComparer.OrdinalIgnoreCase);

    private readonly ConcurrentDictionary<string, WorkOrderResponse> _workOrders = new(
        StringComparer.OrdinalIgnoreCase);

    public MaterialResponse AddMaterial(CreateMaterialRequest request)
    {
        var sku = request.Sku.Trim().ToUpperInvariant();
        var item = new MaterialResponse(
            sku,
            request.Name.Trim(),
            request.UnitCostIdr,
            request.IsHazardous,
            request.MaxStorageDays,
            timeProvider.GetUtcNow());

        if (!_materials.TryAdd(sku, item))
        {
            throw new DomainConflictException("Material", sku);
        }

        return item;
    }

    public MaterialResponse GetMaterial(string sku)
    {
        if (!_materials.TryGetValue(sku, out var item))
        {
            throw new DomainNotFoundException("Material", sku);
        }

        return item;
    }

    public WorkOrderResponse CreateWorkOrder(CreateWorkOrderRequest request)
    {
        var material = GetMaterial(request.MaterialSku);
        var orderNumber = request.OrderNumber.Trim().ToUpperInvariant();

        if (_workOrders.ContainsKey(orderNumber))
        {
            throw new DomainConflictException("WorkOrder", orderNumber);
        }

        if (request.RushOrder && request.Quantity > 200)
        {
            throw new BusinessRuleViolationException(
                "RUSH_CAPACITY_EXCEEDED",
                "Work order prioritas kilat maksimal memesan 200 unit per batch.");
        }

        var estimatedTotal = material.UnitCostIdr * request.Quantity;
        if (estimatedTotal > request.BudgetLimitIdr)
        {
            throw new BusinessRuleViolationException(
                "BUDGET_LIMIT_EXCEEDED",
                $"Estimasi biaya Rp {estimatedTotal:N0} melebihi batas anggaran Rp {request.BudgetLimitIdr:N0}.");
        }

        var order = new WorkOrderResponse(
            orderNumber,
            material.Sku,
            request.Quantity,
            estimatedTotal,
            request.StartDateUtc.ToUniversalTime(),
            request.DueDateUtc.ToUniversalTime(),
            timeProvider.GetUtcNow());

        if (!_workOrders.TryAdd(orderNumber, order))
        {
            throw new DomainConflictException("WorkOrder", orderNumber);
        }

        return order;
    }

    public WorkOrderResponse GetWorkOrder(string orderNumber)
    {
        if (!_workOrders.TryGetValue(orderNumber, out var order))
        {
            throw new DomainNotFoundException("WorkOrder", orderNumber);
        }

        return order;
    }
}
```

### Langkah 3: Validator FluentValidation dan IEndpointFilter generik

Buat aturan lintas-field untuk `CreateWorkOrderRequest` di [WorkOrderValidator.cs](kode/src/Belajar.ValidationApi/Validation/WorkOrderValidator.cs), kemudian pasang jembatan `IEndpointFilter` generik di [FluentValidationFilter.cs](kode/src/Belajar.ValidationApi/Validation/FluentValidationFilter.cs) yang menerjemahkan `ValidationResult.ToDictionary()` ke `TypedResults.ValidationProblem(...)`.

Berbeda dari filter validasi otomatis milik DataAnnotations, `FluentValidationFilter<TRequest>` memungkinkan kita menyuntikkan `IValidator<TRequest>` melalui constructor dan memanggil `ValidateAsync` beserta `context.HttpContext.RequestAborted` sehingga pembatalan request dari klien langsung membatalkan proses validasi asinkron bila kelak validator mengakses database. Bila terdapat error, `result.ToDictionary()` mengonversi seluruh kegagalan per properti menjadi peta string-array yang sesuai dengan spesifikasi `HttpValidationProblemDetails`, lalu menghentikan pipeline sehingga endpoint handler `CreateWorkOrder` tidak pernah dipanggil dengan data invalid:

```csharp
// File: src/Belajar.ValidationApi/Validation/WorkOrderValidator.cs
using Belajar.ValidationApi.Domain;
using FluentValidation;

namespace Belajar.ValidationApi.Validation;

public sealed class WorkOrderValidator : AbstractValidator<CreateWorkOrderRequest>
{
    public WorkOrderValidator()
    {
        RuleFor(x => x.OrderNumber)
            .NotEmpty().WithMessage("Nomor work order wajib diisi.")
            .Matches(@"^WO-\d{4}-\d{3}$").WithMessage("Nomor work order wajib berformat 'WO-YYYY-NNN'.");

        RuleFor(x => x.MaterialSku)
            .NotEmpty().WithMessage("SKU material wajib diisi.")
            .Matches(@"^JRF-[A-Z0-9]{4}$").WithMessage("Format SKU material tidak valid.");

        RuleFor(x => x.Quantity)
            .InclusiveBetween(1, 5000).WithMessage("Kuantitas produksi harus antara 1 dan 5.000 unit.");

        RuleFor(x => x.BudgetLimitIdr)
            .GreaterThan(0m).WithMessage("Batas anggaran harus lebih besar dari nol.");

        RuleFor(x => x.DueDateUtc)
            .GreaterThan(x => x.StartDateUtc)
            .WithMessage("Tanggal jatuh tempo wajib lebih akhir daripada tanggal mulai produksi.");
    }
}
```

```csharp
// File: src/Belajar.ValidationApi/Validation/FluentValidationFilter.cs
using FluentValidation;

namespace Belajar.ValidationApi.Validation;

public sealed class FluentValidationFilter<TRequest>(IValidator<TRequest> validator) : IEndpointFilter
    where TRequest : class
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        var argument = context.Arguments.OfType<TRequest>().FirstOrDefault();
        if (argument is null)
        {
            return TypedResults.BadRequest("Payload request tidak ditemukan.");
        }

        var result = await validator.ValidateAsync(argument, context.HttpContext.RequestAborted);
        if (!result.IsValid)
        {
            return TypedResults.ValidationProblem(
                result.ToDictionary(),
                title: "Validasi input work order gagal.");
        }

        return await next(context);
    }
}
```

### Langkah 4: Rantai global IExceptionHandler dan ProblemDetails

Implementasikan `DomainExceptionHandler` (untuk 404, 409, 422) dan `FallbackExceptionHandler` (untuk 500 tersanitasi) pada [GlobalExceptionHandler.cs](kode/src/Belajar.ValidationApi/ErrorHandling/GlobalExceptionHandler.cs). Keduanya menyuntikkan `IProblemDetailsService` agar `CustomizeProblemDetails` tetap memperkaya setiap respons dengan `traceId` dan `instance`.

Pola pemetaan `switch` pada `DomainExceptionHandler` menjamin setiap subkelas `ManufacturingDomainException` memiliki status kode HTTP, `Title`, dan `Type` URI yang konsisten sekaligus menyalin `domainEx.ErrorCode` ke anggota ekstensi JSON `errorCode`. Jika exception yang tertangkap bukan turunan `ManufacturingDomainException` (misalnya `InvalidOperationException` dari kegagalan koneksi database), `DomainExceptionHandler` mengembalikan `false` supaya exception berpindah ke `FallbackExceptionHandler`, yang kemudian mencatat detail lengkap ke log internal dan membalas respons `500` tanpa memaparkan pesan teknis sensitif ke publik:

```csharp
// File: src/Belajar.ValidationApi/ErrorHandling/GlobalExceptionHandler.cs
using Belajar.ValidationApi.Domain;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace Belajar.ValidationApi.ErrorHandling;

public sealed class DomainExceptionHandler(IProblemDetailsService problemDetailsService) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (exception is not ManufacturingDomainException domainEx)
        {
            return false;
        }

        var (statusCode, title, type) = domainEx switch
        {
            DomainNotFoundException => (
                StatusCodes.Status404NotFound,
                "Resource tidak ditemukan",
                "https://errors.jatirekaan.id/not-found"),
            DomainConflictException => (
                StatusCodes.Status409Conflict,
                "Konflik data unik",
                "https://errors.jatirekaan.id/conflict"),
            BusinessRuleViolationException => (
                StatusCodes.Status422UnprocessableEntity,
                "Pelanggaran aturan bisnis manufaktur",
                "https://errors.jatirekaan.id/business-rule"),
            _ => (
                StatusCodes.Status400BadRequest,
                "Permintaan domain tidak valid",
                "https://errors.jatirekaan.id/bad-request")
        };

        httpContext.Response.StatusCode = statusCode;
        var problem = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = domainEx.Message,
            Type = type,
            Extensions =
            {
                ["errorCode"] = domainEx.ErrorCode
            }
        };

        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = problem
        });
    }
}

public sealed class FallbackExceptionHandler(
    IProblemDetailsService problemDetailsService,
    ILogger<FallbackExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        logger.LogError(
            exception,
            "Terjadi error tak terduga saat memproses {Method} {Path}.",
            httpContext.Request.Method,
            httpContext.Request.Path);

        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;

        // Pesan internal dan stack trace sengaja tidak dikirim ke klien demi keamanan.
        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status500InternalServerError,
            Title = "Kesalahan internal server",
            Detail = "Terjadi kegagalan tak terduga pada sistem ERP. Gunakan traceId saat menghubungi tim operasi.",
            Type = "https://errors.jatirekaan.id/internal-error"
        };

        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = problem
        });
    }
}
```

### Langkah 5: Endpoint OpenAPI, Program.cs, Scalar UI, dan pengujian integrasi

Rangkai grup endpoint pada [ManufacturingEndpoints.cs](kode/src/Belajar.ValidationApi/Endpoints/ManufacturingEndpoints.cs) lengkap dengan anotasi metadata OpenAPI (`.WithSummary`, `.Produces<T>`, `.ProducesValidationProblem()`, `.ProducesProblem(...)`) serta `.DisableValidation()` pada rute work order yang menggunakan `FluentValidationFilter`:

```csharp
// File: src/Belajar.ValidationApi/Endpoints/ManufacturingEndpoints.cs
using Belajar.ValidationApi.Domain;
using Belajar.ValidationApi.Validation;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Belajar.ValidationApi.Endpoints;

public static class ManufacturingEndpoints
{
    public static RouteGroupBuilder MapManufacturingApi(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/v1")
            .WithTags("Manufaktur PT Jati Rekaan Furnitama");

        group.MapPost("/materials", CreateMaterial)
            .WithName("CreateMaterial")
            .WithSummary("Mendaftarkan material baku baru (validasi DataAnnotations .NET 10)")
            .Produces<MaterialResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status409Conflict);

        group.MapPost("/work-orders", CreateWorkOrder)
            .DisableValidation()
            .AddEndpointFilter<FluentValidationFilter<CreateWorkOrderRequest>>()
            .WithName("CreateWorkOrder")
            .WithSummary("Membuat work order produksi (validasi FluentValidation lintas field)")
            .Produces<WorkOrderResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity);

        group.MapGet("/work-orders/{orderNumber}", GetWorkOrder)
            .WithName("GetWorkOrder")
            .WithSummary("Mengambil detail work order berdasarkan nomor")
            .Produces<WorkOrderResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound);

        group.MapPost("/diagnostics/simulate-crash", SimulateCrash)
            .WithName("SimulateCrash")
            .WithSummary("Simulasi error internal untuk verifikasi ProblemDetails 500 tersanitasi")
            .ProducesProblem(StatusCodes.Status500InternalServerError);

        return group;
    }

    private static Created<MaterialResponse> CreateMaterial(
        CreateMaterialRequest request,
        ManufacturingStore store)
    {
        var created = store.AddMaterial(request);
        return TypedResults.Created($"/api/v1/materials/{created.Sku}", created);
    }

    private static Created<WorkOrderResponse> CreateWorkOrder(
        CreateWorkOrderRequest request,
        ManufacturingStore store)
    {
        var created = store.CreateWorkOrder(request);
        return TypedResults.Created($"/api/v1/work-orders/{created.OrderNumber}", created);
    }

    private static Ok<WorkOrderResponse> GetWorkOrder(
        string orderNumber,
        ManufacturingStore store)
    {
        return TypedResults.Ok(store.GetWorkOrder(orderNumber));
    }

    private static IResult SimulateCrash()
    {
        throw new InvalidOperationException("Koneksi internal ERP-DB-CLUSTER-01 terputus (rahasia).");
    }
}
```

Konfigurasikan layanan validasi, kustomisasi `ProblemDetails`, rantai `IExceptionHandler`, `AddOpenApi`, serta mapping `MapOpenApi()` dan `MapScalarApiReference()` di [Program.cs](kode/src/Belajar.ValidationApi/Program.cs). Perhatikan urutan pemanggilan middleware: `app.UseExceptionHandler()` dan `app.UseStatusCodePages()` dipasang sebelum pemetaan endpoint agar seluruh kegagalan baik dari lemparan exception maupun kode status non-sukses diproses menjadi `application/problem+json`. Deklarasi `public partial class Program;` pada baris paling bawah sengaja ditambahkan agar proyek pengujian dapat menginstansiasi `WebApplicationFactory<Program>` tanpa perlu mengekspos tipe internal secara manual:

```csharp
// File: src/Belajar.ValidationApi/Program.cs
using System.Diagnostics;
using Belajar.ValidationApi.Domain;
using Belajar.ValidationApi.Endpoints;
using Belajar.ValidationApi.ErrorHandling;
using FluentValidation;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ManufacturingStore>();

builder.Services.AddValidation();
builder.Services.AddValidatorsFromAssemblyContaining<Program>();

builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
    {
        context.ProblemDetails.Instance ??=
            $"{context.HttpContext.Request.Method} {context.HttpContext.Request.Path}";
        context.ProblemDetails.Extensions["traceId"] =
            Activity.Current?.Id ?? context.HttpContext.TraceIdentifier;
    };
});

builder.Services.AddExceptionHandler<DomainExceptionHandler>();
builder.Services.AddExceptionHandler<FallbackExceptionHandler>();

builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((document, _, _) =>
    {
        document.Info.Title = "PT Jati Rekaan Furnitama — ERP Validation & Catalog API";
        document.Info.Version = "v1";
        document.Info.Description =
            "Kontrak API validasi input, error RFC 9457 ProblemDetails, dan dokumentasi OpenAPI + Scalar.";
        return Task.CompletedTask;
    });
});

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapManufacturingApi();

app.Run();

public partial class Program;
```

Tulis pengujian integrasi end-to-end memakai `WebApplicationFactory<Program>` pada [ValidationAndOpenApiTests.cs](kode/tests/Belajar.ValidationApi.Tests/ValidationAndOpenApiTests.cs) untuk memverifikasi lima skenario penting: penolakan DataAnnotations serta `IValidatableObject` dengan header `application/problem+json` dan `traceId`, pembuatan material valid (`201 Created` + header `Location`) beserta deteksi konflik duplikat (`409`), penolakan jadwal terbalik oleh `FluentValidation` pada `DueDateUtc`, pemetaan `404` / `422` / `500` tanpa membocorkan nama server `ERP-DB-CLUSTER-01`, serta ketersediaan dokumen `/openapi/v1.json` dan UI interaktif `/scalar/v1`. Di kelas `ApiFactory`, `TimeProvider` sistem diganti dengan `FixedTimeProvider` melalui `RemoveAll<TimeProvider>()` sehingga timestamp `CreatedAtUtc` pada setiap pengujian tetap deterministik, sementara environment disetel ke `Development` untuk memastikan rute dokumentasi aktif sebagaimana perilaku saat pengembangan lokal:

```csharp
// File: tests/Belajar.ValidationApi.Tests/ValidationAndOpenApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Belajar.ValidationApi.Tests;

public sealed class ValidationAndOpenApiTests : IClassFixture<ValidationAndOpenApiTests.ApiFactory>
{
    public sealed class FixedTimeProvider : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() =>
            new(2026, 4, 15, 3, 30, 0, TimeSpan.Zero);
    }

    public sealed class ApiFactory : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Development");
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<TimeProvider>();
                services.AddSingleton<TimeProvider, FixedTimeProvider>();
            });
        }
    }

    private readonly HttpClient _client;

    public ValidationAndOpenApiTests(ApiFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task AddValidation_MenolakInputDataAnnotationsDanIValidatableObjectSebagaiProblemDetails()
    {
        var invalidPayload = new
        {
            sku = "BAD-SKU",
            name = "A",
            unitCostIdr = 500m,
            isHazardous = true,
            maxStorageDays = 180
        };

        var response = await _client.PostAsJsonAsync("/api/v1/materials", invalidPayload);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);

        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = json.RootElement;
        Assert.Equal(400, root.GetProperty("status").GetInt32());
        Assert.True(root.TryGetProperty("traceId", out _));
        Assert.True(root.TryGetProperty("errors", out var errors));
        Assert.True(errors.EnumerateObject().Any());
    }

    [Fact]
    public async Task CreateMaterialValid_Mengembalikan201DanKonflik409SaatDuplikat()
    {
        var payload = new
        {
            sku = "JRF-ROT1",
            name = "Rotan Anyam Cirebon",
            unitCostIdr = 250000m,
            isHazardous = false,
            maxStorageDays = 120
        };

        var first = await _client.PostAsJsonAsync("/api/v1/materials", payload);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal("/api/v1/materials/JRF-ROT1", first.Headers.Location?.ToString());

        var duplicate = await _client.PostAsJsonAsync("/api/v1/materials", payload);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        Assert.Equal("application/problem+json", duplicate.Content.Headers.ContentType?.MediaType);

        using var json = JsonDocument.Parse(await duplicate.Content.ReadAsStringAsync());
        Assert.Equal("RESOURCE_CONFLICT", json.RootElement.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task FluentValidation_MenolakJadwalTerbalikDanMembuatWorkOrderValid()
    {
        var invalidSchedule = new
        {
            orderNumber = "WO-2026-101",
            materialSku = "JRF-KAYU",
            quantity = 10,
            budgetLimitIdr = 50_000_000m,
            startDateUtc = "2026-05-10T02:00:00Z",
            dueDateUtc = "2026-05-05T02:00:00Z",
            rushOrder = false
        };

        var badResponse = await _client.PostAsJsonAsync("/api/v1/work-orders", invalidSchedule);
        Assert.Equal(HttpStatusCode.BadRequest, badResponse.StatusCode);
        Assert.Equal("application/problem+json", badResponse.Content.Headers.ContentType?.MediaType);

        using var badJson = JsonDocument.Parse(await badResponse.Content.ReadAsStringAsync());
        Assert.True(badJson.RootElement.GetProperty("errors").TryGetProperty("DueDateUtc", out _));

        var validOrder = new
        {
            orderNumber = "WO-2026-102",
            materialSku = "JRF-KAYU",
            quantity = 4,
            budgetLimitIdr = 10_000_000m,
            startDateUtc = "2026-05-01T02:00:00Z",
            dueDateUtc = "2026-05-08T02:00:00Z",
            rushOrder = false
        };

        var created = await _client.PostAsJsonAsync("/api/v1/work-orders", validOrder);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        using var createdJson = JsonDocument.Parse(await created.Content.ReadAsStringAsync());
        Assert.Equal(5_000_000m, createdJson.RootElement.GetProperty("estimatedTotalIdr").GetDecimal());
        Assert.Equal("2026-04-15T03:30:00+00:00", createdJson.RootElement.GetProperty("createdAtUtc").GetString());
    }

    [Fact]
    public async Task ExceptionHandlers_Memetakan404_422_Dan500TersanitasiTanpaBocoranRahasia()
    {
        var missing = await _client.GetAsync("/api/v1/work-orders/WO-9999-999");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal("application/problem+json", missing.Content.Headers.ContentType?.MediaType);

        var budgetExceeded = new
        {
            orderNumber = "WO-2026-205",
            materialSku = "JRF-KAYU",
            quantity = 10,
            budgetLimitIdr = 1_000_000m,
            startDateUtc = "2026-05-01T02:00:00Z",
            dueDateUtc = "2026-05-08T02:00:00Z",
            rushOrder = false
        };

        var ruleError = await _client.PostAsJsonAsync("/api/v1/work-orders", budgetExceeded);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, ruleError.StatusCode);
        using var ruleJson = JsonDocument.Parse(await ruleError.Content.ReadAsStringAsync());
        Assert.Equal("BUDGET_LIMIT_EXCEEDED", ruleJson.RootElement.GetProperty("errorCode").GetString());

        var crash = await _client.PostAsync("/api/v1/diagnostics/simulate-crash", content: null);
        Assert.Equal(HttpStatusCode.InternalServerError, crash.StatusCode);
        Assert.Equal("application/problem+json", crash.Content.Headers.ContentType?.MediaType);

        var crashBody = await crash.Content.ReadAsStringAsync();
        Assert.DoesNotContain("ERP-DB-CLUSTER-01", crashBody);
        using var crashJson = JsonDocument.Parse(crashBody);
        Assert.True(crashJson.RootElement.TryGetProperty("traceId", out _));
    }

    [Fact]
    public async Task OpenApiDanScalarUi_TersediaDenganMetadataLengkap()
    {
        var openApi = await _client.GetAsync("/openapi/v1.json");
        Assert.Equal(HttpStatusCode.OK, openApi.StatusCode);

        var doc = await openApi.Content.ReadAsStringAsync();
        Assert.Contains("PT Jati Rekaan Furnitama", doc);
        Assert.Contains("/api/v1/materials", doc);
        Assert.Contains("/api/v1/work-orders", doc);

        var scalar = await _client.GetAsync("/scalar/v1");
        Assert.Equal(HttpStatusCode.OK, scalar.StatusCode);
        var html = await scalar.Content.ReadAsStringAsync();
        Assert.Contains("scalar", html, StringComparison.OrdinalIgnoreCase);
    }
}
```

Jalankan seluruh verifikasi proyek utama serta keempat solusi latihan via PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Skrip [uji.ps1](kode/uji.ps1) membangun solusi dalam mode `Release` dengan `TreatWarningsAsErrors`, menjalankan seluruh lima kasus test integrasi pada `ValidationAndOpenApiTests`, menguji empat proyek solusi terpisah (`latihan-1..4`) yang masing-masing menyoroti satu aspek validasi atau dokumentasi secara terisolasi, lalu membersihkan direktori `bin` dan `obj` otomatis di blok `finally`. Pendekatan test integrasi dengan `WebApplicationFactory<Program>` membuktikan perilaku filter validasi `.NET 10`, serialisasi media type `application/problem+json` lengkap bersama `traceId`, serta halaman dokumentasi Scalar secara nyata sebagaimana permintaan HTTP di server produksi.

Saat menjalankan server lokal memakai `dotnet run --project .\kode\src\Belajar.ValidationApi` pada profil `Development`, kamu juga dapat membuka langsung `http://localhost:5000/openapi/v1.json` (atau port HTTP yang tercetak di terminal) untuk melihat dokumen JSON lengkap OpenAPI serta `http://localhost:5000/scalar/v1` untuk mencoba memicu `400`, `409`, `422`, dan `201` secara interaktif lewat browser. Perhatikan pula bahwa dokumen `/openapi/v1.json` secara otomatis mencantumkan skema respons masalah beserta tipe `decimal` yang tersusun rapi sesuai kontrak yang dideklarasikan pada `ManufacturingEndpoints`.

## Konvensi & best practice production

1. **Aktifkan `AddProblemDetails` dan `UseStatusCodePages()` bersamaan**: `UseExceptionHandler()` menangani exception yang dilempar kode, sedangkan `UseStatusCodePages()` memastikan kode status non-sukses seperti `404` dari URL tak dikenal atau `405 Method Not Allowed` tetap berformat `application/problem+json`, bukan respons teks kosong yang sulit diproses frontend.
2. **Gunakan `IProblemDetailsService.TryWriteAsync` di dalam `IExceptionHandler`**: menulis langsung dengan `WriteAsJsonAsync` melewati `CustomizeProblemDetails` dan pengisian `traceId` terpusat. Selalu delegasikan serialisasi ke `IProblemDetailsService` dan atur `httpContext.Response.StatusCode` persis dengan nilai `ProblemDetails.Status`.
3. **Sertakan `errorCode` mesin-stabil untuk klien**: teks manusia pada `detail` boleh diubah tim penulis UX atau diterjemahkan ke berbagai bahasa, sedangkan properti ekstensi `errorCode` (seperti `BUDGET_LIMIT_EXCEEDED` atau `RESOURCE_CONFLICT`) harus dijaga tetap konstan agar aplikasi seluler maupun portal web dapat menanganinya secara terprogram.
4. **Lindungi dokumen OpenAPI dan UI interaktif di lingkungan produksi**: gunakan kondisi `app.Environment.IsDevelopment()` atau otorisasi ketat sebelum mengekspos `/openapi/v1.json` dan `/scalar/v1`. Jika API memang bersifat publik untuk mitra bisnis, terbitkan spesifikasi OpenAPI tersaring tanpa menyertakan endpoint diagnostik atau rute admin internal.
5. **Validasi `decimal` untuk nominal uang sejak batas DTO**: gunakan `[Range(typeof(decimal), ...)]` atau aturan `FluentValidation` berbasis `decimal` (`0m`) agar nilai negatif atau nilai yang melebihi batas anggaran langsung tertolak dengan kode status yang jelas sebelum menyentuh kalkulasi domain maupun database.
6. **Catat exception mentah di log terstruktur server**: setiap handler fallback `500` wajib mencatat objek `Exception` asli beserta parameter rute ke `ILogger` dengan korelasi `traceId` sebelum membalas respons ringkas yang aman kepada pengguna akhir.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengaktifkan `UseDeveloperExceptionPage()` di lingkungan staging publik maupun production. Selain membocorkan stack trace, nama file sumber internal, konfigurasi koneksi, dan nilai parameter sensitif kepada penyerang, format HTML halaman error developer juga merusak kontrak `application/problem+json` yang diharapkan client mobile dan API gateway.

## Kesalahan umum (anti-pattern)

1. **Menulis `return false` dari handler terakhir atau mengembalikan status 200 untuk error bisnis**: membungkus kegagalan seperti stok tidak cukup di dalam HTTP `200 OK { success: false }` menipu sistem monitoring, API gateway, serta retry policy client yang mengira operasi sukses.
2. **Membocorkan `exception.Message` pada kegagalan `500`**: pesan dari database driver atau sistem file sering memuat nama server, nama tabel, atau cuplikan query SQL. Gunakan pesan umum terarah beserta `traceId` agar tim support bisa melacak log lengkap di server secara aman.
3. **Menggunakan validasi otomatis dan FluentValidation secara bersamaan pada DTO yang sama tanpa `.DisableValidation()`**: jika kedua lapisan memvalidasi model dengan pesan berbeda, klien bisa menerima error parsial dari `DataAnnotations` lebih dulu sebelum aturan `FluentValidation` sempat dievaluasi.
4. **Memasang `[Required]` pada tipe nilai `decimal` atau `int` non-nullable di record C#**: di C#, properti `decimal` default-nya bernilai `0m` (bukan `null`), sehingga `[Required]` pada `decimal UnitCostIdr` selalu lolos meski client tidak mengirim field tersebut. Selalu gunakan `[Range(typeof(decimal), "1000", ...)]` atau tipe nullable bila ingin mendeteksi field yang benar-benar absen.
5. **Mengembalikan `ProblemDetails` tanpa media type `application/problem+json`**: menulis objek biasa via `Results.Json(...)` tidak otomatis menyetel `Content-Type: application/problem+json` sesuai RFC 9457, sehingga library klien standar tidak mengenalinya sebagai Problem Details.
6. **Mengandalkan `MapOpenApi()` sebagai satu-satunya validasi**: skema OpenAPI hanya mendokumentasikan aturan kepada pengembang dan generator SDK, namun tidak memblokir request HTTP jahat di server kecuali `AddValidation()` atau endpoint filter validasi aktif dijalankan di runtime.

> [!WARNING]
> **Jebakan:** Pada parameter `record` posisional C# yang memakai DataAnnotations, atribut `[Required]` atau `[Range]` harus diberi target `[property: ...]` agar compiler menempelkannya ke property hasil generasi (bukan hanya ke parameter constructor), dan ingat bahwa `[Range(typeof(decimal), "1000", "500000000")]` tetap memperlakukan `0` sebagai tidak valid, sedangkan `[Required]` pada `decimal` non-nullable tidak mencegah klien mengirim nilai `0`.

## Di dunia nyata

Pola standar yang dibangun pada modul ini diterapkan secara luas pada API perusahaan berskala besar:

- **API Pembayaran & Logistik (Stripe, Xendit, Adyen)**: membedakan secara tegas error skema input (`400 Bad Request` / `422 Unprocessable`) dengan konflik idempotency atau state (`409 Conflict`), menyertakan `errorCode` deterministik serta `request_id` / `traceId` agar tim teknis mitra dapat melakukan troubleshooting cepat tanpa membuka log mentah. Setiap perubahan skema validasi diuji di sandbox agar kode error tetap konsisten bagi ratusan aplikasi klien.
- **Layanan SaaS Enterprise Microsoft & Ekosistem .NET 10**: memanfaatkan `Microsoft.AspNetCore.OpenApi` di pipeline CI untuk menghasilkan artefak `openapi.json` statis guna menjalankan breaking-change check terhadap versi API sebelumnya sekaligus membangkitkan typed client SDK TypeScript dan C# secara otomatis sebelum rilis ke production.
- **Sistem ERP Manufaktur seperti PT Jati Rekaan Furnitama**: menggabungkan kecepatan `AddValidation()` DataAnnotations pada endpoint master data sederhana dengan kekuatan `FluentValidation` untuk aturan jadwal produksi multi-variabel, memastikan seluruh tim frontend dan integrator mesin pabrik mendapatkan kontrak JSON error RFC 9457 yang seragam melalui Scalar UI serta mempermudah pelacakan insiden produksi lewat `traceId`.

## Latihan

Uji pemahamanmu lewat empat latihan bertingkat di direktori `solusi/` sebelum meninjau pembahasan desainnya:

1. **[Dasar] Validasi otomatis `.NET 10` dan `IValidatableObject`** — Bangun endpoint `POST /qc-lots` dengan `builder.Services.AddValidation()` yang memvalidasi format kode lot (`QC-NNNN`), ukuran lot, dan aturan lintas-properti `SampleCount <= LotSize`. Bandingkan solusimu dengan [pembahasan solusi latihan 1](solusi/latihan-1/README.md).
2. **[Menengah] `FluentValidation` kondisional dan `IEndpointFilter`** — Buat `ShipmentValidator : AbstractValidator<CreateShipmentRequest>` yang mewajibkan alasan minimal 10 karakter hanya saat prioritas `"URGENT"`, memvalidasi urutan tanggal pengiriman, dan mengembalikan `TypedResults.ValidationProblem` lewat endpoint filter. Lihat keputusannya di [pembahasan solusi latihan 2](solusi/latihan-2/README.md).
3. **[Menengah] Rantai `IExceptionHandler` untuk 422 dan 500 tersanitasi** — Susun dua `IExceptionHandler` berurutan (`BusinessRuleHandler` lalu `CatchAllExceptionHandler`) yang menulis lewat `IProblemDetailsService.TryWriteAsync` serta memastikan pesan internal `DB password` tidak bocor ke respons HTTP `500`. Bandingkan dengan [pembahasan solusi latihan 3](solusi/latihan-3/README.md).
4. **[Tantangan] `Microsoft.AspNetCore.OpenApi` dan `Scalar.AspNetCore`** — Konfigurasikan dokumen OpenAPI v1 dengan `AddDocumentTransformer`, beri metadata `.WithName`, `.WithSummary`, `.Produces<T>`, dan `.ProducesValidationProblem()`, lalu verifikasi baik `/openapi/v1.json` maupun `/scalar/v1` melalui `WebApplicationFactory<Program>`. Tinjau penjelasannya di [pembahasan solusi latihan 4](solusi/latihan-4/README.md).

## Ringkasan

- Validasi input menjaga batas HTTP dengan DataAnnotations `.NET 10` (`AddValidation()`) atau `FluentValidation`, sedangkan aturan domain berbasis state penyimpanan ditangani lewat domain exception agar status kode mencerminkan makna bisnis (`404`, `409`, `422`).
- Gunakan `.DisableValidation()` pada endpoint Minimal API bila validasi ditangani oleh filter kustom seperti `FluentValidationFilter<T>` agar tidak terjadi validasi ganda dan pesan galat tetap seragam.
- Rantai `IExceptionHandler` bersama `IProblemDetailsService` menghasilkan error standar RFC 9457 (`application/problem+json`) lengkap dengan `traceId` dari `CustomizeProblemDetails` serta `UseStatusCodePages()`, sambil melindungi sistem dari kebocoran pesan internal atau stack trace pada status `500`.
- `Microsoft.AspNetCore.OpenApi` dan `Scalar.AspNetCore` menyatukan dokumentasi OpenAPI dengan kode endpoint serta metadata `.Produces<T>()` maupun `.ProducesValidationProblem()`, sehingga kontrak API selalu sinkron dengan implementasi dan siap dipakai tim frontend maupun integrator mitra.

## Referensi resmi

- [Microsoft Learn — Validation in Minimal APIs](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/validation)
- [Microsoft Learn — Handle errors in ASP.NET Core APIs (IExceptionHandler & ProblemDetails)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/error-handling-api)
- [Microsoft Learn — Generate OpenAPI documents in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/overview)
- [RFC 9457 — Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [FluentValidation Official Documentation](https://docs.fluentvalidation.net/en/latest/)

## Checkpoint capstone

Kemampuan memvalidasi input, menerjemahkan error domain menjadi `ProblemDetails` RFC 9457 dengan `traceId`, dan menerbitkan kontrak OpenAPI menjadi bagian langsung dari milestone pertama pada [Capstone Mini ERP Manufaktur (M1)](../../capstone-erp-manufaktur/README.md#9-fitur-per-milestone). Sebelum melangkah ke Modul 22 yang membahas request pipeline dan cross-cutting concerns (middleware, filter, caching, dan rate limiting), pastikan seluruh layanan API ERP kamu memenuhi kriteria berikut.

*Kriteria selesai:* setiap endpoint masukan sudah terproteksi validasi skema atau `FluentValidation` lintas-field, seluruh kegagalan (`400`, `404`, `409`, `422`, `500`) mengembalikan `application/problem+json` lengkap dengan `traceId` tanpa kebocoran stack trace, dokumen `/openapi/v1.json` dan `/scalar/v1` memuat operasi serta skema respons yang akurat, dan seluruh 5 pemeriksaan di `kode/uji.ps1` lulus tanpa warning (`TreatWarningsAsErrors`).

---

← [20 · REST API: routing, DTO, pagination & versioning](../20-rest-api-routing-dto-pagination-dan-versioning/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md) →
