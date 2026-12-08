<!-- status:draft -->

# Modul 02 · Variabel, tipe data & operator

**Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memilih antara variabel, `const`, dan `readonly` sesuai waktu penentuan nilai (saat kompilasi versus runtime) dan kebutuhan immutability di layanan backend.
2. Menggunakan tujuh tipe data bawaan utama C# (`int`, `long`, `double`, `decimal`, `bool`, `char`, `string`) secara tepat, khususnya memisahkan kapan `decimal` wajib menggantikan `double` pada perhitungan keuangan.
3. Menjelaskan perbedaan perilaku memory antara value type di stack dan reference type di heap, termasuk mengapa `string` bersifat immutable walaupun termasuk reference type.
4. Menggunakan inferensi tipe `var` secara aman tanpa terjebak literal `double` yang disangka `decimal`, serta melindungi operasi numerik dengan `checked` agar overflow tidak lolos diam-diam.
5. Mengonversi antar-tipe melalui implicit/explicit casting dan parsing aman (`TryParse` dengan `CultureInfo`), memakai operator aritmetika, logika short-circuit, dan null-coalescing (`??`, `??=`, `?.`), serta membaca input `Console.ReadLine` dan memformat keluaran dengan string interpolation.

---

## Konsep

Saat aplikasi ERP **PT Jati Rekaan Furnitama** memproses surat pesanan meja makan jati dari diler Surabaya, setiap angka yang masuk melalui terminal, form web, atau file impor harus ditempatkan pada wadah memory yang tepat. Memilih tipe data yang salah bukan sekadar masalah kosmetik kode: memilih `int` ketika berat kiriman dalam gram melewati 2 miliar menyebabkan nilai berubah menjadi negatif akibat integer overflow; memilih `double` untuk tarif PPN 11% menimbulkan selisih pembulatan beberapa rupiah di laporan akuntansi akhir bulan; dan menyamakan perilaku `struct` dengan `class` memunculkan bug mutasi data antar-lapisan aplikasi.

Karena C# adalah bahasa bertipe statis kuat (strongly typed), setiap nilai mempunyai tipe tetap yang diperiksa compiler Roslyn sebelum program menyentuh CPU. Bagian konsep berikut membedah mekanisme variabel, tata letak memory stack/heap, dan operator inti C# agar keputusan Anda saat menulis domain logic berdiri di atas alasan teknis yang kokoh.

### Variabel, `const`, dan `readonly`

Variabel adalah nama simbolis yang menunjuk ke lokasi penyimpanan nilai di memory. Pada kode produksi, Anda sering membutuhkan nilai yang sama sekali tidak boleh berubah setelah ditetapkan agar aturan bisnis seperti persentase PPN (`11%`) atau batas kuantitas per baris pesanan tidak rusak secara tidak sengaja di tengah eksekusi. C# menyediakan dua mekanisme utama yang tampak mirip, tetapi bekerja pada fase siklus hidup yang sangat berbeda:

1. **`const` (konstanta waktu kompilasi):** Nilai `const` harus sudah diketahui secara pasti ketika Roslyn mengompilasi file `.cs` menjadi Intermediate Language. Akibatnya, Anda hanya dapat mengisi `const` dengan literal primitif (`int`, `decimal`, `bool`, `char`, `string`), ekspresi konstan lain, atau `null`. Ketika Anda menulis `public const decimal TarifPpn = 0.11m;`, compiler menanam nilai `0.11` langsung ke dalam bytecode lokasi pemanggilnya. Konsekuensinya, jika nilai `const` di sebuah library `.dll` diubah dan library tersebut di-replace tanpa mengompilasi ulang file pemanggilnya, pemanggil lama masih menyimpan angka `const` yang usang.
2. **`readonly` (konstanta runtime):** Nilai `readonly` boleh ditentukan saat program berjalan, misalnya membaca jam startup server dari `DateTimeOffset.UtcNow`, menginisialisasi `CultureInfo.GetCultureInfo("id-ID")`, atau menerima parameter lewat `constructor` saat objek `KartuStokClass` diciptakan. Anda dapat memakai `readonly` pada instance field maupun `static readonly` pada level class. Begitu `constructor` atau static initializer selesai berjalan, field tersebut terkunci permanen dan tidak bisa di-assign ulang dari luar.

Gunakan aturan praktis berikut di backend ASP.NET Core: pakai `const` hanya untuk fakta matematis atau konstanta lokal yang benar-benar permanen di dalam satu unit (misalnya jumlah bulan dalam setahun `12`, atau konstanta internal dalam satu assembly); pakai `static readonly` atau opsi konfigurasi ter-inject untuk parameter bisnis atau objek seperti `CultureInfo`, `TimeZoneInfo`, maupun aturan pajak yang berpotensi berubah antar-deployment tanpa merombak kode pemanggil.

### Tujuh tipe bawaan utama dan presisi angka uang (`decimal`)

C# memiliki daftar tipe nilai dan referensi yang lengkap, namun pada 95% pekerjaan backend sehari-hari Anda bertumpu pada tujuh tipe bawaan utama berikut:

| Kata kunci C# | Tipe .NET | Ukuran | Rentang / Representasi | Kasus penggunaan backend yang tepat |
|---|---|---|---|---|
| `int` | `System.Int32` | 32 bit (4 byte) | `-2.147.483.648` s.d. `2.147.483.647` | Jumlah unit stok, indeks halaman, durasi detik, tahun |
| `long` | `System.Int64` | 64 bit (8 byte) | ±`9,22 × 10^18` | Berat total gram kontainer, ukuran file byte, ID database 64-bit, timestamp epoch ms |
| `double` | `System.Double` | 64 bit IEEE 754 | Presisi ±15–17 digit biner | Pengukuran fisik ilmiah (kadar air kayu, suhu, koordinat GPS, statistik) |
| `decimal` | `System.Decimal` | 128 bit (16 byte) | 28–29 digit desimal basis-10 | Harga satuan, diskon, DPP, PPN, saldo, omzet mata uang apa pun |
| `bool` | `System.Boolean` | 1 byte | `true` atau `false` | Status aktif, flag ketersediaan stok, hasil validasi |
| `char` | `System.Char` | 16 bit UTF-16 | Satu code unit Unicode (`'A'`) | Grade kayu tunggal, kode kelas gudang, pemisah karakter |
| `string` | `System.String` | Referensi heap | Rangkaian karakter UTF-16 immutable | Nama produk, SKU, alamat kota, JSON payload, query SQL |

