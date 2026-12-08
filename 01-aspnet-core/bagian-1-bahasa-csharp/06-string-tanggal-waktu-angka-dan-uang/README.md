<!-- status:draft -->
# Modul 06 · String, tanggal-waktu, angka & uang

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Menjelaskan sifat immutable pada tipe [string](#string-immutability-stringbuilder-dan-cultureinfo-id-id) di .NET serta memakai `StringBuilder`, string interpolation, dan `CultureInfo` (`id-ID` vs `InvariantCulture`) secara aman dan efisien pada faktur **PT Jati Rekaan Furnitama**.
2. Membedakan presisi biner `double` dari tipe desimal basis-10 `decimal` serta mengendalikan pembulatan dengan [MidpointRounding](../../../05-lampiran/glosarium.md#midpoint-rounding) (`ToEven` vs `AwayFromZero`) untuk pajak dan nilai Rupiah.
3. Memilih tipe waktu modern [DateTimeOffset](../../../05-lampiran/glosarium.md#datetimeoffset), [DateOnly dan TimeOnly](../../../05-lampiran/glosarium.md#dateonly) secara tepat guna menghindari ambiguitas `DateTime` dengan `DateTimeKind.Unspecified`.
4. Mengonversi timestamp [UTC](../../../05-lampiran/glosarium.md#utc) ke zona waktu [IANA timezone](../../../05-lampiran/glosarium.md#iana-timezone) Indonesia (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) via `TimeZoneInfo`, serta memisahkan ketergantungan waktu menggunakan [TimeProvider](../../../05-lampiran/glosarium.md#timeprovider) agar unit test deterministik.
5. Menulis validasi format berbasis [Regex](../../../05-lampiran/glosarium.md#regex) yang aman terhadap [ReDoS](../../../05-lampiran/glosarium.md#redos) memanfaatkan `[GeneratedRegex]` dan `matchTimeout` di .NET 10.

---

## Konsep

Kesalahan pada manipulasi teks, zona waktu, dan perhitungan nominal uang merupakan tiga penyumbang insiden finansial terbanyak di sistem backend. Sebagian besar bug tersebut tidak meledakkan aplikasi seketika di mesin developer Windows berbahasa Indonesia maupun Inggris: program berjalan lancar sampai di-deploy ke container Linux di cloud dengan pengaturan `C.UTF-8` dan zona waktu `UTC`. Tiba-tiba format faktur yang mem-parsing `"1.250,50"` dengan default culture OS menafsirkan angka menjadi seratus dua puluh lima ribu atau melempar `FormatException`, tagihan jatuh tempo di tanggal `17 Agustus` meleset menjadi `16 Agustus` karena konversi UTC ke WIB keliru, dan total pajak PPN 11% dari ribuan baris order bergeser satu-dua rupiah akibat pembulatan biner IEEE 754 `float`/`double`.

### Analogi domain faktur PT Jati Rekaan Furnitama

Bayangkan ruang akuntansi dan administrasi gudang **PT Jati Rekaan Furnitama**:

- **`string` vs `StringBuilder`** mirip mencetak surat jalan resmi yang sudah di-laminating vs menyusun draf catatan di papan tulis sebelum difinalkan. Setiap kali Anda menyambung dua `string` di C#, .NET mencetak salinan kertas baru yang sepenuhnya utuh daripada mencoret kertas lama. Untuk ratusan baris item faktur di dalam loop, menyusun draf di papan tulis `StringBuilder` lalu mencetaknya menjadi satu `string` akhir jauh lebih hemat memori.
- **`decimal` vs `double`** mirip timbangan digital toko emas berbasis desimal persis terhadap timbangan pegas kelipatan pecahan biner. Pecahan sepersepuluh (`0.1`) dalam basis 2 adalah pecahan berulang tak hingga seperti `1/3` di basis 10 (`0.3333...`). Menghitung harga kursi dan PPN memakai `double` menyisakan serpihan ketidaktepatan biner, sedangkan `decimal` menyimpan digit basis-10 secara eksak.
- **`DateTimeOffset` vs `DateOnly` vs `TimeOnly`** mirip membedakan stempel momen rapat global lengkap dengan keterangan selisih jam dari London (`2026-08-17 10:30 +07:00`), tanggal jatuh tempo faktur di kalender kertas (`2026-08-31` tanpa jam), dan papan jam buka-tutup gerbang gudang (`08:00`–`17:00` tanpa tanggal).
- **`TimeProvider`** mirip arloji standar terpusat yang dapat ditukar dengan jam simulasi oleh tim QA di ruang uji. Kode bisnis tidak pernah melirik jam dinding komputer masing-masing secara liar (`DateTime.UtcNow`), melainkan selalu bertanya kepada `TimeProvider` yang disuntikkan.

### String immutability, StringBuilder, dan CultureInfo id-ID

Di .NET, tipe `System.String` bersifat **immutable**: begitu sebuah instance `string` dialokasikan di managed heap sebagai array karakter UTF-16 (`char`), isinya tidak pernah bisa diubah di tempat. Operasi seperti `.Trim()`, `.ToUpperInvariant()`, `.Replace()`, maupun penyambungan `awalan + "-FINAL"` selalu mengalokasikan objek string baru di memory. Sifat immutable ini sangat menguntungkan karena string aman dibagikan lintas banyak thread request ASP.NET Core tanpa kunci sinkronisasi dan dapat di-intern oleh CLR.

Namun, penggabungan puluhan atau ratusan fragmen string di dalam loop menggunakan operator `+=` menghasilkan pola alokasi sampah memori `O(n^2)`: misalnya untuk `n = 1.000` baris rincian faktur, `.NET` menyalin baris ke-1 sampai ke-`k` berulang-ulang di setiap iterasi! Untuk merangkai teks panjang secara bertahap di dalam loop, gunakan `System.Text.StringBuilder` dengan menyertakan perkiraan kapasitas awal (`new StringBuilder(capacity: 256)`) agar buffer karakter internalnya tidak sering me-resize. Untuk penyambungan singkat berjumlah tetap di bawah 4–5 komponen (seperti `$"INV-{periode}-{urut}"`), C# 10+ dan C# 14 otomatis mengoptimalkan string interpolation memakai `DefaultInterpolatedStringHandler` yang bahkan sering lebih cepat dari `StringBuilder` karena menyewa buffer sementara dari `ArrayPool<char>`.

Aspek krusial berikutnya adalah kesadaran **CultureInfo**. Pemformatan angka dan tanggal tidak pernah boleh mengandalkan default thread lokal:

1. **Untuk komunikasi mesin ke mesin, SQL parameter, URL query, JSON log, dan parsing angka protokol**: selalu paksa `CultureInfo.InvariantCulture` (pemisah desimal `.`, ribuan `,`, dan perbandingan string ordinal lewat `StringComparison.Ordinal`). Mengabaikan ini membuat server Windows yang disetel `id-ID` menghasilkan angka CSV `"2.450.500,00"` yang merusak kolom CSV pemisah koma!
2. **Untuk tampilan UI manusia atau faktur PDF pelanggan Indonesia**: gunakan `CultureInfo.GetCultureInfo("id-ID")` secara eksplisit sehingga menghasilkan `"Rp 2.450.500,00"` yang konsisten sekalipun aplikasi ASP.NET Core berjalan di container Alpine Linux ber-locale netral.

Selain perbedaan format angka di atas, pahami pula bagaimana `string.Format` vs string interpolation `$"{nilai:N2}"` bekerja ketika culture di-switch. Secara default, interpolasi string `$"{2450500m:N2}"` memakai `CultureInfo.CurrentCulture` milik thread aktif — perilaku yang rentan berubah antara mesin laptop developer dengan server production Linux. Apabila Anda ingin mengunci culture per baris ekspresi tanpa mengubah setting global thread, pakailah `string.Create(IdCulture, $"Rp {nilai:N0}")` atau `string.Format(IdCulture, ...)`. Di C# 10+ dan .NET 10, `string.Create(IFormatProvider, ref DefaultInterpolatedStringHandler)` menuliskan karakter langsung ke buffer internal seketika tanpa mengalokasikan tuple argumen `object[]` tambahan untuk boxing tipe nilai seperti `decimal` maupun `int`.

### Presisi uang: decimal vs double dan MidpointRounding

Standar [Floating-point](../../../05-lampiran/glosarium.md#floating-point) IEEE 754 (`float` 32-bit dan `double` 64-bit) dirancang untuk simulasi fisika, grafis, dan machine learning — bukan akuntansi keuangan. Bilangan sederhana seperti `0.1` dan `0.2` dalam basis 2 menjadi pecahan berulang tak berakhir (`0.0001100110011...`), sehingga hasil `(0.1 + 0.2) == 0.3` di `double` bernilai `false` (`0.30000000000000004`)! Ketika seribu transaksi pembulatan faktur berakumulasi, selisih mikroskopis ini memecah keseimbangan jurnal debit–kredit akuntansi dan memicu kegagalan rekonsiliasi bank.

Di C#, tipe `decimal` menempati 128-bit memori untuk menyimpan mantissa bilangan bulat 96-bit ditambah pangkat basis `10^0` sampai `10^-28`. Nilai `0.1m + 0.2m == 0.3m` bernilai tepat `true`. Akurasi tinggi ini dibayar dengan kecepatan komputasi yang sekitar 10x–20x lebih lambat daripada `double` hardware CPU, tetapi selisih beberapa nanodetik per baris faktur sama sekali tidak terasa dibandingkan I/O jaringan atau database, sedangkan kebenaran nominal akuntansi bersifat mutlak.

Yang sering terlewat bahkan oleh pengguna `decimal` adalah strategi pembulatan titik tengah ([MidpointRounding](../../../05-lampiran/glosarium.md#midpoint-rounding)) ketika memanggil `Math.Round`:

| Strategi `MidpointRounding` | Contoh `12.5m` | Contoh `13.5m` | Contoh `-2.5m` | Peruntukan umum |
| :--- | :--- | :--- | :--- | :--- |
| `MidpointRounding.ToEven` (Default .NET!) | `12` | `14` | `-2` | Statistik & perbankan besar ("banker's rounding") agar bias rata-rata mendekati nol |
| `MidpointRounding.AwayFromZero` | `13` | `14` | `-3` | Faktur ritel, diskon pelanggan, dan perhitungan PPN Indonesia (sesuai aturan pembulatan komersial umum) |
| `MidpointRounding.ToZero` | `12` | `13` | `-2` | Pemotongan (truncation) poin reward atau kelipatan lot |

> [!WARNING]
> **Jebakan:** Memanggil `Math.Round(dpp * 0.11m, 0)` tanpa parameter ketiga di C# diam-diam menggunakan `MidpointRounding.ToEven`! Untuk tagihan `Rp 12.500` yang dibagi atau menghasilkan setengah rupiah/satuan (`12,5` vs `13,5`), pembulatan `12,5 -> 12` sering memicu komplain tim pajak atau selisih dengan perhitungan kalkulator maupun SQL `ROUND(..., 0)` yang membulatkan setengah menjauh dari nol (`AwayFromZero`). Selalu tuliskan parameter ketiga `MidpointRounding` secara eksplisit di setiap perhitungan uang!

### DateTime vs DateTimeOffset, DateOnly, TimeOnly, dan TimeZoneInfo

Di generasi awal .NET, tipe `DateTime` memiliki cacat desain bawaan yang memicu ribuan bug lintas zona waktu: properti `.Kind`-nya (`Utc`, `Local`, atau `Unspecified`) sering hilang saat serialisasi atau tidak diperiksa saat aritmetika pengurangan antara dua `DateTime`, sehingga Anda bisa saja mengurangkan waktu Jakarta (`Unspecified`) dengan waktu server London (`Utc`) secara keliru sejauh 7 jam tanpa exception apa pun!

Untuk kode backend .NET 10, terapkan pembagian tipe waktu yang bersih sesuai maknanya:

1. **`DateTimeOffset`** untuk mencatat **momen historis atau waktu eksekusi transaksi** (created_at, paid_at, audit log, webhook timestamp). `DateTimeOffset` menyimpan tanggal-jam sekaligus selisih offset persis dari UTC (seperti `+00:00` atau `+07:00`). Saat membandingkan dua `DateTimeOffset`, .NET otomatis menormalkan keduanya ke momen UTC yang sama sehingga perbandingan selalu jujur lintas zona. Simpan nilainya ke PostgreSQL `timestamptz` dalam bentuk UTC (`offset = +00:00`).
2. **`DateOnly`** untuk **tanggal kalender murni** tanpa jam maupun zona waktu, misalnya tanggal terbit faktur, tanggal jatuh tempo (`tanggalTerbit.AddDays(14)`), tanggal libur nasional, dan tanggal lahir karyawan. Memakai `DateOnly` menghilangkan absurditas tanggal jatuh tempo jam `17:00 UTC` yang berubah menjadi hari esok saat ditampilkan di Papua!
3. **`TimeOnly`** untuk **jam dinding berulang tanpa tanggal**, misalnya jam operasional gudang Semarang (`08:00`–`17:00`) beserta helper bersih `.IsBetween(buka, tutup)` yang bahkan mampu menangani shift malam melewati tengah malam (misalnya `22:00` ke `05:00`) secara otomatis.
4. **`TimeZoneInfo`** untuk konversi tampilan dari `DateTimeOffset` UTC menuju ketiga wilayah waktu Indonesia (`Asia/Jakarta` WIB `+07:00`, `Asia/Makassar` WITA `+08:00`, `Asia/Jayapura` WIT `+09:00`). Gunakan pengidentifikasi standar [IANA timezone](../../../05-lampiran/glosarium.md#iana-timezone) seperti `"Asia/Jakarta"` yang sudah didukung mulus di .NET 6–10 baik pada kontainer Linux maupun OS Windows (lewat komponen ICU terintegrasi .NET). Jika harus menjalankan layanan di Windows lama tanpa tabel IANA atau memverifikasi portabilitas maksimal, .NET secara internal memetakan `"Asia/Jakarta"` <-> `"SE Asia Standard Time"` secara transparan.

Tabel ringkas di bawah merangkum panduan cepat memilih tipe waktu .NET untuk setiap skenario bisnis di backend:

| Tipe waktu .NET | Simpan zona / offset? | Presisi & rentang | Pakai untuk skenario apa? | Hindari saat... |
| :--- | :--- | :--- | :--- | :--- |
| `DateTimeOffset` | Ya (`TimeSpan` offset UTC) | 100 ns, tahun 0001–9999 | Timestamp transaksi, audit log, webhook, batas cut-off | Menyimpan tanggal lahir atau hari libur tahunan |
| `DateOnly` | Tidak | 1 hari, tahun 0001–9999 | Tanggal terbit faktur, jatuh tempo termin, jadwal kalender | Mencatat momen presisi jam-menit kejadian API |
| `TimeOnly` | Tidak | 100 ns (`00:00`–`23:59`) | Jam buka-tutup gudang, shift operasional harian | Menentukan urutan momen lintas hari berbeda |
| `DateTime` | Hanya flag `Kind` yang mudah ambigu | 100 ns, tahun 0001–9999 | Interop library lama yang belum mengadopsi `DateTimeOffset` | Aritmetika selisih antar zona waktu yang berlainan |
| `TimeSpan` | Durasi (bukan titik waktu!) | Durasi (+/- hari..ns) | Timeout HTTP client, termin durasi, selisih dua `DateTimeOffset` | Menyimpan jam dinding (`TimeOnly` lebih semantik) |

> [!IMPORTANT]
> **Di production:** Terapkan aturan besi "Simpan UTC, proses kalender dengan `DateOnly`, tampilkan lokal via `TimeZoneInfo`". Jangan pernah memanggil `DateTime.Now` maupun `DateTimeOffset.Now` di kode backend karena hasilnya berubah mengikuti zona mesin tempat kontainer ASP.NET Core hidup; gunakan `TimeProvider.System.GetUtcNow()` dan konversikan ke zona penyewa atau gudang target secara eksplisit.

### TimeProvider untuk testability waktu

Unit test paling menyebalkan adalah test yang gagal hanya karena dijalankan lewat tengah malam pukul 23:59 atau saat tanggal berganti bulan, karena fungsi bisnisnya langsung memanggil properti statis `DateTimeOffset.UtcNow`. Sejak .NET 8 dan menjadi standar penuh di .NET 10 (seperti di ASP.NET Core DI), runtime menyediakan kelas abstrak bawaan `System.TimeProvider`.

Pola penggunaannya sederhana dan sangat bersih:

- Di layer aplikasi produksi (`Program.cs`), registrasikan singleton bawaan `TimeProvider.System` melalui Dependency Injection.
- Setiap service yang perlu mengecek tenggat waktu, kedaluwarsa token, atau jam operasional menerima `TimeProvider waktu` sebagai parameter constructor atau method lalu memanggil `waktu.GetUtcNow()`.
- Di dalam proyek test atau simulator CLI tanpa perlu menambah library eksternal apa pun (atau memakai `FakeTimeProvider` dari `Microsoft.Extensions.TimeProvider.Testing` di test suite besar), cukup buat subclass ringkas `TimeProvider` yang menyimpan field waktu internal serta method `MajukanHari(...)` untuk memajukan waktu simulasi seketika tanpa `Thread.Sleep` maupun `Task.Delay`.
- Karena `TimeProvider` juga mengekspose method abstrak `CreateTimer` dan `GetTimestamp()` (berbasis stopwatch tick frekuensi tinggi), abstraksi tunggal ini tidak hanya menstabilkan pengujian logika jatuh tempo tanggal hari ini, tetapi juga memungkinkan pengujian retry backoff serta pembatalan timeout tanpa menunggu detik nyata berjalan di pipeline CI.

Dalam arsitektur **PT Jati Rekaan Furnitama**, memisahkan `DateOnly tanggalTerbit` dan `TimeProvider jamSistem` pada fungsi `CekStatusFaktur` membawa keuntungan langsung pada keterbacaan domain: begitu `jamSistem.GetUtcNow()` disuntikkan pukul `02:00 UTC` (tepat `09:00 WIB`), fungsi mengonversi momen itu menjadi tanggal kalender WIB via `TimeZoneInfo.ConvertTime(..., tzWib)` kemudian mengurangkan `.DayNumber` milik `DateOnly` hari ini terhadap `.DayNumber` jatuh tempo untuk menghasilkan angka bulat selisih hari keterlambatan yang terbebas sama sekali dari pecahan jam maupun jam tidur shift malam.

### Regex dasar, GeneratedRegex, dan perlindungan ReDoS

Ekspresi reguler (`Regex`) di .NET kuat untuk validasi kode dokumen terstruktur seperti `^INV-(?<periode>\d{6})-(?<urut>\d{4})$`, namun mesin regex tradisional berbasis backtracking memiliki dua risiko:

1. **Biaya kompilasi saat runtime**: membuat `new Regex("...")` berulang kali di dalam request handler membebani CPU serta memicu alokasi object berulang.
2. **Kerentanan [ReDoS](../../../05-lampiran/glosarium.md#redos) (Regular Expression Denial of Service)**: pola dengan quantifier bersarang seperti `^(a+)+$` saat diberi string nakal `"aaaaaaaaaaaaaaaaaaa!"` menyebabkan mesin pencocok menguji jutaan kombinasi backtrack secara eksponensial hingga thread request lumpuh.

Di .NET 7 hingga .NET 10, solusi terbaik dan resmi adalah atribut source generator **`[GeneratedRegex(...)]`** pada method `partial`:

- Compiler C# menghasilkan kode mesin pencocok state-machine C# statis langsung saat build (kompilasi tanpa parsing pola maupun reflection IL saat runtime start), sehingga throughput jauh lebih cepat sekaligus ramah Native AOT.
- Selalu tentukan parameter **`matchTimeoutMilliseconds: 200`** (atau `RegexOptions.NonBacktracking` untuk pola linear tanpa backreference) pada setiap `[GeneratedRegex]` yang menyentuh input eksternal dari jaringan HTTP agar input berbahaya langsung berhenti aman dalam batas milidetik alih-alih mengunci worker thread.
- Gunakan `RegexOptions.CultureInvariant` ketika hanya mencocokkan digit ASCII `\d`, huruf `a-zA-Z`, dan tanda hubung agar karakter digit non-ASCII Unicode (seperti angka Arab-Indic `١٢٣`) tidak secara tak terduga lolos pada pencocokan `\d`.

> [!NOTE]
> **Yang baru di versi berikutnya:** Di .NET 9–10, `[GeneratedRegex]` kini juga dapat diterapkan langsung pada **properti `partial`** (`[GeneratedRegex(...)] private static partial Regex PolaFaktur { get; }`), bukan hanya method `partial`, membuat sintaks validasi deklaratif di model maupun helper makin ringkas serta bebas alokasi sama sekali.

---

## Praktik

Sekarang kita membangun aplikasi `faktur-dan-waktu` untuk **PT Jati Rekaan Furnitama** di folder `kode/faktur-dan-waktu/` dengan `<TargetFramework>net10.0</TargetFramework>`, `<Nullable>enable</Nullable>`, dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`.

Pertama, konfigurasi proyek pada `kode/faktur-dan-waktu/FakturDanWaktu.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.UangWaktu.FakturDanWaktu</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Berikut implementasi lengkap `PemrosesFaktur.cs` beserta simulasi `WaktuPalsuProvider`:

```csharp
// File: faktur-dan-waktu/PemrosesFaktur.cs
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Belajar.UangWaktu.FakturDanWaktu;

public sealed class WaktuPalsuProvider(DateTimeOffset utcSekarang) : TimeProvider
{
    private DateTimeOffset _utcSekarang = utcSekarang;

    public override DateTimeOffset GetUtcNow() => _utcSekarang;

    public void MajukanHari(int hari) => _utcSekarang = _utcSekarang.AddDays(hari);
}

public static partial class PemrosesFaktur
{
    public static readonly CultureInfo IdCulture = CultureInfo.GetCultureInfo("id-ID");

    // GeneratedRegex compile-time dengan timeout 200ms untuk mencegah ReDoS
    [GeneratedRegex(@"^INV-(?<periode>\d{6})-(?<urut>\d{4})$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    private static partial Regex PolaKodeFaktur();

    // 1. Bukti string immutability & StringBuilder
    public static (bool ReferensiSamaSetelahConcat, string RingkasanBaris) DemoStringDanBuilder(
        string awalan,
        IReadOnlyList<string> itemSku)
    {
        string sebelum = awalan;
        string sesudah = awalan + "-FINAL";
        bool sama = object.ReferenceEquals(sebelum, sesudah);

        StringBuilder sb = new(capacity: 64);
        sb.Append(sesudah).Append(": ");
        for (int i = 0; i < itemSku.Count; i++)
        {
            if (i > 0) sb.Append(", ");
            sb.Append(itemSku[i]);
        }

        return (sama, sb.ToString());
    }

    // 2. Jebakan double (0.1 + 0.2) vs decimal & MidpointRounding
    public static (bool DoubleTepatNolKomaTiga, bool DecimalTepatNolKomaTiga, decimal ToEven, decimal AwayFromZero)
        DemoPresisiDanPembulatan(decimal nilaiTengah)
    {
        double a = 0.1;
        double b = 0.2;
        bool doubleOk = (a + b) == 0.3;

        decimal dA = 0.1m;
        decimal dB = 0.2m;
        bool decimalOk = (dA + dB) == 0.3m;

        decimal toEven = Math.Round(nilaiTengah, 0, MidpointRounding.ToEven);
        decimal away = Math.Round(nilaiTengah, 0, MidpointRounding.AwayFromZero);
        return (doubleOk, decimalOk, toEven, away);
    }

    public static decimal HitungPpnSebelasPersen(decimal dpp) =>
        Math.Round(dpp * 0.11m, 0, MidpointRounding.AwayFromZero);

    // 3. DateTimeOffset + TimeZoneInfo (WIB / WITA / WIT) & DateOnly / TimeOnly
    public static (string Wib, string Wita, string Wit) KonversiTigaZonaIndonesia(DateTimeOffset momenUtc)
    {
        TimeZoneInfo tzWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        TimeZoneInfo tzWita = TimeZoneInfo.FindSystemTimeZoneById("Asia/Makassar");
        TimeZoneInfo tzWit = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jayapura");

        DateTimeOffset wib = TimeZoneInfo.ConvertTime(momenUtc, tzWib);
        DateTimeOffset wita = TimeZoneInfo.ConvertTime(momenUtc, tzWita);
        DateTimeOffset wit = TimeZoneInfo.ConvertTime(momenUtc, tzWit);

        return (
            wib.ToString("yyyy-MM-dd HH:mm zzz", CultureInfo.InvariantCulture),
            wita.ToString("yyyy-MM-dd HH:mm zzz", CultureInfo.InvariantCulture),
            wit.ToString("yyyy-MM-dd HH:mm zzz", CultureInfo.InvariantCulture));
    }

    // 4. TimeProvider + DateOnly jatuh tempo vs TimeOnly operasional gudang
    public static (bool Terlambat, int HariTelat, bool GudangBuka) CekStatusFaktur(
        DateOnly tanggalTerbit,
        int terminHari,
        TimeProvider jamSistem)
    {
        TimeZoneInfo tzWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        DateTimeOffset sekarangWib = TimeZoneInfo.ConvertTime(jamSistem.GetUtcNow(), tzWib);

        DateOnly jatuhTempo = tanggalTerbit.AddDays(terminHari);
        DateOnly hariIniWib = DateOnly.FromDateTime(sekarangWib.DateTime);
        TimeOnly jamWib = TimeOnly.FromDateTime(sekarangWib.DateTime);

        int selisih = hariIniWib.DayNumber - jatuhTempo.DayNumber;
        bool telat = selisih > 0;
        bool buka = jamWib.IsBetween(new TimeOnly(8, 0), new TimeOnly(17, 0));
        return (telat, Math.Max(0, selisih), buka);
    }

    // 5. GeneratedRegex parsing kode faktur
    public static bool TryParseKodeFaktur(string input, out string periode, out string nomorUrut)
    {
        Match m = PolaKodeFaktur().Match(input);
        if (!m.Success)
        {
            periode = string.Empty;
            nomorUrut = string.Empty;
            return false;
        }

        periode = m.Groups["periode"].Value;
        nomorUrut = m.Groups["urut"].Value;
        return true;
    }

    public static string FormatRupiah(decimal nominal) =>
        string.Format(IdCulture, "Rp {0:N0}", nominal);
}
```

Selanjutnya file `Program.cs` yang menjalankan seluruh skenario uji coba:

```csharp
// File: faktur-dan-waktu/Program.cs
using System.Globalization;
using Belajar.UangWaktu.FakturDanWaktu;

Console.WriteLine("=== PT Jati Rekaan Furnitama — String, Tanggal-Waktu, Angka & Uang ===");

// 1. String immutability & StringBuilder
(bool refSama, string ringkasanSku) = PemrosesFaktur.DemoStringDanBuilder("SJ", ["JATI-KRS-01", "JATI-MJA-02"]);
Console.WriteLine($"String refSamaSetelahConcat={refSama} | StringBuilder='{ringkasanSku}'");

// 2. Culture id-ID vs InvariantCulture serta double vs decimal + MidpointRounding
decimal nilaiFaktur = 2_450_500m;
string teksId = nilaiFaktur.ToString("N2", PemrosesFaktur.IdCulture);
string teksInv = nilaiFaktur.ToString("N2", CultureInfo.InvariantCulture);
Console.WriteLine($"Format id-ID='{teksId}' vs Invariant='{teksInv}'");

(bool dblOk, bool decOk, decimal toEven, decimal away) = PemrosesFaktur.DemoPresisiDanPembulatan(12.5m);
decimal ppn = PemrosesFaktur.HitungPpnSebelasPersen(1_250_005m);
Console.WriteLine(
    $"0.1+0.2==0.3 -> double={dblOk}, decimal={decOk} | 12.5 ToEven={toEven}, AwayFromZero={away} | PPN={PemrosesFaktur.FormatRupiah(ppn)}");

// 3. DateTimeOffset UTC ke WIB / WITA / WIT
DateTimeOffset momenUtc = new(2026, 8, 17, 3, 30, 0, TimeSpan.Zero);
(string wib, string wita, string wit) = PemrosesFaktur.KonversiTigaZonaIndonesia(momenUtc);
Console.WriteLine($"UTC 03:30 -> WIB={wib} | WITA={wita} | WIT={wit}");

// 4. TimeProvider deterministik + DateOnly + TimeOnly
DateOnly terbit = new(2026, 8, 1);
WaktuPalsuProvider jamPalsu = new(new DateTimeOffset(2026, 8, 18, 2, 0, 0, TimeSpan.Zero)); // 09:00 WIB
(bool telat, int hariTelat, bool buka) = PemrosesFaktur.CekStatusFaktur(terbit, terminHari: 14, jamPalsu);
Console.WriteLine($"TimeProvider cek (terbit {terbit:yyyy-MM-dd}, termin 14h): telat={telat} ({hariTelat} hari), gudangBuka={buka}");

// 5. GeneratedRegex validasi faktur
if (PemrosesFaktur.TryParseKodeFaktur("INV-202608-0042", out string periode, out string urut))
{
    Console.WriteLine($"Regex faktur sah -> periode={periode}, urut={urut}");
}
bool gagalFormat = PemrosesFaktur.TryParseKodeFaktur("INV-2026-42", out _, out _);
Console.WriteLine($"Regex faktur tidak valid diterima={gagalFormat}");
```

Jalankan dengan `dotnet run --project .\kode\faktur-dan-waktu\FakturDanWaktu.csproj` (atau `pwsh -NoProfile -File .\kode\uji.ps1` untuk verifikasi seluruh solusi latihan). Output konsol persis yang tercetak adalah:

```text
=== PT Jati Rekaan Furnitama — String, Tanggal-Waktu, Angka & Uang ===
String refSamaSetelahConcat=False | StringBuilder='SJ-FINAL: JATI-KRS-01, JATI-MJA-02'
Format id-ID='2.450.500,00' vs Invariant='2,450,500.00'
0.1+0.2==0.3 -> double=False, decimal=True | 12.5 ToEven=12, AwayFromZero=13 | PPN=Rp 137.501
UTC 03:30 -> WIB=2026-08-17 10:30 +07:00 | WITA=2026-08-17 11:30 +08:00 | WIT=2026-08-17 12:30 +09:00
TimeProvider cek (terbit 2026-08-01, termin 14h): telat=True (3 hari), gudangBuka=True
Regex faktur sah -> periode=202608, urut=0042
Regex faktur tidak valid diterima=False
```

Perhatikan angka keluaran krusial dari program di atas: pada saat PPN 11% atas DPP `Rp 1.250.005` menghasilkan nilai matematis tepat `137.500,55`, `MidpointRounding.AwayFromZero` membulatkannya menjadi `Rp 137.501` secara konsisten, sementara `12.5m` memperlihatkan selisih konkret antara default `ToEven` (`12`) dan `AwayFromZero` (`13`). Selain itu, `03:30 UTC` terpetakan rapi ke tiga zona waktu Indonesia tanpa menebak-nebak offset secara manual.

---

## Konvensi & best practice production

1. **Selalu pakai `decimal` untuk harga, diskon, saldo, dan pajak; jangan pernah memakai `double` atau `float`.** Di kolom database PostgreSQL, petakan `decimal` ke `numeric(18, 2)` atau `numeric(19, 4)` agar tidak kehilangan presisi di batas serialisasi EF Core.
2. **Sertakan argumen `MidpointRounding` secara eksplisit pada setiap panggilan `Math.Round` untuk uang.** Jangan membiarkan pembaca kode menebak apakah transaksi finansial memakai banker's rounding (`ToEven`) atau pembulatan komersial (`AwayFromZero`).
3. **Kunci `CultureInfo` pada semua format dan parsing teks (`InvariantCulture` untuk mesin/protokol, `id-ID` untuk presentasi user Indonesia).** Sertakan `StringComparison.Ordinal` atau `StringComparison.OrdinalIgnoreCase` di seluruh perbandingan kode SKU, token, maupun endpoint route.
4. **Simpan seluruh timestamp peristiwa dalam `DateTimeOffset` berskala UTC, gunakan `DateOnly` untuk tanggal jatuh tempo/libur, dan injeksikan `TimeProvider` di setiap service.** Hindari panggilan statis `DateTime.Now`, `DateTime.UtcNow`, dan `DateTimeOffset.UtcNow` secara langsung dalam domain logic.
5. **Deklarasikan regex validasi memakai `[GeneratedRegex(..., RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]`.** Mematikan budaya pada digit ASCII mencegah celah angka Unicode sekaligus menjaga thread pool bebas serangan ReDoS.

---

## Kesalahan umum (anti-pattern)

1. **Menyimpan harga atau menghitung PPN memakai `double` lalu mengonversinya ke `decimal` di akhir.** Galat representasi biner `0.1 + 0.2 = 0.30000000000000004` sudah merusak angka sebelum dibulatkan; gunakan literal `m` (`0.11m`) dari awal input hingga penyimpanan.

```csharp
// Pseudo-code (salah — error presisi biner & lupa menentukan MidpointRounding)
double dpp = 1250000.0;
double ppn = Math.Round(dpp * 0.11, 0);
```

2. **Mengandalkan default `DateTime.Now` di server atau mem-parsing string angka tanpa `CultureInfo`.** Di mesin Windows pengembangan lokal mungkin mem-parsing `"2.450,50"` sukses sebagai `2450,5`, tetapi begitu kontainer Linux ber-culture netral menjalankan `decimal.Parse("2.450,50")`, hasilnya langsung memicu `FormatException` 500 di production.

```csharp
// Pseudo-code (salah — tergantung culture OS & zona waktu lokal mesin kontainer)
decimal nominal = decimal.Parse(inputCsv);
DateTime catat = DateTime.Now;
```

3. **Merangkai ribuan baris log atau laporan CSV menggunakan operator `+=` di dalam loop `foreach`.** Pola `hasil += baris + "\n"` memaksa alokasi ratusan megabita sampah string intermediate yang mendorong garbage collection melakukan pause penuh. Gunakan `StringBuilder` dengan kapasitas awal atau stream writer langsung ke file/HTTP response.
4. **Memakai `DateTime` untuk tanggal lahir atau tanggal jatuh tempo faktur.** Menyimpan `DateOnly` ke `DateTime` pukul `00:00:00` tanpa offset berisiko bergeser satu hari mundur (menjadi tanggal sebelumnya jam `17:00`) ketika diserialisasi JSON dengan asumsi UTC lalu ditampilkan pada zona WIB! Pakai tipe `DateOnly` murni.
5. **Menjalankan `Regex.IsMatch(inputUser, pola)` berulang kali dalam endpoint tanpa `matchTimeout`.** Satu input bermuatan pola backtrack berulang sanggup memaku satu core CPU thread pool hingga batas timeout HTTP terlewati. Selalu beri timeout lewat `[GeneratedRegex(..., matchTimeoutMilliseconds: ...)]`.

---

## Di dunia nyata

Dalam modul penagihan dan penerbitan faktur **PT Jati Rekaan Furnitama**, staf keuangan mengimpor ribuan rincian pengiriman dan menghitung tagihan jatuh tempo dalam termin 14 hari dari tanggal terbit surat jalan. Seluruh kalkulasi tarif unit, diskon bertingkat, dan PPN 11% dijalankan memakai `decimal` dengan strategi `MidpointRounding.AwayFromZero` eksplisit sesuai nota fiskal Indonesia, dan setiap format tampilan ekspor PDF mengunci `CultureInfo.GetCultureInfo("id-ID")` sementara komunikasi API webhook dengan payment gateway tetap memakai JSON bernomor titik desimal lewat `CultureInfo.InvariantCulture` dan timestamp ISO 8601 `DateTimeOffset` UTC.

Penjadwal background job yang memindai faktur menunggak setiap pukul 08:00 WIB mengandalkan `TimeProvider` yang disuntikkan melalui ASP.NET Core DI (`services.AddSingleton(TimeProvider.System)`). Saat tim engineering menjalankan ratusan skenario integration test untuk kondisi melewati tanggal jatuh tempo bulan Februari tahun kabisat hingga melewati batas jam operasional gudang 17:00 WIB, seluruh skenario selesai dalam hitungan puluhan milidetik secara deterministik dengan memajukan `WaktuPalsuProvider` alih-alih menunggu waktu nyata.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk skenario administrasi **PT Jati Rekaan Furnitama**, lalu uji kebenarannya melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · String immutability, StringBuilder, dan dua CultureInfo

Buat program single-file `solusi/latihan-1/StringBuilderDanCulture.cs` yang membuktikan ketidakberubahan referensi `object.ReferenceEquals` setelah penyambungan string `"SJ-202608"` + `"-001"`, menyusun teks ringkas menggunakan `StringBuilder(capacity: 48)`, dan memformat nominal `3_500_000.50m` dalam format `id-ID` dan `InvariantCulture`.

- *Kriteria selesai:* Output mencetak `Immutability refSama=False` dan `ID=Rp 3.500.000,50 | INV=3,500,000.50` dengan nol warning build.

### Latihan 2 · Jebakan IEEE 754 double vs decimal dan MidpointRounding

Buat proyek `solusi/latihan-2/PembulatanDecimalFaktur.csproj` yang membuktikan `(0.1 + 0.2) == 0.3` bernilai `False` pada `double` namun `True` pada `decimal`, serta menampilkan perbedaan hasil `Math.Round(2.5m, ...)` memakai `ToEven` vs `AwayFromZero` dan PPN 11% atas `1_000_005m`.

- *Kriteria selesai:* Output mencetak `IEEE754=(0.1+0.2==0.3:False) | Decimal=(0.1+0.2==0.3:True)` dan `2.5 ToEven=2, AwayFromZero=3 | PPN=Rp 110.001`.

### Latihan 3 · DateOnly, TimeOnly, TimeZoneInfo, dan TimeProvider deterministik

Buat proyek `solusi/latihan-3/ZonaWaktuDanTimeProvider.csproj` dengan implementasi `TimeProvider` palsu yang dimulai pada `2026-08-10T08:00:00Z` (`15:00 WIB`), cek keterlambatan terhadap jatuh tempo `2026-08-12` dan jam operasional `08:00–17:00` WIB, lalu panggil `MajukanHari(5)` dan evaluasi kembali.

- *Kriteria selesai:* Output mencetak `WIB=2026-08-10 15:00 +07:00 | JamBuka=True | Telat=0 hari` dan sesudah majukan waktu mencetak `SesudahMajukan 5h -> Telat=3 hari`.

### Latihan 4 · Validator CLI faktur berbasis GeneratedRegex dan timeout ReDoS

Buat aplikasi CLI `solusi/latihan-4/ValidasiRegexFakturCli.csproj` menggunakan `[GeneratedRegex(@"^INV-(?<periode>\d{6})-(?<nomor>\d{4})$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]` untuk memvalidasi argumen baris perintah pertama. Keluar dengan exit code `2` bila format gagal.

- *Kriteria selesai:* Menjalankan `-- 'INV-202609-0105'` mencetak `SAH periode=202609 nomor=0105` (exit code `0`), sedangkan input `'FAKTUR-BURUK'` menulis ke stderr dan keluar dengan kode `2`.

---

## Ringkasan

- `string` bersifat **immutable** di heap; gunakan **`StringBuilder`** untuk perakitan teks berukuran besar di dalam loop dan kunci **`CultureInfo`** (`InvariantCulture` vs `id-ID`) secara eksplisit.
- Gunakan **`decimal`** (basis 10 presisi tinggi) dan cantumkan **`MidpointRounding`** (`AwayFromZero` vs `ToEven`) di setiap kalkulasi uang guna menghindari kesalahan biner `0.1 + 0.2`.
- Simpan timestamp transaksi memakai **`DateTimeOffset`** dalam UTC, tanggal kalender memakai **`DateOnly`**, jam operasional memakai **`TimeOnly`**, dan konversikan ke zona Indonesia (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) lewat **`TimeZoneInfo`**.
- Ganti `DateTime.UtcNow` dengan injeksi **`TimeProvider`** agar logika tenggat dan jadwal mudah diuji secara deterministik.
- Validasi format terstruktur dengan **`[GeneratedRegex]`** ber-`matchTimeout` dan `RegexOptions.CultureInvariant` supaya aman terhadap ReDoS dan bebas kompilasi ulang runtime.

---

## Referensi resmi

- [Strings and StringBuilder (.NET Docs)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/strings/)
- [Floating-point and decimal numeric types (.NET Docs)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types)
- [DateTime, DateTimeOffset, TimeZoneInfo, DateOnly, and TimeOnly (.NET Docs)](https://learn.microsoft.com/en-us/dotnet/standard/datetime/)
- [TimeProvider Class (.NET API Reference)](https://learn.microsoft.com/en-us/dotnet/api/system.timeprovider)
- [.NET Regular Expression Source Generators](https://learn.microsoft.com/en-us/dotnet/standard/base-types/regular-expression-source-generators)

---

← [05 · Collections & struktur data](../05-collections-dan-struktur-data/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [07 · OOP 1: class, object & encapsulation](../07-oop-class-object-dan-encapsulation/README.md) →
