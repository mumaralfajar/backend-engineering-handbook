<!-- status:draft -->

# Modul 04 · Method & function

**Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Merancang deklarasi method yang bersih dengan parameter masukan serta nilai kembali tunggal maupun jamak melalui value tuple (`(decimal Subtotal, decimal Ppn, decimal Total)`).
2. Memanfaatkan optional parameter, named parameter untuk memperjelas pemanggilan di call site, dan parameter variadik `params` termasuk inovasi `params ReadOnlySpan<T>` pada C# 13/14 untuk mencegah alokasi heap yang tidak perlu.
3. Membedakan semantik serta kasus penggunaan modifier parameter **`ref`** (modifikasi variabel pemanggil di tempat), **`out`** (mengembalikan hasil tambahan gaya `Try...`), dan **`in`** (mengirim `readonly struct` lewat referensi tanpa biaya salinan).
4. Menerapkan method overloading untuk menyatukan kontrak API yang konsisten serta menulis expression-bodied member (`=>`) secara proporsional.
5. Membungkus logika pembantu menggunakan **local function** (`static` local function agar bebas closure), membangun algoritma **rekursi** dengan base case dan pengaman kedalaman (`maxDepth`) guna mencegah `StackOverflowException`, serta mengendalikan variable scope di dalam blok kode.

---

## Konsep

Ketika kode bisnis ERP **PT Jati Rekaan Furnitama** terus berkembang dari satu skrip perhitungan pesanan menjadi puluhan aturan—mulai dari validasi stok Gudang Jepara, kalkulasi volume papan kayu jati, hingga penghitungan biaya produksi bertingkat pada pohon **Bill of Materials (BOM)** untuk lemari tiga pintu—menyalin rumus yang sama di dalam method `Main` akan menciptakan codebase yang rapuh. Mengubah satu aturan pajak PPN 11% atau rumus pembulatan memaksa Anda memburu lima belas lokasi duplikat secara manual.

Memecah program menjadi **method dan function** dengan batas input, kontrak parameter, dan nilai kembali yang tegas merupakan langkah paling fundamental menuju arsitektur modular di ASP.NET Core. Modul ini membedah secara mendalam bagaimana C# meneruskan argumen di balik layar memory stack/heap, fitur fleksibilitas parameter modern, serta perlindungan terhadap bug rekursi.

### Deklarasi method, return value, dan value tuple

Sebuah method di dalam class atau struct C# mendefinisikan lima elemen anatomi kontrak: tingkat aksesibilitas (`public`, `private`, `internal`), modifier tipe (`static` atau instance), tipe pengembalian (`void` jika tidak mengembalikan data, atau tipe spesifik seperti `decimal` dan `(decimal, decimal, decimal)`), nama method yang ditulis dalam gaya `PascalCase`, serta daftar parameter di dalam tanda kurung.

Dalam skenario bisnis, sebuah fungsi kalkulasi kerap perlu mengembalikan lebih dari satu nilai sekaligus—misalnya rincian `Subtotal`, `Ppn`, dan `Total` tagihan. Alih-alih menciptakan class DTO terpisah untuk satu kalkulasi internal atau memaksa pemanggil menyiapkan tiga variabel `out`, C# modern menyediakan **value tuple** seperti `(decimal Subtotal, decimal Ppn, decimal Total)`. Berbeda dari objek class di heap, value tuple bertipe `ValueTuple<...>` adalah value type berbiaya sangat ringan dan mendukung destrukturisasi langsung di pemanggil (`var (biaya, komponen) = AgregasiBom(...);`). Untuk ekspresi tunggal satu baris seperti `BulatkanRupiah`, C# juga menawarkan **expression-bodied member** memakai tanda panah `=>` agar kode tetap ringkas tanpa kehilangan kejelasan tipe.

### Optional parameter, named parameter, dan `params ReadOnlySpan<T>`

C# menyediakan tiga fitur parameter agar pemanggilan method di sisi klien internal maupun test tetap fleksibel dan swadokumentasi:

1. **Optional parameter:** Anda dapat menyematkan nilai bawaan bertipe konstan waktu kompilasi pada parameter paling kanan (`decimal diskonPersen = 0m, decimal persenPpn = PpnDefault`). Bila pemanggil cukup menggunakan tarif standar, argumen tersebut tidak perlu dituliskan lagi. Perhatikan aturan sintaksis C# bahwa seluruh optional parameter wajib diletakkan **sesudah** seluruh parameter wajib (kecuali jika diikuti `params`).
2. **Named parameter:** Saat memanggil method yang memiliki tiga parameter angka atau boolean berturut-turut, menuliskan `KalkulatorFurnitur.HitungTagihan(hargaSatuan: 2_500_000m, qty: 2, diskonPersen: 10m)` menghilangkan kemungkinan tertukarnya `qty` dengan `diskonPersen` saat seseorang membaca kode tanpa bantuan IDE. Dengan named parameter, urutan penulisan argumen bahkan boleh dibalik asalkan tetap lengkap bagi parameter wajib.
3. **`params` dan evolusi `params ReadOnlySpan<T>` di C# 13/14 (.NET 10):** Kata kunci `params` mengizinkan pemanggil mengirim nol, satu, atau banyak argumen terpisah koma tanpa repot membuat array manual (`JumlahkanBiaya(120_000m, 45_000m, 80_000m)`). Secara historis, `params decimal[]` memaksa CLR mengalokasikan objek array baru di managed heap setiap kali method dipanggil. Sejak C# 13 hingga C# 14 di .NET 10, Anda dapat mendeklarasikan **`params ReadOnlySpan<decimal> komponenBiaya`**—compiler menempatkan nilai literal tersebut langsung di stack atau segmen konstan tanpa mengalokasikan array heap sama sekali, meningkatkan throughput layanan API berfrekuensi pemanggilan tinggi.

> [!NOTE]
> **Yang baru di versi berikutnya:** Sebelum C# 13/.NET 9–10, modifier `params` hanya berlaku untuk array (`T[]`), sehingga setiap pemanggilan helper variadik menimbulkan sampah objek sementara di Garbage Collector. Memakai `params ReadOnlySpan<T>` pada method helper baru di .NET 10 memberi ergonomi sintaks yang sama persis dengan performa alokasi memori nol di hot path server.

### Modifier parameter: `ref`, `out`, dan `in`

Secara bawaan, parameter C# diteruskan secara pass-by-value (menyalin isi nilai untuk value type, atau menyalin alamat referensi untuk reference type). Namun untuk skenario performa dan kontrak pengembalian tertentu, C# memberi tiga modifier referensi eksplisit yang wajib dituliskan di deklarasi **sekaligus** di call site agar efeknya tidak tersembunyi:

| Modifier | Arah aliran data | Kewajiban inisialisasi di pemanggil | Kewajiban isi di dalam method | Penggunaan paling tepat di backend |
|---|---|---|---|---|
| **`ref`** | Dua arah (masuk & keluar) | Variabel **wajib** sudah diisi sebelum dikirim | Boleh dibaca dan diubah; perubahan langsung mengenai variabel asli pemanggil | Memodifikasi counter/kuota di tempat (misalnya `TryPotongStok(ref stokGudang, ...)`) |
| **`out`** | Satu arah (keluar saja) | Variabel **tidak wajib** diisi sebelumnya (bahkan bisa deklarasi inline `out int sisa`) | Method **wajib** mengisi nilai ke variabel `out` di setiap jalur `return` sebelum keluar | Pola standar `Try...` (`TryParse`, `TryGetValue`, `TryPotongStok`) yang memisahkan status `bool` dari nilai hasil |
| **`in`** | Satu arah (masuk, read-only) | Variabel **wajib** sudah diisi sebelum dikirim | **Dilarang diubah** oleh method (compiler menjaga immutability lewat referensi baca) | Meneruskan `readonly struct` berukuran sedang/besar seperti `DimensiBalok` tanpa biaya menyalin seluruh field-nya |

Perhatian ekstra pada parameter **`in`**: jika Anda meneruskan `struct` yang **tidak** ditandai `readonly struct` memakai `in`, compiler C# diam-diam membuat salinan defensif (defensive copy) setiap kali Anda memanggil properti/method pada struct tersebut demi mencegah mutasi tak sengaja—justru menghapus keuntungan performanya! Karena itu, selalu pasangkan modifier `in` dengan **`readonly record struct`** atau **`readonly struct`**.

Bagaimana memilih antara **value tuple**, **parameter `out`**, dan **`record` kembalian** ketika sebuah method harus mengembalikan lebih dari satu nilai? Gunakan panduan berikut:

- **Gunakan value tuple (`(decimal Subtotal, decimal Ppn, decimal Total)`)** untuk hasil sementara antar-method internal atau helper domain ringkas (maksimal 2–4 elemen), karena alokasinya hidup langsung di stack tanpa mendefinisikan class baru.
- **Gunakan parameter `out`** hanya pada kontrak standar pola `Try...` (`bool TryPotongStok(..., out int sisa)`) di mana nilai kembalian utama berupa `bool` keberhasilan agar alur bisnis tidak bergantung pada mekanisme exception.
- **Gunakan `record` atau `class` DTO** ketika jumlah field hasil melebihi empat komponen atau menjadi bagian kontrak publik API yang berumur panjang.