Perhatikan baris `double` versus `decimal`. Mengapa `double` yang ukurannya 64 bit tetap gagal menyajikan operasi `0.1 + 0.2` secara akurat? CPU menyimpan `float` dan `double` memakai standar biner IEEE 754 (basis 2). Pecahan sederhana berbasis sepuluh seperti `0.1` atau `0.2` menjadi pecahan berulang tak hingga di basis 2, mirip bagaimana `1/3` menjadi `0.33333...` di basis 10. Karena hanya tersedia 53 bit mantissa di `double`, sisa pecahan terpotong sehingga `0.1 + 0.2` tersimpan sebagai `0.30000000000000004` di memory.

Sebaliknya, tipe `decimal` di CLR dirancang khusus memakai representasi basis-10 berkapasitas 128 bit dengan faktor skala pangkat 10 eksak. Saat Anda menambahkan akhiran literal `m` (`0.1m + 0.2m`), hasil di memory tepat bernilai `0.3`. Harga yang harus dibayar adalah penggunaan memory dua kali lipat (`16` byte dibanding `8` byte) dan operasi CPU yang lebih lambat dibanding instruksi floating-point hardware, namun pengorbanan nanodetik itu sepenuhnya sepadan dibandingkan bencana rekonsiliasi keuangan di sistem ERP.

> [!IMPORTANT]
> **Di production:** seluruh angka uang—mulai dari harga satuan furnitur, nilai potongan kupon, DPP, PPN, sampai total tagihan—wajib bertipe `decimal` dan menggunakan `Math.Round(..., 0, MidpointRounding.AwayFromZero)` atau aturan pembulatan resmi akuntansi perusahaan. Jangan pernah menggunakan `double` atau `float` untuk nilai moneter, meskipun kolom input berasal dari JSON angka pecahan.

### Value type vs reference type, stack vs heap

Untuk memprediksi apakah mengubah isi satu variabel ikut mengubah variabel lain di dalam method berbeda, Anda perlu memahami cara CLR memetakan memory ke dua wilayah utama: stack dan heap.

```mermaid
flowchart LR
    subgraph STACK["Stack (Per Thread · Menyalin Nilai / Alamat)"]
        V1["rakA (struct KoordinatRak)\nLorong = 3, Tingkat = 2"]
        V2["rakB (struct salinan independen)\nLorong = 9, Tingkat = 2"]
        R1["kartu1 (referensi)"]
        R2["kartu2 (salinan referensi)"]
    end

    subgraph HEAP["Managed Heap (Dikelola Garbage Collector)"]
        H1["Objek KartuStokClass\nKodeSku = 'JTI-MJ-001'\nJumlahStok = 10"]
        S1["Objek string 'Jepara' (immutable)"]
        S2["Objek string 'JEPARA' (baru)"]
    end

    R1 --> H1
    R2 --> H1
```

Pada C#, tipe data terbagi ke dalam dua kategori semantik utama:

1. **Value type (`int`, `long`, `double`, `decimal`, `bool`, `char`, `struct`, `enum`):** Variabel value type menyimpan data nilainya secara langsung. Ketika sebuah value type dideklarasikan sebagai variabel lokal di dalam method, datanya hidup di **stack**. Ketika Anda menulis `KoordinatRak rakB = rakA;`, runtime menyalin seluruh isi field `Lorong` dan `Tingkat` ke ruang memory baru untuk `rakB`. Mengubah `rakB.Lorong = 9` sama sekali tidak menyentuh `rakA.Lorong` (`3`). Value type juga secara bawaan tidak dapat menyimpan `null` kecuali dibungkus menjadi nullable value type (`decimal?` atau `int?`, yang sebenarnya adalah struktur `Nullable<T>`).
2. **Reference type (`class`, `string`, array, `record class`, `interface`):** Variabel reference type yang berada di stack tidak menampung isi data objeknya, melainkan hanya menyimpan alamat memory (pointer terkelola) sebesar 64 bit yang menunjuk ke objek sesungguhnya di **managed heap**. Saat Anda menulis `var kartu2 = kartu1;`, yang disalin ke `kartu2` hanyalah salinan alamat menunjuk ke objek `KartuStokClass` yang sama persis. Karena kedua variabel menunjuk target heap yang identik, mengubah `kartu2.JumlahStok = 10` otomatis tampak ketika kode membaca `kartu1.JumlahStok`. Ketika tidak ada lagi variabel stack atau objek aktif lain yang memegang referensi ke objek heap tersebut, **Garbage Collector (GC)** membebaskan ruang memory-nya secara otomatis.

Ada satu kasus khusus perilaku penting pada reference type yang sering membingungkan pemula: **`string`**. Secara teknis `string` memang reference type yang hidup di heap, tetapi `string` bersifat **immutable** (tidak bisa diubah setelah tercipta). Setiap method manipulasi teks seperti `.ToUpperInvariant()`, `.Trim()`, atau penggabungan string tidak memodifikasi isi objek string lama di tempat—semuanya mengalokasikan objek `string` baru di heap dan mengembalikan referensi baru. Akibatnya, `string` sering terasa berperilaku aman layaknya value type saat dilempar antar-variabel.

### `var` dan type inference

