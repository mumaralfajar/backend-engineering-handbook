<!-- status:draft -->
# Modul 08 · OOP 2: inheritance, polymorphism & interface

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Menerapkan [inheritance](../../../05-lampiran/glosarium.md#inheritance) menggunakan constructor chaining `: base(...)` serta membedakan perilaku keyword [virtual](../../../05-lampiran/glosarium.md#virtual), `override`, [sealed](../../../05-lampiran/glosarium.md#sealed), dan jebakan `new` method hiding pada model logistik **PT Jati Rekaan Furnitama**.
2. Memilih secara sadar antara [abstract class](../../../05-lampiran/glosarium.md#abstract-class) sebagai kerangka implementasi parsial vs [interface](../../../05-lampiran/glosarium.md#interface) lengkap dengan [default interface method](../../../05-lampiran/glosarium.md#default-method).
3. Menggunakan [polymorphism](../../../05-lampiran/glosarium.md#polymorphism) secara idiomatis sekaligus menerapkan prinsip [composition over inheritance](../../../05-lampiran/glosarium.md#composition-over-inheritance) untuk menyusun service ASP.NET Core yang mudah diperluas dan diuji.
4. Meng-override method warisan `System.Object` (`Equals`, `GetHashCode`, `ToString`) serta `IEquatable<T>` secara konsisten agar key custom bekerja akurat di `HashSet<T>` dan `Dictionary<TKey, TValue>`.

---

## Konsep

Setelah enkapsulasi di Modul 07 melindungi kondisi dalam masing-masing objek, tantangan arsitektur berikutnya adalah bagaimana berbagai variasi layanan dapat berbagi kontrak yang sama tanpa menghasilkan kode duplikat `switch (jenisKurir)` di seluruh sistem. Dalam pengiriman mebel **PT Jati Rekaan Furnitama**, tersedia layanan ekspedisi reguler, kargo kilat, hingga armada pengiriman internal gudang — ketiganya punya rumus biaya dan cara pencatatan audit berbeda, namun modul kasir cukup memanggil kontrak seragam untuk menghitung total ongkos kirim.

C# mewarisi disiplin OOP yang ketat namun sangat praktis untuk server production: tidak mengizinkan pewarisan berganda antar class (single class inheritance), mewajibkan developer menyatakan izin override secara eksplisit (`virtual`/`override`) agar subclass tidak membajak perilaku base class tanpa sengaja, serta mendorong penggabungan perilaku lewat `interface` + Dependency Injection daripada menumpuk pohon class warisan lima tingkat ke bawah.

### Analogi pengiriman di PT Jati Rekaan Furnitama

Bayangkan divisi ekspedisi **PT Jati Rekaan Furnitama**:

- **`PengirimanBase` (`abstract class`)** ibarat formulir Surat Jalan dasar yang memuat kolom wajib resi dan berat (`KodeResi`, `BeratKg`), rumus standar biaya packing kayu (`virtual decimal BiayaPacking() => 25_000m`), dan baris kosong wajib diisi tiap cabang (`abstract decimal BiayaDasar()`). Anda tidak bisa menerbitkan pengiriman mentah bertipe `PengirimanBase`; harus turun ke bentuk konkretnya.
- **`PengirimanEkspedisi` (`sealed override`) & `PengirimanKargoKilat` (`sealed class`)** ibarat SOP ekspedisi antar kota yang menaikkan ongkos packing khusus (`sealed override BiayaPacking() => 50_000m`) dan mengunci agar anak unit di bawahnya lagi tidak mengubah standar packing tersebut, lalu kargo kilat disegel (`sealed class`) sebagai implementasi akhir.
- **`IKalkulatorTarif` (`interface`) + `LayananPengiriman` (composition)** ibarat sistem sambungan standar truk logistik: daripada memaksa `LayananPengiriman` menjadi turunan `PengirimanDaratDenganAuditDenganNotifikasi` lewat pewarisan berantai yang kaku, `LayananPengiriman` **memiliki (has-a)** satu `IKalkulatorTarif` dan satu `IPencatatAudit` yang disuntikkan lewat primary constructor sehingga komponen tarif maupun logger bisa ditukar kapan saja.

### Inheritance, base, virtual, override, sealed, dan jebakan hiding

Di C#, semua tipe kecuali `object` mewarisi tepat satu base class (atau `System.Object` secara implisit). Ketika membuat subclass via `: BaseClass(...)`, constructor turunan memanggil `: base(...)` agar field serta validasi invariant milik induk terpasang lebih dulu sebelum state turunan diinisialisasi.

Hal terpenting yang membedakan C# dari Java adalah **method di C# bersifat non-virtual secara default**! Anda harus merancang pewarisan secara sadar melalui empat keyword pengatur berikut:

1. **`virtual`**: dipasang di base class untuk memberi izin eksplisit kepada turunan mengubah perilakunya.
2. **`override`**: dipasang di subclass untuk mengganti implementasi `virtual` atau `abstract` induknya. Saat method dipanggil via variabel bertipe base class (`PengirimanBase p = new PengirimanKargoKilat(...)`), CLR memilih method milik instance runtime sesungguhnya (dynamic dispatch / polymorphism).
3. **`sealed override` dan `sealed class`**: `sealed override` menghentikan kemampuan subclass lebih bawah menimpa method spesifik tersebut, sedangkan `sealed class` mengunci seluruh class supaya tidak dapat diwarisi siapa pun lagi — memberi kepastian invariant sekaligus mengizinkan compiler JIT RyuJIT melakukan optimasi devirtualisasi.
4. **`new` (method hiding — hindari di kode baru!)**: apabila Anda menulis method bernama sama dengan milik induk tanpa `override` (lalu menempelkan keyword `new` demi membungkam warning compiler CS0108), Anda **tidak sedang melakukan overriding**! Method tersebut dipanggil berdasarkan **tipe variabel compile-time**, bukan instance objek aktual di memori — sehingga pemanggilan melalui `BasisDiskon pol = new DiskonHiding();` akan mengeksekusi method lama milik `BasisDiskon` dan bukan milik `DiskonHiding`!

Bagaimana mekanisme pemanggilan `override` bekerja di memori CLR? Setiap tipe class di .NET memiliki tabel alamat fungsi bernama **Virtual Method Table (vtable)**. Ketika `p.BiayaDasar()` dipanggil lewat referensi abstrak `PengirimanBase`, CLR membaca pointer tipe di header objek lalu melompat ke slot indeks `BiayaDasar` milik class aktualnya (`PengirimanKargoKilat` atau `PengirimanEkspedisi`). Sebaliknya, pada class ber-modifier `sealed`, compiler JIT RyuJIT sering membuktikan di runtime bahwa tidak ada implementasi turunan lain sehingga lompatan tabel vtable langsung dihilangkan dan method di-inline ke dalam loop pemanggil untuk meniadakan overhead panggilan.

### Abstract class vs interface dan Default Interface Method

Pertanyaan desain paling klasik adalah kapan mendefinisikan `abstract class` dan kapan memilih `interface`. Meski keduanya tidak bisa langsung di-`new`, perbedaan struktur dan kegunaannya di arsitektur backend .NET 10 sangat tegas:

| Dimensi perbandingan | `abstract class` (`PengirimanBase`) | `interface` (`IKalkulatorTarif`) |
| :--- | :--- | :--- |
| Hubungan semantik | "Adalah variasi dari" (**is-a**) dalam satu keluarga inti | "Mampu melakukan" (**can-do**) lintas keluarga class berbeda |
| State & constructor | Boleh punya instance field, primary constructor, dan invariant bersama | Tidak boleh menyimpan instance field maupun constructor |
| Jumlah pewarisan | Maksimal **1** class induk saja | Sebuah class/struct boleh mengimplementasikan **banyak** interface |
| Default method (DIM) | Method konkret atau `virtual` biasa di dalam abstract class | Mendukung body default (`string LabelStandar(...) => ...`) sejak C# 8 |
| Kecocokan DI & Unit Test | Kurang fleksibel untuk mocking / lintas modul berbeda | Kontrak utama Dependency Injection dan Test Doubles di ASP.NET Core |

Kapan memakai **Default Interface Method (DIM)** seperti `string LabelStandar(decimal beratKg) => ...` pada `IKalkulatorTarif`? Kegunaan utamanya adalah **menambahkan kemampuan baru tanpa memecah kompatibilitas balik** (backward compatibility) di library atau package bersama: seluruh implementasi lama tetap terkompilasi tanpa dipaksa langsung menulis method baru tersebut, sekaligus tetap diizinkan men-override-nya bila butuh format khusus. Perlu diingat satu nuansa sintaks penting: method default di interface hanya langsung terlihat saat dipanggil melalui **referensi bertipe interface-nya** (`IKalkulatorTarif asIface = kurir; asIface.LabelStandar(...)`), bukan otomatis terlihat via variabel bertipe konkret `KurirInternalJati` jika class konkret tidak menuliskannya ulang!

Selain default method, C# juga mendukung **Explicit Interface Implementation** ketika sebuah class mengimplementasikan dua interface berbeda (misalnya `IKalkulatorTarif` dan `IAuditProvider`) yang kebetulan memiliki method dengan nama dan parameter identik. Dengan menulis `string IKalkulatorTarif.AmbilKode() => ...` tanpa modifier akses `public`, Anda memecahkan konflik nama di dalam class yang sama — dan method tersebut hanya bisa dipanggil sesudah variabel di-cast ke interface bersangkutan, persis seperti mekanisme pemanggilan DIM di atas.

### Polymorphism dan prinsip Composition Over Inheritance

[Polymorphism](../../../05-lampiran/glosarium.md#polymorphism) mengizinkan sekumpulan kode memproses berbagai tipe turunan ataupun implementasi lewat satu kontrak tunggal tanpa `if/else` pengecekan tipe manual (`foreach (PengirimanBase p in antrean) { p.TotalTagihan(); }`). Namun, memaksakan semua variasi fitur ke dalam hierarki pewarisan tunggal (`extends` / `:`) cepat menciptakan ledakan kombinasi class ("fragile base class problem") yang mustahil dipelihara ketika fitur tumbuh: bayangkan bila harus menyusun `PengirimanKilatDenganAsuransiDenganNotifEmailDanAudit`.

Sebagai gantinya, terapkan **[composition over inheritance](../../../05-lampiran/glosarium.md#composition-over-inheritance)** — inilah nyawa dari pola **Strategy** dan arsitektur **Dependency Injection** ASP.NET Core:

- Pisahkan tiap sumbu variasi perilaku menjadi `interface` kecil yang fokus (**Interface Segregation Principle**): `IKalkulatorTarif` hanya menghitung biaya, sedangkan `IPencatatAudit` hanya merekam log.
- Kelas koordinator seperti `LayananPengiriman(IKalkulatorTarif kalkulator, IPencatatAudit audit)` **mengomposisikan** kedua interface via constructor tanpa mewarisi salah satunya.
- Akibatnya, saat unit test dijalankan, Anda cukup menyisipkan `AuditMemori` tanpa menyentuh database sungguhan, dan mengganti kalkulator kurir pihak ketiga hanya memerlukan class `sealed` baru yang mengimplementasikan `IKalkulatorTarif` tanpa menyentuh maupun mengambil risiko merusak class pengiriman yang sudah mapan!

### Mengawal kontrak Liskov Substitution Principle (LSP) dalam pewarisan

Ketika mendesain `abstract class PengirimanBase`, penting memastikan setiap subclass mematuhi **Liskov Substitution Principle (LSP)**: kode pemanggil yang menerima variabel bertipe `PengirimanBase` harus tetap bekerja benar tanpa perlu mengetahui jenis turunan persisnya. Dalam logika pengiriman **PT Jati Rekaan Furnitama**, LSP melarang dua pelanggaran umum:

1. Subclass tidak boleh **memperketat precondition** di luar aturan induk — misalnya jika `PengirimanBase` menerima berat `> 0m`, `PengirimanKargoKilat` tidak boleh tiba-tiba melempar exception baru untuk berat `5m` kg atau menuntut inisialisasi setter tambahan sebelum `TotalTagihan()` aman dipanggil.
2. Subclass tidak boleh **melemahkan postcondition** maupun mengembalikan nilai tak masuk akal — misalnya mengembalikan `BiayaDasar()` bernilai negatif pada skenario promo gratis sehingga memaksa seluruh pemanggil `TotalTagihan()` memasang pengecekan khusus `if (p is PengirimanPromo)`.

Jika ada satu variasi bisnis yang ternyata melanggar kontrak dasar induk (contoh: paket digital tanpa dimensi berat sama sekali), itu pertanda kuat bahwa entitas tersebut seharusnya tidak memaksa mewarisi `PengirimanBase`, melainkan cukup berbagi `interface` komposisi yang lebih sesuai seperti `IKalkulatorTarif`.

> [!IMPORTANT]
> **Di production:** Gunakan pewarisan class secara sangat hemat — idealnya maksimal satu tingkat saja dari `abstract class` base bila ada state invariant dan alur template bersama. Untuk seluruh variasi logika bisnis, komunikasi HTTP, integrasi payment gateway, dan repository database di ASP.NET Core, selalu pilih `interface` + composition yang di-wire via DI container (`builder.Services.AddScoped<IKalkulatorTarif, KurirInternalJati>()`).

### Method dari System.Object: Equals, GetHashCode, dan ToString

Setiap class di .NET mewarisi tiga method dasar penting dari `System.Object` yang sering kali perlu ditimpa agar tidak terjebak perilaku identitas alamat memori:

1. **`ToString()`**: default-nya hanya mencetak nama penuh class (`Belajar.Oop2.PolimorfismePengiriman.KodeResi`), yang sangat tidak berguna saat muncul di structured log Serilog maupun debugger. Override `ToString()` untuk mencetak representasi ringkas bernilai diagnostik seperti `"SMG-001"`.
2. **`Equals(object? obj)` dan `IEquatable<T>`**: untuk class biasa (selain `record` yang sudah meng-generate otomatis), membandingkan dua instance `new KodeResi("smg", "001")` dan `new KodeResi("SMG", "001")` secara default menghasilkan `false`. Mengimplementasikan `IEquatable<KodeResi>` menghindari boxing serta mempercepat komparasi generik pada `List<KodeResi>.Contains` dan `HashSet<KodeResi>`. Ingat pula bahwa pada `class` biasa (bukan `record`), meng-override `Equals` saja **belum mengubah perilaku operator `==`**, yang tetap membandingkan alamat referensi heap kecuali Anda juga secara eksplisit mendefinisikan ulang `operator ==` dan `operator !=` atau memakai `Equals(...)` / `record`.
3. **`GetHashCode()`**: **aturan besi .NET** menyatakan bahwa dua objek yang mengembalikan `true` pada `Equals` **wajib** menghasilkan nilai integer `GetHashCode()` yang persis sama! Selalu manfaatkan helper modern **`HashCode.Combine(Cabang, Nomor)`** daripada menulis rumus perkalian bilangan prima `hash = hash * 397 ^ ...` secara manual, karena `HashCode.Combine` mengacak distribusi bit secara aman terhadap serangan hash collision sekaligus tahan collision umum. Untuk proyek yang membutuhkan value equality cepat tanpa pewarisan hierarki kompleks, pilihlah `sealed record` atau `readonly record struct` sehingga compiler menuliskan keempat elemen tersebut (`Equals`, `IEquatable<T>`, `GetHashCode`, dan `==`) secara konsisten bebas kelalaian manual.

> [!WARNING]
> **Jebakan:** Jika Anda meng-override `Equals` pada class non-immutable lalu memakai field yang nilainya masih bisa diubah sesudah objek masuk ke `HashSet<KodeResi>` atau sebagai key `Dictionary<KodeResi, decimal>`, posisi hash objek tersebut akan meleset dan elemen tidak akan pernah bisa ditemukan lagi walaupun jelas tersimpan di dalam koleksi! Pastikan properti pembentuk `Equals` dan `GetHashCode` bersifat baca-saja (`get;` atau `init;`).

> [!NOTE]
> **Yang baru di versi berikutnya:** Dalam .NET 9–10 dan C# 14, fitur `sealed` class serta primary constructor mempermudah pola **Strategy Composition** dengan sintaks minimal tanpa boilerplate assignment field, sementara CLR RyuJIT semakin agresif menerapkan Guarded Devirtualization (GDV) sehingga pemanggilan polimorfik lewat `interface` di loop panas ASP.NET Core memperoleh performa yang mendekati pemanggilan langsung tanpa mengorbankan modularitas interface.

---

## Praktik

Pada proyek `kode/polimorfisme-pengiriman/` untuk **PT Jati Rekaan Furnitama**, kita membuktikan langsung seluruh konsep di atas dalam kode C# 14 (.NET 10) yang dikompilasi dengan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`.

Konfigurasi `kode/polimorfisme-pengiriman/PolimorfismePengiriman.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.Oop2.PolimorfismePengiriman</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Implementasi lengkap domain model `ModelPengiriman.cs` dan titik masuk eksekusi `Program.cs`:

```csharp
// File: polimorfisme-pengiriman/ModelPengiriman.cs
using System.Globalization;

namespace Belajar.Oop2.PolimorfismePengiriman;

public interface IKalkulatorTarif
{
    string NamaKurir { get; }
    decimal HitungBiaya(decimal beratKg);

    // Default interface method (C# 8+): implementasi tidak wajib men-override kecuali perlu kustom
    string LabelStandar(decimal beratKg) =>
        string.Format(CultureInfo.GetCultureInfo("id-ID"), "{0}: Rp {1:N0}", NamaKurir, HitungBiaya(beratKg));
}

public interface IPencatatAudit
{
    void Catat(string pesan);
}

public sealed class AuditMemori : IPencatatAudit
{
    private readonly List<string> _entri = [];
    public IReadOnlyList<string> Entri => _entri.AsReadOnly();
    public void Catat(string pesan) => _entri.Add(pesan);
}

// Abstract base class dengan constructor, member abstract wajib, dan virtual opsional
public abstract class PengirimanBase(string kodeResi, decimal beratKg)
{
    public string KodeResi { get; } = !string.IsNullOrWhiteSpace(kodeResi)
        ? kodeResi.Trim().ToUpperInvariant()
        : throw new ArgumentException("Kode resi wajib diisi.", nameof(kodeResi));

    public decimal BeratKg { get; } = beratKg > 0m
        ? beratKg
        : throw new ArgumentOutOfRangeException(nameof(beratKg), "Berat harus > 0 kg.");

    public abstract decimal BiayaDasar();

    // Virtual dapat di-override subclass
    public virtual decimal BiayaPacking() => 25_000m;

    public decimal TotalTagihan() => BiayaDasar() + BiayaPacking();
}

// Subclass menengah mengunci 'sealed override' agar cucu turunan tidak mengubah BiayaPacking lagi
public class PengirimanEkspedisi(string kodeResi, decimal beratKg) : PengirimanBase(kodeResi, beratKg)
{
    public override decimal BiayaDasar() => BeratKg * 12_000m;

    public sealed override decimal BiayaPacking() => 50_000m;
}

// Sealed class menghentikan hierarki inheritance lebih lanjut
public sealed class PengirimanKargoKilat(string kodeResi, decimal beratKg)
    : PengirimanEkspedisi(kodeResi, beratKg)
{
    public override decimal BiayaDasar() => BeratKg * 18_000m + 40_000m;
    // Tidak bisa lagi override BiayaPacking karena sudah 'sealed override' di PengirimanEkspedisi
}

// Jebakan 'new' hiding vs 'override': method 'new' dipanggil berdasarkan tipe variabel statis!
public class BasisDiskon
{
    public virtual string JenisDiskon() => "Dasar";
    public string InfoStatis() => "Basis";
}

public sealed class DiskonHiding : BasisDiskon
{
    public override string JenisDiskon() => "OverrideDinamis";
    public new string InfoStatis() => "HiddenBaru";
}

// Composition over inheritance: menggabungkan perilaku via interface yang disuntikkan
public sealed class KurirInternalJati : IKalkulatorTarif
{
    public string NamaKurir => "Armada-Jati";
    public decimal HitungBiaya(decimal beratKg) => beratKg * 10_000m + 30_000m;
}

public sealed class LayananPengiriman(IKalkulatorTarif kalkulator, IPencatatAudit audit)
{
    public decimal ProsesKirim(string resi, decimal beratKg)
    {
        decimal biaya = kalkulator.HitungBiaya(beratKg);
        audit.Catat($"KIRIM:{resi}:{kalkulator.NamaKurir}:{biaya}");
        return biaya;
    }
}

// Override Equals, GetHashCode, ToString + IEquatable<T> secara konsisten pada class kustom
public sealed class KodeResi(string cabang, string nomor) : IEquatable<KodeResi>
{
    public string Cabang { get; } = cabang.ToUpperInvariant();
    public string Nomor { get; } = nomor.ToUpperInvariant();

    public bool Equals(KodeResi? other) =>
        other is not null && Cabang == other.Cabang && Nomor == other.Nomor;

    public override bool Equals(object? obj) => Equals(obj as KodeResi);

    public override int GetHashCode() => HashCode.Combine(Cabang, Nomor);

    public override string ToString() => $"{Cabang}-{Nomor}";
}
```

```csharp
// File: polimorfisme-pengiriman/Program.cs
using System.Globalization;
using Belajar.Oop2.PolimorfismePengiriman;

CultureInfo id = CultureInfo.GetCultureInfo("id-ID");
Console.WriteLine("=== PT Jati Rekaan Furnitama — OOP 2: Inheritance, Polymorphism & Interface ===");

// 1. Polymorphism via List<PengirimanBase>
IReadOnlyList<PengirimanBase> antrean =
[
    new PengirimanEkspedisi("RESI-01", 10m),
    new PengirimanKargoKilat("RESI-02", 10m)
];
foreach (PengirimanBase p in antrean)
{
    Console.WriteLine(string.Format(id, "{0} ({1:N0} kg): total=Rp {2:N0}", p.KodeResi, p.BeratKg, p.TotalTagihan()));
}

// 2. Override virtual vs method hiding ('new')
BasisDiskon pol = new DiskonHiding();
DiskonHiding konkret = (DiskonHiding)pol;
Console.WriteLine(
    $"Polimorfik override={pol.JenisDiskon()} | 'new' via tipe Basis={pol.InfoStatis()} vs tipe Konkret={konkret.InfoStatis()}");

// 3. Interface default method + composition over inheritance
KurirInternalJati kurir = new();
IKalkulatorTarif asIface = kurir;
Console.WriteLine($"DIM interface={asIface.LabelStandar(12m)}");

AuditMemori audit = new();
LayananPengiriman layanan = new(kurir, audit);
decimal biayaKomposisi = layanan.ProsesKirim("RESI-03", 12m);
Console.WriteLine(string.Format(id, "Komposisi biaya=Rp {0:N0} | log={1}", biayaKomposisi, audit.Entri[0]));

// 4. Object overrides (Equals, GetHashCode, ToString) di HashSet
HashSet<KodeResi> setResi = [new KodeResi("smg", "001"), new KodeResi("SMG", "001")];
Console.WriteLine($"KodeResi HashSet unik={setResi.Count} | ToString={setResi.First()}");
```

Jalankan pengujian otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1` (atau `dotnet run --project .\kode\polimorfisme-pengiriman\PolimorfismePengiriman.csproj`). Output persis yang tercetak adalah:

```text
=== PT Jati Rekaan Furnitama — OOP 2: Inheritance, Polymorphism & Interface ===
RESI-01 (10 kg): total=Rp 170.000
RESI-02 (10 kg): total=Rp 270.000
Polimorfik override=OverrideDinamis | 'new' via tipe Basis=Basis vs tipe Konkret=HiddenBaru
DIM interface=Armada-Jati: Rp 150.000
Komposisi biaya=Rp 150.000 | log=KIRIM:RESI-03:Armada-Jati:150000
KodeResi HashSet unik=1 | ToString=SMG-001
```

Lihat poin bukti eksperimen di atas: baris ketiga menunjukkan secara langsung bahwa ketika variabel bertipe `BasisDiskon` memegang instance `DiskonHiding`, `pol.JenisDiskon()` yang memakai `override` tetap memanggil `'OverrideDinamis'`, sedangkan `pol.InfoStatis()` yang memakai `new` method hiding malah jatuh memanggil `'Basis'`! Sementara di baris terakhir, kedua objek `KodeResi("smg", "001")` dan `KodeResi("SMG", "001")` berhasil disatukan menjadi `1` elemen unik di dalam `HashSet<KodeResi>` berkat konsistensi `Equals` dan `GetHashCode`.

Perhatikan pula dua garis pertama output program tersebut: `PengirimanEkspedisi` memakai `BiayaDasar` 12.000/kg ditambah `BiayaPacking` 50.000 sehingga 10 kg berjumlah `Rp 170.000`, sedangkan `PengirimanKargoKilat` mewarisi `sealed override BiayaPacking()` sebesar `50.000` yang sama tetapi menimpa rumus `BiayaDasar` menjadi `18.000/kg + 40.000` sehingga totalnya tepat `Rp 270.000`. Pada langkah ketiga, pemanggilan `asIface.LabelStandar(12m)` membuktikan bagaimana Default Interface Method tetap dapat dipanggil lewat referensi interface `IKalkulatorTarif` tanpa perlu menduplikasi kode pemformatan Rupiah ke setiap implementasi kurir mitra baru.

Pemisahan antara template pengiriman bertipe `PengirimanBase`, kontrak komposisi `IKalkulatorTarif` beserta `IPencatatAudit`, dan kontrak kesetaraan nilai `KodeResi` memberikan gambaran lengkap bagaimana keempat alat OOP di C# 14 bekerja berdampingan dalam satu aplikasi bersih tanpa saling tumpang tindih. Sebagai aturan praktis memilih antara polymorphism virtual vs `switch` pattern matching: apabila bisnis Anda paling sering menambah **tipe kurir baru** (ekspres, laut, udara), pilih `interface` + polymorphism agar tiap kurir cukup diletakkan di file terpisah tanpa menyentuh router; sebaliknya, bila himpunan variannya tetap namun operasinya terus bertambah, `switch` pattern matching di atas tipe `abstract` lebih ringkas.

---

## Konvensi & best practice production

1. **Dahulukan `interface` dan composition via primary constructor daripada pewarisan class bertingkat.** Komposisi memudahkan penggantian strategi di runtime maupun penyisipan mock/fake dalam unit test tanpa mewarisi state maupun ketergantungan constructor induk yang tidak dibutuhkan.
2. **Deklarasikan class konkret maupun subclass akhir dengan `sealed` kecuali memang sengaja didesain dan didokumentasikan sebagai `abstract` atau `virtual` base class.** Prinsip "Design for inheritance or forbid it" menjaga agar tidak ada kode luar yang memodifikasi asumsi internal secara tidak terduga.
3. **Hindari method hiding memakai keyword `new` pada pewarisan class.** Apabila perilaku method memang dirancang untuk dapat diganti, tandai induknya sebagai `virtual` lalu timpa dengan `override`.
4. **Sertakan `IEquatable<T>` dan `HashCode.Combine(...)` saat meng-override `Equals`/`GetHashCode` pada class beridentitas nilai kustom** — atau lebih sederhana lagi, pakailah `record` bila tidak butuh pewarisan class kompleks.
5. **Jaga aturan Liskov Substitution Principle (LSP)**: subclass tidak boleh melempar exception baru yang tidak terduga atau melemahkan postcondition kontrak induk (misalnya mengembalikan `BiayaDasar()` bernilai negatif padahal kontrak `PengirimanBase` selalu non-negatif).

---

## Kesalahan umum (anti-pattern)

1. **Menggunakan pewarisan class hanya demi meminjam satu-dua method helper ("inheritance for code reuse").** Misalnya membuat `class LayananAuditPdf : DatabaseHelper` hanya agar bisa memanggil method `SimpanLog()`. Ini merusak semantik "is-a" dan mengikat erat `LayananAuditPdf` pada seluruh state internal `DatabaseHelper`. Suntikkan helper atau interface via composition!

```csharp
// Pseudo-code (salah — mewarisi logger hanya untuk memakai method catatnya)
class LayananTarifBuruk : AuditLoggerBase
{
    public decimal Hitung(decimal kg)
    {
        CatatLog("hitung");
        return kg * 10_000m;
    }
}
```

2. **Meng-override `Equals(object? obj)` tanpa meng-override `GetHashCode()`.** Compiler C# langsung mengeluarkan warning CS0659 (yang berbuah error build ketika `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` aktif) karena objek yang setara tetapi ber-hash berbeda langsung merusak `Dictionary` maupun `HashSet`.
3. **Memanggil method `virtual` di dalam constructor base class.** Ketika constructor induk berjalan, constructor subclass belum dieksekusi sama sekali! Akibatnya jika method `override` di subclass membaca property yang baru diinisialisasi oleh constructor subclass, nilainya masih `null` atau `0` dan memicu bug paling sulit dilacak! Hindari memanggil member `virtual` dari dalam constructor.

```csharp
// Pseudo-code (salah — memanggil virtual member sebelum constructor subclass sempat menginisialisasi field-nya)
abstract class PengirimanBahaya
{
    protected PengirimanBahaya() => Console.WriteLine(FormatLabel().Length); // NullReferenceException saat subclass override FormatLabel() memakai field-nya!
    protected virtual string FormatLabel() => "Base";
}
```

4. **Mengisi terlalu banyak logika bisnis rumit ke dalam Default Interface Method (DIM).** DIM cocok untuk adaptor ringan atau backward compatibility; bila logika tersebut memerlukan state atau ketergantungan lain, pindahkan ke helper class komposisi terpisah atau base class abstrak.

---

## Di dunia nyata

Pada sistem pengiriman dan integrasi logistik **PT Jati Rekaan Furnitama**, pengiriman mebel antar pulau harus melayani ekspedisi internal perusahaan, vendor darat, maupun kargo ekspres yang tarif dan aturan packing-nya terus bertambah seiring kerja sama mitra baru. Tim backend mendefinisikan interface tunggal `IKalkulatorTarif` untuk seluruh mitra kurir: ketika manajemen menjalin kontrak baru dengan vendor kargo Sumatra, engineer hanya menambahkan satu class `sealed class KurirSumatra : IKalkulatorTarif` beserta registrasi DI (`builder.Services.AddScoped<IKalkulatorTarif, KurirSumatra>()`, atau keyed services `[FromKeyedServices("SUMATRA")]` di .NET 8–10 untuk memilih beberapa strategi berdasarkan kode wilayah saat runtime!) tanpa menyentuh maupun menguji ulang class `LayananPengiriman` yang sudah teruji stabil di production!

Pemisahan via `IKalkulatorTarif` dan `IPencatatAudit` tersebut juga membuat pipeline CI berjalan cepat: `AuditMemori` menggantikan logger PostgreSQL saat unit test di-run ribuan kali untuk menguji skenario kalkulasi berat mebel, sedangkan implementasi PostgreSQL sesungguhnya cukup di-wire pada lapisan infrastruktur saat deployment atau integration test.

Untuk objek nilai identitas seperti `KodeResi`, pengembang mendefinisikan `IEquatable<KodeResi>`, `Equals`, `GetHashCode`, serta `ToString` yang menormalkan huruf kapital (`"smg-001"` == `"SMG-001"`). Saat sistem rekonsiliasi gudang menarik ribuan manifest pengiriman ke dalam `HashSet<KodeResi>` untuk mendeteksi nomor resi duplikat antar gudang Semarang dan Surabaya, pencocokan langsung berjalan `O(1)` tanpa duplikasi palsu akibat perbedaan huruf besar-kecil maupun format objek identitas default.

---

## Latihan

Selesaikan keempat latihan berikut berdasarkan kasus pengiriman **PT Jati Rekaan Furnitama**, lalu jalankan verifikasi otomatis memakai `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Inheritance abstract class, virtual override, dan sealed override

Buat file single-file `solusi/latihan-1/InheritanceDanSealedOverride.cs` yang memuat `abstract class KurirBase(decimal beratKg)` dengan `abstract decimal OngkosDasar()` dan `virtual decimal BiayaAdmin() => 20_000m`, diturunkan menjadi `KurirReguler` dan `sealed class KurirKilat` (`sealed override BiayaAdmin() => 40_000m`).

- *Kriteria selesai:* Menghitung total untuk `5m` kg mencetak tepat `Reguler=Rp 120.000 | Kilat=Rp 220.000`.

### Latihan 2 · Interface dan Default Interface Method (DIM)

Buat proyek `solusi/latihan-2/InterfaceDanDim.csproj` dengan interface `ITarifKurir` yang memiliki default interface method `FormatLabel(decimal kg)` memformat `"Nama: Rp ..."`, lalu panggil melalui variabel bertipe interface `ITarifKurir kurir = new KurirLokal();`.

- *Kriteria selesai:* Output mencetak persis `DIM Label=Kurir-Lokal: Rp 95.000`.

### Latihan 3 · Composition over inheritance serta Equals/GetHashCode/ToString

Buat proyek `solusi/latihan-3/KomposisiDanEquals.csproj` yang mengomposisikan `ITarif` ke `OrderService` lewat primary constructor serta mendefinisikan `NomorResi` dengan `IEquatable<NomorResi>`, `Equals`, `GetHashCode`, dan `ToString` lalu menyimpannya ke `HashSet<NomorResi>`.

- *Kriteria selesai:* Memasukkan `"jkt", "99"` dan `"JKT", "99"` menghasilkan `TotalKomposisi=Rp 180.000 | SetUnik=1 | ToString=JKT-99`.

### Latihan 4 · Strategi CLI polymorphic tarif kurir

Buat aplikasi CLI `solusi/latihan-4/TarifKurirCli.csproj` yang memetakan argumen mode `REGULER` atau `KILAT` ke implementasi `IPengirimTarif` menggunakan switch expression, menghitung biaya atas argumen `<beratKgPositif>`, dan mengembalikan exit code `2` bila argumen mode tidak dikenal atau berat `<= 0`.

- *Kriteria selesai:* Argumen `'KILAT' '5'` mencetak `TARIF mode=KILAT biaya=140000`, sedangkan `'ROKET' '5'` berhenti dengan kode keluar `2`.

---

## Ringkasan

- Terapkan **`virtual` + `override`** saat perilaku subclass memang dirancang untuk berubah secara polimorfik, dan kunci ekstensi dengan **`sealed`** guna menghindari method hiding (`new`) yang membingungkan.
- Pilih **`abstract class`** saat beberapa tipe turunan erat berbagi state/constructor dasar bersama, dan pilih **`interface`** (beserta default method bila diperlukan untuk backward compatibility) untuk kontrak lintas modul dan Dependency Injection.
- Utamakan **composition over inheritance**: susun service dari interface kecil yang fokus daripada memperpanjang rantai pewarisan class berjenjang.
- Selalu jaga kontrak **`Equals` + `GetHashCode` (`HashCode.Combine`) + `ToString`** secara berpasangan dan gunakan hanya field immutable pembentuk hash.

---

## Referensi resmi

- [Inheritance (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/inheritance)
- [Polymorphism (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/polymorphism)
- [Interfaces & Default Interface Methods (.NET Docs)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/keywords/interface)
- [How to Define Value Equality for a Class or Struct (.NET Docs)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/statements-expressions-operators/how-to-define-value-equality-for-a-type)
- [Knowing When to Use Override and New Keywords (C# Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/knowing-when-to-use-override-and-new-keywords)

---

← [07 · OOP 1: class, object & encapsulation](../07-oop-class-object-dan-encapsulation/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [09 · Error handling](../09-error-handling/README.md) →
