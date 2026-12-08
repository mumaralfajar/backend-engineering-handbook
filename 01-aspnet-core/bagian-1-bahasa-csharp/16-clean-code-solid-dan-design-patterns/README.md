<!-- status:draft -->

# Modul 16 · Clean code, SOLID & design patterns

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menulis kode yang mudah dibaca dan dirawat sesuai prinsip [clean code](../../../05-lampiran/glosarium.md#clean-code): penamaan bermakna, function kecil, serta penerapan tepat [DRY](../../../05-lampiran/glosarium.md#dry), [KISS](../../../05-lampiran/glosarium.md#kiss), dan [YAGNI](../../../05-lampiran/glosarium.md#yagni).
2. Menerapkan lima prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)** (Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion) dalam contoh nyata **PT Jati Rekaan Furnitama**.
3. Memilih dan mengimplementasikan [design pattern](../../../05-lampiran/glosarium.md#design-pattern) Creational ([Factory](../../../05-lampiran/glosarium.md#factory), [Builder](../../../05-lampiran/glosarium.md#builder), serta risiko [Singleton](../../../05-lampiran/glosarium.md#singleton) global), Structural ([Adapter](../../../05-lampiran/glosarium.md#adapter), [Decorator](../../../05-lampiran/glosarium.md#decorator), [Facade](../../../05-lampiran/glosarium.md#facade)), dan Behavioral ([Strategy](../../../05-lampiran/glosarium.md#strategy), [Observer](../../../05-lampiran/glosarium.md#observer), [Template Method](../../../05-lampiran/glosarium.md#template-method), [Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility)).
4. Mengenali bagaimana framework ASP.NET Core memanfaatkan pola tersebut secara langsung, khususnya [Options pattern](../../../05-lampiran/glosarium.md#options-pattern) dan pipeline [middleware](../../../05-lampiran/glosarium.md#middleware) berbasis Chain of Responsibility.
5. Menutup **Bagian I** dengan kemampuan menata kode C# 14 yang modular, teruji, dan siap masuk ke arsitektur web ASP.NET Core 10 pada Bagian II.

---

## Konsep

Menguasai sintaks C# 14, LINQ, pattern matching, dan unit testing xUnit baru setengah jalan menuju perangkat lunak produksi yang tangguh. Tantangan terbesar proyek nyata bukan menulis program 100 baris dari nol, melainkan **merawat serta mengubah kode 50.000 baris selama bertahun-tahun tanpa membuatnya membusuk menjadi spaghetti code**—yakni kondisi ketika mengubah satu aturan diskon di **PT Jati Rekaan Furnitama** memicu tiga bug tak terduga di modul pengiriman, laporan pajak, dan faktur PDF sekaligus.

**[Clean code](../../../05-lampiran/glosarium.md#clean-code)**, prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)**, dan **[design pattern](../../../05-lampiran/glosarium.md#design-pattern)** hadir bukan sebagai teori akademis atau ajang pamer kompleksitas, melainkan kosakata bersama tim rekayasa untuk membatasi dampak perubahan kode (blast radius), menjaga class tetap mudah diuji secara terisolasi, dan memudahkan rekan setim membaca arsitektur hanya dalam hitungan detik.

```
Peta Clean Code, SOLID & Design Patterns PT Jati Rekaan Furnitama (C# 14)
   │
   ├──► Fondasi Clean Code: Penamaan Jelas | Method Pendek | DRY · KISS · YAGNI
   │
   ├──► 5 Pilar SOLID: SRP · OCP · LSP · ISP · DIP (Dependency mengarah ke abstraksi!)
   │
   └──► 3 Keluarga Design Patterns Klasik & Padanannya di ASP.NET Core:
           ├─► Creational : Builder, Factory, Singleton (hati-hati state!) -> Service Lifetime DI
           ├─► Structural : Adapter, Decorator, Facade                    -> HTTP Client Wrapper & Service Facade
           └─► Behavioral : Strategy, Observer, Template Method, Chain    -> Middleware Pipeline & Options
```

### 1. Clean Code: Penamaan, Function Kecil, serta DRY / KISS / YAGNI

Kode jauh lebih sering **dibaca** daripada ditulis. Karena itu, kualitas penulisan harian berawal dari empat kebiasaan paling dasar:
- **Penamaan mengungkap niat (intention-revealing names)**: hindari nama variabel samar seperti `data`, `list2`, `flag`, atau `proses(d)`. Tulislah `pesananSiapKirim`, `tarifPpn`, dan `HitungPotonganGrosir(decimal subtotal)` sehingga pembaca tidak perlu melompat ke isi implementasi hanya untuk menebak arti sebuah variabel. Gunakan `PascalCase` untuk tipe/method/property di C#, `camelCase` untuk variabel lokal dan parameter, serta prefiks `_` hanya untuk private field bila diperlukan.
- **Function pendek dengan tingkat abstraksi tunggal & early return**: daripada menulis satu method 90 baris penuh percabangan `if` bersarang 4 lapis, pakai guard clause (`if (subtotal <= 0m) throw ...;`) di bagian paling atas lalu pecah langkah logis ke helper privat bernama deskriptif.

Selaraskan pula tiga prinsip pengambil keputusan desain berikut agar kode tidak kurang abstraksi maupun terlalu rumit:
1. **[DRY](../../../05-lampiran/glosarium.md#dry) (Don't Repeat Yourself)**: setiap pengetahuan atau aturan bisnis harus punya tepat satu sumber kebenaran (single source of truth). Misalnya rumus pembulatan PPN 11% jangan disalin ke 5 file; satukan di satu layanan. Namun ingat: dua potong kode yang kebetulan mirip sintaksnya saat ini (misalnya validasi panjang SKU vs panjang kode kupon) belum tentu berasal dari konsep bisnis yang sama—jangan memaksakan penyatuan prematur jika aturan evolusinya berbeda!
2. **[KISS](../../../05-lampiran/glosarium.md#kiss) (Keep It Simple, Stupid)**: pilih solusi paling sederhana yang memecahkan masalah saat ini secara akurat. Record immutable 1 baris dan switch expression C# hampir selalu lebih bersih daripada hierarki inheritance lima tingkat untuk kasus sederhana.
3. **[YAGNI](../../../05-lampiran/glosarium.md#yagni) (You Aren't Gonna Need It)**: jangan membangun infrastruktur abstrak kompleks ("siapa tahu nanti kita perlu mendukung 10 mesin database sekaligus!") sebelum kebutuhan bisnis nyatanya benar-benar tiba. Abstraksi spekulatif memperlambat tim setiap hari tanpa jaminan pernah terpakai.

### 2. Lima Prinsip SOLID dengan Contoh Nyata C#

**[SOLID](../../../05-lampiran/glosarium.md#solid)** merupakan akronim lima prinsip desain berorientasi objek yang menjaga kode tetap modular dan ramah unit testing (seperti yang baru Anda latih di Modul 15):

| Huruf | Prinsip | Inti Aturan | Gejala Pelanggaran di Kode C# | Perbaikan Bersih di Modul Ini |
| :--- | :--- | :--- | :--- | :--- |
| **S** | **Single Responsibility (SRP)** | Satu class hanya memiliki satu alasan untuk berubah | Satu class `OrderManager` menghitung pajak, format PDF, kirim SMTP, sekaligus query SQL | Memisahkan `IStrategiDiskon`, `ILayananKirim`, dan `FasadCheckoutFurnitama` |
| **O** | **Open/Closed (OCP)** | Terbuka untuk ekstensi perilaku baru, tertutup terhadap modifikasi kode lama yang stabil | Blok raksasa `if (tier == "A") ... else if (tier == "B") ...` disebar di berbagai file | Menambah implementasi baru `IStrategiDiskon` (`DiskonVip`) tanpa mengubah pemanggil |
| **L** | **Liskov Substitution (LSP)** | Subtipe harus bisa menggantikan tipe dasarnya tanpa merusak ekspektasi pemanggil | Turunan `BurungUnta : Burung` melempar `NotSupportedException` saat method `Terbang()` dipanggil | Memisahkan kontrak kemampuan secara jujur agar setiap implementasi memenuhi janji interface |
| **I** | **Interface Segregation (ISP)** | Pemanggil tidak boleh dipaksa bergantung pada method interface yang tidak dipakainya | Satu interface gemuk `IRepositorySemua` berisi 18 method baca, tulis, ekspor PDF, dan audit | Memecah menjadi kontrak kecil terfokus seperti `IKatalogDiskon` dan `IPengamatPesanan` |
| **D** | **Dependency Inversion (DIP)** | Modul tingkat tinggi tidak bergantung pada detail tingkat rendah; keduanya bergantung pada abstraksi | `CheckoutService` langsung melakukan `new SmtpClient()` atau `new KurirLamaSdk()` di dalam method | Menerima interface `ILayananKirim` melalui primary constructor (pondasi DI ASP.NET Core) |

Perhatikan kaitan erat **SRP + ISP + DIP** dengan Modul 15 kemarin: alasan `KalkulatorTagihan` dapat diuji memakai stub NSubstitute dan fake dalam puluhan milidetik adalah persis karena kita menerapkan **DIP** (bergantung pada interface `IKatalogDiskon`, bukan implementasi PostgreSQL konkret) dan **ISP** (interface hanya punya satu method relevan)!

### 3. Pola Creational: Factory, Builder, dan Risiko Singleton

Pola Creational mengatur bagaimana objek diciptakan agar pemakai terisolasi dari detail konstruksi yang rumit:
- **[Factory](../../../05-lampiran/glosarium.md#factory)** (`PabrikDiskon.Buat(string tier)`): memusatkan pemetaan nama string konfigurasi/input pengguna (`"VIP"`, `"GROSIR"`) ke instans implementasi `IStrategiDiskon` yang tepat memakai switch expression C# yang ringkas. Pemanggil cukup bekerja dengan interface `IStrategiDiskon` tanpa perlu `new` terpencar.
- **[Builder](../../../05-lampiran/glosarium.md#builder)** (`PembentukPesanan`): ketika sebuah entitas memiliki banyak field opsional atau aturan validasi invariant antar-field (misalnya kode dan pelanggan wajib tidak kosong, subtotal > 0, alamat memiliki nilai default), Builder menyediakan API method chaining berurutan (`.DenganKode(...).UntukPelanggan(...).Bangun()`) yang hanya memproduksi objek immutable `PesananFurnitur` setelah seluruh aturan validasi lulus di `Bangun()`.
- **[Singleton](../../../05-lampiran/glosarium.md#singleton) (dan mengapa wajib berhati-hati!)**: menjamin suatu class hanya punya satu instans global di seluruh aplikasi (`Lazy<T>` di C#). Mengapa pattern Singleton klasik (seperti properti statis `Config.Instans`) sering dianggap anti-pattern bila dipakai sembarangan?
  1. Ia menciptakan **global mutable state tersembunyi**—menyembunyikan dependensi sejati di balik class alih-alih menyatakannya di constructor.
  2. Ia **merusak isolasi unit test paralel**, karena mengubah state singleton pada Test A akan membocori Test B.
  Di backend modern **ASP.NET Core**, Anda hampir **tidak pernah menulis pola static `Instance` Singleton secara manual**; sebaliknya, Anda mendaftarkan class biasa sebagai `AddSingleton<T>()` ke DI Container yang tetap menyuntikkannya secara bersih melalui constructor dan ramah mocking di test! Jika terpaksa memakai state singleton manual, pastikan objeknya **100% immutable atau thread-safe**.

### 4. Pola Structural: Adapter, Decorator, dan Facade

Pola Structural menyusun class dan interface menjadi struktur lebih besar sambil menjaga keluwesan:
- **[Adapter](../../../05-lampiran/glosarium.md#adapter)** (`AdaptorKurirLama`): berperan persis seperti colokan adaptor listrik perjalanan. Saat **PT Jati Rekaan Furnitama** mengintegrasikan library kurir vendor pihak ketiga `KurirLamaSdk` yang method-nya bernama `JadwalkanAntar(string ref, string kota)` dan mengembalikan `int`, kita tidak bisa mengubah kode biner NuGet vendor tersebut. Kita membungkus `KurirLamaSdk` ke dalam `AdaptorKurirLama` yang mengimplementasikan interface aplikasi `ILayananKirim`, menerjemahkan panggilan `KirimBarang(...)` ke SDK lama dan menjaga seluruh kode bisnis tetap bersih dari istilah vendor luar (juga disebut Anti-Corruption Layer di arsitektur domain!).
- **[Decorator](../../../05-lampiran/glosarium.md#decorator)** (`DekoratorLogKirim`): membungkus implementasi `ILayananKirim` di runtime untuk **menambahkan perilaku baru** (pencatatan audit log, caching, atau retry) tanpa menyentuh maupun mewarisi class inti! Anda cukup menyuntikkan `ILayananKirim inti` ke constructor `DekoratorLogKirim : ILayananKirim`, mengeksekusi `inti.KirimBarang(...)`, lalu mencatat lognya. Pola pembungkus berlapis ini jauh lebih lentur daripada inheritance bercabang panjang (composition over inheritance).
- **[Facade](../../../05-lampiran/glosarium.md#facade)** (`FasadCheckoutFurnitama`): menyederhanakan orkestrasi beberapa subsistem (menghitung diskon via `IStrategiDiskon`, menghitung PPN dari `OpsiPajakFurnitama`, mengirim barang lewat `ILayananKirim`, dan menerbitkan event via `PenerbitEventPesanan`) di balik satu pintu method yang bersih: `ProsesCheckout(...)`.

### 5. Pola Behavioral & Penerapannya Langsung di ASP.NET Core

Pola Behavioral mengatur alur komunikasi dan tanggung jawab antar-objek:
- **[Strategy](../../../05-lampiran/glosarium.md#strategy)** (`IStrategiDiskon`): membungkus tiap variasi aturan potongan harga ke class terpisah (`DiskonReguler`, `DiskonGrosir`, `DiskonVip`) sehingga aturan bisa dipilih atau diganti saat runtime sesuai tier pelanggan.
- **[Observer](../../../05-lampiran/glosarium.md#observer)** (`PenerbitEventPesanan` & `IPengamatPesanan`): memutus ketergantungan kaku antara proses checkout inti dengan aksi-aksi lanjutan (kirim struk WhatsApp, update poin loyalitas, kirim telemetry). Subjek penerbit cukup memanggil `TerbitkanCheckout(...)`, dan siapa saja yang mendaftar (`Daftar(...)`) akan menerima notifikasi otomatis. Di .NET modern, konsep ini juga muncul sebagai `IObservable<T>` atau domain event dispatcher (`MediatR`/custom dispatcher).
- **[Template Method](../../../05-lampiran/glosarium.md#template-method)** (`EksporLaporanTemplate`): class induk abstrak menetapkan kerangka alur yang tetap (`Ekspor()` memanggil `FormatHeader()` lalu `AmbilBaris()`), sementara class turunan cukup mengisi langkah variasi spesifik (`AmbilBaris()`).
- **[Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility)** (`MiddlewarePipeline`): meneruskan objek konteks permintaan (`KonteksHttpMini`) melewati rantai beberapa komponen pemrosesan berurutan. Setiap tautan di rantai punya dua opsi: melanjutkan aliran ke tahap selanjutnya dengan memanggil `next()`, **atau melakukan short-circuit** mengembalikan respons langsung (`"HTTP_401"`) apabila syarat otorisasi gagal!

Dua pola langsung yang akan Anda temui sejak hari pertama memakai **ASP.NET Core 10** di Bagian II berakar persis pada prinsip modul ini:
1. **ASP.NET Core Middleware Pipeline = Chain of Responsibility + Decorator**: setiap kali HTTP request masuk ke Kestrel, ia melewati rantai berurutan middleware `UseExceptionHandler` -> `UseAuthentication` -> `UseAuthorization` -> Endpoint Handler. Setiap middleware menerima `(HttpContext ctx, RequestDelegate next)` persis seperti `MiddlewarePipeline` yang kita rangkai dari awal di latihan modul ini!
2. **[Options pattern](../../../05-lampiran/glosarium.md#options-pattern) = SRP + ISP + DI**: alih-alih membaca string mentah `Configuration["Tax:Rate"]` tersebar di 20 file (pelanggaran DRY dan rawan typo string!), ASP.NET Core mengikat bagian konfigurasi JSON ke record/class bertipe kuat seperti `OpsiPajakFurnitama` (`IOptions<OpsiPajakFurnitama>`) yang langsung tervalidasi saat aplikasi menyala.

> [!IMPORTANT]
> **Di production:** Gunakan design pattern untuk **memecahkan masalah perubahan nyata (pain-driven refactoring)**, bukan langsung menjejalkan tujuh pola sekaligus pada hari pertama proyek! Prinsip terbaik tim senior adalah memulai dari kode bersih sederhana (KISS + SRP), lalu berevolusi menuju Strategy, Adapter, atau Decorator begitu muncul kebutuhan variasi kedua/ketiga yang jelas (Rule of Three).

> [!WARNING]
> **Jebakan:** Mewarisi class secara bertingkat demi berbagi sedikit helper kode adalah biang pelanggaran Liskov Substitution Principle dan menghasilkan hierarki rapuh (fragile base class). Ketika suatu komponen butuh kemampuan tambahan seperti logging atau retry, **pilih komposisi via Decorator** (membungkus interface yang sama) daripada membuat subclass bertumpuk seperti `LoggedRetryingKurirService : RetryingKurirService : KurirService`. Selain itu, jauhi global mutable Singleton karena menghancurkan keterujian paralel di xUnit!

> [!NOTE]
> **Yang baru di versi berikutnya:** Di **C# 14 (.NET 10)**, fitur primary constructor pada class maupun struct (`public sealed class FasadCheckoutFurnitama(...)`) dikombinasikan dengan collection expression (`[]`) dan switch expression ringkas membuat implementasi pola seperti Strategy, Factory, Adapter, Decorator, dan Chain of Responsibility menjadi sepertiga lebih pendek dibandingkan sintaks C# lama yang sarat boilerplate constructor dan field privat.

---

## Praktik

Pada latihan utama ini kita merangkai kode nyata **PT Jati Rekaan Furnitama** di folder `01-aspnet-core/bagian-1-bahasa-csharp/16-clean-code-solid-dan-design-patterns/kode/pola-desain/` yang memperlihatkan bagaimana Clean Code, SOLID, Builder, Strategy, Factory, Adapter, Decorator, Facade, Observer, Template Method, Options, dan Middleware Chain of Responsibility bekerja sama secara harmonis.

### Implementasi SOLID & Seluruh Keluarga Design Patterns: `SolidDanPola.cs`

```csharp
// File: pola-desain/SolidDanPola.cs
namespace PolaDesain;

// --- 1. SOLID (SRP, OCP, DIP) + Strategy + Factory ---
public interface IStrategiDiskon
{
    string NamaTier { get; }
    decimal HitungDiskon(decimal subtotal);
}

public sealed class DiskonReguler : IStrategiDiskon
{
    public string NamaTier => "REGULER";
    public decimal HitungDiskon(decimal subtotal) => 0m;
}

public sealed class DiskonGrosir : IStrategiDiskon
{
    public string NamaTier => "GROSIR";
    public decimal HitungDiskon(decimal subtotal) => subtotal >= 5_000_000m ? subtotal * 0.10m : 0m;
}

public sealed class DiskonVip : IStrategiDiskon
{
    public string NamaTier => "VIP";
    public decimal HitungDiskon(decimal subtotal) => decimal.Round(subtotal * 0.15m, 2, MidpointRounding.AwayFromZero);
}

public static class PabrikDiskon
{
    public static IStrategiDiskon Buat(string tier) => tier.ToUpperInvariant() switch
    {
        "GROSIR" => new DiskonGrosir(),
        "VIP" => new DiskonVip(),
        "REGULER" => new DiskonReguler(),
        _ => throw new ArgumentException($"Tier diskon tidak dikenal: {tier}", nameof(tier))
    };
}

// --- 2. Builder (objek immutable tervalidasi) + Options ---
public sealed record OpsiPajakFurnitama(decimal TarifPpn);

public sealed record PesananFurnitur(string KodePesanan, string NamaPelanggan, decimal Subtotal, string AlamatKirim);

public sealed class PembentukPesanan
{
    private string _kode = string.Empty;
    private string _pelanggan = string.Empty;
    private decimal _subtotal;
    private string _alamat = "Gudang Pusat";

    public PembentukPesanan DenganKode(string kode) { _kode = kode; return this; }
    public PembentukPesanan UntukPelanggan(string nama) { _pelanggan = nama; return this; }
    public PembentukPesanan DenganSubtotal(decimal subtotal) { _subtotal = subtotal; return this; }
    public PembentukPesanan DikirimKe(string alamat) { _alamat = alamat; return this; }

    public PesananFurnitur Bangun()
    {
        if (string.IsNullOrWhiteSpace(_kode) || string.IsNullOrWhiteSpace(_pelanggan))
        {
            throw new InvalidOperationException("Kode pesanan dan nama pelanggan wajib diisi.");
        }
        if (_subtotal <= 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(_subtotal), "Subtotal harus lebih dari nol.");
        }
        return new PesananFurnitur(_kode, _pelanggan, _subtotal, _alamat);
    }
}

// --- 3. Adapter + Decorator + Facade ---
public interface ILayananKirim
{
    string KirimBarang(string kodePesanan, string alamatTujuan);
}

// Library SDK kurir pihak ketiga yang signature-nya tidak cocok langsung dengan ILayananKirim
public sealed class KurirLamaSdk
{
    public int JadwalkanAntar(string referensi, string kota) => referensi.Length + kota.Length;
}

public sealed class AdaptorKurirLama(KurirLamaSdk sdk) : ILayananKirim
{
    public string KirimBarang(string kodePesanan, string alamatTujuan)
    {
        int nomorResi = sdk.JadwalkanAntar(kodePesanan, alamatTujuan);
        return $"RESI-{nomorResi}";
    }
}

public sealed class DekoratorLogKirim(ILayananKirim inti, List<string> jejakLog) : ILayananKirim
{
    public string KirimBarang(string kodePesanan, string alamatTujuan)
    {
        string resi = inti.KirimBarang(kodePesanan, alamatTujuan);
        jejakLog.Add($"LOG_KIRIM:{kodePesanan}->{resi}");
        return resi;
    }
}

// --- 4. Observer ---
public interface IPengamatPesanan
{
    void SaatCheckoutSelesai(string kodePesanan, decimal totalAkhir);
}

public sealed class PenerbitEventPesanan
{
    private readonly List<IPengamatPesanan> _pengamat = [];

    public void Daftar(IPengamatPesanan pengamat) => _pengamat.Add(pengamat);

    public void TerbitkanCheckout(string kodePesanan, decimal totalAkhir)
    {
        foreach (IPengamatPesanan p in _pengamat)
        {
            p.SaatCheckoutSelesai(kodePesanan, totalAkhir);
        }
    }
}

// --- 5. Facade (menyatukan Strategi, Options, Kirim, Observer) ---
public sealed class FasadCheckoutFurnitama(
    OpsiPajakFurnitama opsiPajak,
    ILayananKirim layananKirim,
    PenerbitEventPesanan eventBus)
{
    public (decimal TotalAkhir, string Resi) ProsesCheckout(PesananFurnitur pesanan, IStrategiDiskon diskon)
    {
        decimal potongan = diskon.HitungDiskon(pesanan.Subtotal);
        decimal dpp = pesanan.Subtotal - potongan;
        decimal ppn = decimal.Round(dpp * opsiPajak.TarifPpn, 2, MidpointRounding.AwayFromZero);
        decimal totalAkhir = dpp + ppn;
        string resi = layananKirim.KirimBarang(pesanan.KodePesanan, pesanan.AlamatKirim);
        eventBus.TerbitkanCheckout(pesanan.KodePesanan, totalAkhir);
        return (totalAkhir, resi);
    }
}

// --- 6. Template Method ---
public abstract class EksporLaporanTemplate
{
    public string Ekspor() => $"{FormatHeader()} | {AmbilBaris()}";
    protected virtual string FormatHeader() => "LAPORAN_JATI_REKAAN";
    protected abstract string AmbilBaris();
}

public sealed class EksporLaporanRingkas(string ringkasan) : EksporLaporanTemplate
{
    protected override string AmbilBaris() => ringkasan;
}

// --- 7. Chain of Responsibility (Middleware gaya ASP.NET Core) ---
public sealed record KonteksHttpMini(string TokenAuth, string Path);

public sealed class MiddlewarePipeline
{
    private readonly List<Func<KonteksHttpMini, Func<string>, string>> _komponen = [];

    public MiddlewarePipeline Tambah(Func<KonteksHttpMini, Func<string>, string> middleware)
    {
        _komponen.Add(middleware);
        return this;
    }

    public string Jalankan(KonteksHttpMini ctx, Func<KonteksHttpMini, string> endpointAkhir)
    {
        Func<string> rantai = () => endpointAkhir(ctx);
        for (int i = _komponen.Count - 1; i >= 0; i--)
        {
            var komponenSaatIni = _komponen[i];
            var lanjutBerikutnya = rantai;
            rantai = () => komponenSaatIni(ctx, lanjutBerikutnya);
        }
        return rantai();
    }
}
```

### Orkestrasi Seluruh Pola di `Program.cs`

```csharp
// File: pola-desain/Program.cs
using PolaDesain;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Clean Code, SOLID & Design Patterns ===");

var pesanan = new PembentukPesanan()
    .DenganKode("JTF-2026-01")
    .UntukPelanggan("Bapak Hadi")
    .DenganSubtotal(10_000_000m)
    .DikirimKe("Semarang")
    .Bangun();

IStrategiDiskon strategi = PabrikDiskon.Buat("VIP");
var jejakLogKirim = new List<string>();
ILayananKirim layananKirim = new DekoratorLogKirim(new AdaptorKurirLama(new KurirLamaSdk()), jejakLogKirim);

var daftarEvent = new List<string>();
var eventBus = new PenerbitEventPesanan();
eventBus.Daftar(new PengamatNotifMemori(daftarEvent));

var fasad = new FasadCheckoutFurnitama(new OpsiPajakFurnitama(0.11m), layananKirim, eventBus);
var (totalAkhir, resi) = fasad.ProsesCheckout(pesanan, strategi);

Console.WriteLine($"Facade+Strategy+Builder | Total={totalAkhir} | Resi={resi}");
Console.WriteLine($"Decorator={jejakLogKirim[0]} | Observer={daftarEvent[0]}");
Console.WriteLine($"TemplateMethod={new EksporLaporanRingkas("OK").Ekspor()}");

var pipeline = new MiddlewarePipeline()
    .Tambah((ctx, next) => string.IsNullOrWhiteSpace(ctx.TokenAuth) ? "HTTP_401" : next())
    .Tambah((ctx, next) => $"LOG[{ctx.Path}]->{next()}");

Console.WriteLine($"MiddlewareValid={pipeline.Jalankan(new KonteksHttpMini("BEARER-123", "/checkout"), _ => "HTTP_200")}");
Console.WriteLine($"MiddlewareTolak={pipeline.Jalankan(new KonteksHttpMini("", "/checkout"), _ => "HTTP_200")}");

internal sealed class PengamatNotifMemori(List<string> rekaman) : IPengamatPesanan
{
    public void SaatCheckoutSelesai(string kodePesanan, decimal totalAkhir)
        => rekaman.Add($"NOTIF:{kodePesanan}:{totalAkhir}");
}
```

Jalankan seluruh verifikasi proyek utama serta empat latihan melalui `pwsh -NoProfile -File .\kode\uji.ps1`. Output eksekusi `Program.cs` mencetak persis:

```text
=== PT Jati Rekaan Furnitama — Clean Code, SOLID & Design Patterns ===
Facade+Strategy+Builder | Total=9435000.00 | Resi=RESI-19
Decorator=LOG_KIRIM:JTF-2026-01->RESI-19 | Observer=NOTIF:JTF-2026-01:9435000.00
TemplateMethod=LAPORAN_JATI_REKAAN | OK
MiddlewareValid=LOG[/checkout]->HTTP_200
MiddlewareTolak=HTTP_401
```

Cermati alur bersih di balik keluaran terminal tersebut: `PembentukPesanan` membangun objek pesanan valid immutable sebelum diskon VIP (15%) dan PPN (11% dari `OpsiPajakFurnitama`) menghasilkan `9435000.00`. Tanpa menyentuh kode inti SDK `KurirLamaSdk`, adaptor menerjemahkan ke `RESI-19` sementara dekorator mencatat log dan observer menyiarkan notifikasi. Di bagian bawah, `MiddlewarePipeline` mendemonstrasikan bagaimana lapisan otorisasi dapat memotong aliran lebih awal (`HTTP_401`) atau meneruskan eksekusi melalui middleware logging menuju endpoint akhir (`LOG[/checkout]->HTTP_200`)—persis cara kerja request pipeline ASP.NET Core yang akan Anda pakai di Modul 17!

Lihat pula bagaimana komposisi antar-pola menjaga arsitektur tetap mudah dikembangkan saat kebutuhan baru datang di **PT Jati Rekaan Furnitama**. Misalkan bulan depan manajemen meminta fitur pengiriman baru via ekspedisi kargo laut atau diskon khusus proyek interior hotel: Anda tidak perlu menyunting sebaris pun kode di dalam `FasadCheckoutFurnitama` maupun `MiddlewarePipeline`! Cukup tambahkan satu implementasi baru `DiskonProyekHotel : IStrategiDiskon` dan daftarkan di `PabrikDiskon` (memenuhi OCP), atau tambahkan pembungkus dekorator baru seperti `DekoratorRetryKirim : ILayananKirim` di luar `DekoratorLogKirim` (memenuhi composition over inheritance). Setiap komponen kecil itu berdiri mandiri, bebas efek samping global, dan dapat diverifikasi dalam sekejap oleh unit test xUnit sebagaimana pola pengujian yang baru saja kita praktikkan di Modul 15.

---

## Konvensi & best practice production

1. **Tulis kode demi keterbacaan manusia terlebih dahulu**: pilih penamaan variabel/method yang jelas, jaga nesting `if`/`else` maksimal 2 lapis dengan teknik early return, dan pisahkan method panjang menjadi helper bermakna.
2. **Andalkan komposisi + interface kecil (ISP & DIP) ketimbang inheritance berlapis**, sehingga perilaku baru seperti logging, caching, atau circuit breaker cukup dipasang sebagai Decorator tanpa mengubah kode bisnis utama.
3. **Gunakan DI Container ASP.NET Core untuk manajemen lifetime (Singleton, Scoped, Transient)** daripada mengimplementasikan properti `static Instance` Singleton manual di dalam class aplikasi.
4. **Kapsulkan integrasi vendor eksternal atau SDK lama di balik Adapter** sehingga perubahan library kurir, payment gateway, atau SMS di masa depan cukup menyunting satu class adaptor.
5. **Terapkan prinsip Rule of Three sebelum menambah abstraksi**: bila pola baru baru dipakai satu kali, tulis dengan lugas mengikuti KISS dan YAGNI; ekstrak abstraksi Strategy atau Template Method saat muncul dua–tiga variasi serupa yang memang berevolusi bersama.
6. **Jaga kesederhanaan Options terikat bertipe kuat** untuk seluruh konfigurasi aplikasi sehingga tidak ada kunci string environment yang berceceran di berbagai file service.

---

## Kesalahan umum (anti-pattern)

### 1. God Class dengan puluhan tanggung jawab dalam satu file

Membuat class `SistemFurnitamaService` berisi 1.800 baris method yang mengurus validasi diskon, akses database, generate PDF, HTTP client kurir, sekaligus mengirim email melanggar **SRP** secara ekstrem: setiap perubahan oleh siapa pun di tim selalu bertabrakan merge conflict dan tidak mungkin diuji unit secara terisolasi.

### 2. Pattern Over-Engineering dan Premature Abstraction (Melanggar KISS & YAGNI)

Menciptakan `AbstractCustomerDiscountStrategyFactoryBuilderProvider` untuk aturan bisnis yang hanya menghitung satu tarif datar 10% membuat kode jauh lebih sulit dipahami daripada dua baris fungsi murni. Selalu pastikan setiap abstraksi memikul beban nyata dan terbayar oleh kemudahan ekstensi atau pengujiannya.

### 3. Mengandalkan Mutable Global Singleton (`AppState.Instance`)

```csharp
// Anti-pattern: state global mutable yang menyembunyikan dependensi & merusak unit test paralel
public sealed class KeranjangGlobal
{
    public static KeranjangGlobal Instance { get; } = new();
    public decimal TotalSementara { get; set; }
}
```

Menyimpan data pesanan atau tenant pada singleton statis memicu race condition antar-request HTTP bersamaan di ASP.NET Core dan membuat unit test di xUnit gagal acak tergantung urutan eksekusi.

### 4. Melanggar Liskov Substitution Principle dengan melempar `NotSupportedException` di turunan

Jika interface `ILayananBayar` mewajibkan method `ProsesCicilan()` lalu implementasi `BayarTunai` terpaksa melempar `NotSupportedException` karena pembayaran tunai tidak mengenal cicilan, pemanggil yang menerima `ILayananBayar` akan crash mendadak di runtime. Pecah kontrak menurut kemampuan sebenarnya (ISP) menjadi `IBayarSekaligus` dan `IBayarCicilan`.

### 5. Menganggap dua potongan kode mirip pasti harus disatukan (Wrong DRY Abstraction)

Memaksa dua validasi berbeda (misalnya batas maksimum karakter kode kupon promo vs nomor plat truk pengiriman) berbagi satu class validator tunggal hanya karena kebetulan sama-sama memakai angka `10` akan melumpuhkan fleksibilitas ketika aturan promo kelak berubah menjadi `12` karakter! Duplikasi kecil lebih murah daripada abstraksi yang keliru.

---

## Di dunia nyata

Saat proyek **PT Jati Rekaan Furnitama** melangkah ke **ASP.NET Core 10** di Bagian II nanti, hampir seluruh arsitektur framework dibangun di atas pola-pola modul ini:

1. **Middleware Pipeline sebagai Chain of Responsibility (`Program.cs`)**: setiap permintaan HTTP masuk menembus rantai middleware terstruktur (logging request -> exception handling global -> otentikasi JWT -> otorisasi policy -> rate limiting -> Minimal API / Controller endpoint), di mana tiap tahap memutuskan memanggil `await next(context)` atau langsung membalas `401`/`429`.
2. **Dependency Injection & Options Pattern (`IOptions<T>`)**: seluruh aturan konfigurasi pajak, batas grosir, dan API key vendor diikat ke record opsi bertipe kuat lalu disuntikkan via constructor sejalan dengan **DIP**, mempermudah konfigurasi per environment (`Development`, `Staging`, `Production`) sekaligus pengujian unit terisolasi.
3. **Decorator pada Repository & HTTP Client (`Typed HttpClient` + `DelegatingHandler`)**: mekanisme `DelegatingHandler` di .NET HttpClient adalah contoh nyata pola Decorator/Chain of Responsibility untuk menempelkan header authorization, logging trace ID, atau retry policy Polly secara transparan di atas panggilan HTTP ke vendor kurir dan payment gateway tanpa mengotori kode bisnis domain!

```
Arsitektur Produksi PT Jati Rekaan Furnitama di ASP.NET Core 10 (Preview Bagian II)
  HTTP Request -> [Middleware Chain of Responsibility: Auth -> Log -> ErrorHandler]
                    └─► Endpoint / FasadCheckoutFurnitama
                          ├─► Options Pattern: IOptions<OpsiPajakFurnitama>
                          ├─► Strategy + Factory: IStrategiDiskon (DIP & OCP)
                          ├─► Adapter + Decorator: ILayananKirim + Polly Logging Handler
                          └─► Observer: Domain Event Bus -> Kirim Notifikasi & Audit
```

Dengan selesainya Modul 16 ini, Anda resmi menuntaskan **seluruh Bagian I (Bahasa dari nol: C# 14)** dari fondasi variabel, OOP, koleksi, LINQ, pattern matching, asynchronous, build `.slnx` + CPM, unit testing xUnit, hingga prinsip desain Clean Code & SOLID—bekal lengkap menuju **Bagian II: Fondasi ASP.NET Core 10**!

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji seluruhnya melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Refactoring `if/else` Menjadi Strategy OCP (`RefactorStrategy.cs`)**: Buat skrip single-file C# 14 di `solusi/latihan-1/RefactorStrategy.cs` (ingat meletakkan top-level statements di atas deklarasi tipe) yang mengganti percabangan tier diskon ke interface `IStrategiPotongan` (`PotonganStandar` vs `PotonganGrosir` 15%).
   *Kriteria selesai:* Menjalankan `dotnet run .\solusi\latihan-1\RefactorStrategy.cs -- GROSIR` mencetak tepat `STRATEGY_OK | GROSIR=1700000.00`. Pembanding: [RefactorStrategy.cs](./solusi/latihan-1/RefactorStrategy.cs).

2. **Latihan 2 · Builder & Evaluasi Singleton `Lazy<T>` (`CreationalDemo`)**: Buat console project di `solusi/latihan-2/` untuk merakit `FakturSimple` immutable lewat `PembentukFaktur` fluent builder sekaligus menguji keunikan instans thread-safe `Lazy<KonfigurasiTunggal>` (serta catat mengapa DI lebih disarankan di ASP.NET Core).
   *Kriteria selesai:* `dotnet run` di `solusi/latihan-2/` mencetak `CREATIONAL_OK | INV-10=500000 | SingletonSame=True`. Pembanding: [Program.cs](./solusi/latihan-2/Program.cs).

3. **Latihan 3 · Kombinasi Adapter, Decorator, dan Facade (`StructuralDemo`)**: Bungkus `GatewayLama` ber-signature `long nilai` dengan `AdaptorGatewayLama : IPembayaran`, tambahkan `DekoratorValidasiBayar`, lalu akses via `FasadBayar` di `solusi/latihan-3/`.
   *Kriteria selesai:* `dotnet run` mencetak `STRUCTURAL_OK | VALID->GW_LAMA:ORD-7:300000`. Pembanding: [Program.cs](./solusi/latihan-3/Program.cs).

4. **Latihan 4 · Aplikasi CLI Middleware Chain of Responsibility (`MiddlewarePipelineCli`)**: Bangun pipeline middleware di `solusi/latihan-4/` yang memvalidasi token awalan `TOK-` dan peran (`ADMIN` / `KASIR`), mencetak `HTTP_200 | Akses diizinkan` (`exit 0`) saat valid atau menolak ke stderr dengan exit code `2` via short-circuit.
   *Kriteria selesai:* Argumen `TOK-99 ADMIN` mencetak `HTTP_200 | Akses diizinkan` (`exit 0`), sedangkan `SALAH ADMIN` keluar kode `2`. Pembanding: [Program.cs](./solusi/latihan-4/Program.cs).

---

## Ringkasan

- Tulis kode berdasarkan prinsip [clean code](../../../05-lampiran/glosarium.md#clean-code) dengan penamaan bermakna, method pendek dengan early return, serta keseimbangan [DRY](../../../05-lampiran/glosarium.md#dry), [KISS](../../../05-lampiran/glosarium.md#kiss), dan [YAGNI](../../../05-lampiran/glosarium.md#yagni).
- Terapkan kelima prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)** terutama pemecahan tanggung jawab (SRP), keterbukaan ekstensi (OCP), kontrak terfokus (ISP), serta ketergantungan pada abstraksi interface (DIP) yang menjadi kunci keterujian kode.
- Pilih [design pattern](../../../05-lampiran/glosarium.md#design-pattern) sesuai kebutuhan nyata: [Factory](../../../05-lampiran/glosarium.md#factory) & [Builder](../../../05-lampiran/glosarium.md#builder) untuk konstruksi bersih, [Adapter](../../../05-lampiran/glosarium.md#adapter), [Decorator](../../../05-lampiran/glosarium.md#decorator), dan [Facade](../../../05-lampiran/glosarium.md#facade) untuk menyusun modul, serta [Strategy](../../../05-lampiran/glosarium.md#strategy), [Observer](../../../05-lampiran/glosarium.md#observer), [Template Method](../../../05-lampiran/glosarium.md#template-method), dan [Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility) yang kelak mewujud nyata sebagai middleware dan Options pattern di ASP.NET Core 10.

---

## Referensi resmi

- [Microsoft Learn — C# Coding Conventions & Clean Structure](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/coding-style/coding-conventions)
- [Microsoft Learn — Dependency Injection & Design Guidelines in .NET](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection-guidelines)
- [Microsoft Learn — ASP.NET Core Middleware Pipeline (Chain of Responsibility)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/)
- [Microsoft Learn — Options Pattern in .NET](https://learn.microsoft.com/en-us/dotnet/core/extensions/options)
- [Refactoring.Guru — Design Patterns Catalog & SOLID Principles](https://refactoring.guru/design-patterns)

---

← [15 · Unit testing & TDD dasar](../15-unit-testing-dan-tdd-dasar/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [17 · Mengenal framework & anatomi project](../../bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md) →