C# mendukung **type inference** melalui kata kunci `var` untuk variabel lokal di dalam method. Saat Anda menulis `var kartu1 = new KartuStokClass("JTI-MJ-001", 24);`, compiler Roslyn menentukan tipe `kartu1` secara statis pada waktu kompilasi berdasarkan ekspresi di sisi kanan tanda sama dengan (`=`). Kode IL yang dihasilkan **100% identik** dengan menuliskan `KartuStokClass kartu1 = ...;`—`var` bukan tipe dinamis seperti JavaScript lama, sehingga sekali disimpulkan menjadi `KartuStokClass`, variabel `kartu1` tidak akan pernah bisa diisi nilai `string` atau `int`.

Kapan sebaiknya menggunakan `var`, dan kapan sebaiknya menuliskan tipe eksplisit?

- **Gunakan `var`** ketika tipe di sisi kanan sudah terlihat kasat mata (`var daftar = new List<string>();`, `var zonaWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");`) atau ketika nama tipe generiknya panjang dan berulang sehingga merusak keterbacaan baris.
- **Tuliskan tipe eksplisit (atau berhati-hatilah dengan sufiks literal)** ketika ekspresi kanan berupa angka literal atau pemanggilan method yang tipe kembaliannya tidak langsung terbaca mata manusia. Sebagai ilustrasi nyata, `var harga = 1500.50;` tanpa akhiran huruf `m` disimpulkan oleh compiler menjadi **`double`**, bukan `decimal`! Kesalahan sepele melupakan satu huruf `m` di belakang literal bisa menyelundupkan floating-point biner ke perhitungan harga apabila Anda terbiasa menulis `var` secara membabi buta.
- `var` **hanya berlaku** untuk variabel lokal yang langsung diberi nilai awal pada baris deklarasi yang sama; Anda tidak boleh menulis `var catatan;` tanpa inisialisasi, dan tidak boleh memakai `var` sebagai tipe field class, parameter method, maupun nilai kembali method.

### Konversi implicit, explicit casting, `checked`, dan `Parse`/`TryParse`

Dalam proses pengiriman data dari input HTTP maupun baris perintah ke kalkulasi gudang, data sering berpindah jenis dan ukuran tipe:

1. **Implicit conversion (widening):** C# mengizinkan perubahan tipe secara otomatis tanpa simbol khusus apabila tidak ada potensi kehilangan data maupun presisi. Mengubah `int` (32 bit) ke `long` (64 bit) atau ke `decimal` (128 bit) berlangsung aman secara implisit karena setiap nilai `int` dapat ditampung utuh oleh tipe tujuan. Namun, C# **melarang** konversi implisit dari `double` ke `decimal` karena semantik presisi keduanya berbeda.
2. **Explicit conversion (casting / narrowing):** Ketika Anda memindahkan nilai dari wadah besar ke wadah lebih sempit (seperti `long` ke `int`, atau `decimal` ke `int`) atau memaksa konversi antar-tipe yang berpotensi memangkas pecahan (seperti `decimal` dibagi `int`), Anda wajib menuliskan cast eksplisit seperti `(int)beratKg` atau `(decimal)qty`. Cast ini menegaskan kepada compiler bahwa Anda sadar bagian desimal atau bit teratas bisa terpotong.
3. **Proteksi overflow dengan `checked` dan `unchecked`:** Secara bawaan, operasi aritmetika integer di C# berjalan dalam mode `unchecked` demi kecepatan eksekusi: bila `int.MaxValue` (`2.147.483.647`) ditambah `1`, nilainya berputar diam-diam (**wraparound**) menjadi `-2.147.483.648` tanpa melempar error apa pun! Bayangkan jika penghitungan total berat muatan kontainer dalam miligram berputar menjadi angka negatif sehingga sistem logistik mengira ongkos kirim nol rupiah. Membungkus perhitungan sensitif dalam blok atau ekspresi `checked(...)` memaksa CLR melempar `OverflowException` tepat saat batas maksimum tipe numerik dilampaui.
4. **Konversi dari teks (`Parse` vs `TryParse`) dan peran `CultureInfo`:** Input dari CLI `args`, `Console.ReadLine()`, ataupun query string URL selalu hadir sebagai `string`, bukan angka. Memanggil `int.Parse(teks)` atau `decimal.Parse(teks)` bekerja bila input dipastikan valid, tetapi langsung melempar `FormatException` bila user mengetik `"lima"` atau spasi kosong—dan di aplikasi web bertrafik tinggi, menangkapi puluhan exception validasi secara beruntun menguras CPU. Gunakan pola standar `.NET`: **`TryParse`**, yang mengembalikan `bool` sukses/gagal sambil mengisi variabel keluaran (`out`) secara aman tanpa exception.
   Di luar `TryParse`, perhatikan parameter **`CultureInfo`**. Pada Windows berbahasa Inggris (`en-US`), tanda titik `.` dianggap pemisah desimal dan koma `,` adalah pemisah ribuan. Sebaliknya, pada container Linux atau mesin dengan locale Indonesia (`id-ID`), koma `,` dianggap pemisah desimal dan titik `.` adalah pemisah ribuan! Akibatnya, `decimal.TryParse("18.45", ...)` tanpa `CultureInfo.InvariantCulture` bisa terbaca sebagai `1845` pada komputer tertentu. Untuk mem-parse input teknis/API maupun angka terstandar titik desimal, selalu berikan `CultureInfo.InvariantCulture`; sebaliknya, gunakan `CultureInfo.GetCultureInfo("id-ID")` hanya ketika Anda memformat tampilan Rupiah untuk mata manusia.

> [!WARNING]
> **Jebakan:** di dalam .NET SDK, aritmetika integer secara default tidak melempar `OverflowException`, dan `decimal.TryParse` tanpa parameter `CultureInfo` mengikuti setelan locale sistem operasi server. Dua kelalaian ini menyebabkan bug yang lulus di laptop Windows developer namun meleset diam-diam di server Linux production.