Selain itu, perhatikan prioritas resolusi saat menggabungkan **`params decimal[]`** dengan **`params ReadOnlySpan<decimal>`** di C# 13/14 (.NET 10): compiler memprioritaskan overload `ReadOnlySpan<T>` apabila Anda mengirim daftar argumen terpisah koma secara langsung di call site (sehingga nol alokasi array di heap), dan hanya mengalokasikan array jika pemanggil memang mengirim sebuah objek `decimal[]`.

> [!IMPORTANT]
> **Di production:** gunakan pola `out` berawalan `Try...` (`bool TryPotongStok(..., out int sisa)`) hanya ketika kegagalan validasi merupakan alur bisnis normal yang terjadi sangat sering, sehingga kode terbebas dari biaya performa `throw` exception beruntun; untuk kasus lebih kompleks, pertimbangkan return value tuple atau Result pattern alih-alih menumpuk lima parameter `out`.

### Method overloading dan expression-bodied member

**Method overloading** memungkinkan satu class memiliki beberapa method bernama identik selama daftar tipe, jumlah, atau modifier parameternya berbeda (signature tidak boleh dibedakan hanya berdasarkan tipe nilai kembalian). Pada contoh `KalkulatorFurnitur`, terdapat dua versi `JumlahkanBiaya`: satu menerima `params ReadOnlySpan<decimal>`, satu lagi menerima `(decimal biayaDasar, int jumlahTitikAntar, decimal tarifPerTitik)`. Ini memberi konsistensi penamaan bagi pemanggil sementara implementasinya dapat didelegasikan atau disesuaikan per jenis argumen.

Hati-hati terhadap jebakan **overload ambiguity** ketika menggabungkan method overloading dengan optional parameter: jika Anda punya `Hitung(decimal harga)` dan `Hitung(decimal harga, decimal diskon = 0m)`, pemanggilan `Hitung(100_000m)` berpotensi membingungkan antara keduanya (versi tanpa parameter opsional lebih diprioritaskan aturan resolusi overload, yang bisa mengejutkan bila perilaku default keduanya berbeda). Rancang overload dengan jumlah argumen jelas atau delegasikan overload singkat ke versi paling lengkap.

### Local function, `static` local function, rekursi, dan scope

- **Scope variabel:** Variabel yang dideklarasikan di dalam blok `{ ... }` atau parameter method hanya hidup selama blok tersebut dieksekusi di frame stack. Variabel luar tetap dapat dilihat oleh blok lebih dalam—dan hati-hati terhadap shadowing nama field class oleh parameter method di dalam constructor/method non-static (selalu gunakan `this.NamaField` bila nama parameter sama dengan field).
- **Local function dan `static` local function:** Alih-alih mencemari class dengan banyak method `private` kecil yang hanya relevan bagi satu algoritma induk, Anda dapat mendefinisikan helper method tepat di dalam tubuh method induk (`static bool ValidasiRentang(...) => ...`). Menambahkan kata kunci **`static`** pada local function sangat dianjurkan karena menjamin helper tersebut tidak dapat menangkap (capture) variabel lokal method induk secara tidak sengaja—sehingga compiler tidak perlu mengalokasikan objek closure tersembunyi di heap.
- **Rekursi dan perlindungan call stack:** Ketika berhadapan dengan data berbentuk pohon hierarkis bertingkat acak—seperti struktur Bill of Materials (BOM) furnitur di mana `Lemari` berisi `Rangka Utama` yang tersusun atas beberapa `Tiang Jati` dan `Engsel`—fungsi rekursif memanggil dirinya sendiri untuk tiap sub-komponen dengan sangat bersih.

```mermaid
flowchart TD
    ROOT["HitungTotalBiayaBom(mejaJati, kedalaman=0)"] --> CHECK0{"kedalaman > 10?"}
    CHECK0 -- Tidak --> SUB1["HitungTotalBiayaBom(Daun Meja, kedalaman=1)\nBase case: SubKomponen kosong -> return 1.200.000"]
    CHECK0 -- Tidak --> SUB2["HitungTotalBiayaBom(Kaki Meja x4, kedalaman=1)"]
    SUB2 --> SUB3["HitungTotalBiayaBom(Baut Kuningan x2, kedalaman=2)\nBase case -> return 30.000"]
    SUB3 --> SUM2["Kaki Meja = 4 * (50.000 + 30.000) = 320.000"]
    SUB1 --> TOT["Meja Total = 1 * (350.000 + 1.200.000 + 320.000) = 1.870.000"]
    SUM2 --> TOT
    CHECK0 -- Ya --> ERR["throw InvalidOperationException\n(Cegah StackOverflowException!)"]
```

