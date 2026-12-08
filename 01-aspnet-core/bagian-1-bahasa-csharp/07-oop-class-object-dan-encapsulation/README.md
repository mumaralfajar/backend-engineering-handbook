<!-- status:draft -->
# Modul 07 · OOP 1: class, object & encapsulation

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Membedakan [class](../../../05-lampiran/glosarium.md#class) sebagai cetak biru struktur dari [object](../../../05-lampiran/glosarium.md#object) sebagai instance nyata di heap serta menerapkan [encapsulation](../../../05-lampiran/glosarium.md#encapsulation) untuk melindungi invarian domain **PT Jati Rekaan Furnitama**.
2. Merancang [field](../../../05-lampiran/glosarium.md#field) dan [property](../../../05-lampiran/glosarium.md#property) C# modern memakai auto-property, `init`, `required`, [object initializer](../../../05-lampiran/glosarium.md#object-initializer), serta keyword kontekstual `field` yang diperkenalkan di C# 14.
3. Memilih antara [constructor](../../../05-lampiran/glosarium.md#constructor) konvensional dan [primary constructor](../../../05-lampiran/glosarium.md#primary-constructor) serta memahami jebakan mutabilitas parameter pada primary constructor.
4. Mengatur batas akses member memakai [access modifier](../../../05-lampiran/glosarium.md#access-modifier) (`public`, `private`, `internal`, `protected`, dan `file`) serta membedakan member instance dari member [static](../../../05-lampiran/glosarium.md#static).
5. Membandingkan tipe referensi `class` terhadap value type [struct](../../../05-lampiran/glosarium.md#struct) (`readonly record struct`) dan tipe imutabel [record](../../../05-lampiran/glosarium.md#record) untuk desain model data berkinerja tinggi di ASP.NET Core.

---

## Konsep

Object-Oriented Programming (OOP) di backend modern bukan sekadar mengklasifikasikan benda fisik seperti `Hewan` atau `Mobil` ke dalam kode program, melainkan mekanisme utama menjaga agar aturan bisnis penting — disebut **invariant** — tidak pernah dapat dilanggar oleh bagian kode mana pun secara diam-diam. Dalam aplikasi ASP.NET Core milik **PT Jati Rekaan Furnitama**, misalnya, harga satuan kursi tidak boleh bernilai negatif, stok gudang tidak boleh melampaui kapasitas rak maupun berkurang di bawah nol, dan nomor PO pada header pesanan wajib diisi saat pertama kali dibuat tanpa bisa diganti sesudahnya. Menyatukan data sensitif bersama aturan penjaganya ke dalam satu class yang terenkapsulasi mencegah tersebarnya pengecekan `if (stok < 0)` berulang-ulang di seluruh controller dan service.

### Analogi pemodelan domain PT Jati Rekaan Furnitama

Agar hubungan keempat pilar konstruksi tipe di C# terasa konkret, bayangkan proses kerja gudang **PT Jati Rekaan Furnitama**:

- **`PesananHeader` (`required init` + object initializer)** ibarat formulir resmi Purchase Order yang di bagian atasnya terdapat dua kolom bertanda wajib (`Nomor` dan `Pemesan`) sebelum boleh di-stempel sah, dan setelah diterbitkan tintanya permanen mengering (`init`) agar tidak diubah sembarangan.
- **`ItemHargaProduk` (`field` contextual keyword C# 14)** ibarat papan harga berkunci proteksi: operator kasir membaca dan memperbarui harga lewat layar kasir publik (`HargaSatuan`), namun mekanisme di dalam layar selalu memvalidasi angka `< 0` terlebih dulu sebelum menyimpannya ke memori internal compiler `field` tanpa membiarkan siapa pun menyentuh variabel mentahnya langsung.
- **`GudangCabang` (primary constructor + encapsulation `private`)** ibarat brankas fisik stok yang langsung dipasangi kode cabang dan kapasitas maksimal sejak bangunan didirikan (`new GudangCabang(kode, kapasitas)`). Staf luar hanya bisa memanggil `TryMasukStok` atau `TryKeluarkanStok`; pengubah stok langsung tidak pernah tersedia.
- **`DimensiPaket` (`readonly record struct`) vs `KatalogProduk` (`record class`)**: `DimensiPaket` ibarat kartu dimensi kecil (`PanjangCm`, `LebarCm`, `TinggiCm`) yang ringkas dipegang langsung di tangan (value type, disalin seketika tanpa beban memori heap terpisah), sedangkan `KatalogProduk` ibarat entri katalog bersama yang tetap imutabel namun dibandingkan berdasar isi atributnya lewat operator `==` alih-alih posisi raknya.

### Class vs object dan makna encapsulation sejati

[Class](../../../05-lampiran/glosarium.md#class) adalah definisi tipe di waktu kompilasi yang mendeklarasikan field penyimpan data dan method pengolahnya, sedangkan [object](../../../05-lampiran/glosarium.md#object) adalah instance konkret yang dialokasikan di managed heap setiap kali operator `new` dipanggil. Karena class di C# merupakan **reference type**, dua variabel `aliasKursi = kursi` menunjuk ke alamat objek yang persis sama di heap — mengubah property lewat `aliasKursi` langsung terlihat saat Anda membaca `kursi`.

Banyak pemula mengira [encapsulation](../../../05-lampiran/glosarium.md#encapsulation) cukup berarti membuat semua field `private` lalu menghasilkan getter dan setter publik kosong untuk setiap field tanpa validasi apa pun. Praktik semacam itu sebenarnya hanya menyembunyikan nama variabel secara kosmetik sambil tetap membiarkan siapa saja merusak state internal secara sah (`gudang.Stok = -50`). Encapsulation yang sesungguhnya berfokus pada **menjaga invariant**:

- Sembunyikan field penyimpan state (`private int _stokTersimpan;`).
- Ekspos hanya operasi domain bermakna yang melakukan validasi ketat (`TryMasukStok(int jumlah)`, `TryKeluarkanStok(int jumlah)`), dan tolak setiap perubahan yang melanggar aturan bisnis.
- Ekspos bacaan koleksi atau riwayat hanya lewat kontrak baca-saja (`IReadOnlyList<T>` atau properti komputasi), bukan referensi `List<T>` mutable mentah.

### Field, auto-property, init, required, dan keyword field C# 14

Di masa awal C#, setiap kali sebuah property butuh validasi di `set`, programmer terpaksa mendeklarasikan field pendukung manual (`private decimal _harga;`) di luar property sehingga field `_harga` itu tetap bisa diakses langsung secara tidak sengaja dari method lain di class yang sama.

Evolusi sintaks property C# hingga C# 14 di .NET 10 memberi kendali paling ekspresif tanpa boilerplate:

1. **Auto-property (`get; set;` atau `get;`)**: compiler Roslyn otomatis men-generate backing field tersembunyi ketika tidak ada logika kustom di accessor (`public string Sku { get; }`). Property hanya-`get` tanpa `set` bersifat `readonly` dan hanya dapat diisi di deklarasi inline atau di dalam constructor.
2. **Accessor `init` + Object Initializer**: sejak C# 9, `init` memungkinkan pengisian nilai property saat konstruksi atau memakai [object initializer](../../../05-lampiran/glosarium.md#object-initializer) `new PesananHeader { ... }`, tetapi menguncinya permanen sesudah ekspresi konstruksi selesai. Ini memadukan kenyamanan konstruksi bernama jelas dengan keamanan immutability!
3. **Modifier `required`**: diperkenalkan di C# 11 untuk menutup lubang keamanan `init` opsional. Property bertanda `public required string Nomor { get; init; }` dipaksa oleh compiler harus diisi saat `new PesananHeader { ... }`, mencegah lupa mengisi field kritis DTO yang memicu `NullReferenceException` di runtime.
4. **Contextual keyword `field` (Baru di C# 14 / .NET 10)**: mengizinkan Anda menulis logika validasi tepat di dalam accessor `get` atau `set` tanpa perlu mendeklarasikan variabel `private decimal _harga;` terpisah! Compiler men-generate backing field otomatis begitu kata `field` muncul di salah satu accessor, sehingga kode di bagian lain dalam class tetap dipaksa melewati setter bervalidasi tersebut dan tidak pernah membypass aturan lewat akses field mentah.

```csharp
public decimal HargaSatuan
{
    get => field;
    set
    {
        if (value < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(value), "Harga satuan tidak boleh negatif.");
        }
        field = value;
    }
}
```

### Constructor konvensional dan primary constructor

[Constructor](../../../05-lampiran/glosarium.md#constructor) bertugas menjamin objek selalu lahir dalam kondisi valid sejak detik pertama dialokasikan. Sejak C# 12 hingga C# 14, selain constructor konvensional (`public ItemHargaProduk(string sku, decimal hargaAwal)`), Anda dapat memakai **[primary constructor](../../../05-lampiran/glosarium.md#primary-constructor)** langsung pada tanda kurung deklarasi class maupun struct:

```csharp
public sealed class GudangCabang(string kodeCabang, int kapasitasMaks)
{
    private readonly string _kode = ValidasiKodeHelper.WajibTidakKosong(kodeCabang, nameof(kodeCabang));
    public int KapasitasMaks { get; } = kapasitasMaks > 0
        ? kapasitasMaks
        : throw new ArgumentOutOfRangeException(nameof(kapasitasMaks));
}
```

Di project backend ASP.NET Core modern, primary constructor sangat populer untuk menyuntikkan dependency ke controller dan service (`public class OrderService(IOrderRepository repo, TimeProvider clock)`), sehingga kode bebas pengulangan deklarasi `private readonly` + penugasan di dalam body constructor.

Secara internal di compiler Roslyn, perlakuan terhadap parameter primary constructor bergantung pada bagaimana Anda menggunakannya di dalam class:

1. Jika parameter `kapasitasMaks` hanya dipakai untuk menginisialisasi auto-property `public int KapasitasMaks { get; } = kapasitasMaks ...`, compiler hanya meneruskan parameter itu satu kali di constructor yang dihasilkan dan **tidak mengalokasikan field ekstra tersembunyi** di dalam object heap.
2. Sebaliknya, apabila ada method instance di dalam class yang mengakses langsung nama parameter primary constructor (misalnya `return kapasitasMaks - _stokTersimpan;`), compiler otomatis menyintesis field private tersembunyi yang dapat termutasi (disebut capture) sehingga object Anda diam-diam menyimpan dua salinan nilai yang berbeda bila Anda juga membuat property bernama sama! Karena itu biasakan menyalin parameter primary constructor langsung ke field `private readonly` atau property `{ get; }` lalu gunakan property/field itu di seluruh method.

> [!WARNING]
> **Jebakan:** Parameter pada primary constructor class **tidak otomatis menjadi `readonly`**! Apabila suatu method di dalam class secara tidak sengaja menulis `kapasitasMaks = 999;`, parameter primary constructor tersebut bersifat mutable kecuali Anda menyalinnya ke field `private readonly` atau auto-property hanya-`get` seperti contoh `GudangCabang` di atas. Selain itu, karena parameter primary constructor bisa dipakai di mana saja dalam body, jangan membiarkan parameter mentah belum tervalidasi melewati konstruksi awal tanpa penjagaan.

### Access modifier dan member static

[Access modifier](../../../05-lampiran/glosarium.md#access-modifier) menetapkan batas enkapsulasi dari level sebuah member hingga level assembly (`.dll`):

| Access modifier | Terlihat oleh siapa? | Skenario umum di ASP.NET Core |
| :--- | :--- | :--- |
| `public` | Kode mana pun yang mereferensikan assembly ini | API service publik, DTO request/response, kontrak interface |
| `private` | Hanya class/struct tempat member dideklarasikan | State internal (`_stokTersimpan`), helper privat validasi |
| `protected` | Class ini beserta seluruh subclass turunannya | Hook extension method di base class |
| `internal` | Semua class di dalam assembly (`.csproj`) yang sama | Implementasi repository internal agar tidak diekspos ke modul lain |
| `file` | Hanya kode di dalam **satu berkas `.cs` yang sama** | Helper internal terisolasi yang aman dari tabrakan nama (C# 11+) |

Sementara itu, modifier **`static`** mengaitkan field, property, atau method ke definisi class itu sendiri, bukan ke tiap objek instance. Gunakan `static` untuk tiga tujuan yang bersih: konstanta shared tidak berubah (`IdCulture`), utility function murni tanpa state, serta **static factory method** seperti `GudangCabang.BuatGudangSemarang()` yang memberi nama ekspresif dan boleh melakukan registrasi/validasi sebelum mengembalikan instance.

> [!IMPORTANT]
> **Di production:** Jangan pernah menyimpan data request pengguna atau state mutable transaksi di dalam field `static` (misalnya `public static List<Item> KeranjangSaatIni;`) di aplikasi web ASP.NET Core! Seluruh HTTP request paralel berjalan di thread berbeda di atas satu instance proses yang sama, sehingga field `static` mutable seketika menjadi sumber race condition dan kebocoran data lintas pengguna. Batasi `static` untuk konstanta, logger/culture readonly, atau dependency stateless.

### Struct vs Class dan pengantar Record

Memahami perbedaan fundamental alokasi memori antara `class`, `struct`, dan `record` membedakan developer C# pemula dari senior backend engineer:

1. **`class` (reference type)**: objek selalu hidup di heap; variabel hanya memegang pointer referensi 8 byte (pada arsitektur 64-bit). Penugasan `b = a` menyalin referensinya saja sehingga mutasi lewat `b` mengubah objek `a`. Operator `==` secara default membandingkan apakah dua variabel menunjuk objek yang sama persis di memori (reference equality).
2. **`struct` / `readonly record struct` (value type)**: data disimpan langsung inline di dalam stack frame method atau tertanam utuh di dalam elemen array / field class induk tanpa header object heap terpisah maupun beban garbage collector! Saat melakukan `b = a` atau `paketSalin = paketAsal with { TinggiCm = 50 }`, seluruh nilainya disalin utuh sehingga mutasi atau salinan `with` sama sekali terpisah dari variabel asal. Batasi `struct` untuk tipe data kecil imutabel (`<= 16–24 byte`, misalnya koordinat, `DimensiPaket`, `DateOnly`) karena menyalin struct berukuran raksasa berulang-ulang di parameter method justru lebih berat daripada melewatkan referensi 8 byte!
3. **`record` / `record class` (reference type imutabel berbasis nilai)**: hadir sejak C# 9 sebagai pembawa data (value object dan DTO) yang otomatis menghasilkan perbandingan **value equality** pada `Equals`, `GetHashCode`, dan operator `==` (`p1 == p2` bernilai `true` jika seluruh properti berpadanan sama meskipun dua instance berbeda di heap!), metode `ToString()` informatif, dekonstruksi, serta ekspresi **`with`** (`p1 with { Harga = 2_200_000m }`) untuk menciptakan salinan baru dengan satu dua perubahan tanpa merusak objek asli.

Tabel berikut memandu keputusan memilih tipe pembentuk model domain dan DTO pada backend .NET 10:

| Pilihan tipe C# | Lokasi penyimpanan | Semantik salinan `b = a` | Operator `==` default | Kapan paling ideal di ASP.NET Core |
| :--- | :--- | :--- | :--- | :--- |
| `class` / `sealed class` | Managed heap | Salin pointer referensi (mutasi memengaruhi alias) | Identitas referensi memori | Entity beridentitas (Order, Gudang), service DI, repository |
| `record` (`record class`) | Managed heap | Salin pointer referensi (disarankan imutabel penuh) | Kesetaraan nilai tiap properti (`Equals`) | DTO API, Event domain, Value Object berukuran sedang/besar |
| `readonly record struct` | Inline (stack / embedded) | Salin seluruh nilai field independen | Kesetaraan nilai tiap properti (`IEquatable<T>`) | Value Object super kecil imutabel (`DimensiPaket`, koordinat, `<= 16–24` byte) |
| `struct` mutable biasa | Inline (stack / embedded) | Salin seluruh nilai field independen | Nilai field (refleksi bila tanpa override) | Hampir selalu hindari — rawan bug defensive copy tersembunyi |

Perhatikan juga aspek performa boxing: saat Anda menyimpan `readonly record struct DimensiPaket` di dalam `List<DimensiPaket>` atau `Dictionary<string, DimensiPaket>`, generics di .NET tidak melakukan boxing ke heap karena JIT menghasilkan implementasi terspesialisasi untuk value type — hanya bila `struct` diubah ke `object` atau interface tak bergenerik barulah terjadi alokasi box ke heap!

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada C# 14 (.NET 10), keyword kontekstual **`field`** dan fitur **extension members** menjadi terobosan harian yang paling terasa di pemodelan OOP: Anda tidak perlu lagi menciptakan puluhan field backing bernama `_nama`, `_harga`, `_stok` hanya untuk menyisipkan satu baris validasi di `set`, sekaligus menghindari kebingungan scoping antara parameter primary constructor dengan property validasi yang sama.

---

## Praktik

Pada proyek `kode/model-inventori/` milik **PT Jati Rekaan Furnitama**, kita menggabungkan seluruh pilar OOP bagian 1 ke dalam satu domain model konsisten yang dikompilasi di .NET 10 (`<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`).

File konfigurasi proyek `kode/model-inventori/ModelInventori.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.Oop1.ModelInventori</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Berikut implementasi lengkap model di `ModelGudang.cs` (mencakup modifier `file`, `required init`, keyword `field` C# 14, primary constructor, static factory, `readonly record struct`, dan `record`) serta program demonstrasi `Program.cs`:

```csharp
// File: model-inventori/ModelGudang.cs
using System.Globalization;

namespace Belajar.Oop1.ModelInventori;

// Class helper dengan access modifier 'file' hanya terlihat di berkas ini
file static class ValidasiKodeHelper
{
    public static string WajibTidakKosong(string nilai, string namaParam)
    {
        if (string.IsNullOrWhiteSpace(nilai))
        {
            throw new ArgumentException($"{namaParam} tidak boleh kosong.", namaParam);
        }
        return nilai.Trim().ToUpperInvariant();
    }
}

// Object initializer dengan modifier required + init agar tidak bisa diubah sesudah inisialisasi
public sealed class PesananHeader
{
    public required string Nomor { get; init; }
    public required string Pemesan { get; init; }
    public string Catatan { get; init; } = "Standar";
}

// Property menggunakan contextual keyword 'field' C# 14 + class reference semantics
public sealed class ItemHargaProduk
{
    public static readonly CultureInfo IdCulture = CultureInfo.GetCultureInfo("id-ID");

    public string Sku { get; }

    public decimal HargaSatuan
    {
        get => field;
        set
        {
            if (value < 0m)
            {
                throw new ArgumentOutOfRangeException(nameof(value), "Harga satuan tidak boleh negatif.");
            }
            field = value;
        }
    }

    public ItemHargaProduk(string sku, decimal hargaAwal)
    {
        Sku = ValidasiKodeHelper.WajibTidakKosong(sku, nameof(sku));
        HargaSatuan = hargaAwal;
    }

    public string FormatHarga() => string.Format(IdCulture, "Rp {0:N0}", HargaSatuan);
}

// Primary constructor (C# 12+) + enkapsulasi state private + static member
public sealed class GudangCabang(string kodeCabang, int kapasitasMaks)
{
    private static int _jumlahInstance;

    private readonly string _kode = ValidasiKodeHelper.WajibTidakKosong(kodeCabang, nameof(kodeCabang));
    private int _stokTersimpan;

    public string Kode => _kode;
    public int KapasitasMaks { get; } = kapasitasMaks > 0
        ? kapasitasMaks
        : throw new ArgumentOutOfRangeException(nameof(kapasitasMaks), "Kapasitas harus > 0.");

    public int StokTersimpan => _stokTersimpan;

    public static int TotalGudangDibuat => _jumlahInstance;

    public static GudangCabang BuatGudangSemarang()
    {
        _jumlahInstance++;
        return new GudangCabang("SMG-01", 100);
    }

    public bool TryMasukStok(int jumlah)
    {
        if (jumlah <= 0 || _stokTersimpan + jumlah > KapasitasMaks)
        {
            return false;
        }
        _stokTersimpan += jumlah;
        return true;
    }

    public bool TryKeluarkanStok(int jumlah)
    {
        if (jumlah <= 0 || jumlah > _stokTersimpan)
        {
            return false;
        }
        _stokTersimpan -= jumlah;
        return true;
    }
}

// Struct vs Class: readonly record struct bertipe nilai (copy semantics, bebas mutasi bersama)
public readonly record struct DimensiPaket(int PanjangCm, int LebarCm, int TinggiCm)
{
    public int VolumeCm3 => PanjangCm * LebarCm * TinggiCm;
}

// Pengantar record class: kesetaraan berbasis nilai & non-destructive mutation 'with'
public sealed record KatalogProduk(string Sku, string Nama, decimal Harga);
```

```csharp
// File: model-inventori/Program.cs
using Belajar.Oop1.ModelInventori;

Console.WriteLine("=== PT Jati Rekaan Furnitama — OOP 1: Class, Object & Encapsulation ===");

// 1. Object initializer + required init
PesananHeader header = new()
{
    Nomor = "PO-2026-01",
    Pemesan = "Showroom Semarang"
};
Console.WriteLine($"Header={header.Nomor}, Pemesan={header.Pemesan}, Catatan={header.Catatan}");

// 2. C# 14 'field' property validation & reference semantics pada class
ItemHargaProduk kursi = new("jati-krs-01", 850_000m);
ItemHargaProduk aliasKursi = kursi;
aliasKursi.HargaSatuan = 900_000m; // Mengubah lewat alias ikut memengaruhi 'kursi' (class = reference type)

bool tolakHargaNegatif = false;
try
{
    kursi.HargaSatuan = -10_000m;
}
catch (ArgumentOutOfRangeException)
{
    tolakHargaNegatif = true;
}
Console.WriteLine($"Class alias harga={kursi.FormatHarga()} | Tolak negatif={tolakHargaNegatif}");

// 3. Primary constructor + enkapsulasi & static factory
GudangCabang gudang = GudangCabang.BuatGudangSemarang();
bool masukOk = gudang.TryMasukStok(45);
bool overKapasitas = gudang.TryMasukStok(70);
bool keluarOk = gudang.TryKeluarkanStok(15);
Console.WriteLine(
    $"Gudang={gudang.Kode} (dibuat={GudangCabang.TotalGudangDibuat}): masuk={masukOk}, over={overKapasitas}, keluar={keluarOk}, sisa={gudang.StokTersimpan}");

// 4. Struct (value copy) vs Record (value equality + with)
DimensiPaket paketAsal = new(100, 60, 40);
DimensiPaket paketSalin = paketAsal with { TinggiCm = 50 };
Console.WriteLine($"Struct asal={paketAsal.VolumeCm3} cm3 | salin={paketSalin.VolumeCm3} cm3");

KatalogProduk p1 = new("JATI-MJA-02", "Meja Makan Jati", 2_450_000m);
KatalogProduk p2 = new("JATI-MJA-02", "Meja Makan Jati", 2_450_000m);
KatalogProduk pPromo = p1 with { Harga = 2_200_000m };
Console.WriteLine(
    $"Record p1==p2: {p1 == p2} | Promo={string.Format(ItemHargaProduk.IdCulture, "Rp {0:N0}", pPromo.Harga)}");
```

Jalankan dengan `dotnet run --project .\kode\model-inventori\ModelInventori.csproj` (atau `pwsh -NoProfile -File .\kode\uji.ps1`). Output persis yang tercetak adalah:

```text
=== PT Jati Rekaan Furnitama — OOP 1: Class, Object & Encapsulation ===
Header=PO-2026-01, Pemesan=Showroom Semarang, Catatan=Standar
Class alias harga=Rp 900.000 | Tolak negatif=True
Gudang=SMG-01 (dibuat=1): masuk=True, over=False, keluar=True, sisa=30
Struct asal=240000 cm3 | salin=300000 cm3
Record p1==p2: True | Promo=Rp 2.200.000
```

Perhatikan keselarasan bukti perilaku tipe pada output tersebut: mengubah `aliasKursi.HargaSatuan = 900_000m` ikut mengubah objek `kursi` karena keduanya mereferensikan instance class yang sama di heap; menyalin `paketAsal with { TinggiCm = 50 }` pada `readonly record struct` menghasilkan volume independen `300000 cm3` tanpa mengganggu `paketAsal` (`240000 cm3`); dan dua instance terpisah `record KatalogProduk` dengan nilai identik langsung bernilai `True` ketika dibandingkan lewat `p1 == p2`.

---

## Konvensi & best practice production

1. **Tandai class bisnis dengan `sealed` secara default kecuali memang didesain sebagai base class untuk inheritance.** Selain mencegah subclass liar yang mem-bypass invariant, JIT compiler RyuJIT di .NET 10 mampu melakukan devirtualisasi pemanggilan method pada class `sealed` sehingga eksekusi sedikit lebih cepat.
2. **Lindungi DTO dan command object memakai `required` dan `init` agar wajib lengkap saat konstruksi dan imutabel sesudahnya.** Gunakan `record` (`public sealed record ...`) untuk pembawa data API, DTO mapping, serta value object ringkas.
3. **Pakai modifier `private` pada seluruh field penyimpan state mutabel dan hanya ubah melalui method domain yang menjamin invariant.** Jangan membuat public setter kosong hanya demi mempermudah binding library yang seharusnya dibaca ke DTO terpisah.
4. **Gunakan contextual keyword `field` C# 14 saat satu property membutuhkan validasi setter/getter lokal**, dan hindari mengotori scope class dengan backing field manual yang masih bisa dimodifikasi langsung oleh method lain secara diam-diam.
5. **Simpan state `struct` sebagai `readonly record struct` yang kecil (`<= 24 byte`)**; jika struct menyimpan field mutabel yang bisa dimodifikasi saat masuk ke `List<T>` atau dictionary, salinan nilai tersembunyi (defensive copy) sering membungkam update yang Anda kira sudah terjadi!

---

## Kesalahan umum (anti-pattern)

1. **Anemic domain model dengan public setter terbuka untuk semua property bisnis.** Bila setiap entity punya `public int Stok { get; set; }` terbuka tanpa penjagaan, validasi cepat atau lambat terlewat di salah satu handler baru sehingga stok bisa menjadi `-3`.

```csharp
// Pseudo-code (salah — siapa pun bisa menyetel stok negatif maupun melebihi kapasitas)
public class GudangAnemic
{
    public string Kode { get; set; } = string.Empty;
    public int Stok { get; set; }
}
```

2. **Mengira `struct` selalu "lebih cepat daripada `class`" tanpa memeriksa ukurannya atau sifat mutabilitasnya.** Membuat `struct` mutabel berisi 15 field besar lalu melewatkannya ke 10 panggilan method memaksa CPU menyalin puluhan hingga ratusan byte berkali-kali di stack (jauh lebih lambat daripada meneruskan pointer 8 byte!). Lebih buruk lagi, memanggil method pengubah pada elemen struct yang diakses dari `IList<MyStruct>` atau `Dictionary` hanya mengubah **salinan sementara** yang langsung dibuang begitu ekspresi selesai!
3. **Mengembalikan referensi `List<T>` internal langsung lewat property `public List<string> Riwayat { get; }`.** Meskipun property hanya punya `get`, pemanggil di luar tetap bisa melakukan `gudang.Riwayat.Clear()` atau `.Add(...)` dan merusak catatan audit gudang! Kembalikan `IReadOnlyList<string>` yang membungkus `AsReadOnly()` atau salinan baru.
4. **Menyimpan state request di field `static` untuk "menghemat parameter".** Di aplikasi web multi-thread, data satu pengguna seketika tertimpa atau terbaca oleh pengguna lain yang request-nya masuk bersamaan.

---

## Di dunia nyata

Dalam layanan manajemen inventori **PT Jati Rekaan Furnitama**, entity domain inti seperti `GudangCabang` memodelkan state krusial (kapasitas maksimum rak dan stok fisik tersedia) di balik field `private` agar transaksi masuk dan keluar barang wajib melalui `TryMasukStok` serta `TryKeluarkanStok` — menjamin saldo stok tidak pernah negatif meskipun puluhan worker gudang memanggil endpoint serentak. Untuk informasi paket ukuran kecil yang sering dialokasikan ribuan kali dalam kalkulator ongkos kirim per rute truk, tipe ukuran dimodelkan memakai `readonly record struct DimensiPaket` supaya zero-allocation terhadap heap dan tidak memicu garbage collection berkali-kali.

Sementara itu, kontrak API antara controller ASP.NET Core dan client frontend seluruhnya memakai `sealed record` atau class ber-property `required` + `init` untuk DTO permintaan pembuatan pesanan baru (`PesananHeader`). Apabila ada pengembang baru menambahkan field wajib `GudangTujuanId` pada command DTO tersebut dengan modifier `required`, compiler C# langsung membunyikan error pada seluruh test maupun call-site pemanggil yang terlupa mengisinya sebelum kode sempat berjalan di staging! Pada lapisan persistensi database EF Core maupun Dapper, pemisahan antara domain entity terenkapsulasi (`GudangCabang`) yang memegang method pengubah state serta `record` proyeksi baca-saja memastikan mapping query read-only tidak pernah menanggung beban pelacakan perubahan state yang tidak diperlukan.

---

## Latihan

Selesaikan keempat latihan berikut untuk domain **PT Jati Rekaan Furnitama**, lalu uji seluruhnya secara otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Property required/init, keyword field C# 14, dan object initializer

Buat file single-file `solusi/latihan-1/PropertyDanFieldCSharp14.cs` berisi class `ProdukBaru` dengan property `required string Kode { get; init; }` dan property `decimal Harga` yang memakai keyword `field` C# 14 untuk melempar `ArgumentOutOfRangeException` saat diberi nilai negatif.

- *Kriteria selesai:* Program mencetak `Produk=KRS-01 | Harga=Rp 750.000 | Tolak=True` dan lolos dijalankan lewat `dotnet run .\solusi\latihan-1\PropertyDanFieldCSharp14.cs`.

### Latihan 2 · Primary constructor, encapsulation stok, dan static counter

Buat proyek `solusi/latihan-2/EnkapsulasiGudangPrimaryCtor.csproj` dengan class `GudangMini(string kode, int kapasitas)` yang mengekspos static factory `Buat(...)` plus counter jumlah instance, serta method `Masuk(int qty)` yang menolak penambahan bila melebihi kapasitas.

- *Kriteria selesai:* Memasukkan `35` ke kapasitas `50` lalu mencoba memasukkan `30` mencetak tepat `Gudang=SMG-02, Stok=35, Overditolak=True, TotalInstance=1`.

### Latihan 3 · Perbedaan nyata Struct (value copy) vs Class (reference) vs Record

Buat proyek `solusi/latihan-3/StructVsClassDanRecord.csproj` yang membuktikan salinan `struct BeratStruct` bersifat independen ketika dimodifikasi, alias `class KotakClass` memengaruhi instance asli, dan `record TagRecord("JATI-01", 2)` memiliki kesetaraan nilai `==` bernilai `True`.

- *Kriteria selesai:* Output mencetak persis `StructAsalBerat=10 vs Salin=25 | ClassAsal=99 | RecordSama=True`.

### Latihan 4 · CLI validator invariant konstruksi ItemInventori

Buat aplikasi CLI `solusi/latihan-4/InventoriCli.csproj` dengan class `ItemInventori(string sku, int stok)` yang menolak SKU kosong maupun stok `< 0` via exception konstruksi serta mengembalikan exit code `2` saat argumen gagal validasi.

- *Kriteria selesai:* Argumen `'JATI-LMR-03' '12'` mencetak `INVENTORI_OK sku=JATI-LMR-03 stok=12` (exit `0`), dan `'JATI-LMR-03' '-5'` keluar dengan exit code `2`.

---

## Ringkasan

- Gunakan **class** terenkapsulasi untuk menjaga invariant domain di balik field `private` serta hanya mengekspos operasi bisnis yang sah, dan tandai class dengan **`sealed`** secara default.
- Manfaatkan **`required`**, **`init`**, **object initializer**, serta keyword **`field` C# 14** agar property memiliki validasi ketat tanpa boilerplate backing field yang bocor di dalam class.
- Pilih **primary constructor** untuk menyuntikkan dependency ringkas di service, sambil memastikan parameter konstruksi divalidasi dan tidak termutasi liar.
- Bedakan **`readonly record struct`** (value type kecil imutabel bebas alokasi heap) vs **`record`** (reference type data carrier imutabel dengan value equality dan ekspresi `with`) vs **`class`** (entitas beridentitas).
- Jangan pernah menaruh state request/transaksi mutable pada field **`static`** di aplikasi web multi-thread.

---

## Referensi resmi

- [Classes, Structs, and Records (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/)
- [Properties & field contextual keyword (C# 14 Reference)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/properties)
- [Primary Constructors (C# Language Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/whats-new/tutorials/primary-constructors)
- [Access Modifiers (C# Reference)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/access-modifiers)
- [Choosing Between Class and Struct (.NET Framework Design Guidelines)](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/choosing-between-class-and-struct)

---

← [06 · String, tanggal-waktu, angka & uang](../06-string-tanggal-waktu-angka-dan-uang/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [08 · OOP 2: inheritance, polymorphism & interface](../08-oop-inheritance-polymorphism-dan-interface/README.md) →