### Operator aritmetika, perbandingan, logika, dan null-coalescing

C# menyediakan seperangkat operator lengkap yang memiliki aturan evaluasi ketat:

- **Operator aritmetika (`+`, `-`, `*`, `/`, `%`):** Jebakan klasik pemula di C# (maupun Java) adalah **pembagian integer**: ekspresi `5 / 2` di mana kedua operand bertipe `int` selalu membuang sisa pecahan dan menghasilkan `int` bernilai `2`, bukan `2.5`! Untuk memaksa hasil pecahan desimal, setidaknya salah satu operand harus bertipe `decimal` atau di-cast secara eksplisit terlebih dahulu: `(decimal)qty / (qty + 1)` atau `5m / 2`. Operator sisa bagi (`%` / modulo) tetap mengembalikan sisa pembagian (misalnya `5 % 2 == 1`).
- **Operator perbandingan (`==`, `!=`, `<`, `<=`, `>`, `>=`) dan logika short-circuit (`&&`, `||`, `!`):** Operator `&&` (DAN) dan `||` (ATAU) melakukan **short-circuit evaluation**: jika sisi kiri `&&` sudah bernilai `false` (misalnya `!int.TryParse(...)`), sisi kanan tidak dieksekusi sama sekali sehingga aman dipakai sebagai penjaga syarat sebelum menggunakan variabel hasil parsing.
- **Operator pengaman nilai null (`??`, `??=`, `?.`):** Sejak `.NET` modern mengaktifkan `<Nullable>enable</Nullable>`, tipe seperti `string` tidak boleh diberi `null` kecuali ditulis secara eksplisit sebagai `string?` atau `decimal?`. C# memberi tiga operator utama agar kode terbebas dari rentetan `if (x != null)`:
  - **`??` (null-coalescing):** Mengambil nilai sisi kiri jika tidak `null`; jika `null`, mengembalikan nilai cadangan di sisi kanan (`diskonOpsional ?? 0m`). Berbeda dari JavaScript `||`, angka `0m` atau teks `""` tetap dianggap nilai sah oleh `??` dan tidak pernah tertimpa nilai cadangan!
  - **`??=` (null-coalescing assignment):** Mengisi nilai sisi kanan ke dalam variabel sisi kiri **hanya apabila** variabel kiri saat itu bernilai `null` (`diskonOpsional ??= 0m`).
  - **`?.` (null-conditional / optional chaining):** Mengakses properti atau memanggil method hanya jika objek sebelum tanda `?` tidak `null`; bila `null`, seluruh ekspresi mengevaluasi ke `null` alih-alih meledak dengan `NullReferenceException` (`catatanRak?.Length ?? 0`).

> [!NOTE]
> **Yang baru di versi berikutnya:** Mulai C# 11 ke atas hingga C# 14 (.NET 10), Anda bisa menulis **raw string literal** dengan pembatas tiga tanda kutip (`""" ... """`) lengkap bersama `$"..."` (`$"""..."""`) untuk merangkai template teks multi-baris, payload JSON, atau kuitansi berformat rapi tanpa perlu membumbuhkan karakter escape `\"` maupun `\n` manual—dan compiler otomatis membuang indentasi kiri sesuai posisi penutup `"""`.

### Console input/output dan string interpolation

Saat membangun program CLI atau alat bantu migrasi data, aplikasi berinteraksi melalui aliran teks standar:

- **`Console.WriteLine` vs `Console.Write` vs `Console.Error.WriteLine`:** Output normal diarahkan ke standard output (`stdout`), sedangkan pesan kesalahan validasi atau kegagalan parsing **harus** ditulis ke `Console.Error.WriteLine(...)` (`stderr`) diikuti pengembalian exit code bukan nol (`return 1;`) agar skrip pipeline CI maupun proses shell pemanggil langsung mendeteksi kegagalan walau output di-redirect ke file. Pada Windows, setel `Console.OutputEncoding = System.Text.Encoding.UTF8;` di awal `Main` agar simbol mata uang dan karakter Unicode tercetak utuh.
- **`Console.ReadLine()`:** Membaca satu baris string (atau `null` bila mencapai akhir stream/EOF ketika `stdin` di-pipe dan habis). Karena nilai kembaliannya bertipe `string?` (bisa `null`), biasakan langsung menyaringnya dengan `string.IsNullOrWhiteSpace(...)` dan mem-parse angka lewat `TryParse`, bukan langsung mem-cast.
- **String interpolation (`$"..."`) dan penentu format:** Alih-alih merangkai string dengan operator `+` yang menyulitkan pembacaan dan mencampur pemisah, gunakan `$"Produk: {namaProduk} | Harga: {hargaSatuan:N2}"` atau panggilan eksplisit `hargaSatuan.ToString("C0", BudayaId)`. Penentu format standar seperti `N0` (angka bulat berpemisah ribuan), `F2` (angka desimal tetap dua digit belakang koma), `P0` (persentase), dan `C0` (mata uang Rupiah tanpa angka sen) langsung mengubah data numerik menjadi teks laporan yang konsisten.

---

## Praktik

Pada langkah praktik berikut, kita membangun dan menjalankan dua project console .NET 10 di bawah folder modul ini untuk menguji seluruh konsep tipe data, stack/heap, operator, parsing input pengguna, dan perlindungan overflow secara nyata.

### Langkah 1 · Eksperimen tipe dasar, stack vs heap, `var`, dan `checked`