Setiap panggilan fungsi aktif mendorong satu **stack frame** baru ke dalam Call Stack thread (umumnya berkapasitas ~1–4 MB di .NET). Apabila sebuah fungsi rekursif kehilangan **base case** (kondisi berhenti) atau memproses pohon data rusak yang memiliki referensi melingkar (siklus data, di mana A menunjuk B dan B menunjuk A), call stack meluap dan memicu **`StackOverflowException`**. Di runtime .NET modern, `StackOverflowException` **tidak dapat ditangkap dengan blok `try/catch`**—seluruh proses aplikasi langsung mati seketika! Oleh sebab itu, seluruh fungsi rekursif produksi wajib memiliki base case yang pasti tercapai ditambah parameter penjaga **`kedalaman` vs `maksKedalaman`** (`if (kedalaman > maksKedalaman) throw new InvalidOperationException(...)`).

> [!WARNING]
> **Jebakan:** berbeda dari exception .NET biasa, `StackOverflowException` akibat rekursi tak berujung tidak bisa diselamatkan oleh `try/catch` maupun global exception handler ASP.NET Core—ia langsung membunuh proses server secara paksa. Wajib sertakan parameter `kedalaman` dan `maksKedalaman` di setiap fungsi rekursif.

---

## Praktik

Project contoh `kode/layanan-hitung/` menerapkan seluruh konsep method dan function modul ini pada layanan estimasi produksi dan stok gudang **PT Jati Rekaan Furnitama**.

### Langkah 1 · Library kalkulasi furnitur (`KalkulatorFurnitur.cs`)

Buka `kode/layanan-hitung/KalkulatorFurnitur.cs` dan pastikan seluruh isinya sama persis seperti di bawah ini:

```csharp
// File: layanan-hitung/KalkulatorFurnitur.cs
// Mendemonstrasikan return value/tuple, optional & named parameter, params ReadOnlySpan<T>,
// ref/out/in, method overloading, expression-bodied members, static local function, dan rekursi BOM.

namespace Belajar.MethodDanFunction.LayananHitung;

public readonly record struct DimensiBalok(int PanjangCm, int LebarCm, int TinggiCm);

public sealed record KomponenBom(string Nama, int JumlahPerInduk, decimal BiayaSatuan, params KomponenBom[] SubKomponen);

public static class KalkulatorFurnitur
{
    public const decimal PpnDefault = 0.11m;

    // Expression-bodied member (=>) ringkas untuk rumus satu ekspresi
    public static decimal BulatkanRupiah(decimal nilai) =>
        Math.Round(nilai, 0, MidpointRounding.AwayFromZero);

    // Parameter in: melewati readonly struct lewat referensi tanpa menyalin memory struct
    public static long HitungVolumeCm3(in DimensiBalok balok) =>
        (long)balok.PanjangCm * balok.LebarCm * balok.TinggiCm;

    // Optional parameter & return value tuple
    public static (decimal Subtotal, decimal Ppn, decimal Total) HitungTagihan(
        decimal hargaSatuan,
        int qty,
        decimal diskonPersen = 0m,
        decimal persenPpn = PpnDefault)
    {
        // static local function: bebas alokasi closure karena tidak menangkap variabel luar secara implisit
        static bool ValidasiRentang(decimal angka, decimal min, decimal max) =>
            angka >= min && angka <= max;

        if (!ValidasiRentang(qty, 1m, 1000m) || !ValidasiRentang(diskonPersen, 0m, 50m))
        {
            throw new ArgumentOutOfRangeException(nameof(qty), "Kuantitas atau persentase diskon di luar batas.");
        }

        decimal kotor = hargaSatuan * qty;
        decimal potongan = BulatkanRupiah(kotor * (diskonPersen / 100m));
        decimal subtotal = kotor - potongan;
        decimal ppn = BulatkanRupiah(subtotal * persenPpn);
        return (subtotal, ppn, subtotal + ppn);
    }

    // Method overloading #1: hitung rata-rata dari params ReadOnlySpan<decimal> (fitur C# 13/14 bebas alokasi array!)
    public static decimal JumlahkanBiaya(params ReadOnlySpan<decimal> komponenBiaya)
    {
        decimal total = 0m;
        foreach (decimal biaya in komponenBiaya)
        {
            total += biaya;
        }
        return total;
    }

    // Method overloading #2: nama method sama dengan daftar parameter berbeda (tarif dasar + faktor jarak)
    public static decimal JumlahkanBiaya(decimal biayaDasar, int jumlahTitikAntar, decimal tarifPerTitik) =>
        biayaDasar + (jumlahTitikAntar * tarifPerTitik);

    // Parameter out (pola Try... wajib mengisi nilai out di semua jalur return)
    public static bool TryPotongStok(ref int stokGudang, int diminta, out int sisaStokSetelahAmbil)
    {
        if (diminta <= 0 || diminta > stokGudang)
        {
            sisaStokSetelahAmbil = stokGudang;
            return false;
        }
        // ref mengubah langsung variabel stokGudang milik pemanggil
        stokGudang -= diminta;
        sisaStokSetelahAmbil = stokGudang;
        return true;
    }

    // Rekursi terstruktur dengan base case + batas kedalaman (maxDepth) untuk mencegah StackOverflowException
    public static decimal HitungTotalBiayaBom(KomponenBom node, int kedalaman = 0, int maksKedalaman = 10)
    {
        if (kedalaman > maksKedalaman)
        {
            throw new InvalidOperationException($"Kedalaman BOM melebihi batas aman {maksKedalaman} tingkat.");
        }

        // Base case & penggabungan cabang anak
        decimal biayaSub = 0m;
        foreach (KomponenBom anak in node.SubKomponen)
        {
            biayaSub += HitungTotalBiayaBom(anak, kedalaman + 1, maksKedalaman);
        }

        return node.JumlahPerInduk * (node.BiayaSatuan + biayaSub);
    }
}
```

