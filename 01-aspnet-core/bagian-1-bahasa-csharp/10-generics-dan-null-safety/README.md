<!-- status:draft -->

# Modul 10 · Generics & null safety

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Merancang class, method, dan interface [generic](../../../05-lampiran/glosarium.md#generic) (`RepositoriGudang<T>`) di C# 14 / .NET 10 tanpa mengorbankan type safety maupun memicu boxing pada tipe nilai.
2. Membatasi parameter tipe dengan constraint `where` (`class`, `struct`, `notnull`, interface, serta kombinasi berganda) agar method generik dapat memanggil anggota kontrak secara aman di compile time.
3. Membedakan arah subtyping [covariance](../../../05-lampiran/glosarium.md#covariance) (`out`) dan [contravariance](../../../05-lampiran/glosarium.md#contravariance) (`in`) pada interface generik dan delegate .NET seperti `IEnumerable<out T>` serta `Action<in T>`.
4. Membedakan perilaku runtime antara nullable value type (`int?` / `decimal?` berupa `Nullable<T>`) dengan [nullable reference types](../../../05-lampiran/glosarium.md#nullable-reference-types) (`string?` berupa analisis statis compiler C#).
5. Menggunakan atribut anotasi nullability `[NotNullWhen(true)]`, operator [nullish coalescing](../../../05-lampiran/glosarium.md#nullish-coalescing) `??`, [optional chaining](../../../05-lampiran/glosarium.md#optional-chaining) `?.`, guard `ArgumentNullException.ThrowIfNull`, dan pola pattern matching `{ }` sehingga compiler `<Nullable>enable</Nullable>` bekerja sebagai pelindung aktif di production.
6. Mengenali bahaya sebenarnya di balik null-forgiving operator (`!`) dan menggantinya dengan pemeriksaan null yang dapat dibuktikan baik oleh compiler maupun saat runtime.

---

## Konsep

Ketika aplikasi backend gudang **PT Jati Rekaan Furnitama** berkembang, dua jenis kode rapuh hampir selalu muncul bersamaan jika sistem tipe tidak dimanfaatkan dengan benar: pertama, duplikasi kode repository dan helper cache untuk setiap entitas (`RepositoriKursi`, `RepositoriMeja`, `RepositoriLemari`), serta kedua, crash mendadak `NullReferenceException` ketika field catatan pelanggan, diskon promo opsional, atau hasil pencarian SKU ternyata bernilai `null`.

Banyak developer yang berpindah dari bahasa dinamis terbiasa menonaktifkan warning compiler atau menambal tanda seru `!` di mana-mana supaya kompilasi cepat lolos. Sayangnya, di .NET hal itu hanya memindahkan error dari layar compiler ke insiden layanan pukul dua pagi. Sebaliknya, memanfaatkan generics reified milik .NET bersama `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` memberi dua keuntungan sekaligus: kode ringkas bebas duplikasi dan jaminan statis [null safety](../../../05-lampiran/glosarium.md#null-safety) tanpa biaya performa runtime.

```
Masalah desain tipe di backend gudang PT Jati Rekaan Furnitama
   │
   ├──► Duplikasi logic penyimpanan/pencarian per entitas
   │       └─► Generics <T> + constraint 'where T : class, IEntitasGudang'
   │           └─► Flexibilitas substitusi aman: 'out T' (producer) & 'in T' (consumer)
   │
   └──► Nilai opsional atau absen yang sering memicu NullReferenceException
           ├─► Value type opsional (int?, decimal?) -> struct Nullable<T> + ?? + GetValueOrDefault()
           └─► Reference type opsional (string?, Kursi?) -> NRT (<Nullable>enable</Nullable>)
                 └─► Pola aman: TryGet + [NotNullWhen(true)], is not null, ThrowIfNull
```

### 1. Reified Generics dan Constraint `where` di .NET

Berbeda dengan JVM yang menerapkan [type erasure](../../../05-lampiran/glosarium.md#type-erasure) pada kompilasi, CLR .NET mempertahankan argumen tipe generik secara nyata hingga runtime (**reified generics**). Ketika Anda membuat `RepositoriGudang<KursiJati>` dan `Dictionary<string, decimal>`, runtime .NET menciptakan representasi mesin spesifik: struct seperti `decimal` atau `int` disimpan berdampingan langsung di array memori tanpa mengalami boxing menjadi `object`, dan ekspresi `typeof(T)` maupun `default(T)` bekerja sah di dalam kode generik.

Namun secara default, di dalam class `class Gudang<T>`, compiler hanya mengizinkan operasi milik `System.Object` (`ToString()`, `Equals()`, `GetHashCode()`) karena `T` bisa berupa apa saja. Agar method di dalam class atau fungsi generik bisa membaca `entitas.Sku` atau memastikan kunci dictionary tidak pernah `null`, kita wajib memasang **constraint `where`**:

| Bentuk Constraint | Makna dan Jaminan Compiler | Contoh Kegunaan Nyata |
| :--- | :--- | :--- |
| `where T : IEntitasGudang` | `T` wajib mengimplementasikan interface kontrak | Membaca properti `entitas.Sku` di `RepositoriGudang<T>` |
| `where T : class` | `T` harus reference type (non-null di NRT aktif) | Memungkinkan mengembalikan `T?` bernilai `null` pada lookup |
| `where T : class?` | `T` harus reference type, boleh nullable | Utility wrapper yang sengaja menampung argumen null |
| `where T : struct` | `T` harus non-nullable value type | Struktur data bebas heap allocation atau matematika numerik |
| `where T : notnull` | `T` tidak boleh nullable baik value maupun reference type | Tipe kunci `TKey` pada `Dictionary<TKey, TVal>` |
| `where T : new()` | `T` wajib punya parameterless constructor publik | Factory generik sederhana `new T()` tanpa refleksi |

Satu parameter tipe boleh menerima beberapa constraint sekaligus, misalnya `where T : class, IEntitasGudang`. Aturannya: jika memakai `class` atau `struct` atau base class spesifik, posisikan constraint kategori itu **paling depan** sebelum daftar interface. Anda juga bisa memasang constraint berbeda pada generic method (`THasil TransformasiJikaAda<THasil>(...)`) langsung di dalam class yang sudah generik ataupun class non-generik biasa.

### 2. Covariance (`out`) dan Contravariance (`in`)

Mengapa di C#, `List<KursiJati>` **tidak bisa** langsung dimasukkan ke variabel bertipe `List<ProdukGudang>`, padahal `KursiJati` jelas merupakan turunan dari `ProdukGudang`? Bayangkan apa yang terjadi seandainya diizinkan: lewat variabel `List<ProdukGudang>`, kode pemanggil lain bisa menuliskan `daftar.Add(new MejaMakan(...))` ke dalam koleksi yang aslinya khusus menampung `KursiJati`, merusak integritas memori tipe! Oleh karena `List<T>` bisa membaca sekaligus menuliskan `T`, tipe `List<T>` bersifat **invariant** (tidak bisa naik maupun turun hierarki).

Aturannya berubah drastis saat sebuah interface membatasi arah aliran data `T`:

1. **[Covariance](../../../05-lampiran/glosarium.md#covariance) (`out T`)**: Jika `T` hanya pernah **keluar** sebagai tipe nilai balik method atau getter properti (producer)—contohnya `ISumberKatalog<out T>` dan `IEnumerable<out T>` bawaan .NET—maka `ISumberKatalog<KursiJati>` sah diperlakukan sebagai `ISumberKatalog<ProdukGudang>`. Setiap kali `AmbilUtama()` dipanggil, objek `KursiJati` yang kembali pasti juga memenuhi kontrak `ProdukGudang`.
2. **[Contravariance](../../../05-lampiran/glosarium.md#contravariance) (`in T`)**: Sebaliknya, jika `T` hanya pernah **masuk** sebagai parameter argumen method (consumer) dan tidak pernah dikembalikan—contohnya `IPemeriksaKepatuhan<in T>`, `IComparer<in T>`, atau delegate `Action<in T>`—maka arahnya berbalik! Pemeriksa umum `IPemeriksaKepatuhan<ProdukGudang>` yang sanggup mengaudit semua produk gudang jelas sanggup mengaudit spesifik `KursiJati`. Maka variabel `IPemeriksaKepatuhan<KursiJati>` boleh diisi objek bertipe `IPemeriksaKepatuhan<ProdukGudang>`.

Cara termudah mengingat arah variance di C#: **`out` untuk output (boleh naik ke induk), `in` untuk input (boleh turun ke anak)**. Modifier `in` dan `out` di C# hanya sah diletakkan pada **interface** dan **delegate**, tidak boleh pada concrete `class` atau `struct`.

### 3. Nullable Value Type (`int?`, `decimal?`) vs Nullable Reference Type (`string?`)

Meskipun keduanya menggunakan simbol akhiran tanda tanya `?`, mekanisme compiler dan memori di balik `int?` dan `string?` sangat berbeda:

- **`int?` dan `decimal?` (Nullable Value Type)**: Diterjemahkan oleh compiler menjadi struct sejati `System.Nullable<int>` dan `System.Nullable<decimal>`. Struct ini memegang dua data di memori stack atau inline record: nilai primitifnya plus satu bit flag boolean `HasValue`. Mengakses `.Value` saat `HasValue == false` langsung melempar `InvalidOperationException`, sehingga cara paling aman adalah memakai nullish coalescing (`diskonPersen ?? 0m`), `GetValueOrDefault(0)`, atau pattern matching `if (diskonPersen is decimal persen)`.
- **`string?` dan `KursiJati?` (Nullable Reference Type / NRT)**: Sejak C# 8 dan wajib aktif (`<Nullable>enable</Nullable>`) di proyek .NET 10, setiap tipe reference tanpa `?` (`string`, `ProdukGudang`) **dideklarasikan berniat tidak pernah `null`**. Penambahan `?` tidak mengubah struktur memori objek saat runtime sedikit pun (`string` dan `string?` adalah kelas IL identik di runtime); tanda `?` murni metadata anotasi statis agar compiler melakukan analisis aliran kontrol (flow analysis) dan melarang dereferensi sebelum diuji keabsahannya!

### 4. Flow Analysis, `[NotNullWhen(true)]`, dan Atribut Nullability

Saat proyek backend menyalakan `<Nullable>enable</Nullable>` bersama `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, analisis aliran C# sangat cerdas mengenali cabang pemeriksaan standar seperti `if (catatan is not null)`, `ArgumentNullException.ThrowIfNull(entitas)`, atau `if (string.IsNullOrWhiteSpace(sku)) return false;`.

Namun bagaimana dengan method pola klasik C# `bool CobaCari(string? sku, out T? hasil)` yang identik dengan `Dictionary.TryGetValue`? Tanpa petunjuk tambahan, setelah `if (repo.CobaCari("krs-01", out var ditemukan))`, compiler tetap curiga `ditemukan` masih bertipe `T?` karena parameter `out` bertanda `?`. Untuk memberitahu analisis aliran secara akurat, namespace `System.Diagnostics.CodeAnalysis` menyediakan atribut `[NotNullWhen(true)]`:

```csharp
public bool CobaCari(string? sku, [NotNullWhen(true)] out T? hasil)
```

Atribut tersebut menjanjikan kontrak kepada compiler: apabila nilai kembalian boolean adalah `true`, maka parameter `hasil` pasti bukan `null`. Konsekuensinya, di dalam blok `if (repo.CobaCari(...))`, Anda dapat langsung membaca `ditemukan.Nama` dengan nol warning compiler dan tanpa menulis tanda seru `!` satu kali pun!

Selain `[NotNullWhen(true)]`, namespace `System.Diagnostics.CodeAnalysis` menyediakan `[NotNullWhen(false)]` untuk pola validasi seperti `string.IsNullOrEmpty([NotNullWhen(false)] string? value)`, serta `[MaybeNullWhen(false)]` untuk tipe generik tanpa constraint `class` atau `struct` (`bool TryPop([MaybeNullWhen(false)] out T item)`). Memanfaatkan atribut resmi ini membuat library helper generik Anda secerdas API bawaan `.NET Base Class Library`.

### 5. Null-Conditional (`?.`), Null-Coalescing (`??`, `??=`), dan Pattern Matching

Selain atribut statis, C# menyediakan perangkat operator ringkas dan pattern matching ekspresif agar pemeriksaan null tetap terbaca alami di logika bisnis harian:

1. **Null-conditional (`?.` dan `?[]`)**: Mengevaluasi `produk?.Nama` atau `daftar?[0]`. Bila sisi kiri bernilai `null`, CLR langsung menghentikan akses properti dan mengembalikan `null` tanpa melempar exception. Berbeda dari `||` di JavaScript, C# bersifat strongly typed sehingga ekspresi tidak pernah mengubah tipe boolean atau nol secara diam-diam.
2. **Null-coalescing (`??` dan `??=`)**: Operator `a ?? b` mengevaluasi `b` secara **lazy** hanya apabila `a` bernilai `null`. Varian assignment `cacheDiskon ??= HitungDiskonDefault()` hanya menulis nilai apabila variabel target awalnya masih `null`.
3. **Pattern matching (`is not null`, `is { }`, dan property pattern)**: Ekspresi `catatan is { Length: > 0 }` sekaligus menguji tiga hal dalam satu langkah: `catatan` bukan `null`, bertipe `string` valid, dan properti `Length` lebih dari nol! Bahkan di dalam `switch` maupun pernyataan `if (hasil is KursiJati kursi)`, CLR langsung mengikat variabel baru bertipe non-null sehingga Anda tidak pernah memanggil properti di atas objek kosong.

### 6. Bahaya Null-Forgiving Operator (`!`)

C# menyediakan postfix operator `!` bernama null-forgiving (secara internal dikenal pula dengan sebutan damnit operator), seperti `catatan!.Length`. Banyak pemula salah kaprah mengira operator `!` melakukan pemeriksaan null otomatis di runtime lalu melempar error yang lebih rapi. **Salah besar.**

Operator `!` **sama sekali tidak menghasilkan instruksi runtime**. Ia murni tombol "bungkam compiler" agar compiler menutup mata dan berasumsi ekspresi di sebelah kirinya pasti tidak `null`. Jika saat runtime nilai tersebut ternyata `null`, kode `catatan!.Length` langsung meledak dengan `NullReferenceException`. Karena itu, batasi penggunaan `!` hampir hingga nol—paling banyak hanya pada setup DTO Entity Framework Core (`public string Sku { get; set; } = null!;` ketika constructor dikendalikan framework ORM, itu pun lebih baik diganti modifier `required` sejak C# 11). Pada logika bisnis, selalu gunakan pattern matching (`catatan is { Length: > 0 }`), `??`, `?.`, `[NotNullWhen(true)]`, atau `ArgumentNullException.ThrowIfNull(...)`.

> [!IMPORTANT]
> **Di production:** Aktifkan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` di setiap `.csproj` maupun file sentral `Directory.Build.props` perusahaan. Warning CS8600–CS8604 sering dianggap sepele saat kode masih kecil, tetapi satu warning yang dibiarkan lolos di DTO input API berpotensi berubah menjadi gangguan ketersediaan layanan ketika klien mengirim JSON bernilai `null`.

> [!WARNING]
> **Jebakan:** Menggunakan operator `!` (`objek!.Properti`) pada payload API eksternal atau hasil query database sama halnya membuang jaring pengaman `<Nullable>enable</Nullable>`. Saat test unit tidak kebetulan mengirim field bernilai `null`, bug akan lolos ke production lalu melempar `NullReferenceException` pada jam sibuk gudang.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada C# 14 dan .NET 10, analisis nullable reference types berpadu mulus bersama `field` property keyword dan **null-conditional assignment** (`layanan?.NamaPenerima = input;`) sehingga penulisan kondisional ke properti objek opsional makin ringkas tanpa membungkus blok `if (layanan is not null)` berulang. Di sisi ASP.NET Core 10, Minimal API dan `System.Text.Json` menghormati anotasi non-nullable serta modifier `required` saat validasi deserialisasi JSON masuk.

---

## Praktik

Pada latihan utama ini kita membangun modul katalog gudang **PT Jati Rekaan Furnitama** di folder `01-aspnet-core/bagian-1-bahasa-csharp/10-generics-dan-null-safety/kode/generik-dan-null/`. Seluruh kode dikompilasi dengan mode paling ketat `.NET 10` (`<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`).

Konfigurasi proyek `kode/generik-dan-null/GenerikDanNull.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.GenericsNull.GenerikDanNull</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

### Model generik, variance, dan pola null-safe: `generik-dan-null/ModelGenerikNull.cs`

Perhatikan bagaimana interface `ISumberKatalog<out T>` dan `IPemeriksaKepatuhan<in T>` menjaga arah data tetap aman, `RepositoriGudang<T>` memanfaatkan dua constraint plus `[NotNullWhen(true)]`, dan `KalkulatorHargaNullSafe` mendemonstrasikan baik `decimal?`/`int?` aman maupun contoh anti-pattern operator `!`.

```csharp
// File: generik-dan-null/ModelGenerikNull.cs
using System.Diagnostics.CodeAnalysis;

namespace Belajar.GenericsNull.GenerikDanNull;

// 1. Hierarki entitas gudang untuk demonstrasi constraint + variance
public interface IEntitasGudang
{
    string Sku { get; }
}

public record ProdukGudang(string Sku, string Nama, decimal HargaRupiah) : IEntitasGudang;

public sealed record KursiJati(string Sku, string Nama, decimal HargaRupiah, string Finishing)
    : ProdukGudang(Sku, Nama, HargaRupiah);

// 2. Covariance (out) & Contravariance (in)
// Aman memakai 'out T' karena T hanya muncul sebagai tipe kembalian (producer)
public interface ISumberKatalog<out T> where T : IEntitasGudang
{
    T AmbilUtama();
}

// Aman memakai 'in T' karena T hanya muncul sebagai parameter input (consumer)
public interface IPemeriksaKepatuhan<in T> where T : IEntitasGudang
{
    string EvaluasiLabel(T item);
}

public sealed class SumberKursiJati(KursiJati sampel) : ISumberKatalog<KursiJati>
{
    public KursiJati AmbilUtama() => sampel;
}

public sealed class PemeriksaProdukUmum : IPemeriksaKepatuhan<ProdukGudang>
{
    public string EvaluasiLabel(ProdukGudang item) =>
        $"{item.Sku} ({item.Nama}) = Rp {item.HargaRupiah:N0}";
}

// 3. Generic repository dengan multiple constraints: class + interface
public sealed class RepositoriGudang<T> where T : class, IEntitasGudang
{
    private readonly Dictionary<string, T> _penyimpanan = new(StringComparer.OrdinalIgnoreCase);

    public void Simpan(T entitas)
    {
        ArgumentNullException.ThrowIfNull(entitas);
        _penyimpanan[entitas.Sku] = entitas;
    }

    // Pola TryGet dengan [NotNullWhen(true)] agar compiler paham entitas non-null saat return true
    public bool CobaCari(string? sku, [NotNullWhen(true)] out T? hasil)
    {
        if (string.IsNullOrWhiteSpace(sku))
        {
            hasil = null;
            return false;
        }
        return _penyimpanan.TryGetValue(sku.Trim(), out hasil);
    }

    // Generic method pada class generic
    public THasil TransformasiJikaAda<THasil>(
        string? sku,
        Func<T, THasil> proyeksi,
        THasil nilaiCadangan)
    {
        ArgumentNullException.ThrowIfNull(proyeksi);
        return CobaCari(sku, out var ditemukan)
            ? proyeksi(ditemukan)
            : nilaiCadangan;
    }
}

// 4. Helper Nullable Value Types (decimal?, int?) & Null-safe patterns
public static class KalkulatorHargaNullSafe
{
    public static decimal HitungHargaBersih(
        ProdukGudang produk,
        decimal? diskonPersen,
        int? bonusPoin = null)
    {
        ArgumentNullException.ThrowIfNull(produk);

        // Nullable value type (Nullable<decimal>) memakai ??, HasValue, dan guard range
        decimal persen = diskonPersen ?? 0m;
        if (persen is < 0m or > 50m)
        {
            throw new ArgumentOutOfRangeException(nameof(diskonPersen), "Diskon harus 0..50%.");
        }

        int poinDipakai = bonusPoin.GetValueOrDefault(0);
        decimal potonganPoin = poinDipakai > 0 ? poinDipakai * 1000m : 0m;
        decimal setelahPersen = produk.HargaRupiah * (1m - (persen / 100m));
        return Math.Max(0m, setelahPersen - potonganPoin);
    }

    // Memperagakan bahaya null-forgiving (!) vs pattern matching aman
    public static int PanjangCatatanAman(string? catatan) =>
        catatan is { Length: > 0 } ? catatan.Trim().Length : 0;

    public static int PanjangCatatanBerbahayaJikaNull(string? catatan)
    {
        // Anti-pattern: memaksa compiler bungkam dengan '!' tanpa check runtime
        return catatan!.Length;
    }
}
```

### Program utama demonstrasi: `generik-dan-null/Program.cs`

```csharp
// File: generik-dan-null/Program.cs
using System.Globalization;
using Belajar.GenericsNull.GenerikDanNull;

CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("id-ID");

Console.WriteLine("=== PT Jati Rekaan Furnitama — Generics & Null Safety C# ===");

// 1. Generic repository + constraint where + [NotNullWhen(true)]
var repo = new RepositoriGudang<KursiJati>();
var kursi = new KursiJati("KRS-01", "Kursi Teras Ulin", 1_500_000m, "Natural Oil");
repo.Simpan(kursi);

if (repo.CobaCari("krs-01", out var ditemukan))
{
    // Compiler otomatis tahu 'ditemukan' tidak null tanpa perlu operator '!'
    Console.WriteLine($"Cari SKU=Ketemu:{ditemukan.Nama} ({ditemukan.Finishing})");
}

string tidakAda = repo.TransformasiJikaAda("TIDAK-ADA", x => x.Nama, "SKU_BELUM_TERDAFTAR");
Console.WriteLine($"Generic Method Fallback={tidakAda}");

// 2. Covariance (out) & Contravariance (in)
ISumberKatalog<KursiJati> sumberKursi = new SumberKursiJati(kursi);
ISumberKatalog<ProdukGudang> sumberUmum = sumberKursi; // Covariant: KursiJati -> ProdukGudang

IPemeriksaKepatuhan<ProdukGudang> pemeriksaUmum = new PemeriksaProdukUmum();
IPemeriksaKepatuhan<KursiJati> pemeriksaKursi = pemeriksaUmum; // Contravariant: ProdukGudang -> KursiJati

Console.WriteLine($"Variance Out->In={pemeriksaKursi.EvaluasiLabel((KursiJati)sumberUmum.AmbilUtama())}");

// 3. Nullable value type (decimal?, int?) vs pattern null-safe vs bahaya '!'
decimal hargaTanpaDiskon = KalkulatorHargaNullSafe.HitungHargaBersih(kursi, null, null);
decimal hargaDiskon10 = KalkulatorHargaNullSafe.HitungHargaBersih(kursi, 10m, 5);
Console.WriteLine($"Nullable Value Type: TanpaDiskon=Rp {hargaTanpaDiskon:N0} | Diskon10+5Poin=Rp {hargaDiskon10:N0}");

int panjangAman = KalkulatorHargaNullSafe.PanjangCatatanAman(null);
bool lemparNreSaatPakaiBang = false;
try
{
    KalkulatorHargaNullSafe.PanjangCatatanBerbahayaJikaNull(null);
}
catch (NullReferenceException)
{
    lemparNreSaatPakaiBang = true;
}
Console.WriteLine($"Null-Safe Pattern={panjangAman} | BahayaBangNull={lemparNreSaatPakaiBang}");
```

Jalankan dari folder `kode/` dan amati hasil nyatanya:

```powershell
dotnet run --project .\generik-dan-null\GenerikDanNull.csproj
```

```text
=== PT Jati Rekaan Furnitama — Generics & Null Safety C# ===
Cari SKU=Ketemu:Kursi Teras Ulin (Natural Oil)
Generic Method Fallback=SKU_BELUM_TERDAFTAR
Variance Out->In=KRS-01 (Kursi Teras Ulin) = Rp 1.500.000
Nullable Value Type: TanpaDiskon=Rp 1.500.000 | Diskon10+5Poin=Rp 1.345.000
Null-Safe Pattern=0 | BahayaBangNull=True
```

Perhatikan baris keempat dan kelima: fungsi `CobaCari` langsung memberi akses tipe penuh terhadap `ditemukan.Finishing` tanpa perlu casting ataupun `!`, sedangkan `PanjangCatatanBerbahayaJikaNull(null)` membuktikan bahwa membungkam compiler dengan `catatan!.Length` langsung memicu `NullReferenceException` ketika data masukan ternyata bernilai `null`.

Di bagian atas output, dua baris pertama memperlihatkan cara kerja generic method dan constraint bersama-sama. Method `TransformasiJikaAda<THasil>` menerima delegate proyeksi `Func<T, THasil>` dan nilai cadangan bertipe bebas `THasil`—compiler otomatis melakukan type inference sehingga kita tidak perlu menulis `TransformasiJikaAda<string>(...)` secara manual. Sementara itu, baris `Variance Out->In` membuktikan bahwa `ISumberKatalog<KursiJati>` dapat diperlakukan murni sebagai produsen `ISumberKatalog<ProdukGudang>`, dan `IPemeriksaKepatuhan<ProdukGudang>` dapat menangani spesifik `KursiJati`. Terakhir, perhitungan harga pada baris keempat memverifikasi bahwa `decimal?` dan `int?` menjaga perbedaan antara nol diskon (`diskonPersen == 0m`) dengan ketiadaan diskon (`null`) sebelum menerapkan rumus potongan bersih.

---

## Konvensi & best practice production

1. **Pelihara `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` di level solusi (`Directory.Build.props`).** Setiap warning nullability CS86xx langsung gagal saat build CI sebelum kode pernah mencapai lingkungan staging.
2. **Gunakan pola `bool Try...(..., [NotNullWhen(true)] out T? result)` ketimbang mengembalikan `T?` saja saat ketiadaan data ingin dibedakan jelas atau saat `T` mungkin berupa value type.** Anotasi `[NotNullWhen(true)]` membuat blok `if (...)` di pemanggil terasa alami dan bebas tanda seru `!`.
3. **Sertakan guard parameter publik di batas API internal dengan `ArgumentNullException.ThrowIfNull(arg)`.** Sekalipun compiler C# mengecek caller bertipe NRT di dalam solusi Anda, pemanggil berbasis reflection, serialisasi JSON, atau library lama tetap dapat mengirimkan `null` saat runtime.
4. **Pilih constraint minimum yang dibutuhkan (`where T : notnull`, interface, atau `class`).** Terlalu banyak constraint yang tidak relevan menghalangi pemakaian ulang method generik untuk value type seperti `decimal` atau struct ringan.
5. **Gunakan modifier `in` dan `out` saat merancang abstraksi service/reader seperti `IReadRepository<out T>` dan `IValidator<in T>`.** Desain variance ini membolehkan handler umum melayani entity anak secara polimorfik tanpa membuat adapter pembungkus tambahan.
6. **Batasi jumlah parameter tipe pada satu class atau method (idealnya satu sampai dua parameter tipe seperti `<TKey, TVal>`).** Class generik dengan empat atau lima parameter tipe menjadi sangat sulit dibaca di stack trace maupun saat mendaftarkannya ke container Dependency Injection ASP.NET Core; pecah tanggung jawab ke interface lebih fokus bila mulai berlebihan.
7. **Manfaatkan fitur `.NET 10` bersama `Span<T>` atau constraint `allows ref struct` hanya di modul jalur panas berkinerja kritis**, sambil tetap mempertahankan generic class/interface konvensional berbasis `class` atau `record` pada kode domain sehari-hari supaya tim mudah memahami alur kepemilikan memori.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai null-forgiving operator (`!`) sebagai jalan pintas meredam warning

```csharp
// Pseudo-code (salah — membungkam warning NRT lalu meledak NullReferenceException di production!)
public string AmbilKodeCabang(PesananDto? dto)
{
    return dto!.KodeCabang!.Trim().ToUpperInvariant();
}
```

Jika JSON request yang datang tidak memuat properti `kodeCabang` atau objek `dto` bernilai `null`, tanda `!` sama sekali tidak memeriksa apa-apa di runtime. Ganti dengan ekspresi guard eksplisit (`ArgumentNullException.ThrowIfNull(dto)` atau `dto?.KodeCabang?.Trim()`).

### 2. Mengira `T?` pada generic tanpa constraint selalu berarti `Nullable<T>`

Pada method generik tanpa constraint `where T : class` maupun `where T : struct`, menulis `T?` dan membandingkannya dengan `x == null` sering menimbulkan kejutan pada value type maupun ketidaksinkronan antara `.HasValue` dan nilai `default`. Apabila algoritma generik khusus bekerja untuk tipe referensi, tegaskan constraint `where T : class`; apabila bekerja untuk keduanya dan ingin mengembalikan nilai kosong aman, kembalikan `default` dan cek dengan `EqualityComparer<T>.Default.Equals(x, default)` atau pola `[MaybeNullWhen(false)]`.

### 3. Menganggap `IList<Anak>` dapat dimasukkan ke `IList<Induk>`

```csharp
// Pseudo-code (gagal kompilasi CS1503 — List<T> invariant!)
List<KursiJati> daftarKursi = [];
List<ProdukGudang> daftarProduk = daftarKursi; // Tidak dikompilasi!
```

Koleksi yang mendukung operasi baca sekaligus tulis (`List<T>`, `IList<T>`) sengaja dibuat invariant demi mencegah penyelundupan subtype lain (`MejaMakan`) ke dalam memori `List<KursiJati>`. Bila method Anda hanya membaca elemen koleksi tanpa mengubah isinya, ubah tipe parameternya menjadi covariant `IReadOnlyList<ProdukGudang>` atau `IEnumerable<ProdukGudang>`.

### 4. Membiarkan DTO dan entity tanpa inisialisasi aman (`null!`) ketimbang `required`

Menulis `public string AlamatKirim { get; set; } = null!;` pada model request ASP.NET Core membohongi compiler seolah `AlamatKirim` selalu terisi, padahal pengirim JSON eksternal bisa saja melupakannya dan `System.Text.Json` di masa lalu tidak menegakkannya. Sejak C# 11 / .NET 8–10, gunakan modifier `required string AlamatKirim` atau positional `record` parameter supaya baik compiler maupun serializer JSON wajib memastikan properti selalu hadir.

---

## Di dunia nyata

Pada codebase produksi ASP.NET Core **PT Jati Rekaan Furnitama**, kombinasi generics dan `<Nullable>enable</Nullable>` bekerja menyeluruh di tiga lapisan aplikasi:

1. **Lapisan Domain & Abstraksi (`IRepositoriBaca<out T>`, `IValidator<in T>`)**: Tim backend menyusun interface reader generic berkontrak `out T` sehingga komponen laporan gudang nasional cukup menerima `IRepositoriBaca<IEntitasGudang>` untuk membaca daftar kursi, meja, maupun lemari tanpa duplikasi query pagination. Sementara itu, pipeline validasi domain memanfaatkan `IValidator<in T>` sehingga satu validator dasar aturan SKU dapat diregistrasikan di Dependency Injection container (`AddScoped`) untuk seluruh subtype furnitur.
2. **Lapisan Aplikasi & Validasi Payload (`required` & `decimal?`)**: DTO masuk memakai positional record dan modifier `required` agar `System.Text.Json` langsung menolak payload HTTP dengan status `400 Bad Request` apabila field wajib hilang atau bernilai `null`. Parameter opsional seperti potongan promo kupon dimodelkan secara jujur sebagai `decimal? diskonPersen` agar kalkulator membedakan antara promo `0%` dengan ketiadaan promo.
3. **Pencegahan `NullReferenceException` di Endpoint Minimal API**: Setiap pencarian database menggunakan `TryGetValue` atau pattern matching null-safe (`is not { } produk`), sehingga server API memulangkan HTTP `404 Not Found` secara bersih alih-alih melempar exception `500` akibat akses properti objek yang bernilai `null`.

```
HTTP Request POST /api/katalog/hitung-harga (DTO berproperti 'required' + 'decimal?')
  └─► System.Text.Json deserialization (tolak 400 otomatis bila field wajib null/absen)
        └─► Minimal API Endpoint -> Pipeline IValidator<in T> (contravariant)
              └─► RepositoriGudang<KursiJati>.CobaCari(sku, out var kursi) [[NotNullWhen(true)]]
                    ├─ Tidak ketemu (false) ──► return Results.NotFound()
                    └─ Ketemu (true, 'kursi' dijamin non-null)
                          └─► KalkulatorHargaNullSafe.HitungHargaBersih(kursi, diskonPersen, bonusPoin)
                                └─► ISumberKatalog<out ProdukGudang> ──► HTTP 200 JSON aman
```

Secara keseluruhan, disiplin ini memastikan kode **PT Jati Rekaan Furnitama** memenuhi standar maintainability tinggi: tidak ada lagi duplikasi method `CariKursi`, `CariMeja`, `CariLemari` di repositori, tidak ada boxing value type `decimal` saat menghitung nilai stok ribuan item, dan zero toleransi bagi crash `NullReferenceException` di jam operasional sibuk gudang.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini untuk memantapkan keahlian generics dan null safety C# 14 / .NET 10, lalu verifikasi hasilnya menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Generic Cache dengan multiple constraint (`RepositoriConstraint.cs`)**: Buat program single-file `solusi/latihan-1/RepositoriConstraint.cs` yang mendefinisikan `GudangCache<TKey, TVal>` dengan constraint `where TKey : notnull` dan `where TVal : class, IItemGudang`. Sediakan method `Simpan(TKey, TVal)` dan `AmbilAtauCadangan(TKey, Func<TVal>)` lalu uji dengan key `"LMR-01"` dan key cadangan `"LMR-99"`.
   *Kriteria selesai:* Program mencetak tepat `Ada=LMR-01:8 | Cadangan=KOSONG` saat dijalankan lewat `dotnet run .\solusi\latihan-1\RepositoriConstraint.cs`. Pembanding: [Latihan 1](./solusi/latihan-1/RepositoriConstraint.cs).

2. **Latihan 2 · Pembuktian Covariance (`out`) dan Contravariance (`in`) (`VarianceDemo`)**: Buat proyek `solusi/latihan-2/VarianceDemo.csproj` berisi `ISumberStok<out T>` dan `IAuditorStok<in T>` atas hierarki `FurniturDasar` → `KursiErgonomis`. Buktikan assignment `ISumberStok<FurniturDasar> = new SumberKursi(...)` dan `IAuditorStok<KursiErgonomis> = new AuditorFurnitur()` berjalan tanpa warning maupun error.
   *Kriteria selesai:* Output mencetak tepat `Covariant=Kursi Direktur Jati | Contravariant=AUDIT_OK:Kursi Direktur Jati`. Pembanding: [Latihan 2](./solusi/latihan-2/Program.cs).

3. **Latihan 3 · Atribut `[NotNullWhen(true)]` & `decimal?` (`NullableAndGuard`)**: Buat proyek `solusi/latihan-3/NullableAndGuard.csproj` dengan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`. Implementasikan `CobaAmbilLabel(..., [NotNullWhen(true)] out string? label)` dan `TerapkanDiskon(decimal harga, decimal? diskonPersen)` memakai `??`. Pastikan pemanggilan `label.ToUpperInvariant()` di cabang sukses kompilasi bersih tanpa `!`.
   *Kriteria selesai:* Output mencetak tepat `NotNullWhen=MEJA MAKAN 6 KURSI | HargaNullDiskon=2000000`. Pembanding: [Latihan 3](./solusi/latihan-3/Program.cs).

4. **Latihan 4 · CLI Cek Katalog Null-Safe (`CekKatalogNullSafeCli`)**: Buat program CLI `solusi/latihan-4/CekKatalogNullSafeCli.csproj` yang membaca argumen `<sku> [diskonPersen]`, memvalidasi ke kamus katalog dengan `TryGetValue`, memeriksa rentang diskon `0..50` via `decimal.TryParse`, dan menghitung harga bersih memakai `diskon ?? 0m`.
   *Kriteria selesai:* Input `KRS-01 10` mencetak `HARGA_AKHIR=1350000` dengan exit code `0`, sedangkan SKU asing keluar dengan pesan kesalahan ke stderr dan exit code `2`. Pembanding: [Latihan 4](./solusi/latihan-4/Program.cs).

---

## Ringkasan

- .NET menyediakan reified generics sejati sehingga `Dictionary<TKey, TVal>` dan `RepositoriGudang<T>` tidak menanggung boxing value type maupun kehilangan informasi `typeof(T)` saat runtime.
- Gunakan constraint `where` (`notnull`, `class`, `struct`, interface) seminimal mungkin secukupnya kontrak algoritma generik Anda, serta gunakan `out` (producer/[covariance](../../../05-lampiran/glosarium.md#covariance)) dan `in` (consumer/[contravariance](../../../05-lampiran/glosarium.md#contravariance)) pada interface maupun delegate.
- Bedakan struct `Nullable<T>` untuk value type opsional (`decimal?`, `int?`) dengan anotasi statis [nullable reference types](../../../05-lampiran/glosarium.md#nullable-reference-types) (`string?`) yang ditegakkan compiler di bawah `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`.
- Manfaatkan `[NotNullWhen(true)]`, `ArgumentNullException.ThrowIfNull`, [nullish coalescing](../../../05-lampiran/glosarium.md#nullish-coalescing) `??`, [optional chaining](../../../05-lampiran/glosarium.md#optional-chaining) `?.`, serta pattern matching `{ }` alih-alih menutupi warning memakai operator `!` (null-forgiving tanpa perlindungan runtime).

---

## Referensi resmi

- [Microsoft Learn — Generic classes and methods (C#)](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/generics)
- [Microsoft Learn — Constraints on type parameters (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/generics/constraints-on-type-parameters)
- [Microsoft Learn — Covariance and Contravariance in Generics](https://learn.microsoft.com/en-us/dotnet/standard/generics/covariance-and-contravariance)
- [Microsoft Learn — Nullable reference types (C# reference)](https://learn.microsoft.com/en-us/dotnet/csharp/nullable-references)
- [Microsoft Learn — Attributes for null-state static analysis (`NotNullWhen`)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/attributes/nullable-analysis)

---

← [09 · Error handling](../09-error-handling/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [11 · Functional programming & immutability](../11-functional-programming-dan-immutability/README.md) →
