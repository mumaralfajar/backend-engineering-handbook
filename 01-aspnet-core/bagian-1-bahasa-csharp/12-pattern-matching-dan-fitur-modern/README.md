<!-- status:draft -->

# Modul 12 · Pattern matching & fitur modern

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menggantikan rangkaian `is` + casting manual serta blok `if/else if` panjang menggunakan [pattern matching](../../../05-lampiran/glosarium.md#pattern-matching) C# modern (type pattern, property pattern, relational pattern, dan list pattern).
2. Menulis [switch expression](../../../05-lampiran/glosarium.md#switch-expression) ekspresif yang menghasilkan nilai langsung dengan dukungan guard `when` serta verifikasi kelengkapan pola oleh compiler.
3. Menyederhanakan inisialisasi maupun penggabungan koleksi memakai [collection expression](../../../05-lampiran/glosarium.md#collection-expression) (`[..a, ..b, item]`) serta melindungi kontrak DTO dengan modifier `required`.
4. Memanfaatkan [extension members](../../../05-lampiran/glosarium.md#extension-members) terbaru di C# 14 (`extension(T receiver)`) untuk menambahkan tidak hanya extension method, melainkan juga extension property pada tipe domain tanpa mengubah definisi aslinya.
5. Menulis template JSON, SQL, atau XML multi-baris secara rapi tanpa backslash escaping memakai [raw string literal](../../../05-lampiran/glosarium.md#raw-string-literal) (`"""..."""` dan `$$"""..."""`).
6. Menerapkan sorotan fitur terbaru C# 14 dan .NET 10 seperti keyword kontekstual [field](../../../05-lampiran/glosarium.md#field) di accessor properti serta null-conditional assignment (`obj?.Prop = nilai`).

---

## Konsep

Dalam operasional pengiriman **PT Jati Rekaan Furnitama**, tim backend setiap hari memproses aturan bisnis berbasis bentuk data: mengklasifikasikan instruksi gudang reguler maupun ekspres sesuai kota tujuan dan nilai rupiahnya, memvalidasi urutan daftar SKU rute pengantaran, menggabungkan daftar antrean pengiriman dari shift pagi dan siang, sekaligus menyusun payload JSON webhook tanpa merusak keterbacaan string.

Dahulu logika semacam itu penuh boilerplate: pengecekan `if (instruksi is OrderReguler)` disusul `(OrderReguler)instruksi`, pemeriksaan `daftar.Length >= 2` yang rawan melempar `IndexOutOfRangeException`, class properti yang butuh deklarasi field privat berulang `_batasAntrean`, serta template string JSON penuh `\"` dan `\n`. C# modern dari versi 11 hingga **C# 14 (.NET 10)** memadatkan seluruh alur itu menjadi konstruksi deklaratif yang aman secara tipe.

```
Bentuk data & fitur modern C# 14 (.NET 10) di PT Jati Rekaan Furnitama
   │
   ├──► Klasifikasi deklaratif (Switch Expression)
   │       ├─► Type + Property + Relational ('OrderReguler { JumlahUnit: >= 100 }')
   │       └─► List Pattern ('[var pertama, .., var terakhir]') di atas ReadOnlySpan<string>
   │
   ├──► Pemodelan & Sintaks Bersih
   │       ├─► Collection Expression ('[..batchPagi, ..batchSiang, "RAK-04"]')
   │       ├─► 'required' init properties & Raw String Literal ('$$"""..."""')
   │       └─► Sorotan C# 14: extension(T), contextual keyword 'field', dan '?. ='
```

### 1. Type, Property, Relational, dan List Pattern dalam `switch` Expression

[Switch expression](../../../05-lampiran/glosarium.md#switch-expression) berbeda drastis dari pernyataan `switch` klasik ala C: ia mengevaluasi langsung menjadi satu nilai ekspresi, **tidak pernah fall-through antar-cabang**, dievaluasi dari atas ke bawah (pola spesifik wajib di atas pola umum!), dan menghasilkan warning CS8509 jika compiler mendeteksi ada kombinasi input yang belum tercakup.

Empat keluarga pattern utama di C# modern meliputi:

| Jenis Pattern | Contoh Sintaks | Makna & Keuntungan Utama |
| :--- | :--- | :--- |
| **Type pattern** | `OrderReguler => ...` atau `OrderReguler r => ...` | Menguji tipe runtime sekaligus mengikat variabel lokal bertipe sempit tanpa cast |
| **Property pattern** | `OrderEkspres { HariLibur: true, NilaiRupiah: >= 10_000_000m }` | Mencocokkan beberapa properti objek sekaligus termasuk pola bersarang |
| **Relational & Logical** | `is >= 1 and <= 1000` / `{ JumlahUnit: <= 0 }` | Perbandingan `<`, `<=`, `>`, `>=` dirangkai dengan operator pola `and`, `or`, `not` |
| **List pattern (C# 11+)** | `[]`, `[var tunggal]`, `[var pertama, .., var terakhir]` | Mengurai isi array, `List<T>`, atau `ReadOnlySpan<T>` secara struktural |

Perhatikan kekuatan **list pattern** bersama **slice pattern (`..`)**: ekspresi `[var pertama, .., var terakhir]` secara implisit memeriksa apakah panjang urutan minimal 2 elemen sebelum mengambil elemen pertama dan elemen terakhir. Anda tidak lagi menulis `if (daftar.Length > 0)` manual sebelum mengakses indeks `[0]` dan `[^1]`, dan karena metode `AnalisisRuteSku` menerima `ReadOnlySpan<string>`, fungsi ini bekerja seragam baik untuk array `string[]` maupun potongan span tanpa alokasi heap tambahan.

Kombinator pola logika **`and`**, **`or`**, dan **`not`** juga jauh lebih ringkas dan aman daripada operator logika boolean biasa (`&&`, `||`) karena tidak mengulang nama variabel berkali-kali. Perhatikan contoh ekspresi `is >= 1 and <= 1000` di setter `BatasAntrean`: C# melarang `&&` saat merangkai kondisi di dalam satu ekspresi `is`, melainkan menyediakan kata kunci `and`, `or`, dan `not`. Demikian pula penulisan `if (cabangAktif is not null)` lebih dianjurkan oleh panduan C# modern dibanding `cabangAktif != null` karena `is not null` tidak pernah bisa terpengaruh oleh custom overload operator `!=` yang keliru pada suatu class! Selain property pattern, untuk `record` posisional Anda juga bisa melakukan dekonstruksi langsung via **positional pattern** (`OrderReguler(var kode, >= 100, "Semarang")`) ketika jumlah komponennya masih pendek (dua sampai tiga field).

### 2. Collection Expressions (`[..]`) dan `required` Members

Sejak C# 12 hingga C# 14, **[collection expression](../../../05-lampiran/glosarium.md#collection-expression)** menyediakan cara penulisan tunggal `[elemen1, elemen2]` beserta spread element `..koleksiLain` untuk menginisialisasi maupun menggabungkan koleksi bertipe target `T[]`, `List<T>`, `ImmutableList<T>`, hingga `ReadOnlySpan<T>`. Compiler menganalisis tipe target (target-typed) untuk memilih representasi paling efisien—bahkan saat elemen bersifat konstan pada tipe `ReadOnlySpan<byte>` atau `ReadOnlySpan<string>`, compiler bisa menempatkannya langsung tanpa alokasi array heap berlebih maupun pemanggilan `.ToArray()` manual. Pada koleksi list kosong `List<string> hasil = [];`, compiler juga menyederhanakan penulisan sekaligus mengoptimalkan kapasitas awal lebih hemat dibanding `new List<string>()`.

Di sisi lain, untuk class DTO atau konfigurasi yang menggunakan object initializer (`new KonfigCabangGudang { KodeCabang = "SMG-PUSAT" }`), modifier **`required`** (sejak C# 11) memaksa setiap kode pemanggil mengisi `KodeCabang` saat instansiasi! Tanpa `required`, developer mudah lupa menginisialisasi properti `init` opsional lalu baru menemui nilai `null` atau string kosong di runtime. Menariknya, `required` memindahkan validasi kelengkapan properti ke **compile time** dengan nol boilerplate constructor panjang. Bila class tetap butuh constructor tanpa parameter demi kompatibilitas library serialisasi atau ORM, pasangkan atribut `[SetsRequiredMembers]` hanya di constructor yang benar-benar mengisi seluruh field `required`.

### 3. C# 14 Extension Members (`extension(T receiver)`)

Sebelum C# 14, menambahkan perilaku baru ke tipe luar tanpa mewarisinya hanya bisa dilakukan untuk method melalui parameter statis `(this OrderReguler order)`. Bagaimana bila kita ingin menambahkan **extension property** seperti `order.SkalaBesar` alih-alih menulis `order.AdalahSkalaBesar()`? Sebelumnya mustahil!

**C# 14 (.NET 10)** memperkenalkan blok **[extension members](../../../05-lampiran/glosarium.md#extension-members)** dengan deklarasi eksplisit `extension(T namaReceiver)` di dalam `static class`:

```csharp
public static class EkstensiModernGudang
{
    extension(OrderReguler order)
    {
        public bool SkalaBesar => order.JumlahUnit >= 50;
        public string LabelRingkas() => $"{order.Kode}:{order.KotaTujuan}";
    }
}
```

Di dalam satu blok `extension(OrderReguler order)`, seluruh properti maupun method langsung dapat merujuk ke `order`. Bahkan C# 14 juga mengizinkan blok extension tanpa nama parameter (`extension(OrderReguler)`) untuk mendefinisikan static extension method, static extension property, maupun operator kustom yang dipanggil langsung melalui nama tipenya (`OrderReguler.BuatDefault()`). Fitur ini menjaga pemisahan model data murni (`record`) dari helper penyajian atau aturan turunan.

### 4. Raw String Literals (`"""..."""` dan `$$"""..."""`)

Membangun cuplikan JSON, query SQL, atau template email HTML di string literal C# lawas selalu dipenuhi `\"` dan kesulitan menjaga indentasi. **[Raw string literal](../../../05-lampiran/glosarium.md#raw-string-literal)** menyelesaikannya bersih:

- Awali dan akhiri minimal dengan tiga tanda kutip ganda (`"""`). Semua karakter `"` dan `\` di dalamnya menjadi teks literal biasa—tidak perlu escape!
- Posisi kolom penutup `"""` di baris paling akhir menentukan **batas pemangkasan indentasi kiri** otomatis: seluruh spasi pengatur rapi di kode sumber Anda otomatis dipotong ketika string dicetak.
- Untuk interpolasi di dalam teks JSON atau CSS yang banyak memakai `{ ... }`, tambahkan tanda dolar ganda `$$"""..."""` (atau lebih). Artinya satu kurung `{` dibiarkan literal sebagai kurung JSON biasa, sedangkan interpolasi ekspresi C# hanya terpicu oleh **dua** kurung `{{cabang}}`!

### 5. Sorotan Fitur Terbaru C# 14 & .NET 10: `field` Keyword & Null-Conditional Assignment

Selain `extension(...)`, C# 14 menghadirkan dua penyempurnaan produktivitas harian yang langsung terasa pada class domain maupun DTO:

1. **Keyword kontekstual [`field`](../../../05-lampiran/glosarium.md#field) pada accessor properti**: Dahulu jika sebuah properti butuh validasi angka di `set` (`value is >= 1 and <= 1000`), Anda terpaksa mendeklarasikan backing field privat terpisah `private int _batasAntrean = 100;` lalu menulis `get => _batasAntrean; set => ...`, yang berisiko memicu bug apabila method lain di class yang sama mengakses `_batasAntrean` langsung melewati validasi setter! Di C# 14, cukup tulis `get; set => field = ...;` tanpa mendeklarasikan backing field privat sama sekali. Compiler otomatis menghasilkan backing field tersembunyi yang **hanya** bisa disentuh melalui accessor properti itu.
2. **Null-conditional assignment (`cabangAktif?.CatatanOperasional = ...`)**: Dulu Anda hanya boleh memakai `?.` di sisi kanan pembacaan nilai, sedangkan penugasan di sisi kiri tetap memaksa penulisan blok `if (cabangAktif is not null) { cabangAktif.CatatanOperasional = ...; }`. Sejak C# 14, sisi kiri penugasan mendukung `?.` dan `?[]`: bila variabel bernilai `null`, ekspresi di sisi kanan bahkan **tidak dievaluasi** (short-circuit) dan tidak ada penulisan apa pun yang terjadi.

> [!IMPORTANT]
> **Di production:** Ketika menggunakan switch expression tanpa wildcard akhir `_` pada hierarki `class` atau `abstract record` (seperti `InstruksiGudang`), C# tidak memiliki konsep `sealed interface` tertutup seperti Java. Selalu pastikan seluruh kasus yang diharapkan dicocokkan spesifik **lebih dulu di baris atas**, dan tutup ekspresi switch dengan cabang fallback terukur atau lempar exception kontrak jelas (`_ => throw new ArgumentOutOfRangeException(...)`) apabila muncul subkelas tak terduga akibat perubahan versi library di masa depan.

> [!WARNING]
> **Jebakan:** Urutan cabang pada `switch expression` bersifat menentukan dan diperiksa statis oleh compiler! Menempatkan pola umum `OrderReguler => ...` di atas pola spesifik `OrderReguler { JumlahUnit: <= 0 } => ...` akan langsung memicu error kompilasi CS8510 karena cabang bawah menjadi unreachable pattern. Selalu letakkan kondisi paling sempit dan guard `when` terketat pada urutan atas.

> [!NOTE]
> **Yang baru di versi berikutnya:** Kombinasi **C# 14** dan **.NET 10** memperluas kecerdasan analisis pattern matching bersama `ReadOnlySpan<char>` di seluruh stack ASP.NET Core 10—termasuk dukungan list pattern langsung atas `Span` karakter maupun array tanpa alokasi GC, sementara blok `extension(T)` di C# 14 menyatukan gaya penulisan extension method dan property dalam satu sintaks kohesif yang jauh lebih bersih bagi penulis library serta Minimal API endpoints.

---

## Praktik

Pada latihan utama ini kita membangun mesin evaluasi order dan konfigurasi cabang gudang **PT Jati Rekaan Furnitama** di folder `01-aspnet-core/bagian-1-bahasa-csharp/12-pattern-matching-dan-fitur-modern/kode/pola-modern/` memakai Target Framework `net10.0`.

Konfigurasi proyek `kode/pola-modern/PolaModern.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.Modern.PolaModern</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

### Model domain, extension members C# 14, dan evaluator pola: `pola-modern/ModelPolaModern.cs`

```csharp
// File: pola-modern/ModelPolaModern.cs
namespace Belajar.Modern.PolaModern;

// 1. Hierarki tipe untuk type, property, dan relational pattern
public abstract record InstruksiGudang(string Kode);

public sealed record OrderReguler(string Kode, int JumlahUnit, string KotaTujuan)
    : InstruksiGudang(Kode);

public sealed record OrderEkspres(string Kode, decimal NilaiRupiah, bool HariLibur)
    : InstruksiGudang(Kode);

// 2. Class dengan required member + C# 14 'field' backing keyword + null-conditional assignment support
public sealed class KonfigCabangGudang
{
    public required string KodeCabang { get; init; }
    public string? CatatanOperasional { get; set; }

    public int BatasAntrean
    {
        get;
        set => field = value is >= 1 and <= 1000
            ? value
            : throw new ArgumentOutOfRangeException(nameof(value), "Batas harus 1..1000");
    } = 100;
}

// 3. C# 14 Extension Members: menambah extension property & extension method dalam blok extension(...)
public static class EkstensiModernGudang
{
    extension(OrderReguler order)
    {
        public bool SkalaBesar => order.JumlahUnit >= 50;

        public string LabelRingkas() =>
            $"{order.Kode}:{order.KotaTujuan} ({order.JumlahUnit} unit)";
    }

    extension(string sku)
    {
        public string NormalisasiSku() => sku.Trim().ToUpperInvariant();
    }
}

public static class MesinEvaluasiPola
{
    // Type + property + relational pattern pada switch expression
    public static string KlasifikasiInstruksi(InstruksiGudang instruksi) => instruksi switch
    {
        OrderReguler { JumlahUnit: <= 0 } => "INVALID_UNIT",
        OrderReguler { KotaTujuan: "Semarang", JumlahUnit: >= 100 } => "PRIORITAS_LOKAL_BESAR",
        OrderReguler r when r.SkalaBesar => "REGULER_BORONGAN",
        OrderReguler => "REGULER_STANDAR",
        OrderEkspres { HariLibur: true, NilaiRupiah: >= 10_000_000m } => "EKSPRES_LIBUR_VIP",
        OrderEkspres => "EKSPRES_STANDAR",
        _ => "LAINNYA",
    };

    // List pattern (C# 11+) untuk menganalisis deret SKU tanpa indeks manual rentan out-of-range
    public static string AnalisisRuteSku(ReadOnlySpan<string> daftarSku) => daftarSku switch
    {
        [] => "KOSONG",
        [var tunggal] => $"TUNGGAL:{tunggal}",
        [var pertama, .., var terakhir] when pertama != terakhir => $"RENTANG:{pertama}->{terakhir}",
        [var awal, .. var sisa] => $"SAMA_UJUNG:{awal} (+{sisa.Length})",
    };

    // Raw string literal ($$""") untuk template JSON bersih tanpa backslash escaping
    public static string FormatPayloadJson(string cabang, int totalOrder, string status) =>
        $$"""
        {
          "cabang": "{{cabang}}",
          "totalOrder": {{totalOrder}},
          "status": "{{status}}"
        }
        """.Replace("\r\n", "\n");
}
```

### Program utama demonstrasi seluruh fitur: `pola-modern/Program.cs`

```csharp
// File: pola-modern/Program.cs
using Belajar.Modern.PolaModern;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Pattern Matching & C# 14 ===");

// 1. Type + property + relational pattern + C# 14 extension property & method
var orderSmg = new OrderReguler("krs-01".NormalisasiSku(), 120, "Semarang");
var orderVip = new OrderEkspres("EKS-09", 15_000_000m, true);
Console.WriteLine(
    $"SwitchPattern: {orderSmg.LabelRingkas()} => {MesinEvaluasiPola.KlasifikasiInstruksi(orderSmg)} | " +
    $"VIP => {MesinEvaluasiPola.KlasifikasiInstruksi(orderVip)}");

// 2. Collection expression + spread '..' + list pattern
string[] batchPagi = ["KRS-01", "MJ-02"];
string[] batchSiang = ["LMR-03"];
string[] gabungan = [.. batchPagi, .. batchSiang, "RAK-04"];
Console.WriteLine($"CollectionListPattern: len={gabungan.Length} | rute={MesinEvaluasiPola.AnalisisRuteSku(gabungan)}");

// 3. Required member + C# 14 'field' keyword + null-conditional assignment '?.'
var konfig = new KonfigCabangGudang { KodeCabang = "SMG-PUSAT", BatasAntrean = 250 };
KonfigCabangGudang? cabangKosong = null;
cabangKosong?.CatatanOperasional = "Tidak dijalankan karena null";
KonfigCabangGudang? cabangAktif = konfig;
cabangAktif?.CatatanOperasional = "SIAP_OPERASIONAL";
Console.WriteLine($"CSharp14FieldNullCond: batas={konfig.BatasAntrean} | catatan={cabangAktif?.CatatanOperasional}");

// 4. Raw string literal JSON
string jsonRingkas = MesinEvaluasiPola.FormatPayloadJson(konfig.KodeCabang, gabungan.Length, "AKTIF");
Console.WriteLine($"RawStringJsonLineCount={jsonRingkas.Split('\n').Length} | hasCabang={jsonRingkas.Contains("\"SMG-PUSAT\"")}");
```

Jalankan langsung dari folder `kode/` dan amati hasil nyatanya:

```powershell
dotnet run --project .\pola-modern\PolaModern.csproj
```

```text
=== PT Jati Rekaan Furnitama — Pattern Matching & C# 14 ===
SwitchPattern: KRS-01:Semarang (120 unit) => PRIORITAS_LOKAL_BESAR | VIP => EKSPRES_LIBUR_VIP
CollectionListPattern: len=4 | rute=RENTANG:KRS-01->RAK-04
CSharp14FieldNullCond: batas=250 | catatan=SIAP_OPERASIONAL
RawStringJsonLineCount=5 | hasCabang=True
```

Perhatikan bagaimana seluruh konstruksi bekerja bersama mulus di .NET 10: `"krs-01".NormalisasiSku()` memanggil extension method pada `string` dari blok `extension(string sku)`, `orderSmg.LabelRingkas()` menggunakan extension method pada `OrderReguler`, dan `MesinEvaluasiPola.KlasifikasiInstruksi` mengevaluasi property + relational pattern (`KotaTujuan: "Semarang", JumlahUnit: >= 100`) untuk menghasilkan `PRIORITAS_LOKAL_BESAR`. Pada baris ketiga, `cabangKosong?.CatatanOperasional = ...` dilewati aman karena nilainya `null`, sementara `cabangAktif?.CatatanOperasional` berhasil diinisialisasi ke `"SIAP_OPERASIONAL"` tanpa exception apa pun.

Cermati pula dua bagian lainnya: pada baris kedua (`CollectionListPattern`), operator spread `..` di dalam `[.. batchPagi, .. batchSiang, "RAK-04"]` menyatukan dua array menjadi satu array berukuran `len=4` sebelum `AnalisisRuteSku` membongkarnya memakai list pattern `[var pertama, .., var terakhir]` menjadi `RENTANG:KRS-01->RAK-04`. Sementara di baris keempat (`RawStringJsonLineCount=5`), pembungkus `$$"""..."""` memotong otomatis seluruh indentasi spasi di sisi kiri editor dan merakit teks JSON lima baris lengkap dengan tanda kutip bersih tanpa karakter escape balik.

---

## Konvensi & best practice production

1. **Susun cabang `switch expression` secara urut dari kondisi paling spesifik ke paling umum**, dan jauhkan logika panjang multi-langkah ke method helper terpisah agar ekspresi switch tetap bersih seperti tabel keputusan bisnis.
2. **Gunakan modifier `required` pada properti wajib DTO maupun model konfigurasi ASP.NET Core**, sehingga baik instansiasi object initializer di kode maupun deserialisasi JSON `System.Text.Json` wajib menyediakannya.
3. **Adopsi raw string literal (`"""..."""` atau `$$"""..."""`) untuk seluruh template JSON, SQL, dan skrip di test unit maupun integrasi**, memastikan teks tetap rapi terbaca tanpa backslash berganda.
4. **Manfaatkan keyword `field` pada properti C# 14 yang membutuhkan validasi setter ringan** agar tidak ada kode lain di dalam class yang tanpa sengaja melewati validasi lewat akses langsung ke backing field privat.
5. **Gunakan `list pattern` di atas `ReadOnlySpan<T>` untuk parsing protokol teks, validasi segmen path, atau aturan urutan pendek**, alih-alih menulis akses indeks `[0]` dan `[arr.Length - 1]` yang rawan out-of-range.
6. **Padukan primary constructor (C# 12+) untuk Dependency Injection controller atau service ASP.NET Core yang hanya menyimpan dependensi `readonly` ringan**, sembari tetap memilih constructor biasa bila parameter butuh validasi eksplisit atau penugasan ke `readonly field` yang tidak boleh tertimpa oleh method lain.
7. **Manfaatkan `using Alias = ...;` (tersedia sejak C# 12 untuk tipe apa saja termasuk tuple maupun array)** agar tanda tangan signature helper internal seperti `(string Sku, decimal Total)` tetap ekspresif di seluruh modul tanpa harus selalu menciptakan class pembungkus ekstra.
8. **Terapkan collection expression bertipe target `ImmutableArray<T>` untuk seluruh konstanta atau daftar konfigurasi yang diekspos ke luar class domain**, sehingga baik pembuat maupun pemanggil di service ASP.NET Core tidak pernah dapat menyisipkan elemen liar ke daftar tersebut setelah startup selesai.

---

## Kesalahan umum (anti-pattern)

### 1. Menaruh pola yang terlalu umum di atas pola spesifik pada `switch expression`

```csharp
// Pseudo-code (gagal kompilasi CS8510 — cabang kedua tidak pernah terjangkau!)
string label = order switch
{
    OrderReguler => "REGULER",
    OrderReguler { KotaTujuan: "Semarang" } => "LOKAL", // Error: unreachable!
    _ => "LAIN",
};
```

Biasakan selalu menempatkan pola dengan properti, konstanta, dan kondisi relasional terketat pada urutan paling atas sebelum cabang tipe umumnya.

### 2. Menggabungkan null-conditional `?.` ke variabel non-nullable saat Roslyn flow analysis aktif

Pada `<Nullable>enable</Nullable>`, menulis `konfig?.Catatan = "OK";` lalu langsung membaca `konfig.Catatan` di baris berikutnya membuat Roslyn memberi warning `CS8602` karena operator `?.` mengindikasikan `konfig` diasumsikan bisa bernilai `null`. Gunakan `?.` hanya untuk variabel yang kontraknya memang `T?`, sementara untuk variabel yang pasti non-null langsung tuliskan `konfig.Catatan = "OK";`.

### 3. Menggunakan tanda dolar tunggal `$"""` untuk template JSON berisi banyak `{ }`

Memakai `$"""` satu dolar pada string JSON memaksa Anda menuliskan `{{` dan `}}` ganda di setiap kurung pembuka/penutup JSON dan memicu syntax error atau bug format tak terduga! Dengan `$$"""..."""`, setiap `{ }` JSON tetap bersih satu karakter dan interpolasi ekspresi C# memakai `{{variabel}}`.

### 4. Menyalahgunakan extension members atau extension property untuk melakukan I/O berat

Extension property seperti `order.SkalaBesar` idealnya bersifat ringan, cepat, dan bebas efek samping (in-memory projection), bukan memanggil query database atau HTTP di balik tampilan seperti pembacaan field biasa! Pemanggil berharap mengakses `.Properti` berjalan dalam sub-mikrodetik tanpa risiko network timeout.

### 5. Memakai nested property pattern terlalu dalam pada objek eksternal tanpa batas aman

Menulis `order is { Pengiriman: { Alamat: { Provinsi: { Kode: "JT" } } } }` memang valid secara sintaks C# dan otomatis memeriksa `null` di tiap level, tetapi menyulitkan pembacaan kode jika mencapai empat sampai lima tingkat ke dalam sekaligus mencampurkan tanggung jawab antar-entitas. Ekstrak pemeriksaan semacam itu ke method helper kecil atau extension property terukur seperti `order.TujuanJawaTengah` supaya kode switch tetap jernih seperti tabel aturan bisnis.

### 6. Menganggap hasil collection expression `[.. a, .. b]` selalu berupa koleksi immutable

```csharp
// Pseudo-code (waspada: hasil target bertipe List<string> atau string[] TETAP bisa dimutasi!)
List<string> gabung = [.. batchPagi, .. batchSiang];
gabung[0] = "DIUBAH_DI_TEMPAT"; // Masih sah secara compile dan runtime!
```

Collection expression hanya menyederhanakan sintaks pembuatan koleksi sesuai tipe target sebelah kiri (`var` bahkan belum selalu bisa menginferensi `[1, 2]` tanpa tipe eksplisit karena sifat target-typing!). Bila data tersebut dibagikan antar-thread atau ke cache singleton **PT Jati Rekaan Furnitama**, nyatakan tipe target secara tegas sebagai `ImmutableArray<string>` atau `ImmutableList<string>` (`ImmutableArray<string> tetap = [.. batchPagi];`).

---

## Di dunia nyata

Dalam codebase produksi **ASP.NET Core 10** milik **PT Jati Rekaan Furnitama**, seluruh fitur modul ini langsung hadir di kode infrastruktur dan domain harian:

1. **Minimal API Endpoint Filter & Pemetaan Status Result**: Pattern matching `switch expression` memetakan hasil domain (`OrderReguler`, `OrderEkspres`, maupun error validasi) ke respons HTTP (`Results.Ok`, `Results.UnprocessableEntity`, `Results.Conflict`) dengan kode satu layar yang jernih tanpa tumpukan blok `if/else if`.
2. **Validasi Kontrak Konfigurasi Startup (`required` + `field`)**: Options class untuk ASP.NET Core `builder.Services.AddOptions<KonfigCabangGudang>()` memanfaatkan properti `required` dan accessor setter bertenaga keyword `field` C# 14 sehingga kegagalan konfigurasi `appsettings.json` yang berada di luar rentang valid (`BatasAntrean = -5`) langsung meledak fail-fast pada saat aplikasi menyala sebelum melayani request satu pun.
3. **Integration Test Kontrak Webhook via `$$"""..."""` & Collection Expressions**: Tim QA dan backend menulis skenario payload JSON webhook menggunakan `$$"""..."""` agar jelas terbaca seperti file JSON asli, sambil merakit koleksi fixture beraneka ukuran secara ringkas melalui `[..itemDasar, itemTambahan]`.

```
Payload JSON API (DTO berproperti 'required' + validasi accessor 'field' C# 14)
  └─► Switch Expression (Type + Property + Relational + Extension Members)
        ├─► Klasifikasi order & rute SKU (List Pattern di ReadOnlySpan<string>)
        └─► Rakit batch & template respons JSON bersih ([..] + $$"""...""")
```

Pola-pola modern C# 14 dan .NET 10 di atas membuat kode backend tetap ringkas tanpa kehilangan disiplin rekayasa: compiler aktif memverifikasi kelengkapan field `required`, mendeteksi cabang switch yang tak terjangkau saat kompilasi, dan memotong potensi bug batas indeks list sebelum pernah sampai ke lingkungan produksi.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini untuk memantapkan keahlian pattern matching dan fitur C# 14 pada **PT Jati Rekaan Furnitama**, lalu uji seluruhnya otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Switch & List Pattern dengan Guard Relasional (`PatternSwitchList.cs`)**: Buat program single-file `solusi/latihan-1/PatternSwitchList.cs` berisi fungsi `KlasifikasiNilai(int[] angka)` memakai list pattern untuk menguji `[]`, `[var tunggal] when tunggal >= 90`, dan `[var awal, .., var akhir] when akhir is >= 50 and <= 100`, lalu jalankan pada `[10, 25, 80]` dan `[99]`.
   *Kriteria selesai:* Dijalankan lewat `dotnet run .\solusi\latihan-1\PatternSwitchList.cs` mencetak tepat `S1=RENTANG:10..80 | S2=PRIMA:99`. Pembanding: [Latihan 1](./solusi/latihan-1/PatternSwitchList.cs).

2. **Latihan 2 · Collection Expression, `required`, dan Raw String Literal (`CollectionRequiredRaw`)**: Buat proyek `solusi/latihan-2/CollectionRequiredRaw.csproj` berisi class `ProfilCabang` dengan properti `required string Kode { get; init; }`, gabungkan dua `List<string>` serta satu elemen tambahan via `[.. a, .. b, "RAK"]`, lalu bangun string JSON ringkas memakai `$$"""..."""`.
   *Kriteria selesai:* Output mencetak tepat `{"kode":"BDG-01","total":4}`. Pembanding: [Latihan 2](./solusi/latihan-2/Program.cs).

3. **Latihan 3 · C# 14 Extension Members (`ExtensionMembersCSharp14`)**: Buat proyek `solusi/latihan-3/ExtensionMembersCSharp14.csproj` pada `net10.0` yang mendefinisikan `record GudangMetric(string Nama, int Stok, int Kapasitas)` serta blok `extension(GudangMetric m)` berisi extension property `bool HampirPenuh` (>= 80% kapasitas) dan extension method `string Ringkasan()`.
   *Kriteria selesai:* Output untuk `GudangMetric("Semarang", 85, 100)` mencetak tepat `Semarang:85/100 | Penuh=True`. Pembanding: [Latihan 3](./solusi/latihan-3/Program.cs).

4. **Latihan 4 · Simulator CLI Klasifikasi Tier Order (`KlasifikasiOrderCli`)**: Buat program CLI `solusi/latihan-4/KlasifikasiOrderCli.csproj` yang mem-parsing argumen integer `<qty>`, menolak qty tidak valid atau `<= 0` dengan exit code `2` ke stderr, dan mengklasifikasikan `>= 100`, `>= 20`, atau sisanya memakai relational pattern pada `switch expression`.
   *Kriteria selesai:* Argumen `120` mencetak `KLASIFIKASI=TIER_PARTAI_BESAR` (exit `0`), sedangkan `0` keluar dengan kode `2`. Pembanding: [Latihan 4](./solusi/latihan-4/Program.cs).

---

## Ringkasan

- Gabungkan type, property, relational (`is >= 1 and <= 1000`), dan list pattern (`[var pertama, .., var terakhir]`) di dalam [switch expression](../../../05-lampiran/glosarium.md#switch-expression) untuk menggantikan cabang `if/else` rumit dan casting berisiko.
- Gunakan [collection expression](../../../05-lampiran/glosarium.md#collection-expression) (`[..a, ..b, item]`) untuk inisialisasi serta penggabungan koleksi seragam, modifier `required` untuk kontrak DTO non-opsional, dan [raw string literal](../../../05-lampiran/glosarium.md#raw-string-literal) (`$$"""..."""`) untuk teks berformat rapi bebas backslash.
- Manfaatkan fitur **C# 14** di **.NET 10**: [extension members](../../../05-lampiran/glosarium.md#extension-members) (`extension(T receiver)`) untuk menambahkan properti maupun method tambahan tanpa menyentuh kelas asal, keyword [field](../../../05-lampiran/glosarium.md#field) di accessor properti untuk validasi setter yang ringkas, serta null-conditional assignment (`obj?.Prop = nilai`).
- Pastikan kombinasi compiler `<Nullable>enable</Nullable>`, `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, serta aturan urutan pola switch selalu dipatuhi sehingga seluruh kesalahan cakupan pola maupun kelengkapan field terhenti sebelum kode menyentuh production.
- Saat menerapkan pattern matching di endpoint ASP.NET Core **PT Jati Rekaan Furnitama**, biasakan membungkus aturan bisnis kompleks ke dalam helper statis atau extension property bernama deskriptif sehingga switch expression tetap ringkas seukuran satu layar dan langsung memetakan kondisi domain ke HTTP status yang presisi tanpa nesting if/else bertingkat maupun alokasi array tambahan di heap.

---

## Referensi resmi

- [Microsoft Learn — Pattern Matching Overview (C# Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/functional/pattern-matching)
- [Microsoft Learn — Collection Expressions & Required Members (C#)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/collection-expressions)
- [Microsoft Learn — What's new in C# 14 (Extension members, `field`, null-conditional assignment)](https://learn.microsoft.com/en-us/dotnet/csharp/whats-new/csharp-14)
- [Microsoft Learn — Raw String Literals (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/strings/#raw-string-literals)

---

← [11 · Functional programming & immutability](../11-functional-programming-dan-immutability/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [13 · Asynchronous & concurrency](../13-asynchronous-dan-concurrency/README.md) →