### Langkah 2 · Pemanggil utama (`Program.cs`) dan verifikasi hasil

Periksa isi `kode/layanan-hitung/Program.cs`:

```csharp
// File: layanan-hitung/Program.cs
// Menjalankan demonstrasi seluruh konsep Modul 04 pada domain PT Jati Rekaan Furnitama.

using System.Globalization;

namespace Belajar.MethodDanFunction.LayananHitung;

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main()
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        Console.WriteLine("=== Demo Method & Function · PT Jati Rekaan Furnitama ===");

        // 1. Parameter 'in' dengan readonly struct
        var ukuranPapan = new DimensiBalok(200, 90, 4);
        long volumeCm3 = KalkulatorFurnitur.HitungVolumeCm3(in ukuranPapan);
        Console.WriteLine($"Volume papan (in struct): {volumeCm3.ToString("N0", BudayaId)} cm3");

        // 2. Named parameter, optional parameter, dan tuple return
        var ringkasan = KalkulatorFurnitur.HitungTagihan(
            hargaSatuan: 2_500_000m,
            qty: 2,
            diskonPersen: 10m);
        Console.WriteLine(
            $"Named + Tuple -> Subtotal={ringkasan.Subtotal.ToString("C0", BudayaId)}, PPN={ringkasan.Ppn.ToString("C0", BudayaId)}, Total={ringkasan.Total.ToString("C0", BudayaId)}");

        // 3. Overloading: params ReadOnlySpan<decimal> vs (biayaDasar, titik, tarif)
        decimal totalEkstraSpan = KalkulatorFurnitur.JumlahkanBiaya(120_000m, 45_000m, 80_000m);
        decimal totalAntar = KalkulatorFurnitur.JumlahkanBiaya(150_000m, 3, 25_000m);
        Console.WriteLine(
            $"Overload params Span -> {totalEkstraSpan.ToString("C0", BudayaId)} | Overload 3 arg -> {totalAntar.ToString("C0", BudayaId)}");

        // 4. ref & out (TryPotongStok mengubah variabel pemanggil langsung)
        int stokJepara = 12;
        bool berhasil = KalkulatorFurnitur.TryPotongStok(ref stokJepara, 5, out int sisa);
        Console.WriteLine($"ref/out TryPotongStok -> berhasil={berhasil}, stokJepara={stokJepara}, sisa={sisa}");

        // 5. Rekursi pohon komponen BOM (Bill of Materials)
        var mejaJati = new KomponenBom(
            "Meja Makan 6 Kursi", 1, 350_000m,
            new KomponenBom("Daun Meja Jati", 1, 1_200_000m),
            new KomponenBom(
                "Kaki Meja", 4, 50_000m,
                new KomponenBom("Baut Pengunci Kuningan", 2, 15_000m)));

        decimal biayaProduksi = KalkulatorFurnitur.HitungTotalBiayaBom(mejaJati);
        Console.WriteLine($"Rekursi BOM Meja Jati -> Biaya Produksi {biayaProduksi.ToString("C0", BudayaId)}");
        return 0;
    }
}
```