Buka struktur folder `kode/konsep-memori/` yang berisi file project `KonsepMemori.csproj` (dengan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` aktif) serta `Program.cs`.

Pastikan isi berkas `kode/konsep-memori/Program.cs` sama persis dengan kode di bawah ini:

```csharp
// File: konsep-memori/Program.cs
// Mendemonstrasikan konstanta (const vs readonly), 7 tipe bawaan utama,
// value type vs reference type, inferensi var, serta overflow checking.

using System.Globalization;

namespace Belajar.Variabel.KonsepMemori;

internal static class AturanGudang
{
    // const wajib bernilai tetap sejak waktu kompilasi (compile-time constant).
    public const decimal TarifPpn = 0.11m;
    public const int MaksQtyPerBaris = 500;

    // static readonly ditentukan saat runtime ketika tipe dimuat ke CLR.
    public static readonly string WaktuMulaiWib = KonversiWib(DateTimeOffset.UtcNow);

    public static string KonversiWib(DateTimeOffset waktuUtc)
    {
        var zonaWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        return TimeZoneInfo.ConvertTime(waktuUtc, zonaWib)
            .ToString("yyyy-MM-dd HH:mm 'WIB'", CultureInfo.InvariantCulture);
    }
}

internal struct KoordinatRak
{
    public int Lorong;
    public int Tingkat;
}

internal sealed class KartuStokClass
{
    public readonly string KodeSku;
    public int JumlahStok;

    public KartuStokClass(string kodeSku, int jumlahStok)
    {
        // readonly boleh diisi di dalam constructor saat runtime.
        KodeSku = kodeSku;
        JumlahStok = jumlahStok;
    }
}

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main()
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        // 1. Tujuh tipe data bawaan C# yang paling sering dipakai di backend
        int stokAwal = 24;
        long totalGramMuatan = 1_450_000L;
        double toleransiKelembaban = 12.5;
        decimal hargaSatuan = 1_250_000.00m; // Akhiran 'm' menandakan decimal, bukan double
        bool siapKirim = true;
        char gradeKayu = 'A';
        string namaProduk = "Meja Makan Jati 6 Kursi";

        // Null-conditional (?.) dan null-coalescing (??) pada nilai opsional
        string? catatanRak = null;
        int panjangCatatan = catatanRak?.Length ?? 0;

        Console.WriteLine($"Produk : {namaProduk} (Grade {gradeKayu})");
        Console.WriteLine(
            $"Stok   : {stokAwal} unit | Berat: {totalGramMuatan.ToString("N0", BudayaId)} g | Kadar air: {toleransiKelembaban.ToString("F1", CultureInfo.InvariantCulture)}%");
        Console.WriteLine(
            $"Harga  : Rp {hargaSatuan.ToString("N2", BudayaId)} | PPN const: {(AturanGudang.TarifPpn * 100m).ToString("F0", CultureInfo.InvariantCulture)}% | Siap: {siapKirim} | Catatan len: {panjangCatatan}");

        // 2. Presisi double vs decimal pada penjumlahan pecahan berbasis desimal
        double hasilDouble = 0.1 + 0.2;
        decimal hasilDecimal = 0.1m + 0.2m;
        Console.WriteLine($"double 0.1 + 0.2  = {hasilDouble.ToString("R", CultureInfo.InvariantCulture)} (== 0.3? {hasilDouble == 0.3})");
        Console.WriteLine($"decimal 0.1 + 0.2 = {hasilDecimal.ToString(CultureInfo.InvariantCulture)} (== 0.3m? {hasilDecimal == 0.3m})");

        // 3. Value type menyalin nilai, reference type menyalin alamat objek di heap
        KoordinatRak rakA = new() { Lorong = 3, Tingkat = 2 };
        KoordinatRak rakB = rakA;
        rakB.Lorong = 9;
        Console.WriteLine($"Value type (struct) -> rakA.Lorong={rakA.Lorong}, rakB.Lorong={rakB.Lorong}");

        var kartu1 = new KartuStokClass("JTI-MJ-001", 24);
        var kartu2 = kartu1;
        kartu2.JumlahStok = 10;
        Console.WriteLine($"Reference type (class) -> kartu1={kartu1.JumlahStok}, kartu2={kartu2.JumlahStok}");

        // 4. Immutability pada string: operasi menghasilkan string baru di heap
        string cabang = "Jepara";
        string cabangBesar = cabang.ToUpperInvariant();
        Console.WriteLine($"string immutable -> asli='{cabang}', baru='{cabangBesar}'");

        // 5. Inferensi tipe var mengikuti literal di sisi kanan
        var literalTanpaM = 1500.50;  // compiler menyimpulkan System.Double
        var literalDenganM = 1500.50m; // compiler menyimpulkan System.Decimal
        Console.WriteLine($"var 1500.50 -> {literalTanpaM.GetType().Name}, var 1500.50m -> {literalDenganM.GetType().Name}");

        // 6. checked mendeteksi overflow integer alih-alih wraparound diam-diam
        int batasMax = int.MaxValue;
        int wrapUnchecked = unchecked(batasMax + 1);
        Console.WriteLine($"unchecked MaxValue + 1 = {wrapUnchecked}");
        try
        {
            int hasilChecked = checked(batasMax + 1);
            Console.WriteLine(hasilChecked);
        }
        catch (OverflowException)
        {
            Console.WriteLine("checked(MaxValue + 1) melempar OverflowException (aman!).");
        }

        return 0;
    }
}
```

Jalankan project tersebut lewat terminal dari folder `kode/`:

```powershell
dotnet run --project .\konsep-memori\KonsepMemori.csproj
```

Output yang tampil di terminal:

```text
Produk : Meja Makan Jati 6 Kursi (Grade A)
Stok   : 24 unit | Berat: 1.450.000 g | Kadar air: 12.5%
Harga  : Rp 1.250.000,00 | PPN const: 11% | Siap: True | Catatan len: 0
double 0.1 + 0.2  = 0.30000000000000004 (== 0.3? False)
decimal 0.1 + 0.2 = 0.3 (== 0.3m? True)
Value type (struct) -> rakA.Lorong=3, rakB.Lorong=9
Reference type (class) -> kartu1=10, kartu2=10
string immutable -> asli='Jepara', baru='JEPARA'
var 1500.50 -> Double, var 1500.50m -> Decimal
unchecked MaxValue + 1 = -2147483648
checked(MaxValue + 1) melempar OverflowException (aman!).
```

Amati setiap baris output di atas: nilai `rakA.Lorong` tetap `3` setelah salinan `rakB` diubah, sedangkan `kartu1.JumlahStok` langsung berubah menjadi `10` bersama `kartu2` karena keduanya menunjuk alamat heap yang sama. Perhatikan pula perbedaan nyata `var 1500.50` yang menghasilkan `Double` versus `var 1500.50m` yang menghasilkan `Decimal`.

### Langkah 2 · Kalkulator pesanan dengan `TryParse`, null operators, dan `Console.ReadLine`

Sekarang buka `kode/kalkulator-pesanan/Program.cs` yang menggabungkan `Console.ReadLine()` interaktif, parameter CLI opsional, parsing aman `InvariantCulture`, null-coalescing (`??` dan `??=`), pembagian integer vs decimal, serta raw string literal:

```csharp
// File: kalkulator-pesanan/Program.cs
// Program interaktif / pipeline yang membaca pesanan PT Jati Rekaan Furnitama,
// mem-parse input secara aman dengan TryParse + InvariantCulture,
// dan memakai operator null-coalescing (?? / ??=), casting, serta interpolasi string.

