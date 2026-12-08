<!-- status:draft -->
# Modul 20 · REST API: routing, DTO, pagination & versioning

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 19 · Configuration & environment](../19-configuration-dan-environment/README.md)

Pada Modul 18 dan Modul 19 kita merakit pondasi dependency injection serta konfigurasi tervalidasi bagi sistem ERP manufaktur **PT Jati Rekaan Furnitama**. Kini kita membangun pintu keluar-masuk utamanya: lapisan kontrak **[REST](../../../05-lampiran/glosarium.md#rest)** HTTP JSON. Endpoint publik katalog furnitur dan inventaris ERP tidak boleh sekadar mengembalikan list mentah tabel entity atau meletakkan rute datar tanpa batas versi; ia harus memilih model pemrograman yang tepat (**[Minimal APIs](../../../05-lampiran/glosarium.md#minimal-apis)** vs Controllers), menyaring rute ilegal sejak tahap routing lewat **route constraint** dan **[route group](../../../05-lampiran/glosarium.md#route-group)**, mengikat parameter permintaan via **[model binding](../../../05-lampiran/glosarium.md#model-binding)** (`[FromBody]`, `[FromQuery]`, `[AsParameters]`), memisahkan representasi luar melalui **[DTO](../../../05-lampiran/glosarium.md#dto)** dan **[mapping](../../../05-lampiran/glosarium.md#mapping)** manual bersama **`System.Text.Json`** dan **[TypedResults](../../../05-lampiran/glosarium.md#typedresults)**, menjaga performa query ribuan baris memakai **[offset pagination](../../../05-lampiran/glosarium.md#offset-pagination)** versus **[cursor pagination](../../../05-lampiran/glosarium.md#cursor-pagination)** ([keyset pagination](../../../05-lampiran/glosarium.md#keyset-pagination)), serta mengelola evolusi skema API tanpa mematahkan klien lama lewat **`Asp.Versioning`** (`10.2.3`).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menimbang secara objektif kapan memilih **[Minimal APIs](../../../05-lampiran/glosarium.md#minimal-apis)** (`MapGroup`, [TypedResults](../../../05-lampiran/glosarium.md#typedresults)) dibandingkan **MVC Controllers** dalam proyek `.NET 10` enterprise baru maupun migrasi legacy.
2. Menerapkan **[route group](../../../05-lampiran/glosarium.md#route-group)**, **route constraint** (`{id:int:min(1)}`), serta **[model binding](../../../05-lampiran/glosarium.md#model-binding)** terstruktur (`[FromRoute]`, `[FromQuery]`, `[FromBody]`, `[FromHeader]`, dan `[AsParameters]`).
3. Mencegah **[mass assignment](../../../05-lampiran/glosarium.md#mass-assignment)** dan kebocoran data sensitif (`HppCostIdr`) memakai **[DTO](../../../05-lampiran/glosarium.md#dto)** `record` bersama **[mapping](../../../05-lampiran/glosarium.md#mapping)** manual eksplisit, konfigurasi **`System.Text.Json`** (`JsonStringEnumConverter`, `WhenWritingNull`), serta union type **[TypedResults](../../../05-lampiran/glosarium.md#typedresults)**.
4. Mengimplementasikan filtering, sorting berbasis allow-list eksplisit, **[offset pagination](../../../05-lampiran/glosarium.md#offset-pagination)**, dan **[cursor pagination](../../../05-lampiran/glosarium.md#cursor-pagination)** (`Base64` cursor id) sesuai kasus penggunaan masing-masing.
5. Mengatur **[API versioning](../../../05-lampiran/glosarium.md#api-versioning)** (`v1.0` vs `v2.0`) memakai paket resmi **`Asp.Versioning.Http`** lengkap dengan header `api-supported-versions`, penanda deprecation, serta kepatuhan pada analyzer Roslyn (`AV0016`).

## Konsep

### Masalah yang diselesaikan

Saat katalog furnitur jati **PT Jati Rekaan Furnitama** berkembang dari prototipe menjadi layanan produksi yang dikonsumsi aplikasi web internal, aplikasi mobile kurir, dan integrator dealer B2B, tiga masalah klasik HTTP API muncul bila kontrak REST tidak dirancang disiplin sejak awal:

1. **Entity bocor langsung ke JSON respons**: bila handler mengembalikan `ProductEntity` secara langsung, properti internal seperti harga pokok produksi (`HppCostIdr`) ikut tampil di JSON katalog publik dan membuka margin perusahaan kepada pesaing!
2. **Query `GET /products` melambat seiring pertumbuhan katalog**: mengambil seluruh baris sekaligus atau memakai offset halaman 5.000 (`SKIP 150000 TAKE 30`) memaksa database memindai dan membuang ratusan ribu baris berulang kali, sementara parameter `sort` yang disambung langsung ke ekspresi dinamis berisiko melempar error atau mengekspos nama kolom internal.
3. **Breaking change merusak aplikasi dealer yang lambat update**: mengganti properti datar `unitPriceIdr` menjadi objek bersarang `pricing: { unitPriceIdr, currency }` pada satu endpoint tanpa versi langsung menghancurkan parser klien integrasi eksternal yang sudah berjalan berbulan-bulan di lapangan.

### Minimal APIs vs Controllers: Panduan Keputusan di .NET 10

ASP.NET Core mendukung dua gaya penyusunan HTTP handler yang sama-sama matang di atas mesin routing Kestrel yang sama: **Minimal APIs** (`app.MapGet(...)`, `MapGroup(...)`) dan **MVC Controllers** (`ControllerBase` + `[ApiController]`). Untuk arsitektur baru di `.NET 10` (termasuk sepanjang buku pegangan ini), **Minimal APIs menjadi pilihan utama default**, meski tetap ada kasus khusus ketika MVC Controllers lebih masuk akal:

| Kriteria Desain | Minimal APIs (`.NET 10` Default) | MVC Controllers (`[ApiController]`) |
|---|---|---|
| **Overhead per request & memori** | Lebih rendah (tanpa alokasi instans Controller dan tanpa struktur `ControllerContext` berat) | Sedikit lebih tinggi karena aktivasi controller & filter pipeline MVC |
| **Keamanan tipe respons (`Return Type`)** | **`TypedResults`** (`Results<Ok<Dto>, NotFound>`) memeriksa kesesuaian tipe pada waktu kompilasi & mengekstrak metadata OpenAPI otomatis | Umumnya memakai `ActionResult<Dto>` di mana return error (`NotFound()`) kurang terdokumentasi di signature tipe tanpa atribut tambahan |
| **Dukungan Native AOT & Organisasi Rute** | Didukung penuh oleh Request Delegate Generator; dikelompokkan rapi per domain memakai **`MapGroup(...)`** + method ekstensi statis | Tidak mendukung penuh Native AOT; pengelompokan via inheritance `ControllerBase` + atribut `[Route]` |
| **Kapan memilih Controllers** | Tidak diperlukan untuk CRUD/REST JSON modern | Cocok jika codebase lama sudah memakai OData, action filter MVC warisan, atau binder MVC custom |

Kesalahan paling umum pengembang baru saat memakai Minimal APIs adalah menjejalkan dua puluh endpoint ke satu berkas `Program.cs` sepanjang seribu baris! Di langkah praktik, kita menjaga `Program.cs` tetap ringkas hanya beberapa puluh baris dengan memindahkan seluruh pemetaan endpoint ke kelas ekstensi terdedikasi `ProductEndpoints.cs` bersama [route group](../../../05-lampiran/glosarium.md#route-group) (`MapGroup`). Di balik layar, setiap group route juga dapat mewarisi endpoint filter validasi, rate limiter, maupun aturan otorisasi sekali saja di titik grup tanpa harus mengulang atribut pada sepuluh method terpisah.

### Routing, Route Constraint, dan Route Group

Mesin routing ASP.NET Core mencocokkan metode HTTP dan pola URL sebelum memanggil delegate handler Anda. Dengan menempelkan **route constraint** langsung pada template path—seperti `/{id:int:min(1)}`—permintaan ilegal seperti `GET /api/v1/products/0`, `/api/v1/products/-5`, atau `/api/v1/products/abc` langsung ditolak di level router dengan HTTP **`404 Not Found`** tanpa perlu mengeksekusi logika bisnis maupun menyentuh database.

```mermaid
flowchart LR
    REQ["HTTP Request<br/>GET /api/v1/products/2"] --> VER["Asp.Versioning Reader<br/>(UrlSegment / Header)"]
    VER -->|"Match v1.0"| GRP["Route Group<br/>/api/v{version}/products"]
    GRP -->|"Constraint {id:int:min(1)}"| BIND["Model Binding<br/>[FromRoute] / [FromQuery] / [AsParameters]"]
    BIND --> HND["Minimal API Handler<br/>Allow-list Sort & Catalog Query"]
    HND -->|"ProductMapper.ToV1 / ToV2"| DTO["DTO + System.Text.Json<br/>(String Enum & WhenWritingNull)"]
    DTO --> RES["TypedResults<br/>200 OK / 201 Created / 404 / 400"]
```

Sementara itu, **`MapGroup("/api/v{version:apiVersion}/products")`** memungkinkan Anda menetapkan prefix path, versi API (`HasApiVersion`), kebijakan otorisasi, rate limiter, maupun endpoint filter validasi satu kali di level grup bagi seluruh endpoint CRUD di dalamnya. Selain constraint integer seperti `int:min(1)`, ASP.NET Core menyediakan constraint bawaan lain seperti `{slug:regex(^[a-z0-9-]+$)}`, `{kode:alpha:length(3,10)}`, serta `{sku:required}` sehingga pencocokan rute di pipeline ASP.NET Core berlangsung cepat dan deterministik bahkan saat aplikasi memiliki puluhan domain fitur paralel.

### Model Binding, `[AsParameters]`, DTO Manual Mapping, dan `System.Text.Json`

ASP.NET Core memetakan sumber data permintaan ke parameter C# handler melalui **[model binding](../../../05-lampiran/glosarium.md#model-binding)**:
- **`[FromRoute]`**: menangkap segmen URL (`id` dari `/{id:int:min(1)}`).
- **`[FromQuery]`**: membaca query string (`?category=Kursi&sort=price_desc&page=1`).
- **`[FromBody]`**: mendeserialisasi payload JSON body menjadi `record CreateProductRequest` (otomatis untuk tipe kompleks di `MapPost`/`MapPut`).
- **`[FromHeader]`**: mengekstrak metadata header permintaan seperti `X-Correlation-Id`.
- **`[AsParameters]`**: merangkum parameter query, route, header, maupun dependency DI ke dalam satu `record ProductOffsetQuery` agar daftar argumen endpoint handler tetap pendek dan rapi dibaca! Perhatikan pula bahwa apabila klien mengirim nilai enum query seperti `?category=Kursi`, binder `.NET` dapat menerima nama string (`Kursi`) secara case-insensitive sekaligus nilai numerik secara otomatis.

Di lapisan keluaran, kita memisahkan total **`ProductEntity`** internal (yang menyimpan `HppCostIdr` dan catatan internal) dari **`ProductResponseV1`** dan **`ProductResponseV2`** memakai static mapper eksplisit **`ProductMapper.ToV1(entity)`** / **`ToV2(entity)`**. Mengapa mapping manual jauh lebih dianjurkan daripada library mapper refleksi otomatis (seperti AutoMapper yang kini juga berlisensi komersial)? Karena dengan ekspresi constructor `record` C# murni, **compiler memeriksa 100% kelengkapan field di waktu kompilasi**, tidak ada refleksi runtime, `Find All References` IDE melacak setiap properti langsung ke DTO-nya, dan nyaris mustahil kolom rahasia `HppCostIdr` tersalin diam-diam via pencocokan nama properti! Bahkan ketika bentuk v2 berevolusi menjadi objek bersarang (`PricingDetailsV2` dan `AvailabilityV2`), satu method `ToV2` menjaga logika transformasi seperti `ReadyToShip = entity.StockQty > 0` tetap murni teruji tanpa mengotori entity database ataupun handler endpoint.

Untuk serialisasi **[serialization](../../../05-lampiran/glosarium.md#serialization)** melalui **`System.Text.Json`**, dua setelan standar produksi dipasang di `ConfigureHttpJsonOptions`:
1. **`new JsonStringEnumConverter()`**: memancarkan enum `ProductCategory.Meja` sebagai string `"Meja"` yang terbaca manusia alih-alih angka magis `1` yang rapuh bila urutan enum berubah.
2. **`JsonIgnoreCondition.WhenWritingNull`**: menghilangkan properti opsional bernilai `null` (`Notes = null`) agar ukuran payload JSON lebih ringkas dan bersih.

Dikombinasikan dengan **`TypedResults`** (`Results<Ok<ProductResponseV1>, NotFound>`), handler Minimal API mengembalikan status kode dan skema JSON yang terverifikasi statis oleh compiler tanpa boxing maupun refleksi MVC tambahan. Keuntungan lain `TypedResults` terlihat jelas ketika memasuki Modul 21 (OpenAPI & dokumentasi API): generator OpenAPI bawaan .NET 10 membaca setiap kemungkinan tipe status return langsung dari signature union `Results<Ok<...>, BadRequest<...>>` secara otomatis tanpa memerlukan atribut `[ProducesResponseType]` manual berulang-ulang seperti pada controller MVC klasik!

### Pagination (Offset vs Cursor), Filtering, dan Allow-List Sorting

Memilih teknik **[pagination](../../../05-lampiran/glosarium.md#pagination)** memengaruhi stabilitas latency jangka panjang saat data transaksi tumbuh menjadi jutaan baris:

| Dimensi Teknis | Offset Pagination (`page`, `pageSize`) | Cursor / Keyset Pagination (`cursor`, `limit`) |
|---|---|---|
| **Mekanisme Query** | Melewati `(page - 1) * pageSize` item awal lalu mengambil `pageSize` berikutnya | Menyaring item setelah penanda posisi unik terakhir (`id > afterId`, dibungkus `Base64`) |
| **Performa Halaman Dalam** | Melambat seiring kedalaman halaman (`O(offset + limit)`) | Stabil **`O(log N)`** dengan indeks terurut di halaman pertama maupun ke-100.000 |
| **Konsistensi Saat Data Masuk** | Rawan item muncul ganda atau terlewat bila ada baris baru masuk di antara permintaan halaman 1 dan 2 | Konsisten mengikuti urutan kunci sehingga bebas duplikasi pergeseran indeks |
| **Cocok Untuk UI** | Tabel administrasi internal yang memerlukan nomor halaman loncat (`Halaman 1..10`) & `totalCount` | Infinite scroll katalog, feed notifikasi, sinkronisasi API antar-layanan, dan ekspor besar |

Untuk **filtering** (`category`, `minPriceIdr`) dan **sorting** (`sort=price_desc`), prinsip keamanannya mutlak: **selalu validasi parameter `sort` terhadap allow-list eksplisit** (`name_asc`, `price_asc`, `price_desc`, `id_asc`), petakan masing-masing lewat `switch expression` ke kolom terketik statis, dan tolak input tak dikenal dengan **`400 Bad Request`**. Jangan pernah meneruskan string query mentah pengguna ke ekspresi sorting dinamis!

### API Versioning dengan `Asp.Versioning.Http`

Ketika integrasi mitra eksternal membutuhkan perubahan struktur payload—misalnya mengubah flat field `unitPriceIdr` pada v1 menjadi objek bersarang `pricing: { unitPriceIdr, currency }` dan `availability: { stockQty, readyToShip }` pada v2—jangan pernah merusak skema v1 yang masih dipakai klien produksi!

Paket standar industri **`Asp.Versioning.Http`** (`10.2.3`) menyediakan dukungan versi native untuk Minimal APIs lewat **`app.NewVersionedApi(...)`** bersama empat mekanisme pembacaan versi:

| Strategi Pembacaan Versi | Contoh Request | Kelebihan & Catatan Arsitektur |
|---|---|---|
| **`UrlSegmentApiVersionReader`** | `GET /api/v2/products/2` | Eksplisit di browser, log akses, dan CDN cache key tanpa konfigurasi `Vary` |
| **`HeaderApiVersionReader`** | `X-Api-Version: 2.0` pada `GET /api/products` | Menjaga URL tetap murni merepresentasikan resource, cocok bagi B2B API internal |
| **`QueryStringApiVersionReader`** | `GET /api/products?api-version=2.0` | Praktis diuji langsung dari address bar jika URL root sulit diubah |
| **`MediaTypeApiVersionReader`** | `Accept: application/json;v=2.0` | Sesuai konvensi content negotiation murni, namun lebih rumit disiapkan di klien awam |

Pada bagian praktik kita memakai **`UrlSegmentApiVersionReader`** (`/api/v1/products` vs `/api/v2/products`) karena cache-friendly pada CDN/HTTP proxy dan langsung jelas terbaca di log akses maupun URL dokumentasi, sekaligus menyalakan **`ReportApiVersions = true`** agar setiap respons menyertakan header `api-supported-versions` (dan `api-deprecated-versions` bila versi lama ditandai `HasDeprecatedApiVersion`). Di Latihan 4, kita juga memadukannya dengan `HeaderApiVersionReader("X-Api-Version")` untuk mendukung klien lama/khusus via header!

Agar evolusi API tetap terkendali jangka panjang, terapkan aturan versi **hanya pada breaking change sejati** seperti mengganti nama field, mengubah tipe data (misalnya angka ke string), menghapus properti wajib, atau merestrukturisasi objek bersarang. Menambahkan field opsional baru (`Nullable` yang dihilangkan saat `null`) di payload `v1` masih bersifat backward-compatible sehingga tidak perlu memicu lonjakan versi menjadi `v2` terlalu dini.

> [!NOTE]
> **Yang baru di versi berikutnya:** Paket **`Asp.Versioning.Http` versi 8–10** untuk **.NET 9/10** hadir lengkap dengan Roslyn Diagnostic Analyzer bawaan yang langsung memeriksa konfigurasi versi Anda pada waktu kompilasi. Salah satu aturan pentingnya adalah **analyzer `AV0016`**: jika seluruh API baru Anda sudah memiliki versi eksplisit pada URL atau header (`v1`/`v2`), menyetel `AssumeDefaultVersionWhenUnspecified = true` akan langsung ditandai peringatan/error karena penyamaran versi default hanya ditujukan bagi migrasi API legacy yang belum pernah diberi versi sejak awal!

---

## Praktik

Pada praktik ini kita merakit project **ASP.NET Core 10** (`RestErp.slnx`) bernama `Belajar.RestApi` untuk katalog produk **PT Jati Rekaan Furnitama**, mengimplementasikan route group ber-versi (`v1` & `v2`), route constraint `{id:int:min(1)}`, model binding `[AsParameters]` + `[FromBody]`, DTO mapping manual yang menyembunyikan `HppCostIdr`, `System.Text.Json`, offset & cursor pagination, allow-list sorting, `201 Created` + header `Location`, serta test integrasi penuh.

> [!NOTE]
> Project lengkap dan keempat solusi latihan tersedia di `./kode/RestErp.slnx` dan `./solusi/`. Gunakan skrip `pwsh -NoProfile -File .\kode\uji.ps1` untuk mengeksekusi seluruh rangkaian `dotnet test` sekaligus.

### Langkah 1 · Menyiapkan `Belajar.RestApi.csproj`, Model Domain, dan Pagination Engine

Pasang paket `Asp.Versioning.Http` versi `10.2.3` di `.csproj`, lalu buat `Domain/ProductCatalog.cs` yang memuat entity internal `ProductEntity` (berisi field sensitif `HppCostIdr`), validasi allow-list `AllowedSorts`, method `QueryOffset(...)`, serta `QueryCursor(...)` yang menyandikan cursor ID dalam format **Base64** dan menolak token cursor palsu secara aman dengan flag `invalidCursor`.

Buat `kode/src/Belajar.RestApi/Belajar.RestApi.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Asp.Versioning.Http" Version="10.2.3" />
  </ItemGroup>
</Project>
```

Buat `kode/src/Belajar.RestApi/Domain/ProductCatalog.cs`:

```csharp
// File: src/Belajar.RestApi/Domain/ProductCatalog.cs
using System.Collections.Concurrent;
using System.Text;

namespace Belajar.RestApi.Domain;

public enum ProductCategory
{
    Kursi,
    Meja,
    Lemari
}

public sealed class ProductEntity
{
    public int Id { get; init; }
    public string Sku { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public ProductCategory Category { get; init; }
    public decimal UnitPriceIdr { get; init; }
    public decimal HppCostIdr { get; init; }
    public int StockQty { get; init; }
    public string? Notes { get; init; }
    public DateTimeOffset CreatedAtUtc { get; init; }
}

public sealed record PagedSlice<T>(
    IReadOnlyList<T> Items,
    int TotalCount,
    int Page,
    int PageSize,
    bool HasNextPage
);

public sealed record CursorSlice<T>(
    IReadOnlyList<T> Items,
    string? NextCursor,
    bool HasMore
);

public sealed class ProductCatalog
{
    private readonly ConcurrentDictionary<int, ProductEntity> _items = new();
    private int _nextId;

    private static readonly IReadOnlySet<string> AllowedSorts = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "name_asc",
        "price_asc",
        "price_desc",
        "id_asc"
    };

    public ProductCatalog()
    {
        var baseTime = new DateTimeOffset(2026, 12, 1, 8, 0, 0, TimeSpan.Zero);
        Seed(new ProductEntity { Sku = "JRF-K01", Name = "Kursi Makan Jati Jepara", Category = ProductCategory.Kursi, UnitPriceIdr = 1250000m, HppCostIdr = 780000m, StockQty = 24, Notes = "Finishing melamin matte", CreatedAtUtc = baseTime.AddHours(1) });
        Seed(new ProductEntity { Sku = "JRF-M01", Name = "Meja Kerja Minimalis 140", Category = ProductCategory.Meja, UnitPriceIdr = 3450000m, HppCostIdr = 2100000m, StockQty = 10, Notes = null, CreatedAtUtc = baseTime.AddHours(2) });
        Seed(new ProductEntity { Sku = "JRF-L01", Name = "Lemari Arsip 2 Pintu", Category = ProductCategory.Lemari, UnitPriceIdr = 4900000m, HppCostIdr = 3150000m, StockQty = 6, Notes = "Kunci pengaman baja", CreatedAtUtc = baseTime.AddHours(3) });
        Seed(new ProductEntity { Sku = "JRF-K02", Name = "Kursi Teras Santai", Category = ProductCategory.Kursi, UnitPriceIdr = 950000m, HppCostIdr = 560000m, StockQty = 18, Notes = null, CreatedAtUtc = baseTime.AddHours(4) });
        Seed(new ProductEntity { Sku = "JRF-M02", Name = "Meja Rapat Kayu Solid", Category = ProductCategory.Meja, UnitPriceIdr = 8750000m, HppCostIdr = 5800000m, StockQty = 3, Notes = "Kapasitas 8 orang", CreatedAtUtc = baseTime.AddHours(5) });
        Seed(new ProductEntity { Sku = "JRF-L02", Name = "Lemari Pakaian Jati Klasik", Category = ProductCategory.Lemari, UnitPriceIdr = 6200000m, HppCostIdr = 3950000m, StockQty = 0, Notes = "Pre-order 14 hari", CreatedAtUtc = baseTime.AddHours(6) });
    }

    private void Seed(ProductEntity entity)
    {
        var id = Interlocked.Increment(ref _nextId);
        _items[id] = new ProductEntity
        {
            Id = id,
            Sku = entity.Sku,
            Name = entity.Name,
            Category = entity.Category,
            UnitPriceIdr = entity.UnitPriceIdr,
            HppCostIdr = entity.HppCostIdr,
            StockQty = entity.StockQty,
            Notes = entity.Notes,
            CreatedAtUtc = entity.CreatedAtUtc
        };
    }

    public static bool IsValidSort(string sort) => AllowedSorts.Contains(sort);

    public ProductEntity? FindById(int id) => _items.GetValueOrDefault(id);

    public ProductEntity Create(
        string sku,
        string name,
        ProductCategory category,
        decimal unitPriceIdr,
        decimal hppCostIdr,
        int stockQty,
        string? notes,
        DateTimeOffset nowUtc)
    {
        var id = Interlocked.Increment(ref _nextId);
        var created = new ProductEntity
        {
            Id = id,
            Sku = sku.Trim().ToUpperInvariant(),
            Name = name.Trim(),
            Category = category,
            UnitPriceIdr = unitPriceIdr,
            HppCostIdr = hppCostIdr,
            StockQty = stockQty,
            Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim(),
            CreatedAtUtc = nowUtc
        };
        _items[id] = created;
        return created;
    }

    public PagedSlice<ProductEntity> QueryOffset(
        int page,
        int pageSize,
        ProductCategory? category,
        decimal? minPriceIdr,
        string sort)
    {
        IEnumerable<ProductEntity> filtered = _items.Values;
        if (category is not null)
        {
            filtered = filtered.Where(p => p.Category == category.Value);
        }
        if (minPriceIdr is not null)
        {
            filtered = filtered.Where(p => p.UnitPriceIdr >= minPriceIdr.Value);
        }

        IOrderedEnumerable<ProductEntity> sorted = sort.ToLowerInvariant() switch
        {
            "price_asc" => filtered.OrderBy(p => p.UnitPriceIdr).ThenBy(p => p.Id),
            "price_desc" => filtered.OrderByDescending(p => p.UnitPriceIdr).ThenBy(p => p.Id),
            "id_asc" => filtered.OrderBy(p => p.Id),
            _ => filtered.OrderBy(p => p.Name, StringComparer.Ordinal).ThenBy(p => p.Id)
        };

        var all = sorted.ToList();
        var clampedPage = Math.Max(1, page);
        var clampedSize = Math.Clamp(pageSize, 1, 50);
        var slice = all.Skip((clampedPage - 1) * clampedSize).Take(clampedSize).ToList();
        var hasNext = clampedPage * clampedSize < all.Count;

        return new PagedSlice<ProductEntity>(slice, all.Count, clampedPage, clampedSize, hasNext);
    }

    public CursorSlice<ProductEntity> QueryCursor(
        string? cursor,
        int limit,
        ProductCategory? category,
        out bool invalidCursor)
    {
        invalidCursor = false;
        int afterId = 0;

        if (!string.IsNullOrWhiteSpace(cursor))
        {
            try
            {
                var raw = Encoding.UTF8.GetString(Convert.FromBase64String(cursor));
                if (!raw.StartsWith("id:", StringComparison.Ordinal)
                    || !int.TryParse(raw.AsSpan(3), out afterId)
                    || afterId < 0)
                {
                    invalidCursor = true;
                    return new CursorSlice<ProductEntity>([], null, false);
                }
            }
            catch (FormatException)
            {
                invalidCursor = true;
                return new CursorSlice<ProductEntity>([], null, false);
            }
        }

        var clampedLimit = Math.Clamp(limit, 1, 50);
        IEnumerable<ProductEntity> query = _items.Values.Where(p => p.Id > afterId);
        if (category is not null)
        {
            query = query.Where(p => p.Category == category.Value);
        }

        var fetched = query.OrderBy(p => p.Id).Take(clampedLimit + 1).ToList();
        var hasMore = fetched.Count > clampedLimit;
        var pageItems = hasMore ? fetched.Take(clampedLimit).ToList() : fetched;
        string? nextCursor = hasMore && pageItems.Count > 0
            ? Convert.ToBase64String(Encoding.UTF8.GetBytes($"id:{pageItems[^1].Id}"))
            : null;

        return new CursorSlice<ProductEntity>(pageItems, nextCursor, hasMore);
    }
}
```

Perhatikan bagaimana di dalam `QueryCursor`, aplikasi selalu meminta **`clampedLimit + 1`** elemen (`Take(clampedLimit + 1)`): jika jumlah yang ditemukan melebihi `clampedLimit`, kita tahu pasti masih ada halaman berikutnya (`hasMore = true`) **tanpa perlu mengeksekusi query `COUNT(*)` terpisah yang mahal**! Ketika jumlah hasil sama atau kurang daripada `clampedLimit`, `nextCursor` bernilai `null` dan otomatis dihilangkan dari JSON oleh `JsonIgnoreCondition.WhenWritingNull`. Selain itu, penambahan pengurut sekunder `.ThenBy(p => p.Id)` pada setiap cabang sorting di `QueryOffset` memastikan urutan halaman selalu deterministik meskipun dua produk memiliki harga jual yang persis sama.

### Langkah 2 · Merancang Kontrak DTO v1/v2, `[AsParameters]`, dan `ProductMapper` Manual

Buat `Contracts/ProductDtos.cs` untuk mendefinisikan model permintaan/respons terpisah: `ProductOffsetQuery` dan `ProductCursorQuery` memakai `[FromQuery]` untuk diikat melalui `[AsParameters]`, `ProductResponseV1` membawa struktur datar, `ProductResponseV2` memecah ke `PricingDetailsV2` dan `AvailabilityV2` terstruktur, dan `ProductMapper` menerjemahkan `ProductEntity` ke kedua kontrak tersebut sambil sengaja tidak pernah menyentuh `HppCostIdr`.

```csharp
// File: src/Belajar.RestApi/Contracts/ProductDtos.cs
using Belajar.RestApi.Domain;
using Microsoft.AspNetCore.Mvc;

namespace Belajar.RestApi.Contracts;

public sealed record CreateProductRequest(
    string Sku,
    string Name,
    ProductCategory Category,
    decimal UnitPriceIdr,
    decimal HppCostIdr,
    int StockQty,
    string? Notes
);

public sealed record ProductOffsetQuery(
    [FromQuery] int Page = 1,
    [FromQuery] int PageSize = 3,
    [FromQuery] ProductCategory? Category = null,
    [FromQuery] decimal? MinPriceIdr = null,
    [FromQuery] string Sort = "name_asc"
);

public sealed record ProductCursorQuery(
    [FromQuery] string? Cursor = null,
    [FromQuery] int Limit = 3,
    [FromQuery] ProductCategory? Category = null
);

public sealed record ProductResponseV1(
    int Id,
    string Sku,
    string Name,
    ProductCategory Category,
    decimal UnitPriceIdr,
    string? Notes,
    DateTimeOffset CreatedAtUtc
);

public sealed record PricingDetailsV2(decimal UnitPriceIdr, string Currency);

public sealed record AvailabilityV2(int StockQty, bool ReadyToShip);

public sealed record ProductResponseV2(
    int Id,
    string Sku,
    string Name,
    ProductCategory Category,
    PricingDetailsV2 Pricing,
    AvailabilityV2 Availability,
    string? Notes,
    DateTimeOffset CreatedAtUtc
);

public sealed record OffsetPageResponse<T>(
    IReadOnlyList<T> Items,
    int TotalCount,
    int Page,
    int PageSize,
    bool HasNextPage
);

public sealed record CursorPageResponse<T>(
    IReadOnlyList<T> Items,
    string? NextCursor,
    bool HasMore
);

public sealed record ApiErrorDto(string Error);

public static class ProductMapper
{
    public static ProductResponseV1 ToV1(ProductEntity entity) => new(
        entity.Id,
        entity.Sku,
        entity.Name,
        entity.Category,
        entity.UnitPriceIdr,
        entity.Notes,
        entity.CreatedAtUtc);

    public static ProductResponseV2 ToV2(ProductEntity entity) => new(
        entity.Id,
        entity.Sku,
        entity.Name,
        entity.Category,
        new PricingDetailsV2(entity.UnitPriceIdr, "IDR"),
        new AvailabilityV2(entity.StockQty, entity.StockQty > 0),
        entity.Notes,
        entity.CreatedAtUtc);
}
```

### Langkah 3 · Menyusun Route Group Ber-versi, `TypedResults`, dan `Program.cs`

Sekarang susun `Endpoints/ProductEndpoints.cs` dan `Program.cs`. Perhatikan penggunaan `app.NewVersionedApi("Products")` untuk membuat dua grup terpisah (`v1Group` ber-versi `1.0` dan `v2Group` ber-versi `2.0`) di atas template path `/api/v{version:apiVersion}/products`, pengembalian tipe union `TypedResults`, serta metode ekstensi `ConfigureHttpJsonOptions` untuk mengaktifkan serialisasi enum string dan menghilangkan properti `null`.

```csharp
// File: src/Belajar.RestApi/Endpoints/ProductEndpoints.cs
using Asp.Versioning;
using Belajar.RestApi.Contracts;
using Belajar.RestApi.Domain;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace Belajar.RestApi.Endpoints;

public static class ProductEndpoints
{
    public static IEndpointRouteBuilder MapProductEndpoints(this IEndpointRouteBuilder app)
    {
        var versioned = app.NewVersionedApi("Products");

        var v1Group = versioned.MapGroup("/api/v{version:apiVersion}/products")
            .HasApiVersion(new ApiVersion(1, 0));

        v1Group.MapGet("/", ListV1);
        v1Group.MapGet("/cursor", ListCursorV1);
        v1Group.MapGet("/{id:int:min(1)}", GetByIdV1);
        v1Group.MapPost("/", CreateV1);

        var v2Group = versioned.MapGroup("/api/v{version:apiVersion}/products")
            .HasApiVersion(new ApiVersion(2, 0));

        v2Group.MapGet("/", ListV2);
        v2Group.MapGet("/{id:int:min(1)}", GetByIdV2);

        return app;
    }

    private static Results<Ok<OffsetPageResponse<ProductResponseV1>>, BadRequest<ApiErrorDto>> ListV1(
        [AsParameters] ProductOffsetQuery query,
        ProductCatalog catalog)
    {
        if (!ProductCatalog.IsValidSort(query.Sort))
        {
            return TypedResults.BadRequest(new ApiErrorDto($"Sort tidak dikenal: {query.Sort}"));
        }

        var page = catalog.QueryOffset(
            query.Page,
            query.PageSize,
            query.Category,
            query.MinPriceIdr,
            query.Sort);

        return TypedResults.Ok(new OffsetPageResponse<ProductResponseV1>(
            page.Items.Select(ProductMapper.ToV1).ToList(),
            page.TotalCount,
            page.Page,
            page.PageSize,
            page.HasNextPage));
    }

    private static Results<Ok<CursorPageResponse<ProductResponseV1>>, BadRequest<ApiErrorDto>> ListCursorV1(
        [AsParameters] ProductCursorQuery query,
        ProductCatalog catalog)
    {
        var slice = catalog.QueryCursor(query.Cursor, query.Limit, query.Category, out var invalidCursor);
        if (invalidCursor)
        {
            return TypedResults.BadRequest(new ApiErrorDto("Format cursor tidak valid."));
        }

        return TypedResults.Ok(new CursorPageResponse<ProductResponseV1>(
            slice.Items.Select(ProductMapper.ToV1).ToList(),
            slice.NextCursor,
            slice.HasMore));
    }

    private static Results<Ok<ProductResponseV1>, NotFound> GetByIdV1(
        [FromRoute] int id,
        ProductCatalog catalog)
    {
        var found = catalog.FindById(id);
        return found is null
            ? TypedResults.NotFound()
            : TypedResults.Ok(ProductMapper.ToV1(found));
    }

    private static Results<Created<ProductResponseV1>, BadRequest<ApiErrorDto>> CreateV1(
        [FromBody] CreateProductRequest request,
        ProductCatalog catalog,
        TimeProvider timeProvider)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.UnitPriceIdr <= 0m)
        {
            return TypedResults.BadRequest(new ApiErrorDto("Nama wajib diisi dan UnitPriceIdr harus > 0."));
        }

        var created = catalog.Create(
            request.Sku,
            request.Name,
            request.Category,
            request.UnitPriceIdr,
            request.HppCostIdr,
            request.StockQty,
            request.Notes,
            timeProvider.GetUtcNow());

        return TypedResults.Created($"/api/v1/products/{created.Id}", ProductMapper.ToV1(created));
    }

    private static Results<Ok<OffsetPageResponse<ProductResponseV2>>, BadRequest<ApiErrorDto>> ListV2(
        [AsParameters] ProductOffsetQuery query,
        ProductCatalog catalog)
    {
        if (!ProductCatalog.IsValidSort(query.Sort))
        {
            return TypedResults.BadRequest(new ApiErrorDto($"Sort tidak dikenal: {query.Sort}"));
        }

        var page = catalog.QueryOffset(
            query.Page,
            query.PageSize,
            query.Category,
            query.MinPriceIdr,
            query.Sort);

        return TypedResults.Ok(new OffsetPageResponse<ProductResponseV2>(
            page.Items.Select(ProductMapper.ToV2).ToList(),
            page.TotalCount,
            page.Page,
            page.PageSize,
            page.HasNextPage));
    }

    private static Results<Ok<ProductResponseV2>, NotFound> GetByIdV2(
        [FromRoute] int id,
        ProductCatalog catalog)
    {
        var found = catalog.FindById(id);
        return found is null
            ? TypedResults.NotFound()
            : TypedResults.Ok(ProductMapper.ToV2(found));
    }
}
```

```csharp
// File: src/Belajar.RestApi/Program.cs
using System.Text.Json.Serialization;
using Asp.Versioning;
using Belajar.RestApi.Domain;
using Belajar.RestApi.Endpoints;
using Microsoft.Extensions.DependencyInjection.Extensions;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
});

builder.Services.AddApiVersioning(options =>
{
    options.DefaultApiVersion = new ApiVersion(1, 0);
    options.AssumeDefaultVersionWhenUnspecified = false;
    options.ReportApiVersions = true;
    options.ApiVersionReader = new UrlSegmentApiVersionReader();
});

builder.Services.AddSingleton<ProductCatalog>();
builder.Services.TryAddSingleton(TimeProvider.System);

var app = builder.Build();
app.MapProductEndpoints();

app.Run();

public partial class Program;
```

### Langkah 4 · Menulis Pengujian Integrasi Routing, DTO, Pagination, dan Versioning

Tulis `tests/Belajar.RestApi.Tests/RestApiTests.cs` guna memverifikasi secara otomatis keempat kontrak REST penting: payload v1 vs v2 beserta header `api-supported-versions` dan ketiadaan `hppCostIdr`/`"notes"` bernilai `null`, penolakan route constraint `id = 0` (`404`) dan sort liar `DROP_TABLE` (`400`), penjelajahan dua halaman via `nextCursor`, serta status `201 Created` + header `Location` dengan `FixedTimeProvider`.

```csharp
// File: tests/Belajar.RestApi.Tests/RestApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Belajar.RestApi.Contracts;
using Belajar.RestApi.Domain;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Belajar.RestApi.Tests;

public sealed class RestApiTests
{
    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    [Fact]
    public async Task VersioningDanDtoMapping_MembedakanV1VsV2DanMenyembunyikanHppCostIdr()
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var v1Res = await client.GetAsync("/api/v1/products/2");
        Assert.Equal(HttpStatusCode.OK, v1Res.StatusCode);
        Assert.True(v1Res.Headers.TryGetValues("api-supported-versions", out var versions));
        Assert.Contains("1.0", string.Join(",", versions));

        var v1Raw = await v1Res.Content.ReadAsStringAsync();
        Assert.DoesNotContain("hppCostIdr", v1Raw, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("\"notes\"", v1Raw, StringComparison.OrdinalIgnoreCase);
        using var v1Doc = JsonDocument.Parse(v1Raw);
        Assert.Equal("Meja", v1Doc.RootElement.GetProperty("category").GetString());
        Assert.Equal(3450000m, v1Doc.RootElement.GetProperty("unitPriceIdr").GetDecimal());

        var v2Res = await client.GetAsync("/api/v2/products/2");
        Assert.Equal(HttpStatusCode.OK, v2Res.StatusCode);
        using var v2Doc = await v2Res.Content.ReadFromJsonAsync<JsonDocument>();
        var pricing = v2Doc!.RootElement.GetProperty("pricing");
        Assert.Equal(3450000m, pricing.GetProperty("unitPriceIdr").GetDecimal());
        Assert.Equal("IDR", pricing.GetProperty("currency").GetString());
        Assert.True(v2Doc.RootElement.GetProperty("availability").GetProperty("readyToShip").GetBoolean());
    }

    [Fact]
    public async Task RouteConstraintDanPagination_OffsetCursorFilteringDanSortAllowList()
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var invalidIdRes = await client.GetAsync("/api/v1/products/0");
        Assert.Equal(HttpStatusCode.NotFound, invalidIdRes.StatusCode);

        var badSortRes = await client.GetAsync("/api/v1/products?sort=DROP_TABLE");
        Assert.Equal(HttpStatusCode.BadRequest, badSortRes.StatusCode);

        var filteredRes = await client.GetAsync("/api/v1/products?category=Kursi&sort=price_desc&page=1&pageSize=2");
        Assert.Equal(HttpStatusCode.OK, filteredRes.StatusCode);
        using var filteredDoc = await filteredRes.Content.ReadFromJsonAsync<JsonDocument>();
        Assert.Equal(2, filteredDoc!.RootElement.GetProperty("totalCount").GetInt32());
        Assert.Equal(1250000m, filteredDoc.RootElement.GetProperty("items")[0].GetProperty("unitPriceIdr").GetDecimal());

        var page1 = await client.GetFromJsonAsync<JsonDocument>("/api/v1/products/cursor?limit=4");
        Assert.True(page1!.RootElement.GetProperty("hasMore").GetBoolean());
        var nextCursor = page1.RootElement.GetProperty("nextCursor").GetString();
        Assert.False(string.IsNullOrWhiteSpace(nextCursor));

        var page2 = await client.GetFromJsonAsync<JsonDocument>($"/api/v1/products/cursor?limit=4&cursor={Uri.EscapeDataString(nextCursor!)}");
        Assert.False(page2!.RootElement.GetProperty("hasMore").GetBoolean());
        Assert.Equal(2, page2.RootElement.GetProperty("items").GetArrayLength());
    }

    [Fact]
    public async Task CreateEndpoint_Mengembalikan201CreatedLocationDanTimestampTimeProvider()
    {
        var fixedNow = new DateTimeOffset(2026, 12, 8, 12, 0, 0, TimeSpan.Zero);

        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.ConfigureServices(services =>
                {
                    services.RemoveAll<TimeProvider>();
                    services.AddSingleton<TimeProvider>(new FixedTimeProvider(fixedNow));
                });
            });

        using var client = factory.CreateClient();
        var payload = new CreateProductRequest(
            "JRF-M99",
            "Meja Konsol Jati",
            ProductCategory.Meja,
            2750000m,
            1650000m,
            5,
            null);

        var postRes = await client.PostAsJsonAsync("/api/v1/products", payload);
        Assert.Equal(HttpStatusCode.Created, postRes.StatusCode);
        Assert.NotNull(postRes.Headers.Location);
        Assert.Contains("/api/v1/products/", postRes.Headers.Location!.ToString());

        using var bodyDoc = await postRes.Content.ReadFromJsonAsync<JsonDocument>();
        Assert.Equal(fixedNow, bodyDoc!.RootElement.GetProperty("createdAtUtc").GetDateTimeOffset());
    }
}
```

### Langkah 5 · Menjalankan Suite Otomatis `uji.ps1`

Sebelum mengakhiri sesi praktik, perhatikan pula bagaimana ketiga unit test dalam `RestApiTests.cs` memvalidasi kontrak REST API secara menyeluruh tanpa membiarkan regresi lolos ke repository:
1. `VersioningDanDtoMapping_MembedakanV1VsV2DanMenyembunyikanHppCostIdr` memastikan pemisahan skema datar v1 dengan skema bersarang v2 (`pricing` + `availability`), memeriksa kehadiran header resmi `api-supported-versions`, serta membuktikan bahwa properti sensitif `hppCostIdr` dan field null `"notes"` benar-benar absen di payload JSON respons.
2. `RouteConstraintDanPagination_OffsetCursorFilteringDanSortAllowList` mengonfirmasi bahwa ID `0` ditolak langsung pada level routing (`404 NotFound`), kata kunci sort sembarang ditolak (`400 BadRequest`), filter kategori + harga turun bekerja deterministik, dan dua panggilan beruntun `/cursor` menyusuri seluruh katalog secara utuh.
3. `CreateEndpoint_Mengembalikan201CreatedLocationDanTimestampTimeProvider` memverifikasi status HTTP `201 Created`, header `Location` menuju URL resource baru, serta keandalan `TimeProvider` yang dapat disuntikkan via DI test.

Jalankan skrip penguji PowerShell 7 guna memastikan project utama `RestErp.slnx` beserta keempat solusi latihan lolos kompilasi warning-free (`TreatWarningsAsErrors = true` + Roslyn analyzer `Asp.Versioning`) dan test:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 20 ASP.NET Core 10 ===
LULUS  kode/RestErp.slnx (dotnet test)
LULUS  solusi/latihan-1 (dotnet test)
LULUS  solusi/latihan-2 (dotnet test)
LULUS  solusi/latihan-3 (dotnet test)
LULUS  solusi/latihan-4 (dotnet test)
SEMUA LULUS (5/5 pemeriksaan Modul 20 ASP.NET Core).
```

---

## Konvensi & best practice production

1. **Jangan pernah mengekspos domain/ORM entity langsung di parameter maupun return endpoint**: selalu terima `Create...Request` dan kembalikan `*ResponseV1`/`*ResponseV2` via mapper manual eksplisit agar kolom internal (`HppCostIdr`, `PasswordHash`, audit notes) tetap terisolasi.
2. **Batasi `pageSize` / `limit` pagination di server (`Math.Clamp(..., 1, 50)`)**: jangan membiarkan klien menulis `?pageSize=9999999` dan menguras habis RAM server dalam satu panggilan HTTP.
3. **Terapkan allow-list eksplisit pada parameter `sort` dan filter**: tolak kolom tak terdaftar dengan `400 Bad Request` dan selalu sertakan tie-breaker deterministik (`.ThenBy(p => p.Id)`) supaya urutan pagination stabil antarpagina.
4. **Kembalikan `TypedResults.Created(locationUri, dto)` saat membuat resource baru (`POST`)**: mematuhi standar HTTP 201 agar klien dapat menavigasi resource baru langsung dari header `Location`.
5. **Gunakan `MapGroup` + `NewVersionedApi` + `ReportApiVersions = true`**: mengiklankan `api-supported-versions` dan `api-deprecated-versions` secara konsisten mempermudah koordinasi sunsetting endpoint lama dengan tim mobile maupun integrator eksternal.

> [!IMPORTANT]
> **Di production:** Jangan menggunakan **`AssumeDefaultVersionWhenUnspecified = true`** tanpa alasan migrasi legacy yang jelas! Selain memicu error analyzer Roslyn **`AV0016`** ketika compiler memeriksa `Asp.Versioning`, menganggap permintaan tanpa versi secara diam-diam sebagai `v1.0` menyembunyikan bug klien baru yang lupa mencantumkan versi atau URL-nya salah ketik—lebih aman memaksa kontrak versi eksplisit di URL (`/api/v1/...`) atau menolak permintaan tanpa header versi dengan HTTP `400 Bad Request` (`ApiVersionUnspecified`).

---

## Kesalahan umum (anti-pattern)

### 1. Menerima Entity Langsung di `MapPost` (`Mass Assignment`)

```csharp
// Salah: klien jahat dapat mengirim JSON { "id": 1, "hppCostIdr": 0, ... } langsung ke Entity!
app.MapPost("/api/v1/products", ([FromBody] ProductEntity entity, ProductCatalog catalog) =>
{
    return Results.Ok(entity);
});
```

Akibatnya: penyerang menyuntikkan field internal (`HppCostIdr`, status approval, atau `CreatedAtUtc`) sesuka hati. Gunakan selalu request DTO terpisah (`CreateProductRequest`) dan isi timestamp serta ID baru sepenuhnya di server!

### 2. Mengembalikan `Results.Ok(...)` Polos Tanpa `TypedResults` Union

Saat menulis `return Results.Ok(dto)` polos pada handler lambda yang juga memanggil `Results.NotFound()`, tipe kembalian handler menjadi `IResult` generik sehingga compiler gagal mencegah ketidakcocokan DTO dan OpenAPI kehilangan skema respons `200`/`404` otomatis. Gunakan return type `Results<Ok<ProductResponseV1>, NotFound>` bersama `TypedResults`.

### 3. Mengabaikan URL-Encoding Token Cursor pada Klien & Offset Tanpa Batas

Cursor `Base64` standar dapat mengandung karakter `+`, `/`, atau `=` yang diartikan khusus oleh parser query string HTTP bila klien lupa membungkusnya dengan `Uri.EscapeDataString(cursor)` (atau bila server tidak memakai Base64Url aman URL). Di sisi klien test kita mendemonstrasikan `Uri.EscapeDataString`, sedangkan di layanan eksternal yang mendukung URL mentah tanpa encoding tambahan, pertimbangkan memakai `Microsoft.AspNetCore.WebUtilities.WebEncoders.Base64UrlEncode(...)` yang mengganti `+`/`/` menjadi `-`/`_` secara aman.

### 4. Menggunakan `Controllers` dan `Minimal APIs` Campur Aduk untuk Satu Resource yang Sama

Memetakan `GET /api/v1/products` di MVC Controller sambil menaruh `POST /api/v1/products` di Minimal API Route Group memecah metadata versi `Asp.Versioning`, menghasilkan filter konvensi berbeda (`ActionFilter` vs `IEndpointFilter`), dan membingungkan tim pemelihara. Pilih satu model konsisten per layanan (Minimal APIs untuk layanan `.NET 10` modern).

> [!WARNING]
> **Jebakan:** Di ASP.NET Core, `System.Text.Json` secara default menyerialisasikan tipe **`enum`** sebagai **angka integer** (`0, 1, 2`) dan tetap menyertakan field opsional bernilai **`null`** (`"notes": null`)! Jika klien Anda bergantung pada nama kategori yang stabil seperti `"Meja"` dan payload ramping, wajib daftarkan `JsonStringEnumConverter` dan `JsonIgnoreCondition.WhenWritingNull` di `ConfigureHttpJsonOptions`, lalu uji langsung struktur JSON responsnya di integration test `WebApplicationFactory` agar tidak berubah diam-diam saat refactoring.

---

## Di dunia nyata

Pada sistem **ERP Manufaktur PT Jati Rekaan Furnitama** di Modul 24–46:

1. **Katalog Dealer B2B vs Panel Gudang Internal**: dealer eksternal hanya mengakses `ProductResponseV1`/`V2` tanpa pernah melihat `HppCostIdr` maupun catatan negosiasi vendor internal, sedangkan laporan akuntansi internal menggunakan endpoint terotentikasi berbeda yang memiliki DTO khusus peran akuntan.
2. **Migrasi Kontrak `v1` ke `v2` Tanpa Downtime**: saat tim gudang membutuhkan informasi ketersediaan real-time (`AvailabilityV2`), tim backend meluncurkan grup `v2` sambil menandai `v1` sebagai `HasDeprecatedApiVersion(1, 0)` selama satu kuartal—dashboard monitoring membaca header respons `api-deprecated-versions` untuk melacak mitra mana yang masih memanggil endpoint lama sebelum resmi dimatikan.
3. **Cursor Pagination untuk Sinkronisasi Stok Malam Hari**: worker ERP partner menarik puluhan ribu perubahan stok furnitur menggunakan endpoint `/cursor` dengan biaya query konstan `O(log N)` tanpa memicu timeout database akibat `OFFSET 50000`.
4. **Standar Payload `camelCase` & Header `Location` Konsisten**: karena Minimal APIs ASP.NET Core mengaktifkan kebijakan penamaan `JsonNamingPolicy.CamelCase` secara bawaan lewat `JsonSerializerDefaults.Web`, seluruh skema JSON tetap seragam antara layanan .NET, frontend React/TypeScript, maupun integrator mitra, sementara `TypedResults.Created` memudahkan otomasi pengujian integrasi menavigasi langsung resource baru tanpa merakit path string secara manual di sisi pemanggil.

```text
Arsitektur Endpoint REST PT Jati Rekaan Furnitama (.NET 10)
  Klien HTTP
     ├─► /api/v1/products/{id:int:min(1)} ──► ProductMapper.ToV1 (Flat DTO)
     ├─► /api/v1/products/cursor          ──► Keyset Base64 (hasMore, nextCursor)
     └─► /api/v2/products/{id:int:min(1)} ──► ProductMapper.ToV2 (Pricing + Availability)
```

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji otomatis menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Route Constraint, `[AsParameters]`, dan `TypedResults` (`solusi/latihan-1`)**: Buat endpoint `GET /api/materials/{id:int:min(1)}` menggunakan `[AsParameters] MaterialLookupRequest` yang mengikat `[FromRoute] id`, `[FromQuery] includeStock`, dan `[FromHeader(Name = "X-Correlation-Id")]`, lalu kembalikan `Results<Ok<MaterialDto>, NotFound>`.
   *Kriteria selesai:* `RoutingBindingTests` membuktikan request `/api/materials/0` mendapat `404 NotFound` sementara `/api/materials/7?includeStock=true` bersama header `X-Correlation-Id` mengembalikan `200 OK` lengkap dengan nilai `stockQty` dan `correlationId`. Pembanding: [Program.cs](./solusi/latihan-1/Latihan1.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Mapping Manual DTO & Konfigurasi `System.Text.Json` (`solusi/latihan-2`)**: Buat `TimberMapper.ToPublicDto` dan `ApiJsonOptions()` (`JsonStringEnumConverter` + `JsonIgnoreCondition.WhenWritingNull`) yang memetakan `TimberBatchEntity` ke `TimberBatchDto` sambil menyembunyikan `HppCostIdr` serta `InternalSupplierNotes`.
   *Kriteria selesai:* `DtoMappingTests` membuktikan JSON hasil serialisasi tidak memuat `hppCostIdr`, `internalSupplierNotes`, maupun properti `remarks` yang bernilai `null`, dan mencetak enum `"GradeA"` sebagai string. Pembanding: [Program.cs](./solusi/latihan-2/Latihan2.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Offset vs Cursor Pagination & Allow-List Sorting (`solusi/latihan-3`)**: Implementasikan `CatalogQueryEngine` dengan `QuerySortedOffset` (hanya mengizinkan `"price_asc"` dan `"price_desc"`, melempar `ArgumentException` selainnya) serta `QueryByCursor` berbasis Base64 ID dengan logika `limit + 1`.
   *Kriteria selesai:* `PaginationTests` membuktikan sort liar ditolak, halaman offset `price_desc` urut turun, dan dua halaman cursor berurutan menutup seluruh lima item tepat tanpa duplikasi. Pembanding: [Program.cs](./solusi/latihan-3/Latihan3.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] API Versioning URL & Header via `Asp.Versioning.Http` (`solusi/latihan-4`)**: Konfigurasikan `ApiVersionReader.Combine(new UrlSegmentApiVersionReader(), new HeaderApiVersionReader("X-Api-Version"))` untuk endpoint `/api/v{version:apiVersion}/orders` dan `/api/orders` dengan `v1` bertanda `HasDeprecatedApiVersion(1, 0)` serta `v2` aktif tanpa memicu warning analyzer `AV0016`.
   *Kriteria selesai:* `VersioningTests` mengonfirmasi `/api/v1/orders` mengembalikan header `api-deprecated-versions`, `/api/orders` tanpa header ditolak `400 BadRequest`, dan `/api/orders` dengan `X-Api-Version: 2.0` mengembalikan payload v2. Pembanding: [Program.cs](./solusi/latihan-4/Latihan4.Api/Program.cs) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- Gunakan **Minimal APIs** bersama **[route group](../../../05-lampiran/glosarium.md#route-group)** (`MapGroup`), route constraint (`{id:int:min(1)}`), `[AsParameters]`, dan **[TypedResults](../../../05-lampiran/glosarium.md#typedresults)** sebagai standar arsitektur REST di ASP.NET Core 10.
- Lakukan **[mapping](../../../05-lampiran/glosarium.md#mapping)** Entity ke **[DTO](../../../05-lampiran/glosarium.md#dto)** secara manual eksplisit untuk mencegah **[mass assignment](../../../05-lampiran/glosarium.md#mass-assignment)** dan kebocoran kolom internal, dipadukan dengan `JsonStringEnumConverter` dan `WhenWritingNull` pada `System.Text.Json`.
- Pilih **[offset pagination](../../../05-lampiran/glosarium.md#offset-pagination)** untuk navigasi nomor halaman kecil/admin dan **[cursor pagination](../../../05-lampiran/glosarium.md#cursor-pagination)** ([keyset pagination](../../../05-lampiran/glosarium.md#keyset-pagination)) dengan teknik `limit + 1` untuk dataset besar berkecepatan konstan, selalu lindungi sort dengan allow-list.
- Kelola **[API versioning](../../../05-lampiran/glosarium.md#api-versioning)** memakai `Asp.Versioning.Http` (`NewVersionedApi`, `UrlSegmentApiVersionReader`/`HeaderApiVersionReader`, `ReportApiVersions = true`) serta patuhi aturan compiler analyzer `AV0016`.

---

## Referensi resmi

- [Microsoft Learn — Minimal APIs Overview, Routing & `TypedResults`](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis)
- [Microsoft Learn — Parameter Binding in Minimal APIs (`[AsParameters]`, `[FromQuery]`, `[FromBody]`)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/parameter-binding)
- [Microsoft Learn — `System.Text.Json` Customization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/web-api/advanced/formatting)
- [dotnet/aspnet-api-versioning — Minimal APIs & Diagnostic `AV0016` Documentation](https://github.com/dotnet/aspnet-api-versioning/wiki/API-Versioning-with-Minimal-APIs)

---

## Checkpoint capstone

Terapkan pola REST API Modul 20 ke arsitektur [Capstone ERP Manufaktur (M1)](../../capstone-erp-manufaktur/README.md#9-fitur-per-milestone) milik **PT Jati Rekaan Furnitama**:

- [ ] Kelompokkan endpoint produk, gudang, dan pesanan produksi menjadi Minimal API Route Group ber-prefix `/api/v{version:apiVersion}/...` lengkap dengan route constraint integer positif (`{id:int:min(1)}`).
- [ ] Pastikan seluruh entity domain (`Product`, `WorkOrder`, `MaterialLot`) dipetakan secara manual ke record DTO publik yang menyembunyikan field HPP/internal serta memakai `TypedResults` pada semua handler.
- [ ] Tambahkan endpoint daftar ber-pagination (minimal offset + filter + sort allow-list atau cursor pagination dengan batas maksimum item per halaman `<= 50`).
- [ ] Aktifkan `Asp.Versioning.Http` (`UrlSegmentApiVersionReader`, `ReportApiVersions = true`) serta verifikasi respons `v1`, `201 Created` + header `Location`, dan constraint route `404` melalui `WebApplicationFactory` di test proyek.

---

← [19 · Configuration & environment](../19-configuration-dan-environment/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md) →