Jalankan project dari folder `kode/`:

```powershell
dotnet run --project .\layanan-hitung\LayananHitung.csproj
```

Output yang dihasilkan:

```text
=== Demo Method & Function · PT Jati Rekaan Furnitama ===
Volume papan (in struct): 72.000 cm3
Named + Tuple -> Subtotal=Rp4.500.000, PPN=Rp495.000, Total=Rp4.995.000
Overload params Span -> Rp245.000 | Overload 3 arg -> Rp225.000
ref/out TryPotongStok -> berhasil=True, stokJepara=7, sisa=7
Rekursi BOM Meja Jati -> Biaya Produksi Rp1.870.000
```

Amati baris keempat dan kelima: variabel lokal `stokJepara` di dalam `Main` benar-benar berkurang dari `12` menjadi `7` karena dilewatkan dengan `ref`, sekaligus variabel `sisa` tercipta lewat `out`. Lalu pada perhitungan BOM `Meja Makan 6 Kursi`, `Kaki Meja` dikali `4` sementara setiap kaki menjumlahkan `50.000 + (2 x 15.000) = 80.000`, menghasilkan subtotal kaki `320.000`, ditambah daun meja `1.200.000` dan perakitan utama `350.000` hingga genap `Rp1.870.000`.

Untuk menguji seluruh kode contoh serta keempat latihan sekaligus secara otomatis, jalankan:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

---

## Konvensi & best practice production

Di codebase ASP.NET Core berskala besar, disiplin perancangan signature method berikut menjaga kejelasan kontrak antar-tim:

- **Pertahankan jumlah parameter maksimal 3–4 buah per method; bila lebih, gabungkan ke dalam `record` input:** Method berisikan tujuh parameter bertipe `string` atau `decimal` memicu kesalahan urutan argumen sekalipun named parameter tersedia.
- **Utamakan nilai kembali murni (value tuple atau record) daripada modifier `ref`/`out` di logika bisnis umum:** Gunakan `out` secara terukur terutama untuk method pola `Try...` (`TryParse`, `TryGetValue`), dan `in` khusus pada `readonly struct` berdimensi besar di jalur performa kritis.
- **Tandai local function dengan `static` secara default:** Apabila local function tidak wajib membaca variabel lokal di method induk, menambahkan `static` menegakkan isolasi scope dan membebaskan heap dari alokasi closure.
- **Selalu sediakan `maxDepth` atau konversi ke loop iteratif berbasis `Stack<T>` bila kedalaman data pengguna tidak terbatas:** Untuk struktur organisasi atau BOM yang dikendalikan input pengguna, pembatas kedalaman mencegah insiden fatal `StackOverflowException`.
- **Hindari mengubah nilai optional parameter yang sudah dirilis pada public library API:** Karena nilai default optional parameter disisipkan oleh compiler ke sisi **pemanggil** pada waktu kompilasi (mirip `const`), mengganti nilai default di satu `.dll` tanpa me-recompile proyek pemanggil membuat pemanggil lama tetap mengirim nilai default lawas.
- **Tulis komentar dokumentasi XML (`/// <summary>`) untuk method publik lintas modul:** Ketika method helper maupun kalkulator domain dipanggil oleh tim lain di solution yang sama (misalnya memisahkan project `Domain` dan `Api` pada modul ASP.NET Core nanti), komentar XML menampilkan kontrak satuan (Rupiah, gram, persentase `0..100` vs rasio `0..1`) langsung di tooltip editor pengguna.
- **Jaga kemurnian (purity) fungsi kalkulasi terhadap efek samping tersembunyi:** Method berawalan `Hitung...` sebaiknya tidak menyentuh `Console.WriteLine`, waktu sistem tak deterministik, atau database secara langsung; terima seluruh nilai masukan sebagai argumen eksplisit supaya hasilnya deterministik ketika diuji secara paralel.
- **Manfaatkan parameter signature yang jelas sebagai dasar Minimal API dan Controller ASP.NET Core:** Pada ASP.NET Core modern nanti, parameter method endpoint handler (seperti `decimal harga, int qty = 1`) langsung dipetakan secara otomatis dari route, query string, dan DI container berdasarkan tipe serta nama parameternya—disiplin merancang parameter opsional, `in` struct, dan return value di modul ini akan langsung terpakai saat Anda mendefinisikan endpoint Web API pertama.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai `in` pada non-readonly struct sehingga memicu defensive copy diam-diam

Menaruh modifier `in` pada `struct` biasa (bukan `readonly struct`) yang punya method non-readonly:

```csharp
// Pseudo-code (salah — struct non-readonly tetap disalin oleh compiler tiap properti/method dipanggil!)
public struct PosisiKargo { public int X; public int Hitung() => X * 2; }
public static int Proses(in PosisiKargo p) => p.Hitung(); // CLR membuat salinan p dulu!
```

Compiler takut `Hitung()` mengubah field `X`, jadi setiap pemanggilan memicu penyalinan ulang di stack. Perbaikannya adalah selalu mendeklarasikan **`public readonly record struct`** saat merancang tipe nilai kecil untuk parameter `in`.

### 2. Rekursi tanpa base case yang pasti atau tanpa penjaga kedalaman (`maxDepth`)

Menulis fungsi rekursif atas data pohon input eksternal tanpa mengecek kedalaman pemanggilan:

```csharp
// Pseudo-code (salah — siklus data BOM memicu StackOverflowException yang membunuh proses!)
decimal HitungTanpaGuard(KomponenBom node) =>
    node.BiayaSatuan + node.SubKomponen.Sum(anak => HitungTanpaGuard(anak));
```

Jika dua simpul saling merujuk atau kedalaman melebihi ribuan level, proses ASP.NET Core langsung crash tanpa tercatat oleh middleware penangkap error. Selalu sertakan `kedalaman` serta batas `maksKedalaman`.

### 3. Menganggap non-static local function bebas biaya alokasi memori di dalam loop panas

Menangkap variabel lokal method induk di dalam non-static local function yang kemudian dikonversi menjadi delegate (`Func<...>`), padahal data tersebut cukup dikirim sebagai parameter eksplisit:

```csharp
// Pseudo-code (salah — non-static local function menangkap 'faktorPpn' menjadi objek closure di heap!)
decimal HitungDenganClosure(decimal[] daftarHarga, decimal faktorPpn)
{
    decimal TambahPajak(decimal h) => h * (1m + faktorPpn); // capture faktorPpn
    Func<decimal, decimal> proyeksi = TambahPajak; // mengalokasi delegate + closure
    return daftarHarga.Sum(proyeksi);
}
```

Pada pemrosesan ribuan baris faktur di hot path, alokasi objek penangkap variabel tersembunyi tersebut membebani Garbage Collector secara diam-diam. Perbaikannya adalah menandai helper sebagai **`static`** local function (`static decimal TambahPajak(decimal h, decimal ppn)`) dan meneruskan nilai secara eksplisit lewat parameter, sehingga compiler menjamin zero closure allocation serta membantu developer segera melihat seluruh dependensi data fungsi pembantu tersebut.

---

## Di dunia nyata

Dalam pengembangan aplikasi ERP **PT Jati Rekaan Furnitama** memakai ASP.NET Core, seluruh teknik modul ini langsung menjadi tulang punggung struktur kode produksi:

- **Method Service & Request Handler (Bagian II & III):** Setiap method service menerima `record` command/request yang ringkas, memanfaatkan local function `static` untuk memvalidasi sub-aturan, mengembalikan hasil terstruktur (tuple atau Result record), dan memakai named parameter di unit test xUnit agar skenario pengujian tetap jelas dibaca tanpa perlu menebak arti setiap argumen angka.
- **Pola `TryParse` / `TryGet...` dengan `out` di Parsing & Cache:** Pengambilan data konfigurasi gudang, parsing token, dan cache in-memory `IMemoryCache.TryGetValue(key, out var item)` mengandalkan kontrak `out` bawaan .NET agar cache miss ditangani tanpa melempar exception. Ketika mengembangkan aplikasi berkecepatan tinggi, penggunaan `params ReadOnlySpan<T>` pada helper pemformatan log maupun builder SQL membantu menekan tekanan Garbage Collector secara signifikan.
- **Agregasi hierarki kategori furnitur & BOM produksi:** Perhitungan harga pokok produksi bertingkat maupun pohon kategori bertingkat di katalog produk menggunakan fungsi rekursif dengan parameter `maxDepth` sebelum hasil finalnya disimpan ke database relasional. Seperti terlihat pada `KalkulatorBomRekursif` di `solusi/latihan-4`, pembatas `maksKedalaman` memastikan pohon produksi lemari 3 pintu berjumlah `15` node komponen berhasil dihitung tepat `Rp2.960.000`, sementara input kedalaman berlebih langsung tertolak dengan `InvalidOperationException` sebelum menyentuh batas Call Stack sistem operasi.