using System.Globalization;

namespace Belajar.Variabel.KalkulatorPesanan;

public static class Program
{
    public const decimal PersenPpn = 0.11m;
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        string? rawNama;
        string? rawQty;
        string? rawHarga;
        string? rawDiskon;

        if (args.Length >= 3)
        {
            rawNama = args[0];
            rawQty = args[1];
            rawHarga = args[2];
            rawDiskon = args.Length >= 4 ? args[3] : null;
        }
        else
        {
            Console.Write("Nama furnitur : ");
            rawNama = Console.ReadLine();
            Console.Write("Jumlah unit   : ");
            rawQty = Console.ReadLine();
            Console.Write("Harga satuan  : ");
            rawHarga = Console.ReadLine();
            Console.Write("Diskon nominal (kosongkan jika 0): ");
            rawDiskon = Console.ReadLine();
        }

        // Null-coalescing & trimming untuk menjaga data tidak null
        string namaBarang = string.IsNullOrWhiteSpace(rawNama) ? "Item Tanpa Nama" : rawNama.Trim();

        if (!int.TryParse(rawQty, NumberStyles.Integer, CultureInfo.InvariantCulture, out int qty) || qty <= 0)
        {
            Console.Error.WriteLine($"Error: jumlah unit tidak valid ('{rawQty}'). Masukkan bilangan bulat > 0.");
            return 1;
        }

        if (!decimal.TryParse(rawHarga, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal hargaSatuan) || hargaSatuan < 0m)
        {
            Console.Error.WriteLine($"Error: harga satuan tidak valid ('{rawHarga}').");
            return 1;
        }

        decimal? diskonOpsional = null;
        if (!string.IsNullOrWhiteSpace(rawDiskon))
        {
            if (!decimal.TryParse(rawDiskon, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal nilaiDiskon) || nilaiDiskon < 0m)
            {
                Console.Error.WriteLine($"Error: diskon tidak valid ('{rawDiskon}').");
                return 1;
            }
            diskonOpsional = nilaiDiskon;
        }

        // ?? memberi nilai default saat nullable bernilai null; ??= mengisi ulang variabel nullable bila masih null
        decimal diskonTerpasang = diskonOpsional ?? 0m;
        diskonOpsional ??= 0m;

        // Perbedaan pembagian integer vs decimal
        int rataBulatSalah = 5 / 2; // 2 (pecahan terpotong)
        decimal rasioDecimal = (decimal)qty / (qty + 1); // explicit cast mencegah pembagian integer

        decimal subtotal = checked(qty * hargaSatuan);
        if (diskonTerpasang > subtotal)
        {
            Console.Error.WriteLine("Error: diskon tidak boleh melebihi subtotal.");
            return 2;
        }

        decimal dasarPajak = subtotal - diskonTerpasang;
        decimal ppn = Math.Round(dasarPajak * PersenPpn, 0, MidpointRounding.AwayFromZero);
        decimal totalBayar = dasarPajak + ppn;

