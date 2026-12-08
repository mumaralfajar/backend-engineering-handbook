<!-- status:draft -->

# Modul 11 · Functional programming & immutability

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memodelkan perilaku fungsi sebagai nilai memakai custom [delegate](../../../05-lampiran/glosarium.md#delegate), `Func<...>`, `Action<...>`, serta ekspresi [lambda](../../../05-lampiran/glosarium.md#lambda) untuk memisahkan aturan bisnis dari mekanisme loop yang berulang.
2. Menyusun query deklaratif atas koleksi memori maupun sumber data memakai [LINQ](../../../05-lampiran/glosarium.md#linq) dalam gaya method syntax (`Where`, `Select`, `OrderByDescending`) maupun query syntax (`from ... where ... group ... select`).
3. Menjelaskan dan membuktikan mekanisme [deferred execution](../../../05-lampiran/glosarium.md#deferred-execution) di LINQ: membedakan kapan ekspresi baru disusun dibanding saat benar-benar dievaluasi, serta mencegah jebakan multiple enumeration dengan materialisasi `.ToList()` atau `.ToArray()`.
4. Menulis [extension method](../../../05-lampiran/glosarium.md#extension-method) pada class statis yang aman sehingga pipeline transformasi data **PT Jati Rekaan Furnitama** terbaca seperti bahasa domain yang ekspresif.
5. Merancang tipe data bersifat [immutability](../../../05-lampiran/glosarium.md#immutability) menggunakan `record`, ekspresi non-destruktif `with`, dan `ImmutableList<T>` agar state antar-layanan maupun antar-thread tetap konsisten bebas efek samping tak terduga.
6. Menerapkan prinsip [pure function](../../../05-lampiran/glosarium.md#pure-function) pada kalkulator harga dan diskon gudang sehingga logika domain mudah diuji secara terisolasi tanpa mock jaringan atau database.

---

## Konsep

Dalam pengembangan backend modern, logika inti perusahaan jarang hanya berkutat pada perintah `for` yang mengubah satu variabel array di tempat. Di gudang **PT Jati Rekaan Furnitama**, alur seperti menghitung diskon grosir bertingkat, menyaring katalog kursi yang masih punya stok, mengelompokkan valuasi aset per kategori ke laporan manajemen, hingga merevisi daftar tag promo suatu SKU menuntut dua fondasi pemikiran: memperlakukan **perilaku bisnis sebagai data fungsi yang bisa dikomposisikan**, dan memperlakukan **data domain sebagai nilai immutable yang tidak dimutasi secara diam-diam**.

Mengapa mutasi state di tempat (`list[i].Harga -= diskon`) berbahaya di aplikasi web ASP.NET Core? Ketika dua thread request paralel kebetulan membaca objek katalog dari cache memori yang sama, mutasi satu field harga dapat mencemari respons pengguna lain, menciptakan bug non-deterministik yang hanya muncul di bawah beban puncak. Sebaliknya, memadukan `record` immutable, `ImmutableList<T>`, fungsi murni (pure function), dan pipeline LINQ menjadikan kode Anda lebih ringkas sekaligus jauh lebih aman.

```
Alur transformasi fungsional & immutable di PT Jati Rekaan Furnitama
   │
   ├──► Data asli immutable (record + ImmutableList<T>)
   │       └─► Revisi non-destruktif via 'item with { HargaSatuan = ..., Tag = item.Tag.Add("Promo") }'
   │
   ├──► Perilaku fleksibel (Delegate / Func<T, R> / Action<T> / Lambda)
   │       └─► Higher-order function & Pure calculation bebas efek samping
   │
   └──► Pipeline query deklaratif (Extension Method + LINQ)
           ├─► Query disusun (Deferred Execution: 0 iterasi saat definisi)
           └─► Materialisasi terkontrol (.ToList() / .Count() / foreach -> dieksekusi nyata)
```

### 1. Delegate, `Func`, `Action`, dan Ekspresi Lambda

Di C#, sebuah fungsi dapat disimpan di variabel, dikirim sebagai parameter ke method lain, atau dikembalikan dari sebuah factory method. Fondasi mekanisme ini adalah **[delegate](../../../05-lampiran/glosarium.md#delegate)**: tipe kelas referensi yang mendefinisikan tanda tangan parameter dan tipe kembalian secara type-safe.

- **Custom `delegate` bernama (`public delegate decimal AturanDiskonGudang(ItemKatalog item, int jumlahOrder);`)**: Sangat berguna di batas domain ketika nama kontrak bisnis itu sendiri membawa makna jelas di dokumentasi dan IntelliSense (misalnya membedakan `AturanDiskonGudang` vs `AturanPajak`, meskipun sama-sama bertipe `(ItemKatalog, int) -> decimal`).
- **Delegate generik bawaan .NET (`Func` dan `Action`)**: Untuk sebagian besar helper internal, Anda tidak perlu mendeklarasikan delegate baru tiap waktu:
  - `Func<T1, ..., TResult>`: mewakili fungsi yang **mengembalikan nilai** (parameter tipe terakhir selalu merupakan return type, mis. `Func<ItemKatalog, bool>` menerima `ItemKatalog` dan mengembalikan `bool`).
  - `Action<T1, ...>`: mewakili prosedur dengan kembalian `void` (tidak mengembalikan nilai), lazim dipakai untuk callback pencatatan log atau event handler (`Action<string>`).
  - `Predicate<T>`: varian lama yang setara dengan `Func<T, bool>`; untuk kode modern dan integrasi LINQ, konsistenlah memakai `Func<T, bool>`.
- **Ekspresi [lambda](../../../05-lampiran/glosarium.md#lambda) dan closure**: Sintaks ringkas `(item, qty) => qty >= 10 ? ... : 0m` menciptakan instance delegate langsung di tempat. Hati-hati saat lambda menangkap variabel lokal dari scope luar (**[closure](../../../05-lampiran/glosarium.md#closure)**): compiler C# membungkus variabel yang tertangkap ke objek kelas tersembunyi (display class) di heap. Jika variabel loop yang salah atau objek berat tertangkap oleh lambda yang hidup lama (misalnya disimpan di singleton cache), ia berpotensi memicu alokasi ekstra maupun kebocoran memori.

### 2. LINQ: Method Syntax vs Query Syntax

**[LINQ](../../../05-lampiran/glosarium.md#linq)** (Language-Integrated Query) menyatukan cara menyaring, memetakan, mengurutkan, dan mengelompokkan data lintas sumber—baik koleksi memori (`IEnumerable<T>`), maupun ekspresi query SQL Entity Framework Core (`IQueryable<T>`). Anda bisa menulisnya dalam dua gaya sintaks yang menghasilkan bytecode IL identik:

| Aspek | Method Syntax (Fluent) | Query Syntax (Deklaratif SQL-like) |
| :--- | :--- | :--- |
| **Bentuk penulisan** | `daftar.Where(x => x.Stok > 0).OrderByDescending(x => x.Harga).Select(x => x.Sku)` | `from x in daftar where x.Stok > 0 orderby x.Harga descending select x.Sku` |
| **Cakupan operator** | Mendukung **100%** operator LINQ termasuk `.Take()`, `.DistinctBy()`, `.Chunk()`, `.Count()`, `.Aggregate()` | Hanya mencakup subset klausa inti (`where`, `orderby`, `group ... by`, `join`, `select`, `let`) |
| **Pilihan terbaik** | Standar mayoritas codebase C# modern untuk transformasi 1–4 langkah maupun agregasi | Sangat terbaca untuk query berganda `join`, `let`, atau multi-level `group ... by ... into` |

### 3. Deferred Execution dan Bahaya Multiple Enumeration

Inilah konsep paling menentukan antara pengguna LINQ pemula dan engineer ASP.NET Core berpengalaman: memanggil `.Where(...)` dan `.Select(...)` **tidak langsung menjalankan loop penyaringan saat baris kode itu tereksekusi!**

Query `IEnumerable<T>` bekerja dengan prinsip **[deferred execution](../../../05-lampiran/glosarium.md#deferred-execution)** menggunakan state machine iterator (`yield return` di balik layar). Variabel `queryMethod` hanya menyimpan resep langkah-langkah transformasi. Eksekusi sebenarnya baru berlangsung ketika Anda mengonsumsi hasilnya melalui operator **materialisasi** seperti `foreach`, `.ToList()`, `.ToArray()`, `.Count()`, `.FirstOrDefault()`, atau `.Sum()`.

Konsekuensi nyatanya ada dua hal krusial di backend:

1. **Data sumber yang berubah ikut terbaca saat eksekusi tertunda**: jika Anda mendefinisikan `queryMethod` atas `List<ItemKatalog>`, lalu baris berikutnya menambahkan item baru `KRS-BAR` sebelum memanggil `queryMethod.ToList()`, maka `KRS-BAR` akan **ikut tersaring dan masuk ke hasil**.
2. **Multiple enumeration (eksekusi ganda berulang)**: apabila Anda membiarkan parameter atau nilai balik tetap bertipe `IEnumerable<T>` lalu di caller memanggil `if (items.Any())` diikuti `var total = items.Sum(...)` dan `foreach (var x in items)`, maka seluruh rantai `.Where().Select()` (atau bahkan panggilan database jika implementasinya malas) dijalankan **tiga kali berturut-turut**! Solusi di titik batas boundary selalu satu: materialisasikan dengan `.ToList()` atau `.ToArray()` tepat sekali pada saat hasil dibutuhkan berulang.

Untuk kebutuhan penyaringan maupun pengambilan satu elemen di endpoint API, pastikan tim memilih operator LINQ yang paling presisi sesuai kontrak kesalahan yang diinginkan:

| Operator LINQ | Perilaku bila 0 hasil | Perilaku bila > 1 hasil | Cocok dipakai untuk |
| :--- | :--- | :--- | :--- |
| **`FirstOrDefault()`** | Mengembalikan `null` / `default` | Mengambil elemen pertama, sisa dilewati | Mengambil baris terbaru sesudah `OrderByDescending` |
| **`SingleOrDefault()`** | Mengembalikan `null` / `default` | **Melempar `InvalidOperationException`** | Lookup berdasar primary key atau kode unik (`Sku`) |
| **`Any(predikat)`** | Mengembalikan `false` | Berhenti di kecocokan pertama (`true`) | Mengecek keberadaan data jauh lebih cepat daripada `.Count() > 0` |
| **`SelectMany()`** | Mengembalikan koleksi kosong | Meratakan koleksi bersarang jadi satu deret | Menggabungkan seluruh baris item dari daftar order bertingkat |

Selain keempat operator di atas, operator `.DistinctBy(x => x.Kategori)` dan `.Chunk(100)` (tersedia sejak .NET 6 hingga .NET 10) juga bekerja secara deferred streaming: Anda dapat memotong ribuan item persediaan menjadi potongan batch berukuran 100 sebelum dikirim ke worker HTTP tanpa alokasi array berlebih.

### 4. Extension Methods yang Bersih dan Terukur

Bagaimana `.HanyaTersedia()` dan `1_200_000m.FormatRupiah()` bisa dipanggil dengan sintaks titik tepat di belakang variabel koleksi maupun tipe `decimal`, padahal kita tidak memiliki source code `System.Decimal` atau `IEnumerable<T>`?

Jawabannya adalah **[extension method](../../../05-lampiran/glosarium.md#extension-method)**: method `public static` di dalam `public static class` yang parameter pertamanya diberi modifier **`this`** (misalnya `public static IEnumerable<ItemKatalog> HanyaTersedia(this IEnumerable<ItemKatalog> sumber)`). Saat kompilasi, compiler C# menerjemahkan `daftar.HanyaTersedia()` menjadi panggilan statis biasa `EkstensiKatalogGudang.HanyaTersedia(daftar)` tanpa overhead runtime tambahan. Extension method hanya sah mengakses anggota `public` dari tipe target sehingga enkapsulasi tipe asal tetap terjaga sempurna. (Di modul berikutnya kita juga akan mengenal sintaks terbaru `extension` blocks di C# 14).

### 5. Immutability: `record`, `with` Expression, dan `ImmutableList<T>`

Memahami **[immutability](../../../05-lampiran/glosarium.md#immutability)** memaksa kita waspada pada perbedaan antara **properti baca-saja dangkal** dengan **struktur data immutable sejati**:

- **`record` dengan positional parameter (`public sealed record ItemKatalog(string Sku, ..., ImmutableList<string> Tag)`)**: Secara otomatis compiler menghasilkan properti `{ get; init; }` yang nilainya tidak bisa diubah sesudah konstruktor selesai.
- **Ekspresi non-destruktif `with` (`itemAwal with { HargaSatuan = 1_050_000m }`)**: Alih-alih mengubah objek `itemAwal` yang sudah dipakai bagian laporan lain, `with` membuat **salinan baru yang terpisah** di memori dengan hanya mengganti field yang disebut, sambil membiarkan `itemAwal` 100% utuh!
- **Mengapa `ImmutableList<string>` dan bukan sekadar `IReadOnlyList<string>`?** Jika sebuah record menyimpan `List<string>` atau membungkus `List<string>` di tipe properti `IReadOnlyList<string>`, pemanggil luar yang masih memegang referensi `List<string>` asal tetap bisa melakukan `.Add("Rusak")` dan merusak isi record tersebut tanpa ketahuan! Sebaliknya, koleksi di namespace **`System.Collections.Immutable`** (`ImmutableList<T>`, `ImmutableDictionary<K, V>`) menggunakan struktur tree ber-sharing memori (structural sharing): memanggil `itemAwal.Tag.Add("Promo")` tidak memodifikasi `itemAwal.Tag`, melainkan mengembalikan instance `ImmutableList<string>` baru secara efisien tanpa menyalin seluruh elemen array dari awal tiap kali ditambah!

### 6. Pure Functions vs Efek Samping (Side Effects)

Suatu **[pure function](../../../05-lampiran/glosarium.md#pure-function)** mematuhi dua syarat mutlak:
1. Untuk input argumen yang sama persis, ia **selalu** menghasilkan nilai balik yang sama persis (deterministik—tidak bergantung pada `DateTime.UtcNow`, angka acak, atau field global yang berubah-ubah).
2. Ia tidak mengubah keadaan dunia di luar fungsinya (tidak menulis ke database, tidak mengubah field statis, tidak memutasi properti objek argumen yang dikirim masuk).

Mengisolasi kalkulasi harga, pajak, dan validasi kelayakan promo gudang sebagai pure function membuat unit testing berjalan dalam hitungan sub-milidetik tanpa database container maupun framework mock, dan mengizinkan pipeline paralel seperti PLINQ atau `Parallel.ForEachAsync` berjalan aman bebas race condition.

> [!IMPORTANT]
> **Di production:** Jangan pernah menganggap `IEnumerable<T>` sudah selesai dievaluasi ketika dikembalikan dari sebuah method helper atau query EF Core! Selalu panggil `.ToListAsync()` / `.ToList()` di boundary repository atau service **sebelum** mengembalikannya ke controller atau melakukan multi-step pengecekan `Any()` + `Count()` + iterasi agar Anda terhindar dari eksekusi query ganda maupun error `ObjectDisposedException` akibat `DbContext` sudah ditutup lebih dulu.

> [!WARNING]
> **Jebakan:** Menggunakan `record` dengan field bertipe `List<T>` atau array biasa (`string[]`) hanya memberikan immutability dangkal! Saat Anda melakukan `var salinan = awal with { HargaSatuan = 999m };`, ekspresi `with` hanya menyalin **referensi** koleksi asal tersebut (shallow copy) sehingga memutasi `salinan.Tag[0]` secara tidak langsung juga mengubah `awal.Tag[0]`. Pakai koleksi dari `System.Collections.Immutable` (`ImmutableList<T>`, `ImmutableArray<T>`) bila nested collection ikut disimpan di dalam `record`.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada .NET 9–10, LINQ memperoleh method agregasi bawaan yang dulu membutuhkan loop atau `GroupBy` manual seperti **`CountBy`**, **`AggregateBy`**, dan **`Index()`** sehingga ringkasan per kategori SKU atau iterasi berindeks dapat ditulis jauh lebih ringkas dan hemat alokasi memori. Bersamaan dengan `FrozenDictionary` serta `CollectionExtensions` (.NET 8–10), ekosistem .NET 10 makin mendorong gaya deklaratif yang rendah alokasi sampah garbage collector.

---

## Praktik

Pada latihan utama ini kita merancang pemrosesan katalog **PT Jati Rekaan Furnitama** di folder `01-aspnet-core/bagian-1-bahasa-csharp/11-functional-programming-dan-immutability/kode/fungsional-linq/`. Program utama menguji non-destructive `with` + `ImmutableList<T>`, custom delegate + `Func` + `Action`, extension methods, serta pembuktian langsung deferred execution saat daftar sumber diperbarui.

Konfigurasi proyek `kode/fungsional-linq/FungsionalLinq.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.Fungsional.FungsionalLinq</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

### Model domain immutable, delegate, dan extension methods: `fungsional-linq/ModelFungsional.cs`

```csharp
// File: fungsional-linq/ModelFungsional.cs
using System.Collections.Immutable;
using System.Globalization;

namespace Belajar.Fungsional.FungsionalLinq;

// 1. Custom delegate sebagai tipe kontrak fungsi bernama
public delegate decimal AturanDiskonGudang(ItemKatalog item, int jumlahOrder);

// 2. Record immutable dengan koleksi ImmutableList & with expression non-destruktif
public sealed record ItemKatalog(
    string Sku,
    string Kategori,
    decimal HargaSatuan,
    int StokTersedia,
    ImmutableList<string> Tag);

public sealed record RingkasanKategori(string Kategori, int JumlahSku, decimal NilaiPersediaan);

// 3. Extension methods statis untuk merangkai pipeline fungsional yang bersih dibaca
public static class EkstensiKatalogGudang
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static IEnumerable<ItemKatalog> HanyaTersedia(this IEnumerable<ItemKatalog> sumber) =>
        sumber.Where(item => item.StokTersedia > 0);

    public static string FormatRupiah(this decimal nominal) =>
        string.Format(BudayaId, "Rp {0:N0}", nominal);

    public static ImmutableList<ItemKatalog> NaikkanStokNonDestruktif(
        this ImmutableList<ItemKatalog> sumber,
        string sku,
        int tambahan) =>
        sumber.Select(item =>
            string.Equals(item.Sku, sku, StringComparison.OrdinalIgnoreCase)
                ? item with { StokTersedia = item.StokTersedia + tambahan }
                : item).ToImmutableList();
}

public static class KalkulatorFungsionalGudang
{
    // Pure function: keluaran hanya bergantung pada argumen tanpa mutasi state luar
    public static decimal HitungSubtotalSetelahDiskon(
        ItemKatalog item,
        int jumlahOrder,
        AturanDiskonGudang aturan)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(jumlahOrder);
        decimal kotor = item.HargaSatuan * jumlahOrder;
        decimal potongan = aturan(item, jumlahOrder);
        return Math.Max(0m, kotor - potongan);
    }

    // Higher-order function mengembalikan lambda Func<decimal, decimal>
    public static Func<ItemKatalog, bool> BuatFilterKategoriDanHargaMinimal(
        string kategori,
        decimal hargaMinimal) =>
        item => string.Equals(item.Kategori, kategori, StringComparison.OrdinalIgnoreCase)
                && item.HargaSatuan >= hargaMinimal;
}
```

### Program utama dan bukti deferred execution: `fungsional-linq/Program.cs`

```csharp
// File: fungsional-linq/Program.cs
using System.Collections.Immutable;
using Belajar.Fungsional.FungsionalLinq;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Functional & Immutability C# ===");

// 1. Immutable record, ImmutableList, dan 'with' expression
var itemAwal = new ItemKatalog(
    "KRS-JTI",
    "Kursi",
    1_200_000m,
    5,
    ["Jati", "Indoor"]);

var itemPromo = itemAwal with
{
    HargaSatuan = 1_050_000m,
    Tag = itemAwal.Tag.Add("Promo")
};
Console.WriteLine(
    $"ImmutableWith: awal={itemAwal.HargaSatuan.FormatRupiah()} tag={itemAwal.Tag.Count} | " +
    $"baru={itemPromo.HargaSatuan.FormatRupiah()} tag={itemPromo.Tag.Count}");

// 2. Delegate, Func, Action, dan Lambda (pure calculation)
AturanDiskonGudang diskonGrosir = (item, qty) => qty >= 10 ? item.HargaSatuan * qty * 0.1m : 0m;
Func<ItemKatalog, bool> filterKursiMahal = KalkulatorFungsionalGudang.BuatFilterKategoriDanHargaMinimal("Kursi", 1_000_000m);
var catatanLog = new List<string>();
Action<string> catatAudit = pesan => catatanLog.Add(pesan);

decimal bersih = KalkulatorFungsionalGudang.HitungSubtotalSetelahDiskon(itemAwal, 10, diskonGrosir);
catatAudit($"GROSIR_10={bersih.FormatRupiah()}");
Console.WriteLine($"DelegateFuncAction: {catatanLog[0]} | cocokFilter={filterKursiMahal(itemAwal)}");

// 3. Deferred Execution LINQ: query didefinisikan dulu, dieksekusi tiap kali diiterasi!
var sumberDinamis = new List<ItemKatalog>
{
    itemAwal,
    new("MJ-01", "Meja", 3_000_000m, 0, ["Jati"]),
    new("KRS-ROT", "Kursi", 850_000m, 4, ["Rotan"])
};

int jumlahEvaluasiPredikat = 0;
IEnumerable<string> queryMethod = sumberDinamis
    .HanyaTersedia()
    .Where(x =>
    {
        jumlahEvaluasiPredikat++;
        return x.Kategori == "Kursi";
    })
    .OrderByDescending(x => x.HargaSatuan)
    .Select(x => $"{x.Sku}:{x.HargaSatuan.FormatRupiah()}");

// Query query-syntax ekuivalen untuk agregasi ringkasan
var ringkasanQuerySyntax =
    from item in sumberDinamis
    where item.StokTersedia > 0
    group item by item.Kategori into g
    orderby g.Key
    select new RingkasanKategori(
        g.Key,
        g.Count(),
        g.Sum(i => i.HargaSatuan * i.StokTersedia));

Console.WriteLine($"DeferredSebelumIterasi: hit={jumlahEvaluasiPredikat}");
sumberDinamis.Add(new ItemKatalog("KRS-BAR", "Kursi", 1_600_000m, 2, ["Jati"]));
var hasilMaterialisasi = queryMethod.ToList(); // Baru dieksekusi sekarang dengan data terbaru!
int hitSetelahToList = jumlahEvaluasiPredikat;
var kedua = hasilMaterialisasi.Count; // Tidak mengulang evaluasi predikat!
Console.WriteLine(
    $"DeferredSesudahToList: hit={hitSetelahToList} | top={hasilMaterialisasi[0]} | jumlah={kedua} | grup={ringkasanQuerySyntax.Count()}");
```

Jalankan dari direktori `kode/` dan amati hasil nyatanya:

```powershell
dotnet run --project .\fungsional-linq\FungsionalLinq.csproj
```

```text
=== PT Jati Rekaan Furnitama — Functional & Immutability C# ===
ImmutableWith: awal=Rp 1.200.000 tag=2 | baru=Rp 1.050.000 tag=3
DelegateFuncAction: GROSIR_10=Rp 10.800.000 | cocokFilter=True
DeferredSebelumIterasi: hit=0
DeferredSesudahToList: hit=3 | top=KRS-BAR:Rp 1.600.000 | jumlah=3 | grup=1
```

Perhatikan bukti eksekusi di baris ketiga dan keempat: sebelum `.ToList()` dipanggil, nilai `hit=0` meskipun ekspresi `.HanyaTersedia().Where(...).OrderByDescending(...).Select(...)` sudah selesai didefinisikan! Begitu `KRS-BAR` masuk ke `sumberDinamis` dan `.ToList()` dipanggil, LINQ baru menyaring seluruh 3 item yang stoknya positif (`hit=3`), mengurutkannya sehingga `KRS-BAR` menduduki puncak (`top=KRS-BAR:Rp 1.600.000`), dan mematerialisasi hasil ke dalam list konkrit supaya pemanggilan `.Count` sesudahnya tidak mengulang evaluasi predikat satu kali pun.

Sementara itu di baris pertama (`ImmutableWith`), meski kita menambah `"Promo"` pada `itemPromo.Tag` lewat `.Add("Promo")` dan menurunkan harga, objek asli `itemAwal` tetap berharga `Rp 1.200.000` dengan 2 tag utuh seperti saat diciptakan.

---

## Konvensi & best practice production

1. **Selalu materialisasikan query `IEnumerable<T>` tepat di boundary service memakai `.ToList()` atau `.ToArray()` (atau `.ToListAsync()` di EF Core)** ketika koleksi itu akan diakses berulang atau melewati batas method publik.
2. **Utamakan pure function tanpa efek samping di lapisan domain (`KalkulatorFungsionalGudang`)** dengan menjadikan seluruh input sebagai parameter eksplisit dan menghindari pembacaan jam sistem (`DateTimeOffset.UtcNow`) langsung di dalam rumus inti.
3. **Gunakan `record` + `with` expression untuk DTO transisi serta domain value object**, dan pilih koleksi dari `System.Collections.Immutable` apabila data tersebut dibagikan ke cache memori atau antar-task paralel.
4. **Gunakan method syntax LINQ untuk alur linear singkat dan query syntax hanya bila `join`/`group ... into` berantai lebih mudah dibaca.** Jangan menulis lambda kompleks 20 baris di tengah rantai `.Select(...)`; ekstrak ke method lokal atau private static helper yang bermakna.
5. **Batasi penulisan extension method hanya untuk operasi utilitas murni pada interface standar atau DTO domain (`FormatRupiah`, `HanyaTersedia`)**, serta hindari menempelkan extension method terlalu umum pada tipe akar `object` atau `T` bebas agar daftar autocomplete tim tidak dipenuhi metode sembarang.

---

## Kesalahan umum (anti-pattern)

### 1. Multiple enumeration tanpa materialisasi `.ToList()`

```csharp
// Pseudo-code (salah — query filter atau generator dijalankan dua kali terpisah!)
public void CetakRingkasan(IEnumerable<ItemKatalog> sumber)
{
    if (!sumber.Any()) return; // Iterasi 1!
    foreach (var item in sumber) // Iterasi 2 — seluruh .Where/.Select berjalan lagi!
    {
        Console.WriteLine(item.Sku);
    }
}
```

Jika `sumber` berasal dari iterator query berat atau database stream yang belum di-materialisasi, memanggil `.Any()` diikuti `foreach` langsung menggandakan biaya eksekusi—bahkan berpotensi mengembalikan hasil berbeda jika data berubah di tengah jalan! Ubah parameter penerima menjadi `IReadOnlyCollection<ItemKatalog>` atau materialisasikan `var daftar = sumber as IReadOnlyCollection<ItemKatalog> ?? [.. sumber];`.

### 2. Efek samping tersembunyi di dalam `.Select(...)` atau `.Where(...)`

Menaruh pemanggilan API, penulisan ke database, atau mutasi variabel eksternal di dalam proyeksi `.Select(...)` memicu bug aneh karena urutan dan jumlah eksekusi `.Select` dikendalikan oleh consumer (misalnya berhenti di `.FirstOrDefault()` atau tidak berjalan sama sekali jika query tidak pernah diiterasi). Simpan mutasi atau I/O hanya di loop `foreach` eksplisit setelah pipeline transformasi murni selesai.

### 3. Menganggap `record` otomatis membuat properti `List<T>` menjadi immutable

```csharp
// Pseudo-code (salah — referensi List tetap bisa dimutasi oleh caller!)
public sealed record OrderRapuh(string Id, List<string> Items);
```

Walaupun properti `Items` tidak bisa diganti ke objek list baru sesudah konstruksi, siapa pun masih bisa memanggil `order.Items.Add("ItemLiar")`! Selalu gunakan `ImmutableList<string>` atau `ImmutableArray<string>` untuk menjamin deep collection immutability di dalam `record`.

4. **Menggunakan `Where(...).FirstOrDefault()` atau `.Count() > 0`**: Menulis `.Where(predikat).FirstOrDefault()` sedikit lebih panjang dari `FirstOrDefault(predikat)`, dan jauh lebih parah: menulis `daftar.Count() > 0` pada tipe `IEnumerable<T>` yang tidak mengimplementasikan `ICollection` memaksa LINQ menghitung seluruh jutaan elemen hanya untuk tahu apakah isinya tidak kosong! Gunakan `.Any()` untuk mengecek keberadaan minimal satu elemen.

### 5. Memanggil `.ToList()` di setiap langkah tengah pipeline LINQ

```csharp
// Pseudo-code (salah — mengorbankan deferred execution dengan membuat list baru tiap tahap!)
var langkah1 = sumber.Where(x => x.StokTersedia > 0).ToList();
var langkah2 = langkah1.Select(x => x.HargaSatuan).ToList();
decimal total = langkah2.Sum();
```

Memanggil `.ToList()` pada setiap langkah antara menghancurkan manfaat utama streaming satu lintasan LINQ dan mengalokasikan array sementara berulang kali untuk dikumpulkan Garbage Collector. Rangkai seluruh langkah `Where`, `Select`, dan `OrderByDescending` dalam keadaan malas lebih dulu, lalu materialisasikan tepat satu kali di titik konsumsi akhir (`Sum()` atau `.ToList()`).

### 6. Mengubah koleksi di dalam blok `foreach` yang berasal dari source `List<T>` bersama

Menulis `.Select(...)` untuk membentuk koleksi DTO terpisah jauh lebih aman daripada mencoba menghapus atau menambah elemen list saat iterasi berlangsung—kesalahan klasik ini di .NET langsung menggugurkan eksekusi dengan `InvalidOperationException: Collection was modified; enumeration operation may not execute`. Bila memang perlu memfilter sambil memelihara koleksi immutable, proyeksi hasil ke list atau `ImmutableList` baru.

---

## Di dunia nyata

Dalam ekosistem produksi **ASP.NET Core 10** di **PT Jati Rekaan Furnitama**, prinsip modul ini menopang stabilitas serta kejelasan kode di seluruh arsitektur berlapis:

1. **EF Core `IQueryable<T>` & Deferred Execution di Repository**: Saat endpoint Minimal API memanggil query katalog dari PostgreSQL (`db.Katalog.Where(x => x.Stok > 0)`), `IQueryable<T>` juga menerapkan deferred execution: ia menerjemahkan pohon ekspresi lambda (`Expression<Func<T, bool>>`) langsung menjadi klausa SQL `WHERE`! Repository hanya mengeksekusi query satu kali di baris akhir melalui `.ToListAsync(ct)` dengan proyeksi `.Select(...)` ke `record` DTO immutable, sehingga tidak ada kolom berlebih maupun perubahan state tracking EF Core pada permintaan baca (mode read-only `AsNoTracking()`).
2. **Cache Thread-Safe In-Memory dengan `ImmutableList` & `ImmutableDictionary`**: Ketika tabel tarif ongkos kirim dan aturan promo di-cache di `IMemoryCache` / `Singleton`, tim tidak memakai `List<T>` yang butuh `lock` di setiap thread pembaca. Pembaruan cache cukup membangun `ImmutableList<Promo>` baru secara non-destruktif lalu mengganti referensi pointer secara atomik—ribuan thread request dapat membacanya bersamaan tanpa lock dan tanpa crash `InvalidOperationException: Collection was modified`.
3. **Pemisahan Pure Domain Logic agar Test Unit Sub-Milidetik**: Aturan potongan grosir `AturanDiskonGudang` serta rumus harga bersih `HitungSubtotalSetelahDiskon` hidup murni sebagai static pure functions tanpa referensi ke `HttpContext`, database, maupun logger stateful. Tim QA dan developer cukup menulis ratusan kombinasi tabel uji memakai `record` dummy ringan langsung di memori tanpa membutuhkan Testcontainers Docker pada setiap kompilasi.

```
Data Awal (EF Core IQueryable AsNoTracking / Cache Singleton ImmutableList)
  └─► Ekspresi filter lambda murni (.HanyaTersedia().Where(filterKategori))
        └─► Materialisasi tunggal di boundary (.ToListAsync() / .ToList())
              └─► Transformasi non-destruktif record DTO ('item with { ... }')
                    └─► HTTP 200 JSON aman thread & bebas efek samping
```

Pendekatan fungsional dan immutable di **PT Jati Rekaan Furnitama** pada akhirnya menurunkan dua kategori bug produksi tersulit sekaligus: tidak ada lagi query database yang diam-diam dieksekusi berulang di dalam loop template maupun race condition akibat mutasi daftar harga bersama antar-request HTTP paralel.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk mempraktikkan delegate, LINQ deferred execution, `record`/`with`, dan query filter CLI, lalu verifikasi otomatis seluruhnya memakai `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Custom Delegate, `Func`, dan Lambda (`DelegateLambdaFunc.cs`)**: Buat file single-file `solusi/latihan-1/DelegateLambdaFunc.cs` yang mendefinisikan custom delegate `AturanPajak(decimal dpp)` sebesar 11%, menggabungkannya dengan `Func<decimal, decimal>` penambah ongkir `50_000m` melalui fungsi `HitungTotal`, dan menguji pada DPP `1_000_000m`.
   *Kriteria selesai:* Dijalankan lewat `dotnet run .\solusi\latihan-1\DelegateLambdaFunc.cs` mencetak tepat `PpnPlusOngkir=1160000`. Pembanding: [Latihan 1](./solusi/latihan-1/DelegateLambdaFunc.cs).

2. **Latihan 2 · Extension Method & Bukti Deferred Execution (`LinqDeferredDemo`)**: Buat proyek `solusi/latihan-2/LinqDeferredDemo.csproj` berisi extension method `LebihDari(this IEnumerable<int> src, int batas)`, definisikan pipeline `.LebihDari(10).Select(...)` dengan penghitung `counter++`, buktikan `counter == 0` sebelum materialisasi, tambahkan angka `20` ke list sumber, lalu materialisasikan via `.ToList()`.
   *Kriteria selesai:* Output mencetak tepat `Sebelum=0 | SesudahHit=2 | Items=24,40`. Pembanding: [Latihan 2](./solusi/latihan-2/Program.cs).

3. **Latihan 3 · `record`, `with`, dan `ImmutableList` (`RecordWithImmutability`)**: Buat proyek `solusi/latihan-3/RecordWithImmutability.csproj` berisi `sealed record PaketOrder(string Id, decimal Total, ImmutableList<string> Sku)` dan buktikan bahwa membuat `revisi` memakai `awal with { Total = ..., Sku = awal.Sku.Add(...) }` membiarkan `awal` tidak berubah sama sekali.
   *Kriteria selesai:* Output mencetak tepat `AwalCount=1:500000 | RevisiCount=2:750000`. Pembanding: [Latihan 3](./solusi/latihan-3/Program.cs).

4. **Latihan 4 · Aplikasi CLI Laporan Katalog LINQ (`LaporanLinqCli`)**: Buat program CLI `solusi/latihan-4/LaporanLinqCli.csproj` yang membaca argumen `<kategori>`, menyaring daftar `StokItem` secara case-insensitive dengan LINQ `Where` dan menjumlahkannya dengan `Sum`.
   *Kriteria selesai:* Argumen `Kursi` mencetak `LAPORAN_OK jumlah=2 total=2000000` (exit code `0`), sedangkan kategori yang tidak ditemukan mencetak pesan error ke stderr dan keluar dengan kode `2`. Pembanding: [Latihan 4](./solusi/latihan-4/Program.cs).

---

## Ringkasan

- Gunakan custom [delegate](../../../05-lampiran/glosarium.md#delegate), `Func<...>`, `Action<...>`, dan [lambda](../../../05-lampiran/glosarium.md#lambda) untuk memisahkan kerangka eksekusi yang berulang dari aturan bisnis yang berubah-ubah, sambil mewaspadai alokasi [closure](../../../05-lampiran/glosarium.md#closure) di jalur panas.
- Pahami sifat [deferred execution](../../../05-lampiran/glosarium.md#deferred-execution) di [LINQ](../../../05-lampiran/glosarium.md#linq): query baru dieksekusi ketika diiterasi atau dimaterialisasi, sehingga panggil `.ToList()` tepat di boundary layanan untuk menghindari eksekusi ganda.
- Rangkai logika domain yang mudah dibaca memakai [extension method](../../../05-lampiran/glosarium.md#extension-method) pada tipe yang relevan serta terapkan prinsip [pure function](../../../05-lampiran/glosarium.md#pure-function) tanpa mutasi eksternal.
- Jaga [immutability](../../../05-lampiran/glosarium.md#immutability) sejati dengan memadukan `record`, ekspresi non-destruktif `with`, dan koleksi `System.Collections.Immutable` seperti `ImmutableList<T>`.
- Di proyek produksi .NET 9–10, manfaatkan pula operator baru `CountBy`, `AggregateBy`, `DistinctBy`, dan `Chunk` untuk menyederhanakan agregasi dan pemrosesan batch tanpa menumpuk alokasi array perantara yang membebani Garbage Collector.

---

## Referensi resmi

- [Microsoft Learn — Delegates & Lambda Expressions (C#)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/delegates/)
- [Microsoft Learn — Language Integrated Query (LINQ) & Deferred Execution](https://learn.microsoft.com/en-us/dotnet/csharp/linq/get-started/introduction-to-linq-queries)
- [Microsoft Learn — Extension Methods (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/extension-methods)
- [Microsoft Learn — Records & Nondestructive Mutation (`with`)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/record)
- [Microsoft Learn — `System.Collections.Immutable` Collections](https://learn.microsoft.com/en-us/dotnet/api/system.collections.immutable)

---

← [10 · Generics & null safety](../10-generics-dan-null-safety/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [12 · Pattern matching & fitur modern](../12-pattern-matching-dan-fitur-modern/README.md) →