Selain itu, saat membaca kembali solusi latihan di folder `solusi/latihan-2`, perhatikan bagaimana ketiga modifier bekerja beriringan dalam satu domain gudang: `in DimensiPeti` meniadakan duplikasi field saat menghitung volume kontainer kayu, `ref int stokSaatIni` memperbarui saldo stok unit secara langsung di tempat, dan `TryHitungDiskon` memakai `out` agar kasus persentase di luar batas `0..50` ditolak rapi via nilai balik `false` dan `exit code 1`. Memahami kapan memilih kembalian tuple versus modifier `ref`/`out`/`in` membekali Anda untuk membaca serta menulis library .NET standar maupun aplikasi enterprise modern secara percaya diri.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu verifikasi solusinya terhadap implementasi di folder `solusi/`.

1. **[Dasar]** Buat skrip file-based `HitungOngkirMethod.cs` berisi helper expression-bodied `Bulatkan` serta method `HitungTotalKirim(decimal tarifDasar, int jarakKm, decimal biayaPerKm = 3_500m, params ReadOnlySpan<decimal> biayaTambahan)`, lalu uji dua skenario pemanggilan: menggunakan named parameter + nilai default, serta memanggil dengan dua argumen variadik ekstra (`25_000m, 15_000m`).
   - *Kriteria selesai:* `dotnet run .\HitungOngkirMethod.cs` mencetak ongkir reguler `Rp240.000` dan ongkir khusus `Rp300.000`.
2. **[Menengah]** Buat project console `DemoRefOutIn.csproj` berisi `readonly record struct DimensiPeti`, method `HitungVolumeCm3(in DimensiPeti peti)`, `TerapkanPenyesuaianStok(ref int stokSaatIni, int deltaPerubahan)`, dan `TryHitungDiskon(decimal subtotal, decimal persen, out decimal nominalDiskon)` yang menolak persentase `< 0` atau `> 50` (`return false`, `exit code 1`).
   - *Kriteria selesai:* argumen default menghasilkan `Volume=1.200.000 cm3`, `Stok=14`, `diskon=Rp600.000`; memberi argumen persentase `75` mengembalikan exit code `1`.
3. **[Menengah]** Buat project `OverloadDanLocalFunc.csproj` yang mengimplementasikan dua overload `HitungHargaAkhir`: versi nominal `(decimal harga, decimal diskonNominal)` dan versi persentase `(decimal harga, int diskonPersen, decimal kuponTambahan = 0m)`, masing-masing menggunakan `static` local function untuk validasi maupun kalkulasi internal.
   - *Kriteria selesai:* `HitungHargaAkhir(2_000_000m, 250_000m)` mencetak `Rp1.750.000`, sedangkan `HitungHargaAkhir(2_000_000m, 15, 50_000m)` mencetak `Rp1.650.000`.
4. **[Tantangan]** Buat kalkulator pohon Bill of Materials `KalkulatorBomRekursif.csproj` dengan record `SimpulBom`, fungsi rekursif `AgregasiBom` mengembalikan tuple `(decimal TotalBiaya, int TotalKomponen)`, dan guard `maksKedalaman` yang dapat dikendalikan dari argumen CLI (`exit code 2` bila terlampaui).
   - *Kriteria selesai:* dijalankan tanpa argumen menghitung `15 node komponen` dan `Biaya Rp2.960.000`; dijalankan dengan argumen batas kedalaman `1` mencetak penolakan ke `Console.Error` dengan `exit code 2`.

---

## Ringkasan

- Gunakan **value tuple** atau record kembalian dan **expression-bodied member** (`=>`) untuk menjaga method tetap ringkas dan bertipe aman.
- **Optional parameter** serta **named parameter** meningkatkan fleksibilitas dan keterbacaan di call site, sementara **`params ReadOnlySpan<T>`** menghadirkan argumen variadik bebas alokasi array di .NET 10.
- Pahami perbedaan **`ref`** (mutasi dua arah), **`out`** (keluaran wajib ala `Try...`), dan **`in`** (referensi read-only optimal untuk `readonly struct`).
- Manfaatkan **`static` local function** guna mencegah alokasi closure tak sengaja dan lindungi setiap algoritma **rekursi** dengan **base case** serta batas **kedalaman maksimum (`maxDepth`)** untuk mencegah `StackOverflowException`.

---

## Referensi resmi

- [Microsoft Learn — Methods (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/methods)
- [Microsoft Learn — Parameter modifiers (`ref`, `out`, `in`, `params`)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/keywords/method-parameters)
- [Microsoft Learn — Local functions (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/local-functions)
- [Microsoft Learn — `params` collections (`ReadOnlySpan<T>` in C# 13+)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/keywords/params)

---

← [03 · Control flow](../03-control-flow/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [05 · Collections & struktur data](../05-collections-dan-struktur-data/README.md) →