        var wibZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        var waktuCetak = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, wibZone);

        string ringkasan = $"""
            === Ringkasan Pesanan · PT Jati Rekaan Furnitama ===
            Waktu Cetak  : {waktuCetak:dd MMM yyyy HH:mm} WIB
            Barang       : {namaBarang}
            Kuantitas    : {qty} unit (rasio demo: {rasioDecimal:F2}, 5/2 int = {rataBulatSalah})
            Harga Satuan : {hargaSatuan.ToString("C0", BudayaId)}
            Subtotal     : {subtotal.ToString("C0", BudayaId)}
            Diskon       : -{diskonTerpasang.ToString("C0", BudayaId)} (default flag: {diskonOpsional})
            PPN (11%)    : {ppn.ToString("C0", BudayaId)}
            Total Bayar  : {totalBayar.ToString("C0", BudayaId)}
            """;

        Console.WriteLine(ringkasan);
        return 0;
    }
}
```

Jalankan dalam mode argumen dari folder `kode/`:

```powershell
dotnet run --project .\kalkulator-pesanan\KalkulatorPesanan.csproj -- "Lemari Jati 3 Pintu" 2 3500000 250000
```

Hasil yang keluar:

```text
=== Ringkasan Pesanan · PT Jati Rekaan Furnitama ===
Waktu Cetak  : 08 Dec 2026 19:03 WIB
Barang       : Lemari Jati 3 Pintu
Kuantitas    : 2 unit (rasio demo: 0.67, 5/2 int = 2)
Harga Satuan : Rp3.500.000
Subtotal     : Rp7.000.000
Diskon       : -Rp250.000 (default flag: 250000)
PPN (11%)    : Rp742.500
Total Bayar  : Rp7.492.500
```

Anda juga dapat mengetes mode interaktif dengan mengetik perintah tanpa `--`, lalu mengisi keempat baris isian saat diminta prompt `Console.ReadLine()`. Untuk memastikan seluruh kode dan solusi latihan lulus uji otomatis sekaligus, jalankan:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

---

## Konvensi & best practice production

Pada aplikasi backend ASP.NET Core berskala nyata, disiplin deklarasi tipe dan operator berikut membedakan kode yang tahan uji dari kode yang rapuh di jam sibuk:

- **Pisahkan `decimal` untuk moneter, `long` untuk besaran fisik besar/ID, dan `double` untuk pengukuran ilmiah:** Tidak ada negosiasi soal pemakaian `double` pada harga barang, komisi penjualan, atau nilai pajak. Ketika kelak nilai `decimal` disimpan ke PostgreSQL oleh Entity Framework Core, ia otomatis terpetakan ke tipe eksak `numeric(18,2)` atau sejenisnya.
- **Aktifkan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` pada `.csproj`:** Compiler akan memaksa Anda menangani setiap kemungkinan `null` lewat `??`, `??=`, atau pengecekan eksplisit saat kompilasi, bukan menunggu insiden `NullReferenceException` muncul di environment production.
- **Selalu pasangkan `CultureInfo` eksplisit saat parsing dan formatting:** Aplikasi API menerima payload dengan pemisah titik desimal internasional (`CultureInfo.InvariantCulture`), sementara tampilan nota pengguna memakai locale Indonesia (`id-ID`). Mengandalkan default OS (`decimal.TryParse(str, out _)`) membuat parsing rapuh ketika aplikasi berpindah dari Windows laptop developer ke Docker image Linux Debian/Alpine.
- **Hindari `var` ketika literal kanan menyamarkan tipe numerik:** Jangan menulis `var nilai = 0;` atau `var rate = 0.11;` jika Anda berniat membentuk `long` atau `decimal`. Gunakan akhiran huruf (`0L`, `0.11m`) atau tuliskan tipe target secara eksplisit.
- **Pertimbangkan mengaktifkan `<CheckForOverflowUnderflow>true</CheckForOverflowUnderflow>` di proyek sensitif finansial/inventaris, atau bungkus kalkulasi besar dengan `checked(...)`:** Deteksi cepat selalu lebih mudah ditangani dibanding angka negatif akibat integer wraparound yang terlanjur tercatat di database.

---

## Kesalahan umum (anti-pattern)

Berikut tiga kesalahan yang paling sering dilakukan developer C# saat memproses variabel, casting, dan operator numerik.

### 1. Memakai `double` atau `var` tanpa sufiks `m` untuk perhitungan uang

Developer terbiasa menulis tipe `double` (atau `var pajak = 0.11;`) untuk menghitung potongan serta pajak pesanan:

```csharp
// Pseudo-code (salah — floating-point biner dipakai untuk uang)
double harga = 100000.0;
double rasio = 0.1 + 0.2; // 0.30000000000000004
double total = harga * rasio;
```

Akibatnya, nilai total tersimpan sebagai `30000.000000000004` dan perbandingan `rasio == 0.3` gagal bernilai `false`. Pada skala ribuan invoice per bulan, akumulasi selisih pembulatan membuat neraca buku besar tidak pernah seimbang. Perbaikannya adalah selalu memakai `decimal` bertanda literal `m`: `decimal total = 100000m * (0.1m + 0.2m);`.

### 2. Terkena pembagian integer (`int / int`) saat menghitung persentase atau rata-rata

Saat menghitung persentase diskon atau rata-rata muatan per truk menggunakan dua variabel `int`, hasil pecahan terpotong hilang sebelum masuk ke variabel `decimal`:

```csharp
// Pseudo-code (salah — pembagian dilakukan sebagai int sebelum diubah ke decimal)
int itemTerjual = 3;
int totalItem = 4;
decimal rasio = itemTerjual / totalItem; // Hasilnya 0m, bukan 0.75m!
```

Karena kedua sisi `/` bertipe `int`, CLR melakukan pembagian integer yang menghasilkan `0`, baru mengonversi `0` itu menjadi `0m` saat di-assign ke `rasio`. Perbaikan yang benar adalah meng-cast minimal satu sisi menjadi `decimal` sebelum pembagian berlangsung: `decimal rasio = (decimal)itemTerjual / totalItem;` (menghasilkan `0.75m`).

### 3. Menggunakan `decimal.Parse` langsung pada input mentah dan tanpa `CultureInfo`

Mengasumsikan input CLI atau query string pasti berformat angka benar dan memakai locale yang sama dengan server produksi sangat berisiko:

```csharp
// Pseudo-code (salah — langsung Parse tanpa TryParse maupun CultureInfo)
decimal beratKg = decimal.Parse(inputPengguna);
```

Akibatnya, masukan kosong atau salah ketik (`"12kg"`) langsung melempar `FormatException` yang menjatuhkan proses, sementara masukan `"18.45"` pada server ber-locale `id-ID` terbaca sebagai `1845` alih-alih `18,45`. Perbaikan yang benar adalah selalu memakai `decimal.TryParse(inputPengguna, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal beratKg)`.

---

## Di dunia nyata

Di proyek microservice **PT Jati Rekaan Furnitama** dengan ASP.NET Core dan Entity Framework Core, konsep modul ini muncul secara langsung di lapisan domain maupun DTO API:

