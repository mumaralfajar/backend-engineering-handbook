# Modul 30 · Caching

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** Modul 23–25 (EF Core, performa query, dan transaksi), [F07 · NoSQL & Caching](../../../00-fondasi/F07-nosql-dan-caching/README.md), serta service `redis` dari [infra](../../../infra/README.md) (opsional untuk deployment L2 terdistribusi)

Di sistem ERP **PT Jati Rekaan Furnitama**, sebagian besar beban baca datang bukan dari transaksi berat, melainkan dari data master yang berulang kali diminta: katalog item seperti meja makan `MM-160`, harga satuan, dan ringkasan stok tersedia di gudang Jepara. Ketika puluhan staf Sales, Purchasing, dan PPIC membuka layar yang sama bersamaan, menanyakan ulang data yang jarang berubah ke SQL Server membuang I/O dan memicu antrean koneksi.

Modul ini membahas cara merancang lapisan [cache](../../../05-lampiran/glosarium.md#cache) yang aman di ASP.NET Core 10 menggunakan **`HybridCache`**, lengkap dengan proteksi [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede), [invalidasi cache](../../../05-lampiran/glosarium.md#cache-invalidation) berbasis tag, serta validasi HTTP melalui [ETag](../../../05-lampiran/glosarium.md#etag). Anda juga akan mempelajari batas tegas kebijakan caching ERP (`M2-F11`): kapan data boleh di-cache dan kapan transaksi kritis seperti validasi pengeluaran stok (`BR-11`) wajib membaca langsung dari storage dengan header `Cache-Control: no-store`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan `IMemoryCache`, `IDistributedCache` ([Redis](../../../05-lampiran/glosarium.md#redis)), `OutputCache`, dan **`HybridCache`** (.NET 9/10) berdasarkan lokasi penyimpanan, konsistensi multi-instance, dan proteksi konkurensi untuk pola [cache-aside](../../../05-lampiran/glosarium.md#cache-aside).
2. Mengonfigurasi **`HybridCache`** dengan `TimeProvider`, batas [TTL](../../../05-lampiran/glosarium.md#ttl) (`Expiration` dan `LocalCacheExpiration`), serta memantau metrik [cache hit dan cache miss](../../../05-lampiran/glosarium.md#cache-hit-miss).
3. Mencegah [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) menggunakan mekanisme [single-flight](../../../05-lampiran/glosarium.md#single-flight) bawaan `HybridCache` maupun pola coalescing `ConcurrentDictionary<string, Task<T>>`.
4. Menerapkan [invalidasi cache](../../../05-lampiran/glosarium.md#cache-invalidation) berbasis tag (`RemoveByTagAsync`) tepat setelah perubahan master data berhasil disimpan.
5. Menegakkan kebijakan caching ERP (`M2-F11`): meng-cache katalog item dengan dukungan `ETag` (`304 Not Modified`), namun memaksa pembacaan live tanpa cache (`Cache-Control: no-store`) pada endpoint validasi saldo stok transaksional (`BR-11`).

## Konsep

### Masalah yang diselesaikan

Tanpa lapisan cache, setiap permintaan `GET /api/v1/items/MM-160` dari aplikasi kasir, modul Sales Order, atau formulir Purchase Order harus menempuh perjalanan penuh ke database relasional. Di jam sibuk operasional **PT Jati Rekaan Furnitama**, satu master item populer dapat dibaca ratusan kali per menit, padahal harganya mungkin hanya berubah seminggu sekali. Beban baca berulang ini menyita pool koneksi SQL Server yang seharusnya diprioritaskan untuk transaksi tulis seperti Goods Receipt (GR) dan Delivery Order (DO).

Namun, memasang cache secara sembarangan justru melahirkan dua masalah baru yang lebih berbahaya daripada sekadar lambat:

1. **Stale data pada keputusan finansial dan stok (`BR-11`):** Jika saldo stok yang ter-cache dipakai untuk memvalidasi apakah 10 unit meja `MM-160` boleh dikeluarkan dari gudang Jepara, dua transaksi DO yang datang berdekatan dapat sama-sama membaca saldo lama `12` dan meloloskan pengeluaran total `20` unit—membuat stok fisik minus.
2. **Cache stampede (thundering herd):** Saat sebuah entri cache populer habis masa berlakunya (expired), puluhan atau ratusan request yang tiba pada milidetik yang sama mendapati cache miss lalu serentak menembak SQL Server dengan query identik. Alih-alih melindungi database, cache yang baru kedaluwarsa justru memicu lonjakan beban mendadak.

Oleh karena itu, desain caching di backend production harus menjawab tiga pertanyaan sekaligus: **apa** yang boleh di-cache, **bagaimana** mencegah stampede saat miss, dan **kapan** entri harus dibuang sebelum TTL-nya habis.

### Spektrum caching di ASP.NET Core

Ekosistem ASP.NET Core menyediakan empat komponen caching utama. Memilih komponen yang tepat bergantung pada apakah aplikasi berjalan di satu instance atau banyak instance (horizontal scaling), serta di lapisan mana respons disimpan.

| Mekanisme | Lokasi Penyimpanan | Konsistensi Multi-Instance | Proteksi Stampede | Tag Invalidation | Cocok Untuk |
|---|---|---|---|---|---|
| `IMemoryCache` | RAM proses aplikasi (L1) | Tidak (lokal per pod) | Tidak ada | Tidak bawaan | Lookup lokal kecil, single-instance |
| `IDistributedCache` | Eksternal, mis. Redis (L2) | Ya (shared) | Tidak ada | Tidak bawaan | Session, token, state lintas pod |
| `OutputCache` | In-memory atau Redis (HTTP layer) | Tergantung store | Ya (request coalescing HTTP) | Ya (`EvictByTagAsync`) | Respons HTTP publik yang identik |
| `HybridCache` | Gabungan L1 (RAM) + L2 (opsional Redis) | Ya (L2) + L1 ber-TTL pendek | Ya (single-flight per key) | Ya (`RemoveByTagAsync`) | Cache data domain di service layer |

**`IMemoryCache`** menyimpan objek .NET langsung di heap proses aplikasi. Keunggulannya adalah latensi sub-mikrodetik tanpa biaya serialisasi JSON maupun network hop. Kelemahannya muncul segera saat aplikasi di-scale menjadi dua container atau lebih: ketika admin memperbarui harga `MM-160` di container A, container B tetap melayani harga lama sampai TTL-nya habis. Selain itu, tanpa konfigurasi `SizeLimit`, `IMemoryCache` dapat tumbuh tak terkendali hingga memicu `OutOfMemoryException`.

**`IDistributedCache`** memindahkan cache ke layanan eksternal seperti [Redis](../../../05-lampiran/glosarium.md#redis) sehingga seluruh instance aplikasi melihat data yang sama dan cache tidak ikut hilang saat aplikasi restart. Namun API `IDistributedCache` berlevel rendah: hanya menerima `byte[]`, menuntut kode boilerplate serialisasi di setiap pemanggil, tidak memiliki mekanisme stampede protection bawaan, dan tidak mendukung penghapusan massal berbasis tag tanpa melacak daftar key secara manual.

**`OutputCache`** bekerja di level middleware HTTP (`app.UseOutputCache()`). Ia menyimpan seluruh payload respons HTTP (status code, header, body) sebelum mencapai endpoint handler. Pendekatan ini efisien untuk endpoint katalog publik yang responsnya identik bagi semua pengguna, tetapi berisiko jika dipakai pada endpoint yang bergantung pada klaim otorisasi pengguna atau data sensitif, kecuali aturan `VaryByHeader`, `VaryByQueryKeys`, dan `VaryByValue` dikonfigurasi dengan cermat.

**`HybridCache`**—diperkenalkan di .NET 9 dan menjadi standar modern di .NET 10 melalui paket `Microsoft.Extensions.Caching.Hybrid`—menggabungkan kecepatan L1 (`IMemoryCache`) dengan konsistensi L2 (`IDistributedCache` seperti Redis). Anda tidak perlu lagi menulis logika dua lapis secara manual. `HybridCache` menangani serialisasi (default `System.Text.Json`), menyediakan proteksi stampede bawaan per key, dan mendukung `RemoveByTagAsync` secara native. Untuk tipe data yang bersifat read-only seperti `sealed record ItemCatalog`, `HybridCache` juga dapat menghindari alokasi deserialisasi berulang pada L1 hit apabila tipe tersebut ditandai `[ImmutableObject(true)]`, sedangkan tipe mutable selalu di-deserialize ulang agar satu pemanggil tidak merusak state milik pemanggil lain.

Selain kasus data yang ada, sistem catalog juga perlu mewaspadai **cache penetration**: kondisi ketika banyak request mencari kode item yang memang tidak ada di database (misalnya `MM-999` akibat kesalahan integrasi atau pemindaian URL acak). Karena hasil kosong tidak tersimpan di cache, setiap request langsung menembus ke SQL Server. Pola mitigasinya adalah [negative caching](../../../05-lampiran/glosarium.md#negative-caching) dengan TTL singkat (misalnya 15–30 detik) untuk hasil "tidak ditemukan", sambil memastikan operasi `POST` pembuatan item baru ikut memanggil `RemoveByTagAsync` agar item yang baru dibuat langsung terlihat.

> [!NOTE]
> Jika aplikasi hanya mendaftarkan `AddHybridCache()` tanpa `AddStackExchangeRedisCache(...)` (seperti pada project lab di folder `kode/` modul ini), `HybridCache` tetap berjalan normal menggunakan penyimpanan L1 in-memory saja. Begitu Anda mendaftarkan implementasi `IDistributedCache` di container DI pada lingkungan staging atau production, `HybridCache` otomatis mengaktifkan penyimpanan L2 tanpa mengubah kode bisnis di service.

### Pola cache-aside dan proteksi cache stampede

Hampir semua sistem ERP dan API transaksional memakai pola [cache-aside](../../../05-lampiran/glosarium.md#cache-aside) (sering disebut *lazy loading cache*). Alih-alih memperbarui cache setiap kali ada proses lain menulis ke database (seperti pada pola *write-through* atau *write-behind*), aplikasi tetap menjadikan database relasional sebagai satu-satunya *source of truth*. Cache hanya diisi ketika ada pembacaan yang mengalami miss.

```mermaid
flowchart LR
    REQ["GET /api/v1/items/MM-160"] --> HC{"Ada di HybridCache L1/L2?"}
    HC -->|"Cache Hit"| RET["Kembalikan ItemCatalog"]
    HC -->|"Cache Miss"| SF["Single-Flight Coalescing"]
    SF -->|"1 eksekusi per key"| DB["Baca Storage Sekali"]
    DB --> PUT["Simpan + Tag item:MM-160, TTL 5m"]
    PUT --> RET
    SF -.->|"Caller konkuren lain ikut menunggu hasil"| RET
```

Pada implementasi cache-aside manual yang naif (`TryGetValue` lalu `GetFromDbAsync` lalu `SetAsync`), dua puluh request konkuren yang datang saat cache kosong akan sama-sama melewati `TryGetValue == false` dan mengeksekusi `GetFromDbAsync` sebanyak dua puluh kali. Inilah [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede).

Teknik untuk menghentikannya disebut [single-flight](../../../05-lampiran/glosarium.md#single-flight) (atau *request coalescing*). Saat request pertama mendapati cache miss untuk key `erp:catalog:item:MM-160`, ia mendaftarkan satu operasi asinkron (`Task`) yang sedang berjalan untuk key tersebut. Request kedua hingga kedua puluh yang menanyakan key yang sama pada saat yang bersamaan tidak membuka query database baru; mereka cukup men-`await` hasil `Task` yang sedang berjalan tadi. Begitu factory selesai membaca dari storage dan menulis ke cache, seluruh pemanggil menerima objek yang sama sekaligus.

`HybridCache.GetOrCreateAsync` menyediakan mekanisme single-flight ini secara bawaan. Mari kita lihat bagaimana `ErpCatalogCacheService` di folder `kode/` menerapkannya:

```csharp
// File: src/Belajar.CachingApi/ErpCatalogCacheService.cs
    public async Task<ItemCatalog> GetItemAsync(string code, CancellationToken ct = default)
    {
        string cacheKey = $"erp:catalog:item:{code}";
        var entryOptions = new HybridCacheEntryOptions
        {
            Expiration = CacheTtl,
            LocalCacheExpiration = CacheTtl,
        };
        string[] tags = [$"item:{code}", "catalog"];

        bool factoryRan = false;
        CachedItemEnvelope envelope = await _hybridCache.GetOrCreateAsync(
            cacheKey,
            async token =>
            {
                factoryRan = true;
                return await LoadFromSourceAsync(code, token);
            },
            options: entryOptions,
            tags: tags,
            cancellationToken: ct);
```

Perhatikan dua hal penting pada potongan kode di atas:

1. **Key yang terstruktur:** Key `erp:catalog:item:{code}` memakai namespace bertingkat (`domain:konteks:entitas:id`) untuk mencegah tabrakan nama key antar-fitur ketika berbagai modul berbagi satu instance Redis yang sama.
2. **Pembungkus `CachedItemEnvelope` dan `TimeProvider`:** Secara internal, `MemoryCache` milik .NET memakai `ISystemClock` / jam internalnya sendiri saat mengevaluasi kedaluwarsa. Agar unit dan integration test dapat memajukan waktu secara deterministik tanpa menunggu `Task.Delay(TimeSpan.FromMinutes(5))`, `ErpCatalogCacheService` menyertakan `ExpiresAtUtc` di dalam `CachedItemEnvelope` dan membandingkannya dengan `_time.GetUtcNow()`. Jika jam simulasi sudah melewati batas TTL, entri dihapus dan dimuat ulang melalui `GetOrCreateAsync`.
3. **Batas scope single-flight:** Single-flight bawaan `HybridCache` bekerja di dalam satu proses aplikasi. Jika aplikasi berjalan di lima replica Kubernetes dengan Redis sebagai L2, masih mungkin terjadi paling banyak satu factory miss per replica (lima query total, bukan ribuan). Untuk sebagian besar beban ERP, rasio reduksi ini sudah memadai. Bila sumber data sangat mahal (misalnya laporan agregasi berat lintas jutaan baris), Anda bisa menambahkan distributed lock di Redis atau memindahkan pembuatannya ke background job.

### Strategi invalidasi cache: TTL dan tag-based eviction

Ada ungkapan terkenal di ilmu komputer bahwa hanya ada dua hal sulit dalam pemrograman: penamaan dan invalidasi cache. Mengandalkan **TTL saja** berarti menerima jendela ketidaksinkronan (*eventual consistency*): jika TTL 5 menit dan admin mengubah harga meja `MM-160` pada menit ke-1, pembeli tetap melihat harga lama selama 4 menit berikutnya. Untuk data katalog yang memengaruhi nilai Sales Order atau penawaran harga, jendela 4 menit ini terlalu berisiko.

Di sisi lain, memanggil `RemoveAsync(key)` untuk satu key saja sering tidak cukup. Satu perubahan pada item `MM-160` bisa memengaruhi beberapa entri cache sekaligus: detail item (`erp:catalog:item:MM-160`), ringkasan harga (`erp:pricing:item:MM-160`), dan daftar item kategori meja. Melacak semua kombinasi key secara manual di setiap endpoint tulis sangat rapuh dan mudah terlewat saat fitur baru ditambahkan.

Solusinya adalah **invalidasi berbasis tag**. Saat menyimpan entri ke `HybridCache`, kita menempelkan array tag seperti `["item:MM-160", "catalog"]`. Ketika harga item diperbarui lewat `UpdateItemPriceAsync`, service cukup menghapus semua entri yang membawa tag `item:MM-160` dalam satu panggilan:

```csharp
// File: src/Belajar.CachingApi/ErpCatalogCacheService.cs
    public async Task<ItemCatalog> UpdateItemPriceAsync(string code, decimal newPrice, CancellationToken ct = default)
    {
        ItemCatalog current = _source[code];
        ItemCatalog updated = current with { UnitPrice = newPrice };
        _source[code] = updated;
        await _hybridCache.RemoveByTagAsync($"item:{code}", ct);
        return updated;
    }
```

Perhatikan juga perilaku L1 dan L2 saat invalidasi di arsitektur multi-instance:

- Ketika instance A memanggil `RemoveByTagAsync("item:MM-160")`, `HybridCache` membersihkan L1 di instance A dan menandai tag tersebut tidak valid di L2 Redis.
- Namun, instance B yang tidak menerima request `PUT` tersebut tidak otomatis tahu bahwa L1 lokalnya sudah usang hingga `LocalCacheExpiration` miliknya habis.
- Karena itu, di lingkungan multi-instance dengan Redis, tetapkan `LocalCacheExpiration` jauh lebih singkat daripada `Expiration` (misalnya `LocalCacheExpiration = 30 detik`, `Expiration = 5 menit`). Dengan begitu, jendela data usang di L1 instance lain dibatasi maksimal 30 detik sementara L2 Redis tetap ter-invalidasi seketika.
- Pertimbangkan pula skenario gangguan Redis (L2 unavailable): jika koneksi ke Redis terputus sesaat, request baca katalog tidak boleh langsung gagal dengan HTTP 500 hanya karena cache tidak terjangkau. Dalam arsitektur production, cache harus diperlakukan sebagai akselerator (*best-effort optimization*), bukan *single point of failure*—artinya kegagalan baca/tulis L2 dicatat di log dan metrik alert, sementara pembacaan tetap jatuh ke database dan L1 lokal hingga Redis pulih.

### HTTP caching: ETag, 304 Not Modified, dan larangan no-store

Caching tidak hanya terjadi di server aplikasi (`HybridCache`), tetapi juga di jalur HTTP antara server, reverse proxy, dan client. Dua mekanisme HTTP yang dipakai pada modul ini memiliki peran yang berlawanan namun saling melengkapi:

1. **`ETag` dan `If-None-Match` (`304 Not Modified`) pada data katalog:**
   Meskipun server sudah cepat mengambil `ItemCatalog` dari `HybridCache`, mengirim payload JSON berukuran besar berulang-ulang ke puluhan klien mobile atau SPA tetap memakan bandwidth. Di `Program.cs`, endpoint `GET /api/v1/items/{code}` menghitung hash SHA-256 16 karakter dari JSON hasil serialisasi, lalu mengirimkannya di header `ETag`. Jika client mengirim kembali header `If-None-Match` dengan nilai yang sama, server menjawab `304 Not Modified` tanpa body. Client tetap mengecek ke server (sehingga perubahan harga tetap terdeteksi setelah tag di-evict), tetapi hemat transfer payload ketika data tidak berubah.

2. **`Cache-Control: no-store` pada validasi stok transaksional (`BR-11`):**
   Sesuai aturan bisnis ERP (`M2-F11` dan `BR-11`), validasi ketersediaan stok untuk mutasi keluar (Delivery Order, Reservation, atau pemakaian material produksi) **dilarang keras** memakai data cache. Tidak cukup hanya melewatkan `HybridCache` di C#; endpoint `GET /api/v1/stock/{code}/live` juga wajib menyertakan `Cache-Control: no-store` agar browser, reverse proxy (seperti YARP atau Nginx), maupun CDN tidak diam-diam menyimpan respons saldo stok di perantara jaringan.

   Jangan tertukar antara `no-cache` dan `no-store`. Direktif `Cache-Control: no-cache` sebenarnya **tetap mengizinkan** browser atau proxy menyimpan respons di disk/memori, hanya saja mewajibkan revalidasi ke origin server (misalnya lewat `If-None-Match`) sebelum dipakai. Sebaliknya, `Cache-Control: no-store` melarang keras penyimpanan salinan respons di mana pun—baik di memori browser, disk cache client, maupun shared proxy—sehingga setiap permintaan saldo stok selalu menempuh perjalanan penuh ke server dan membaca data terbaru.

```csharp
// File: src/Belajar.CachingApi/Program.cs
app.MapGet("/api/v1/stock/{code}/live", (string code, HttpResponse res, ErpCatalogCacheService svc) =>
{
    res.Headers.CacheControl = "no-store";
    return Results.Ok(new { code, onHandQty = svc.GetLiveStock(code) });
});
```

## Praktik

Pada bagian ini kita menelusuri proyek nyata di folder `kode/` (`ErpCaching.slnx`). Proyek lab ini dirancang agar dapat dijalankan dan diuji secara mandiri tanpa container Redis atau SQL Server: `HybridCache` berjalan dengan lapisan L1 in-memory, sementara `ErpCatalogCacheService` mensimulasikan tabel master dan stok dengan `ConcurrentDictionary`. Di bagian akhir modul dan di capstone `MiniErp`, Anda akan melihat bagaimana Redis (`AddStackExchangeRedisCache`) dan SQL Server menggantikan simulasi tersebut tanpa mengubah kontrak service.

### Langkah 1 · Struktur project dan dependency HybridCache

Buka file project `Belajar.CachingApi.csproj`. Paket resmi `Microsoft.Extensions.Caching.Hybrid` di-pin secara eksplisit pada versi `10.11.1` dengan target `.NET 10`, nullable reference types aktif, dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`.

```xml
// File: src/Belajar.CachingApi/Belajar.CachingApi.csproj
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.Extensions.Caching.Hybrid" Version="10.11.1" />
  </ItemGroup>
</Project>
```

Mengaktifkan `TreatWarningsAsErrors` memastikan peringatan terkait nullable atau API caching yang usang langsung tertangkap saat build.

### Langkah 2 · Membangun ErpCatalogCacheService dengan HybridCache dan TimeProvider

Di `ErpCatalogCacheService.cs`, kita mendefinisikan record `ItemCatalog` dan membungkusnya dengan `CachedItemEnvelope` yang menyimpan `ExpiresAtUtc`. Service ini juga mencatat tiga metrik sederhana (`_sourceReads`, `_hits`, `_misses`) menggunakan `Interlocked` dan `Volatile.Read` agar aman diakses dari banyak thread sekaligus saat pengujian konkurensi.

```csharp
// File: src/Belajar.CachingApi/ErpCatalogCacheService.cs
using System.Collections.Concurrent;
using Microsoft.Extensions.Caching.Hybrid;

namespace Belajar.CachingApi;

public sealed record ItemCatalog(string Code, string Name, decimal UnitPrice);

public sealed class ErpCatalogCacheService
{
    public sealed record CachedItemEnvelope(ItemCatalog Item, DateTimeOffset ExpiresAtUtc);

    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(5);

    private readonly HybridCache _hybridCache;
    private readonly TimeProvider _time;
    private readonly ConcurrentDictionary<string, ItemCatalog> _source = new();
    private readonly ConcurrentDictionary<string, decimal> _liveStock = new();
    private int _sourceReads;
    private int _hits;
    private int _misses;

    public ErpCatalogCacheService(HybridCache hybridCache, TimeProvider time)
    {
        _hybridCache = hybridCache;
        _time = time;
        _source["MM-160"] = new ItemCatalog("MM-160", "Meja Makan Jati 160", 1_500_000m);
        _liveStock["MM-160"] = 25m;
    }

    public int SourceReads => Volatile.Read(ref _sourceReads);
    public int Hits => Volatile.Read(ref _hits);
    public int Misses => Volatile.Read(ref _misses);
```

Perhatikan bagaimana `GetItemAsync` menandai apakah lambda factory benar-benar dieksekusi (`factoryRan = true`) atau tidak. Saat 8 thread memanggil `GetItemAsync("MM-160")` secara paralel, hanya 1 thread yang mengeksekusi `LoadFromSourceAsync` (memiliki jeda simulasi I/O 15 ms), sehingga `SourceReads` bernilai tepat `1`. Jika jam `TimeProvider` dimajukan melewati `ExpiresAtUtc`, pengecekan deterministik langsung memanggil `RemoveAsync` dan memuat ulang data baru.

```csharp
// File: src/Belajar.CachingApi/ErpCatalogCacheService.cs
    private async Task<CachedItemEnvelope> LoadFromSourceAsync(string code, CancellationToken ct)
    {
        await Task.Delay(15, ct);
        Interlocked.Increment(ref _sourceReads);
        ItemCatalog item = _source[code];
        return new CachedItemEnvelope(item, _time.GetUtcNow().Add(CacheTtl));
    }

    public decimal GetLiveStock(string code) => _liveStock[code];
    public void SetLiveStockForTest(string code, decimal qty) => _liveStock[code] = qty;
```

### Langkah 3 · Mengekspos endpoint ETag, invalidasi PUT, dan stok live no-store

Di `Program.cs`, kita mendaftarkan `TimeProvider.System`, `AddHybridCache(...)` dengan default TTL 5 menit, dan `ErpCatalogCacheService` sebagai singleton.

```csharp
// File: src/Belajar.CachingApi/Program.cs
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Belajar.CachingApi;
using Microsoft.Extensions.Caching.Hybrid;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHybridCache(options =>
{
    options.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromMinutes(5),
        LocalCacheExpiration = TimeSpan.FromMinutes(5),
    };
});
builder.Services.AddSingleton<ErpCatalogCacheService>();

var app = builder.Build();

app.MapGet("/api/v1/items/{code}", async (string code, HttpRequest req, HttpResponse res, ErpCatalogCacheService svc, CancellationToken ct) =>
{
    ItemCatalog item = await svc.GetItemAsync(code, ct);
    string json = JsonSerializer.Serialize(item);
    string hash = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(json)))[..16];
    string etag = $"\"{hash}\"";

    res.Headers.ETag = etag;
    if (req.Headers.IfNoneMatch.Any(v => string.Equals(v?.Trim(), etag, StringComparison.Ordinal)))
    {
        return Results.StatusCode(StatusCodes.Status304NotModified);
    }

    return Results.Ok(item);
});

app.MapPut("/api/v1/items/{code}", async (string code, UpdatePriceRequest req, ErpCatalogCacheService svc, CancellationToken ct) =>
    Results.Ok(await svc.UpdateItemPriceAsync(code, req.UnitPrice, ct)));

app.MapGet("/api/v1/stock/{code}/live", (string code, HttpResponse res, ErpCatalogCacheService svc) =>
{
    res.Headers.CacheControl = "no-store";
    return Results.Ok(new { code, onHandQty = svc.GetLiveStock(code) });
});

app.Run();

public sealed record UpdatePriceRequest(decimal UnitPrice);
public partial class Program;
```

Deklarasi `public partial class Program;` di baris terakhir wajib ada agar `WebApplicationFactory<Program>` pada proyek test dapat melakukan bootstrapping aplikasi secara in-memory.

### Langkah 4 · Menulis integration test untuk hit/miss, stampede, tag evict, TTL, dan no-store

Di `CachingIntegrationTests.cs`, kita mengganti `TimeProvider` bawaan dengan `MutableTime` agar bisa menguji kedaluwarsa TTL 5 menit secara instan. Satu skenario integration test menyeluruh memverifikasi lima perilaku krusial secara berurutan:

1. **Stampede protection:** 8 panggilan paralel `GetItemAsync("MM-160")` hanya menghasilkan `1` kali `SourceReads`.
2. **Cache hit dan ETag:** Permintaan HTTP `GET /api/v1/items/MM-160` berikutnya menghasilkan `ETag` valid dan menaikkan metrik `Hits`, lalu request kedua dengan `If-None-Match` mendapat `304 Not Modified`.
3. **Tag invalidation:** `PUT /api/v1/items/MM-160` mengubah harga menjadi `1_650_000m` dan memanggil `RemoveByTagAsync("item:MM-160")`. `GET` berikutnya mengembalikan harga baru dan `ETag` yang berbeda.
4. **TTL expiration:** Memajukan `clock.Now` sebesar 6 menit memaksa pembacaan ulang ke storage sehingga `SourceReads` naik menjadi `3`.
5. **Kebijakan stok live (`no-store`):** `GET /api/v1/stock/MM-160/live` selalu mengembalikan header `Cache-Control` berisi `no-store`.

```csharp
// File: tests/Belajar.CachingApi.Tests/CachingIntegrationTests.cs
        var parallel = Enumerable.Range(0, 8).Select(_ => svc.GetItemAsync("MM-160"));
        await Task.WhenAll(parallel);
        Assert.Equal(1, svc.SourceReads);

        HttpResponseMessage firstHttp = await client.GetAsync("/api/v1/items/MM-160");
        firstHttp.EnsureSuccessStatusCode();
        string? etag = firstHttp.Headers.ETag?.Tag;
        Assert.False(string.IsNullOrWhiteSpace(etag));
        ItemCatalog? hit = await firstHttp.Content.ReadFromJsonAsync<ItemCatalog>();
        Assert.Equal(1_500_000m, hit!.UnitPrice);
        Assert.True(svc.Hits >= 1);

        using var conditionalReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/items/MM-160");
        conditionalReq.Headers.TryAddWithoutValidation("If-None-Match", etag);
        HttpResponseMessage notModified = await client.SendAsync(conditionalReq);
        Assert.Equal(HttpStatusCode.NotModified, notModified.StatusCode);

        await client.PutAsJsonAsync("/api/v1/items/MM-160", new { unitPrice = 1_650_000m });
        HttpResponseMessage afterEvictRes = await client.GetAsync("/api/v1/items/MM-160");
        afterEvictRes.EnsureSuccessStatusCode();
        Assert.NotEqual(etag, afterEvictRes.Headers.ETag?.Tag);
        ItemCatalog? afterEvict = await afterEvictRes.Content.ReadFromJsonAsync<ItemCatalog>();
        Assert.Equal(1_650_000m, afterEvict!.UnitPrice);

        clock.Now = clock.Now.AddMinutes(6);
        await client.GetFromJsonAsync<ItemCatalog>("/api/v1/items/MM-160");
        Assert.Equal(3, svc.SourceReads);

        HttpResponseMessage stockRes = await client.GetAsync("/api/v1/stock/MM-160/live");
        stockRes.EnsureSuccessStatusCode();
        Assert.Contains("no-store", stockRes.Headers.CacheControl!.ToString());
```

### Menjalankan dan menguji

Jalankan seluruh build dan integration test dari root modul `30-caching` menggunakan PowerShell:

```powershell
dotnet test kode\ErpCaching.slnx
```

Atau jalankan script verifikasi konfigurasi `Release` yang sudah tersedia di folder `kode/`:

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.CachingApi -> ...\Belajar.CachingApi.dll
  Belajar.CachingApi.Tests -> ...\Belajar.CachingApi.Tests.dll
Test run for ...\Belajar.CachingApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 748 ms - Belajar.CachingApi.Tests.dll (net10.0)
```

## Konvensi & best practice production

1. **Konvensi penamaan key dan tag yang konsisten:** Gunakan pola hirarkis `{aplikasi}:{modul}:{entitas}:{id}`, misalnya `erp:catalog:item:MM-160` dan tag `item:MM-160`. Hindari key generik seperti `"MM-160"` atau `"items"` yang mudah bertabrakan saat Redis dipakai bersama antar-layanan.
2. **Pisahkan `Expiration` (L2) dan `LocalCacheExpiration` (L1):** Pada deployment multi-instance dengan Redis, atur `LocalCacheExpiration` lebih pendek daripada `Expiration` (contoh: 30 detik di L1 dan 5 menit di L2) untuk mempersempit jendela data usang pada instance lain yang tidak menerima event invalidasi.
3. **Selalu evict setelah transaksi database commit:** Panggil `RemoveByTagAsync` tepat setelah `await db.SaveChangesAsync(ct)` berhasil. Jika Anda meng-evict sebelum commit dan request lain membaca di jeda waktu itu, cache akan terisi ulang oleh data lama sebelum commit selesai.
4. **Batasi ukuran payload dan panjang key di `HybridCacheOptions`:** Secara default `HybridCache` membatasi `MaximumPayloadBytes` (1 MB) dan `MaximumKeyLength` (1024 karakter). Jangan menaikkan batas ini untuk menyimpan daftar ribuan baris mentah di cache; simpan proyeksi DTO yang ringkas atau paginasi per halaman.
5. **Instrumentasikan hit ratio sejak hari pertama:** Catat metrik hit, miss, dan durasi pengisian cache ke OpenTelemetry (`Meter` / `Counter<long>`). Cache dengan hit ratio di bawah 50% sering kali menandakan TTL terlalu singkat, key terlalu spesifik (misalnya mengandung timestamp atau user ID yang tidak perlu), atau pola akses yang sebenarnya tidak cocok di-cache.
6. **Cegah kedaluwarsa serentak (*synchronized expiration*):** Jika ratusan master item dimuat ke cache pada waktu yang sama (misalnya lewat skrip *cache warming* setelah deployment), TTL yang persis sama membuat semuanya kedaluwarsa pada detik yang sama 5 menit kemudian. Mengisi cache secara *lazy* sesuai permintaan nyata atau menambahkan variasi jitter kecil pada TTL membantu meratakan beban pembacaan database.

> [!IMPORTANT]
> **Di production:** Daftarkan `builder.Services.AddStackExchangeRedisCache(...)` bersama `builder.Services.AddHybridCache()` agar L2 Redis aktif otomatis di semua instance aplikasi, tetapkan `Expiration` dan `LocalCacheExpiration` secara eksplisit, dan panggil `RemoveByTagAsync` tepat setelah `SaveChangesAsync()` selesai di-commit.

## Kesalahan umum (anti-pattern)

### 1. Meng-cache validasi saldo stok untuk transaksi keluar (`BR-11`)

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
var stock = await hybridCache.GetOrCreateAsync(
    $"erp:stock:{itemCode}",
    async ct => await db.StockBalances.Where(s => s.ItemCode == itemCode).Select(s => s.OnHandQty).SingleAsync(ct));

if (stock < requestedQty) return Results.Conflict("Stok tidak cukup");
```

Akibatnya: Saat dua permintaan Delivery Order datang berdekatan sebelum TTL habis atau sebelum invalidasi selesai, keduanya membaca saldo lama dari cache dan sama-sama meloloskan pemotongan stok hingga saldo fisik di gudang menjadi minus.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
// Gunakan transaksi database dengan lock baris / RowVersion untuk validasi stok (BR-11)
var balance = await db.StockBalances
    .FromSqlInterpolated($"SELECT * FROM StockBalances WITH (UPDLOCK, ROWLOCK) WHERE ItemCode = {itemCode}")
    .SingleAsync(ct);

if (balance.OnHandQty < requestedQty) return Results.Conflict("Stok tidak cukup");
```

### 2. Meng-invalidasi cache sebelum `SaveChangesAsync()` berhasil commit

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
item.UnitPrice = req.UnitPrice;
await hybridCache.RemoveByTagAsync($"item:{item.Code}", ct);
await db.SaveChangesAsync(ct);
```

Akibatnya: Jika `SaveChangesAsync()` memakan waktu atau gagal karena constraint error, request `GET` lain yang masuk di antara `RemoveByTagAsync` dan selesainya commit akan mengalami cache miss, membaca **harga lama** dari database, lalu menanamkannya kembali ke cache selama satu periode TTL penuh.

```csharp
// File: src/Belajar.CachingApi/ErpCatalogCacheService.cs (pola benar: tulis sumber dulu, baru evict)
        ItemCatalog current = _source[code];
        ItemCatalog updated = current with { UnitPrice = newPrice };
        _source[code] = updated;
        await _hybridCache.RemoveByTagAsync($"item:{code}", ct);
        return updated;
```

### 3. Mengabaikan proteksi stampede saat memakai `IMemoryCache` atau `IDistributedCache` manual

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
if (!memoryCache.TryGetValue(key, out ItemCatalog? item))
{
    item = await LoadFromDatabaseAsync(code, ct);
    memoryCache.Set(key, item, TimeSpan.FromMinutes(5));
}
```

Akibatnya: Ketika cache baru dimulai (*cold start*) atau TTL baru kedaluwarsa di jam sibuk, semua request konkuren masuk ke blok `if` secara serentak dan membanjiri SQL Server dengan query identik.

```csharp
// File: src/Belajar.CachingApi/ErpCatalogCacheService.cs (benar: single-flight lewat HybridCache)
        CachedItemEnvelope envelope = await _hybridCache.GetOrCreateAsync(
            cacheKey,
            async token =>
            {
                factoryRan = true;
                return await LoadFromSourceAsync(code, token);
            },
            options: entryOptions,
            tags: tags,
            cancellationToken: ct);
```

### 4. Meng-cache endpoint yang mengembalikan data sensitif dengan `OutputCache` tanpa `VaryBy`

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapGet("/api/v1/my-orders", (ClaimsPrincipal user, ErpDbContext db) => ...)
   .CacheOutput(p => p.Expire(TimeSpan.FromMinutes(5)));
```

Akibatnya: Karena key default `OutputCache` hanya memakai path dan query string tanpa header `Authorization` atau ID pengguna, respons milik Manajer Gudang A dapat tersaji ke Staf Gudang B (*cross-user data leak*). Selalu pisahkan endpoint privat dari `OutputCache` atau gunakan `HybridCache` di service layer dengan key yang menyertakan `companyId`/`userId` yang sah.

> [!WARNING]
> **Jebakan:** Memvalidasi ketersediaan stok untuk pengeluaran barang (`BR-11`) menggunakan nilai yang ter-cache—baik di `HybridCache` maupun di proxy HTTP karena lupa `Cache-Control: no-store`—dapat menyebabkan stok minus saat dua permintaan keluar datang berdekatan sebelum invalidasi selesai.

## Di dunia nyata

Pada sistem ERP **PT Jati Rekaan Furnitama**, profil lalu lintas antara katalog dan transaksi sangat timpang. Katalog item seperti meja makan jati `MM-160` dibaca ribuan kali per hari oleh modul Sales Order, layar penawaran harga, dan formulir Purchase Order, sementara perubahan harga atau spesifikasi hanya dilakukan sesekali oleh Master Data Admin. Di lingkungan production, `HybridCache` dipasangkan dengan Redis (`AddStackExchangeRedisCache`) sebagai L2 agar seluruh replica API berbagi cache terpusat dengan TTL 5 menit (`LocalCacheExpiration` 30 detik) dan tag `item:MM-160`. Begitu Admin menyimpan perubahan harga lewat `PUT /api/v1/items/MM-160`, `RemoveByTagAsync` menghapus seluruh proyeksi terkait di L2 seketika.

Sebaliknya, saat petugas gudang Jepara memproses Delivery Order atau pemakaian bahan baku produksi, modul Inventory wajib melewati cache sepenuhnya. Jalur validasi stok membaca saldo langsung dari SQL Server di dalam transaksi menggunakan `UPDLOCK`/`RowVersion`, dan endpoint cek saldo live selalu mengembalikan `Cache-Control: no-store`. Dalam modul belajar `kode/` (`ErpCaching.slnx`), penyimpanan SQL Server dan Redis disimulasikan secara offline dengan `ConcurrentDictionary` dan L1 `HybridCache` agar Anda dapat memverifikasi perilaku TTL, stampede coalescing, tag eviction, dan header HTTP dalam hitungan milidetik tanpa dependensi eksternal.

## Latihan

Seluruh latihan di bawah ini menggunakan single-file C# runner (`dotnet run`) pada .NET 10 dan solusinya tersedia di folder [`solusi/`](solusi/).

1. **[Dasar]** Implementasikan `MasterItemTtlCache` ([`solusi/latihan-1/`](solusi/latihan-1/README.md)) yang menyimpan harga item `MM-160` dengan masa berlaku tepat 5 menit berbasis waktu UTC, lalu memverifikasi bahwa pembacaan pada `t0` menghasilkan hit sedangkan pembacaan pada `t0 + 6 menit` dianggap kedaluwarsa.
   - *Kriteria selesai:* `dotnet run .\MasterItemTtlCache.cs` di folder `solusi/latihan-1` keluar dengan kode 0 dan mencetak `LULUS MasterItemTtlCache`.
2. **[Dasar]** Bangun `TagCacheInvalidator` ([`solusi/latihan-2/`](solusi/latihan-2/README.md)) yang menyimpan beberapa entri berbeda (`item:MM-160:detail`, `item:MM-160:price`, `item:KM-01:detail`) beserta tag-nya, lalu menghapus seluruh entri bertag `item:MM-160` secara serentak tanpa menyentuh `item:KM-01:detail`.
   - *Kriteria selesai:* `dotnet run .\TagCacheInvalidator.cs` di folder `solusi/latihan-2` keluar dengan kode 0 dan mencetak `LULUS TagCacheInvalidator`.
3. **[Menengah]** Buat `StampedeCoalescer` ([`solusi/latihan-3/`](solusi/latihan-3/README.md)) menggunakan `ConcurrentDictionary<string, Task<string>>` dan `Interlocked.Increment` untuk memastikan 10 panggilan konkuren ke key `MM-160` hanya mengeksekusi loader asinkron sebanyak 1 kali.
   - *Kriteria selesai:* `dotnet run .\StampedeCoalescer.cs` di folder `solusi/latihan-3` keluar dengan kode 0 dan mencetak `LULUS StampedeCoalescer`.
4. **[Tantangan]** Implementasikan `StockCachePolicyGuard` ([`solusi/latihan-4/`](solusi/latihan-4/README.md)) yang menegakkan kebijakan `M2-F11`: mengizinkan caching untuk `MASTER_ITEM` dan `AVAILABLE_SUMMARY`, namun menolak keras `TRANSACTIONAL_STOCK_CHECK`.
   - *Kriteria selesai:* `dotnet run .\StockCachePolicyGuard.cs` di folder `solusi/latihan-4` keluar dengan kode 0 dan mencetak `LULUS StockCachePolicyGuard`.

## Ringkasan

- **`HybridCache`** (.NET 9/10) menyatukan L1 in-memory dan L2 terdistribusi (Redis), proteksi stampede single-flight per key, serta invalidasi berbasis tag dalam satu API `GetOrCreateAsync` dan `RemoveByTagAsync`.
- **Single-flight coalescing** mencegah lonjakan query ke database (*cache stampede*) ketika entri cache populer mengalami miss di bawah beban konkuren.
- **Invalidasi berbasis tag** menghapus seluruh proyeksi cache terkait satu item secara serentak, dan wajib dipanggil **setelah** transaksi database berhasil commit.
- **Penyetelan L1 dan L2** pada arsitektur multi-instance membutuhkan `LocalCacheExpiration` yang lebih singkat daripada `Expiration` agar L1 di instance lain tidak menyimpan data usang terlalu lama.
- **HTTP `ETag` + `304 Not Modified`** menghemat bandwidth katalog tanpa mengorbankan validasi server, sementara **`Cache-Control: no-store`** wajib dipasang pada endpoint validasi stok transaksional (`BR-11`) yang dilarang memakai cache.

## Referensi resmi

- [HybridCache library in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid)
- [Caching overview in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/overview)
- [Distributed caching in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/distributed)
- [Output caching middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/output)
- [RFC 9110: HTTP Semantics — Caching, ETag, and If-None-Match](https://www.rfc-editor.org/rfc/rfc9110.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur · Milestone M2 (`M2-F11`)](../../capstone-erp-manufaktur/README.md):

- [ ] Master item dan ringkasan stok tersedia ter-cache dengan `HybridCache` (TTL 5 menit, key terstruktur, dan proteksi stampede).
- [ ] Perubahan harga/spesifikasi master item dan mutasi stok memanggil `RemoveByTagAsync` tepat setelah `SaveChangesAsync()` commit.
- [ ] Endpoint validasi saldo stok transaksional (`BR-11`) membaca langsung dari database dengan concurrency control (`RowVersion` / `UPDLOCK`) dan mengirim header `Cache-Control: no-store`.
- [ ] Integration test dengan `WebApplicationFactory` + `TimeProvider` memverifikasi cache hit/miss, single-flight coalescing, tag eviction, TTL expiry, dan `no-store`.

---

← [29 · Testing lanjutan](../29-testing-lanjutan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) →