- **Entity dan Value Object (Bagian II & IV):** Kolom harga produk, batas kredit diler, dan nilai PO dideklarasikan sebagai `decimal`, sedangkan ID transaksi menggunakan `long` atau `Guid`. `record` atau `class` bertipe reference dipakai untuk entitas beridentitas, sedangkan `readonly struct` kecil sering dipakai untuk tipe nilai bebas alokasi heap pada modul berkinerja tinggi.
- **Konfigurasi berbasis Options dan konstanta domain:** Tarif pajak bawaan (`decimal`), batas paginasi maksimum halaman API (`const int MaxPageSize = 100`), dan zona waktu standar `Asia/Jakarta` (`static readonly`) memisahkan aturan konstan dari parameter yang di-inject saat runtime lewat `IOptions<T>`.
- **Model binding & parsing parameter endpoint:** Saat endpoint REST menerima parameter opsional dari query string (`?halaman=2&diskon=50000`), mekanisme model binding ASP.NET Core menerapkan aturan `TryParse` berdasar `InvariantCulture` dan memanfaatkan operator `??` untuk menerapkan nilai default yang aman tanpa membuang input bernilai `0`.

---

## Latihan

Selesaikan empat latihan di bawah ini di folder kerja Anda, lalu bandingkan pendekatan Anda dengan solusi di folder `solusi/`.

1. **[Dasar]** Buat program file-based app `KartuHarga.cs` dengan direktif `#:property TargetFramework=net10.0` dan `#:property Nullable=enable`. Deklarasikan `const decimal MarginMinimum = 0.15m`, ketujuh tipe dasar (`int`, `long`, `double`, `decimal`, `bool`, `char`, `string`), lalu hitung `hargaJualMinimum = hargaModal * (1m + MarginMinimum)` dan format angkanya memakai `CultureInfo.GetCultureInfo("id-ID")`.
   - *Kriteria selesai:* perintah `dotnet run .\KartuHarga.cs` berjalan tanpa `.csproj`, mencetak harga jual `Rp 2.875.000,00` untuk harga modal `2500000m`, dan bebas warning.
2. **[Menengah]** Buat project console `KonverterMuatan.csproj` yang menerima 3 argumen CLI (`<sku> <qty_int> <berat_per_unit_kg>`), memvalidasi dengan `TryParse` (`CultureInfo.InvariantCulture`), menghitung total berat (`decimal`), total gram (`checked((long)...)`), pembulatan ke atas kilogram (`checked((int)Math.Ceiling(...))`), dan ongkir (`decimal`) dengan tarif konstan `4500` per kg.
   - *Kriteria selesai:* input `jti-01 12 18.45` menghasilkan berat `221.40 kg`, tagih `222 kg`, input huruf mengembalikan exit code `1`, dan overflow melempar/mengembalikan exit code `2`.
3. **[Menengah]** Buat project console `DemoReferensiDanNull.csproj` untuk membuktikan perbedaan penyalinan `struct SlotDimensi` versus `class LabelPengiriman`. Gunakan operator `??=` agar `GudangAsal` default terisi `"Gudang Jepara Pusat"` bila `null`, `??` untuk catatan default, dan `?.` untuk membaca panjang catatan secara aman.
   - *Kriteria selesai:* mutasi properti pada salinan `struct` tidak mengubah `struct` asli (`200cm` vs `240cm`), mutasi melalui alias `class` mengubah objek asli, dan eksekusi tanpa argumen menampilkan `"Gudang Jepara Pusat"` serta panjang `"null"`.
4. **[Tantangan]** Buat kalkulator invoice interaktif `HitungInvoiceJati.csproj` (mendukung argumen CLI maupun pembacaan interaktif lewat `Console.ReadLine()`) dengan diskon member konstan `5%`, PPN konstan `11%`, pembulatan rupiah `MidpointRounding.AwayFromZero`, pengecekan overflow via `checked`, dan stempel waktu WIB konversi dari `DateTimeOffset.UtcNow`.
   - *Kriteria selesai:* masukan `"CV Cendana Rekaan" "Dipan Jati" 2 4500000 true` mencetak total bayar `Rp9.490.500`, status member selain `true`/`false` menulis error ke `Console.Error` dan mengembalikan exit code `1`, serta `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` lulus.

---

## Ringkasan

- `const` dievaluasi saat kompilasi dan tertanam ke IL pemanggil, sedangkan `readonly` ditentukan saat runtime melalui initializer atau `constructor`.
- Wajib gunakan `decimal` (sufiks `m`) untuk uang agar terhindar dari galat biner `double`; pilih `long` untuk nilai integer besar seperti berat gram atau ukuran byte.
- Value type menyimpan dan menyalin nilainya langsung, sedangkan reference type menyalin alamat referensi objek di heap (`string` bersifat immutable meski termasuk reference type).
- Selalu waspadai inferensi `var` terhadap literal desimal tanpa sufiks `m`, pembagian integer `int / int`, overflow tanpa `checked`, serta parsing input mentah tanpa `TryParse` + `CultureInfo.InvariantCulture`.
- Operator `??`, `??=`, dan `?.` melindungi tipe nullable tanpa menghilangkan angka `0`, dan output kesalahan wajib keluar melalui `Console.Error` dengan exit code bukan nol.

---

## Referensi resmi

- [Microsoft Learn — Built-in types (C# reference)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/built-in-types)
- [Microsoft Learn — Floating-point numeric types (`decimal` vs `double`)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types)
- [Microsoft Learn — `checked` and `unchecked` statements](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/checked-and-unchecked)
- [Microsoft Learn — Null-coalescing operators `??` and `??=`](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/null-coalescing-operator)
- [Microsoft Learn — Raw string literals & String interpolation](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/tokens/interpolated)

---

← [01 · Persiapan & program pertama](../01-persiapan-dan-program-pertama/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [03 · Control flow](../03-control-flow/README.md) →
