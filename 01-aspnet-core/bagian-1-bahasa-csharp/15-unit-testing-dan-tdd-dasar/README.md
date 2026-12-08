<!-- status:draft -->

# Modul 15 · Unit testing & TDD dasar

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menjelaskan tujuan pengujian otomatis dan merancang proporsi pengujian yang sehat menggunakan [piramida test](../../../05-lampiran/glosarium.md#piramida-test) (unit test, integration test, E2E test).
2. Menulis [unit test](../../../05-lampiran/glosarium.md#unit-test) terisolasi memakai framework **[xUnit](../../../05-lampiran/glosarium.md#xunit)** di `.NET 10` menggunakan atribut `[Fact]` untuk kasus tunggal dan `[Theory]` + `[InlineData]` untuk skenario berparameter.
3. Menerapkan struktur [Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert) (`AAA`) agar setiap test terbaca sebagai spesifikasi perilaku yang jelas dan ringkas.
4. Memisahkan unit kode bisnis **PT Jati Rekaan Furnitama** dari dependensi eksternal maupun jam sistem memakai [test double](../../../05-lampiran/glosarium.md#test-double) (Dummy, [Stub](../../../05-lampiran/glosarium.md#stub), [Fake](../../../05-lampiran/glosarium.md#fake), [Spy](../../../05-lampiran/glosarium.md#spy), [Mock](../../../05-lampiran/glosarium.md#mock)) dengan library **[NSubstitute](../../../05-lampiran/glosarium.md#nsubstitute)** serta `TimeProvider`.
5. Mempraktikkan siklus [TDD](../../../05-lampiran/glosarium.md#tdd) (Red-Green-Refactor) serta mengukur [code coverage](../../../05-lampiran/glosarium.md#code-coverage) memakai Coverlet (`XPlat Code Coverage`).

---

## Konsep

Sampai Modul 14, setiap kali selesai mengubah rumus diskon atau logika validasi pesanan **PT Jati Rekaan Furnitama**, kita masih menjalankan program console CLI dan membaca output terminal dengan mata telanjang. Pada proyek kecil berisi tiga berkas, pengujian manual seperti itu terasa memadai. Namun bayangkan saat kode berkembang menjadi 40 modul yang saling terkait: mengubah satu kondisi ambang batas ongkos kirim di `KalkulatorOngkir` bisa tanpa sengaja mematahkan perhitungan invoice grosir di pojok lain, sementara menguji secara manual memakan waktu berpuluh-puluh menit setiap kali melakukan perbaikan kecil.

**Unit testing otomatis** mengubah verifikasi manual menjadi eksekusi cepat berulang yang selesai dalam hitungan milidetik di laptop maupun CI/CD. Begitu aturan bisnis terverifikasi oleh rangkaian test yang deterministik, tim berani melakukan refactoring agresif atau menambahkan fitur baru setiap hari tanpa takut merusak fungsionalitas lama (regression bug).

```
Piramida Test Backend (.NET 10) & Siklus TDD Red-Green-Refactor

          /\                   Siklus TDD:
         /E2E\   (Sedikit)       [1. RED]      Tulis 1 test gagal untuk perilaku baru
        /------\                       │
       /Integrasi\ (Secukupnya)        ▼
      /------------\             [2. GREEN]    Tulis implementasi minimal hingga lulus
     /  Unit Test   \  (Banyak &       │
    /________________\  Cepat!)        ▼
                                 [3. REFACTOR] Rapikan duplikasi & struktur (tetap hijau!)
```

### 1. Mengapa Testing Penting dan Anatomi Piramida Test

Tidak semua jenis test memiliki biaya dan kecepatan yang sama. [Piramida test](../../../05-lampiran/glosarium.md#piramida-test) membantu tim menyeimbangkan investasi waktu pengujian ke dalam tiga lapisan utama:
1. **Unit test (fondasi terbesar)**: menguji satu class atau method bisnis secara terisolasi di memory tanpa menyentuh PostgreSQL, network, disk, ataupun jam dinding sistem operasi. Karena tidak menunggu I/O, ribuan unit test xUnit berjalan di bawah beberapa detik dan langsung menunjuk persis baris mana yang gagal saat terjadi bug.
2. **Integration test (lapisan tengah secukupnya)**: memverifikasi bahwa kode kita bekerja serasi bersama komponen infrastruktur nyata (seperti query EF Core di atas PostgreSQL container via Testcontainers, atau endpoint HTTP ASP.NET Core via `WebApplicationFactory`, yang akan kita pelajari di Bagian II–IV). Lebih lambat karena menyalakan container, namun penting menangkap bug SQL dan serialisasi JSON.
3. **End-to-End / E2E test (puncak paling kecil)**: menguji alur bisnis kritis lintas layanan lengkap (misalnya pembuatan pesanan hingga verifikasi webhook pembayaran). Terlalu banyak E2E test memicu flaky test yang rapuh dan memperlambat pipeline rilis.

Untuk memastikan setiap unit test di fondasi piramida benar-benar bernilai, pegang lima prinsip kualitas test yang dikenal sebagai akronim **F.I.R.S.T**:
- **Fast (Cepat)**: seluruh unit test harus selesai dalam hitungan detik agar developer terbiasa menjalankannya setiap beberapa menit tanpa mengganggu ritme kerja.
- **Isolated / Independent (Terisolasi)**: urutan eksekusi antar-test tidak boleh saling memengaruhi; Test B harus lulus baik dijalankan sendirian maupun tepat sesudah Test A gagal.
- **Repeatable (Dapat Diulang)**: hasilnya selalu identik di laptop developer (Windows/macOS), container Linux CI tanpa internet, pada tengah hari maupun pukul 02.00 dini hari.
- **Self-Validating (Otomatis Valid)**: keluaran test berbentuk lulus/gagal biner (`Exit 0` / `Exit 1`), tidak menuntut insinyur membaca angka stdout secara manual.
- **Timely (Tepat Waktu)**: ditulis bersamaan atau tepat sebelum kode produksi (seperti pada TDD), bukan ditumpuk sebagai utang teknis berbulan-bulan sesudahnya.

### 2. Framework xUnit: `[Fact]` dan `[Theory]`

Ekosistem .NET memiliki tiga framework pengujian utama (xUnit, NUnit, MSTest), dan **[xUnit](../../../05-lampiran/glosarium.md#xunit)** menjadi pilihan standar resmi komunitas ASP.NET Core karena desainnya yang mendorong isolasi antar-test. Berbeda dari beberapa framework lama, xUnit **selalu menciptakan instance baru dari test class untuk setiap metode uji**—sehingga satu test tidak pernah mencemari field milik test lain secara diam-diam!

Dua atribut utama di xUnit:
- **`[Fact]`**: menandai sebuah metode test yang memverifikasi **satu skenario tunggal tetap** tanpa argumen masukan (misalnya menguji bahwa subtotal negatif melempar `ArgumentOutOfRangeException`).
- **`[Theory]`**: menandai pengujian **berbasis data berparameter** yang mengeksekusi satu metode logika berulang-ulang dengan baris input berbeda melalui **`[InlineData(...)]`** (atau `[MemberData]` / `[ClassData]` untuk objek kompleks). Di jendela test runner maupun terminal `dotnet test`, setiap baris `[InlineData]` dilaporkan sebagai kasus uji tersendiri yang jelas apabila salah satunya gagal.

Aturan penamaan metode test yang sangat disarankan di proyek enterprise mengikuti pola tiga bagian: **`NamaMethod_KondisiSkenario_HasilDiharapkan`**, misalnya `HitungTotalAkhir_DiLuarJamOperasional_MelemparInvalidOperationException`. Dengan nama deskriptif seperti ini, ketika test gagal di GitHub Actions, insinyur langsung memahami kontrak bisnis apa yang rusak bahkan sebelum membuka file kodenya.

### 3. Pola Arrange-Act-Assert (`AAA`)

Setiap metode pengujian yang bersih selalu terbagi menjadi tiga blok visual yang tegas menurut pola **[Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert)**:
1. **Arrange**: menyiapkan objek System Under Test (`sut`), data input uji (`PesananKasir`), serta seluruh test double (stub, fake, mock) yang diperlukan hanya untuk skenario tersebut.
2. **Act**: memanggil **tepat satu** aksi atau method pada `sut` dan menangkap nilai kembaliannya (atau menyimpan delegate aksinya bila menguji exception lewat `Assert.Throws<T>(...)`).
3. **Assert**: memverifikasi hasil nilai kembalian memakai `Assert.Equal`, memeriksa exception yang diharapkan, serta memvalidasi apakah interaksi keluar ke dependensi sudah terjadi sesuai kontrak.

Mengapa hanya satu aksi utama di bagian `Act`? Jika satu metode test menjalankan tiga skenario berbeda sekaligus, begitu baris pertama gagal maka dua asersi sisanya tidak pernah dieksekusi—menyamarkan informasi sebenarnya di balik bug tersebut. Ketika model domain mulai berkembang memiliki banyak properti wajib (misalnya `PesananKasir` memiliki 8 field), manfaatkan pula pola **Test Data Builder** atau helper pabrik ringan seperti `BuatPesananStandar(string kodePromo = "NONE")` di file test untuk meringkas bagian `Arrange`. Dengan helper pabrik tersebut, pembaca test langsung melihat hanya properti spesifik apa yang sengaja diubah demi skenario uji itu, sementara perubahan minor pada constructor `PesananKasir` di masa depan cukup diperbaiki di satu fungsi helper saja ketimbang menyunting lima puluh berkas test sekaligus.

### 4. Test Double (Dummy, Stub, Fake, Spy, Mock) dengan NSubstitute dan `TimeProvider`

Unit test harus cepat dan deterministik. Jika `KalkulatorTagihan` langsung membaca `DateTimeOffset.Now`, mengakses tabel SQL Server/PostgreSQL, atau memanggil API WhatsApp sungguhan setiap kali `dotnet test` dijalankan, pengujian akan lambat, gagal tanpa internet, dan berubah hasil tergantung jam berapa developer menjalankannya! Solusinya adalah menyuntikkan dependensi melalui interface (`IKatalogDiskon`, `INotifikasiPesanan`) serta abstraksi waktu bawaan .NET **`TimeProvider`**, lalu menggantinya dengan **[test double](../../../05-lampiran/glosarium.md#test-double)** saat pengujian:

| Jenis Test Double | Peran Utama dalam Unit Test | Kapan Dipilih | Contoh Nyata di Modul Ini (`Furnitama.Kasir.Tests`) |
| :--- | :--- | :--- | :--- |
| **Dummy** | Objek pengisi parameter formal constructor agar kode ter-compile tanpa dipakai logikanya | Saat parameter wajib ada tetapi skenario uji tidak memanggilnya | `Substitute.For<IKatalogDiskon>()` pada uji jam operasional tutup |
| **[Stub](../../../05-lampiran/glosarium.md#stub)** | Memberikan **jawaban balik preset** ketika method dipanggil selama test | Mengendalikan cabang input dari layanan lain (katalog promo, API kurs) | `stubKatalog.AmbilPersenDiskon("JATI10").Returns(10m)` via NSubstitute |
| **[Fake](../../../05-lampiran/glosarium.md#fake)** | Implementasi **sederhana namun berfungsi nyata** khusus pengujian di memori | Pengganti repository (`Dictionary`), atau jam tetap deterministik | `FakeKatalogMemori` dan `FakeJamTetap : TimeProvider` |
| **[Spy](../../../05-lampiran/glosarium.md#spy)** | Membungkus atau merekam catatan pemanggilan yang masuk untuk dicek setelah `Act` | Memeriksa argumen historis saat menjalankan implementasi ringan | Mencatat daftar log panggilan pada fake lokal |
| **[Mock](../../../05-lampiran/glosarium.md#mock)** | Objek tiruan untuk **memverifikasi interaksi** (apakah method dipanggil, berapa kali, dengan argumen apa) | Memastikan efek samping keluar (kirim struk, audit event) dipanggil tepat | `mockNotif.Received(1).KirimStruk("CUST-77", 1_800_000m)` |

Dengan **[NSubstitute](../../../05-lampiran/glosarium.md#nsubstitute)**, sintaks pembuatan stub dan verifikasi mock terasa sangat natural dalam bahasa C#:
- Membuat tiruan: `var sub = Substitute.For<IKatalogDiskon>();`
- Mengatur stub return value: `sub.AmbilPersenDiskon("JATI10").Returns(10m);`
- Verifikasi interaksi mock: `mock.Received(1).KirimStruk(...);` atau kebalikannya `mock.DidNotReceiveWithAnyArgs().KirimStruk(default!, default);`.

Bedakan konsep **state verification** vs **behavior verification**: gunakan Stub atau Fake ketika Anda hanya butuh data masukan untuk menguji keluaran akhir fungsi (seperti menghitung total tagihan memakai `FakeKatalogMemori`), dan gunakan verifikasi Mock (`.Received(1)`) **hanya** pada efek samping keluar penting (seperti mengirim notifikasi struk atau menuliskan event audit) agar test Anda tidak terikat kaku ke cara implementasi internal!

### 5. Siklus TDD (Red-Green-Refactor) dan Code Coverage (`coverlet`)

**[TDD](../../../05-lampiran/glosarium.md#tdd)** (Test-Driven Development) bukan sekadar "menulis test lebih banyak", melainkan disiplin merancang API dari sudut pandang pemakai sebelum menulis baris implementasi pertama melalui putaran cepat **Red-Green-Refactor**:
1. **Red**: tulis satu test kecil untuk kebutuhan bisnis baru (misalnya aturan `KalkulatorOngkir`: belanja >= Rp5.000.000 gratis ongkir, di bawah itu Rp150.000 Jawa atau Rp225.000 luar Jawa, serta menolak subtotal negatif). Jalankan `dotnet test` dan **pastikan test benar-benar gagal**—membuktikan test Anda bukan false positive yang selalu hijau!
2. **Green**: tulis kode produksi paling sederhana di `KalkulatorOngkir.cs` agar test berubah menjadi hijau secepat mungkin. Jangan dulu memikirkan abstraksi rumit atau generalisasi spekulatif (prinsip YAGNI).
3. **Refactor**: selagi seluruh test hijau menjadi jaring pengaman, rapikan nama konstanta, hilangkan duplikasi magic number, dan sederhanakan alur early return sambil memastikan semua test tetap lulus di akhir langkah.

Untuk mengetahui bagian kode mana yang terlewat oleh test (seperti cabang `if` penanganan error atau batas ambang nominal), ekosistem .NET memakai collector **[code coverage](../../../05-lampiran/glosarium.md#code-coverage)** bawaan template xUnit yaitu **Coverlet** (`coverlet.collector`):
- Menjalankan **`dotnet test --collect:"XPlat Code Coverage"`** menghasilkan berkas laporan XML format standar Cobertura (`coverage.cobertura.xml`) yang mencantumkan metrik **`line-rate`** (persentase baris tereksekusi) dan **`branch-rate`** (persentase percabangan `if`/`switch` yang dilewati test).
- Pahami perbedaan penting antara **line coverage** vs **branch coverage**: misalnya terdapat satu baris ekspresi `bool berhak = isVip || subtotal >= 5_000_000m;`. Menulis satu test dengan `isVip = true` sudah memberi **100% line coverage** untuk baris tersebut karena ekspresi di baris itu memang tereksekusi, tetapi **branch coverage baru 50%** karena kondisi kedua (`subtotal >= 5_000_000m`) serta jalur `false` belum pernah diuji! Oleh karena itu, dalam sistem keuangan **PT Jati Rekaan Furnitama**, memadukan pemeriksaan `line-rate` bersama penelaahan cabang batas selalu jauh lebih aman.
- Peringatan kritis: **coverage tinggi bukan tujuan akhir melainkan indikator blind spot!** Mencapai 95% line coverage tanpa asersi yang kuat sama saja tidak ada gunanya, karena kode tereksekusi tanpa diverifikasi kebenarannya. Prioritaskan menguji aturan bisnis inti, edge case (`0`, `-1`, batas `>=`), dan jalur error alih-alih mengejar 100% angka mekanis pada file boilerplate DTO.

> [!IMPORTANT]
> **Di production:** Jangan pernah memakai jam dinding komputer `DateTime.Now` atau generator acak global `Random.Shared` langsung di dalam logika bisnis yang sensitif waktu tanpa membungkusnya memakai **`TimeProvider`** (fitur standar sejak .NET 8–10). Menyuntikkan `TimeProvider` lewat constructor membuat service Anda 100% deterministik: pada runtime ASP.NET Core DI cukup mendaftarkan `TimeProvider.System`, sedangkan saat unit test kita bebas memajukan atau membekukan waktu dengan `FakeTimeProvider` maupun subclass ringan tanpa pernah memanggil `Thread.Sleep`!

> [!WARNING]
> **Jebakan:** Hindari jebakan over-mocking—yaitu memalsukan hampir seluruh class di dalam solusi hingga unit test hanya membuktikan bahwa Anda memanggil method mock yang Anda buat sendiri! Pertahankan aturan sehat: **jangan mock tipe value object/record sederhana, jangan mock class internal yang cepat di-instansiasi langsung di memory, dan jangan memaksakan `.Received()` pada panggilan getter baca-saja (`AmbilPersenDiskon`)**—cukup cek hasil nilai akhir perhitungan. Di samping itu, ingat bahwa `coverlet.collector` mengecualikan assembly test sendiri (`IsTestProject=true`), jadi selalu pisahkan kode produksi di `src/` dari test di `tests/`.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada **.NET 10 SDK**, `TimeProvider` dan kelas uji pendamping (`FakeTimeProvider` dari `Microsoft.Extensions.TimeProvider.Testing`) semakin mapan menggantikan kebutuhan interface jam buatan sendiri (`ISystemClock` lawas), sementara ekosistem testing .NET juga mendukung generasi terbaru **xUnit v3** serta format runner terpadu Microsoft Testing Platform (`--report-xunit` / Native AOT test compatibility) di samping xUnit v2 `2.9.x` yang tetap sangat stabil di jutaan pipeline CI/CD produksi.

---

## Praktik

Pada latihan utama ini kita membangun solution multi-project **PT Jati Rekaan Furnitama** di folder `01-aspnet-core/bagian-1-bahasa-csharp/15-unit-testing-dan-tdd-dasar/kode/furnitama-testing/` menggunakan `.slnx`, Central Package Management (`xunit` 2.9.3, `NSubstitute` 5.3.0, `coverlet.collector` 10.1.0), domain `Furnitama.Kasir`, serta suite pengujian lengkap `Furnitama.Kasir.Tests`.

Daftar paket pusat `kode/furnitama-testing/Directory.Packages.props`:

```xml
<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
  </PropertyGroup>
  <ItemGroup>
    <PackageVersion Include="coverlet.collector" Version="10.1.0" />
    <PackageVersion Include="Microsoft.NET.Test.Sdk" Version="18.11.0" />
    <PackageVersion Include="NSubstitute" Version="5.3.0" />
    <PackageVersion Include="xunit" Version="2.9.3" />
    <PackageVersion Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

Berkas proyek uji `kode/furnitama-testing/tests/Furnitama.Kasir.Tests/Furnitama.Kasir.Tests.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <IsPackable>false</IsPackable>
    <IsTestProject>true</IsTestProject>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\..\src\Furnitama.Kasir\Furnitama.Kasir.csproj" />
    <PackageReference Include="coverlet.collector" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" />
    <PackageReference Include="NSubstitute" />
    <PackageReference Include="xunit" />
    <PackageReference Include="xunit.runner.visualstudio" />
  </ItemGroup>
</Project>
```

### Kode Produksi yang Mudah Diuji: `KontrakKasir.cs`, `KalkulatorTagihan.cs`, dan `KalkulatorOngkir.cs`

```csharp
// File: furnitama-testing/src/Furnitama.Kasir/KontrakKasir.cs
namespace Furnitama.Kasir;

public sealed record PesananKasir(
    string KodePesanan,
    string IdPelanggan,
    string KodePromo,
    decimal Subtotal,
    bool KirimNotif);

public interface IKatalogDiskon
{
    decimal AmbilPersenDiskon(string kodePromo);
}

public interface INotifikasiPesanan
{
    void KirimStruk(string idPelanggan, decimal totalDibayar);
}
```

```csharp
// File: furnitama-testing/src/Furnitama.Kasir/KalkulatorTagihan.cs
namespace Furnitama.Kasir;

public sealed class KalkulatorTagihan(
    IKatalogDiskon katalog,
    INotifikasiPesanan notifikasi,
    TimeProvider waktu)
{
    public decimal HitungTotalAkhir(PesananKasir pesanan)
    {
        ArgumentNullException.ThrowIfNull(pesanan);
        if (pesanan.Subtotal < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(pesanan), "Subtotal tidak boleh negatif.");
        }

        int jamUtc = waktu.GetUtcNow().Hour;
        if (jamUtc is < 2 or >= 14)
        {
            throw new InvalidOperationException("Kasir hanya memproses checkout pada jam operasional 09:00-21:00 WIB.");
        }

        decimal persenDiskon = katalog.AmbilPersenDiskon(pesanan.KodePromo);
        decimal potongan = pesanan.Subtotal * (persenDiskon / 100m);
        decimal total = decimal.Round(pesanan.Subtotal - potongan, 2, MidpointRounding.AwayFromZero);

        if (pesanan.KirimNotif)
        {
            notifikasi.KirimStruk(pesanan.IdPelanggan, total);
        }

        return total;
    }
}
```

```csharp
// File: furnitama-testing/src/Furnitama.Kasir/KalkulatorOngkir.cs
namespace Furnitama.Kasir;

public static class KalkulatorOngkir
{
    private const decimal AmbangGratisOngkir = 5_000_000m;
    private const decimal TarifDasarJawa = 150_000m;
    private const decimal TambahanLuarJawa = 75_000m;

    public static decimal Hitung(decimal subtotal, bool luarJawa)
    {
        if (subtotal < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(subtotal), "Subtotal tidak boleh negatif.");
        }

        if (subtotal >= AmbangGratisOngkir)
        {
            return 0m;
        }

        return luarJawa ? TarifDasarJawa + TambahanLuarJawa : TarifDasarJawa;
    }
}
```

### Suite Pengujian xUnit + NSubstitute + Fake: `KalkulatorTagihanTests.cs` & `KalkulatorOngkirTests.cs`

```csharp
// File: furnitama-testing/tests/Furnitama.Kasir.Tests/KalkulatorTagihanTests.cs
using Furnitama.Kasir;
using NSubstitute;
using Xunit;

namespace Furnitama.Kasir.Tests;

internal sealed class FakeKatalogMemori(IReadOnlyDictionary<string, decimal> promo) : IKatalogDiskon
{
    public decimal AmbilPersenDiskon(string kodePromo)
        => promo.GetValueOrDefault(kodePromo, 0m);
}

internal sealed class FakeJamTetap(DateTimeOffset waktuUtc) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => waktuUtc;
}

public sealed class KalkulatorTagihanTests
{
    private static readonly FakeJamTetap JamOperasionalSiang =
        new(new DateTimeOffset(2026, 6, 1, 5, 0, 0, TimeSpan.Zero)); // 12:00 WIB

    [Fact]
    public void HitungTotalAkhir_PromoValid_MengirimStrukSekaliViaMock()
    {
        // Arrange
        IKatalogDiskon stubKatalog = Substitute.For<IKatalogDiskon>();
        stubKatalog.AmbilPersenDiskon("JATI10").Returns(10m);
        INotifikasiPesanan mockNotif = Substitute.For<INotifikasiPesanan>();
        var sut = new KalkulatorTagihan(stubKatalog, mockNotif, JamOperasionalSiang);
        var pesanan = new PesananKasir("PO-01", "CUST-77", "JATI10", 2_000_000m, KirimNotif: true);

        // Act
        decimal total = sut.HitungTotalAkhir(pesanan);

        // Assert
        Assert.Equal(1_800_000m, total);
        mockNotif.Received(1).KirimStruk("CUST-77", 1_800_000m);
    }

    [Theory]
    [InlineData("HEMAT5", 1_000_000, 950_000)]
    [InlineData("TIDAK_ADA", 1_000_000, 1_000_000)]
    [InlineData("VIP20", 5_000_000, 4_000_000)]
    public void HitungTotalAkhir_PakaiFakeKatalog_SesuaiAturanPromo(
        string kodePromo,
        decimal subtotal,
        decimal harapanTotal)
    {
        // Arrange
        var fakeKatalog = new FakeKatalogMemori(new Dictionary<string, decimal>
        {
            ["HEMAT5"] = 5m,
            ["VIP20"] = 20m
        });
        INotifikasiPesanan mockNotif = Substitute.For<INotifikasiPesanan>();
        var sut = new KalkulatorTagihan(fakeKatalog, mockNotif, JamOperasionalSiang);
        var pesanan = new PesananKasir("PO-02", "CUST-88", kodePromo, subtotal, KirimNotif: false);

        // Act
        decimal total = sut.HitungTotalAkhir(pesanan);

        // Assert
        Assert.Equal(harapanTotal, total);
        mockNotif.DidNotReceiveWithAnyArgs().KirimStruk(default!, default);
    }

    [Fact]
    public void HitungTotalAkhir_DiLuarJamOperasional_MelemparInvalidOperationException()
    {
        // Arrange
        var jamMalam = new FakeJamTetap(new DateTimeOffset(2026, 6, 1, 16, 0, 0, TimeSpan.Zero)); // 23:00 WIB
        var sut = new KalkulatorTagihan(
            Substitute.For<IKatalogDiskon>(),
            Substitute.For<INotifikasiPesanan>(),
            jamMalam);
        var pesanan = new PesananKasir("PO-03", "CUST-99", "NONE", 500_000m, KirimNotif: true);

        // Act & Assert
        Assert.Throws<InvalidOperationException>(() => sut.HitungTotalAkhir(pesanan));
    }

    [Fact]
    public void HitungTotalAkhir_SubtotalNegatif_MelemparArgumentOutOfRangeException()
    {
        // Arrange
        var sut = new KalkulatorTagihan(
            Substitute.For<IKatalogDiskon>(),
            Substitute.For<INotifikasiPesanan>(),
            JamOperasionalSiang);
        var pesanan = new PesananKasir("PO-04", "CUST-99", "NONE", -500m, KirimNotif: false);

        // Act & Assert
        Assert.Throws<ArgumentOutOfRangeException>(() => sut.HitungTotalAkhir(pesanan));
    }
}
```

```csharp
// File: furnitama-testing/tests/Furnitama.Kasir.Tests/KalkulatorOngkirTests.cs
using Furnitama.Kasir;
using Xunit;

namespace Furnitama.Kasir.Tests;

public sealed class KalkulatorOngkirTests
{
    [Theory]
    [InlineData(1_000_000, false, 150_000)]
    [InlineData(1_000_000, true, 225_000)]
    [InlineData(5_000_000, false, 0)]
    [InlineData(7_500_000, true, 0)]
    public void Hitung_MenentukanTarifOngkirDanAmbangGratis(
        decimal subtotal,
        bool luarJawa,
        decimal harapanOngkir)
    {
        // Arrange & Act
        decimal ongkir = KalkulatorOngkir.Hitung(subtotal, luarJawa);

        // Assert
        Assert.Equal(harapanOngkir, ongkir);
    }

    [Fact]
    public void Hitung_SubtotalNegatif_MelemparArgumentOutOfRangeException()
    {
        // Act & Assert
        Assert.Throws<ArgumentOutOfRangeException>(() => KalkulatorOngkir.Hitung(-1m, false));
    }
}
```

Jalankan seluruh verifikasi termasuk Coverlet coverage collector dan keempat latihan melalui `pwsh -NoProfile -File .\kode\uji.ps1`. Output ringkasan `dotnet test FurnitamaTesting.slnx` bersama Coverlet menunjukkan seluruh test lulus:

```text
Passed!  - Failed:     0, Passed:    11, Skipped:     0, Total:    11, Duration: 102 ms - Furnitama.Kasir.Tests.dll (net10.0)
  -> Coverlet line-rate = 90.0%
```

Perhatikan bagaimana kesebelas kasus uji di atas selesai dalam kurang lebih seratus milidetik sekaligus membuktikan 90,0% cakupan garis logika domain `Furnitama.Kasir` tanpa menyentuh satu pun koneksi database atau jaringan luar!

---

## Konvensi & best practice production

1. **Pisahkan project uji di direktori `tests/` dengan nama berakhiran `.Tests`** (`Furnitama.Kasir.Tests`) dan tandai `<IsPackable>false</IsPackable>` serta `<IsTestProject>true</IsTestProject>` agar tidak pernah dikemas menjadi artefak rilis produksi.
2. **Satu test, satu fokus perilaku**: hindari menggabungkan lima skenario berbeda ke dalam satu `[Fact]` raksasa; pecah menggunakan `[Theory]` + `[InlineData]` sehingga kegagalan baris data tertentu langsung terlihat spesifik di laporan CI.
3. **Suntikkan `TimeProvider` dan interface I/O lewat constructor** supaya domain selalu murni dan deterministik tanpa perlu mem-patch static state global ataupun memanggil `Task.Delay` / `Thread.Sleep` di dalam unit test.
4. **Prioritaskan Fake berbasis memory (`Dictionary`, `List`) untuk pengganti repository** daripada ratusan baris setup stub mock yang rapuh tiap kali query LINQ atau urutan panggilan berubah.
5. **Verifikasi perilaku mock (`.Received(1)`) hanya pada efek samping keluar** seperti pengiriman email, publikasi event, atau pemanggilan payment gateway—jangan memverifikasi pemanggilan baca internal yang bukan kontrak eksternal.
6. **Jadikan `dotnet test --collect:"XPlat Code Coverage"` gerbang penemuan blind spot di CI**, sambil menjaga kualitas asersi melalui review kode agar coverage tidak sekadar menjadi angka kosmetik.

---

## Kesalahan umum (anti-pattern)

### 1. Memanggil `DateTime.Now`, `Guid.NewGuid()`, atau `Thread.Sleep` langsung di unit test

Test yang memeriksa jam operasional memakai `DateTime.Now` akan lulus pada jam kerja lalu tiba-tiba gagal di server CI UTC malam hari (time-dependent flaky test), sementara `Thread.Sleep` memperlambat feedback loop developer dari milidetik menjadi puluhan detik. Selalu abstraksikan waktu lewat `TimeProvider`!

### 2. Menguji detail implementasi private atau melakukan Over-Mocking

```csharp
// Pseudo-code anti-pattern: memaksakan verifikasi panggilan method internal/getter baca-saja
mockRepo.Received(1).CariBerdasarkanKode("JATI10");
mockKatalog.Received(1).AmbilPersenDiskon("JATI10"); // Test patah walau hasil total tetap benar jika ditambah cache!
```

Mengunci test pada urutan pemanggilan query baca internal membuat test langsung pecah setiap kali Anda melakukan refactoring atau menambahkan caching memory di masa depan, padahal hasil bisnisnya tetap benar! Uji **apa yang dikembalikan** atau **efek samping eksternal finalnya**, bukan rincian langkah internalnya.

### 3. Membagi variabel `static` atau state mutable antar-test di test class

Menyimpan `private static List<Pesanan> _cache = new();` dan mengubah isinya pada satu test merusak independensi eksekusi paralel xUnit, menciptakan bug acak di mana test A lulus saat dijalankan sendiri namun gagal saat dijalankan berbarengan dengan test B.

### 4. Mengejar 100% Code Coverage tanpa `Assert` yang bermakna (Assertion-Free Testing)

Memanggil method hanya agar barisnya tereksekusi tanpa memeriksa nilai baliknya maupun efek sampingnya memberi 100% angka coverage palsu yang tidak pernah menangkap satu pun bug perhitungan nominal uang. Setiap test wajib memuat `Assert` tegas terhadap nilai maupun exception yang diharapkan.

### 5. Mengandalkan `Task.Wait()` atau `GetAwaiter().GetResult()` di test asinkron

Untuk method yang mengembalikan `Task` (akan banyak ditemui mulai Bagian II ASP.NET Core), di xUnit selalu buat metode test bertipe **`public async Task ...()`** dan gunakan `await`. Memanggil `.Result` secara sinkron berisiko menimbulkan deadlock pada sinkronisasi konteks runner test.

---

## Di dunia nyata

Pada pengembangan layanan produksi **PT Jati Rekaan Furnitama** menggunakan **ASP.NET Core 10**, keterampilan unit testing dan TDD ini menyatu langsung ke budaya kerja tim rekayasa:

1. **Pagar Pengaman Aturan Finansial & Harga**: Sebelum PR menyentuh kode produksi, aturan kalkulasi potongan bertingkat, perhitungan pajak PPN, serta ambang bebas ongkir wajib memiliki suite `[Theory]` lengkap memverifikasi kasus batas (`nominal = 0`, batas persis `4_999_999m` vs `5_000_000m`, nilai negatif) dengan tipe `decimal` agar tidak pernah timbul kesalahan pembulatan di faktur pelanggan.
2. **TDD Saat Menemukan Bug Produksi**: Ketika tim CS melaporkan bug perhitungan salah pada tipe pesanan tertentu di produksi, alur kerja paling efektif adalah menulis **satu test `[Fact]` merah (Red)** yang mereproduksi persis input laporan CS tersebut terlebih dahulu. Setelah bug terbukti tereproduksi oleh test yang gagal, barulah perbaikan ditulis sampai hijau (Green), memastikan bug serupa tidak akan pernah kembali seumur hidup aplikasi (regression suite).
3. **Laporan Coverlet pada Pull Request GitHub**: Pada pipeline CI GitHub Actions, runner mengeksekusi `dotnet test -c Release --collect:"XPlat Code Coverage"`, lalu melaporkan ringkasan coverage Cobertura tepat sebagai komentar di PR sehingga reviewer dapat langsung melihat cabang baru mana di diff PR yang belum dilindungi oleh unit test.

```
Alur CI/CD Quality Gate PT Jati Rekaan Furnitama (.NET 10 + xUnit)
  Developer Push PR
    └─► GitHub Actions: dotnet test -c Release --collect:"XPlat Code Coverage"
          ├─► Furnitama.Kasir.Tests (Unit Tests + NSubstitute + TimeProvider) -> < 1 detik!
          ├─► Furnitama.IntegrationTests (Bagian II-IV: WebApplicationFactory + PostgreSQL)
          └─► ReportGenerator / Coverlet Gate (Cek blind spot di baris baru PR >= 85%)
```

Dengan fondasi piramida test, pola AAA, test double NSubstitute, serta siklus Red-Green-Refactor ini, Anda siap mempelajari prinsip desain perangkat lunak **Clean Code, SOLID, & Design Patterns** di Modul 16 agar setiap kelas yang Anda tulis tidak hanya benar secara logika, tetapi juga bersih dan mudah diuji dari akarnya.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji seluruhnya melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · xUnit `[Fact]`, `[Theory]`, dan Arrange-Act-Assert (`DiskonTierTests.cs`)**: Buat class `DiskonTier` dan suite test xUnit di `solusi/latihan-1/` yang memverifikasi potongan 0%, 10% (>= `5_000_000m`), dan 15% (>= `10_000_000m`) lewat `[Theory]` + `[InlineData]`, serta exception `ArgumentOutOfRangeException` untuk nominal negatif lewat `[Fact]`.
   *Kriteria selesai:* `dotnet test` di `solusi/latihan-1/` lulus seluruh 4 kasus uji. Pembanding: [DiskonTierTests.cs](./solusi/latihan-1/DiskonTierTests.cs).

2. **Latihan 2 · Test Double NSubstitute Stub & Mock (`CheckoutNotifTests.cs`)**: Implementasikan `ProsesCheckout(IKursPajak, IAuditGateway)` di `solusi/latihan-2/` dan uji memakai `Substitute.For<...>()` untuk men-stub tarif PPN `0.11m` lalu memverifikasi `CatatCheckout("ORD-01", 1_110_000m)` dipanggil tepat sekali via `.Received(1)`.
   *Kriteria selesai:* `dotnet test` di `solusi/latihan-2/` lulus penuh. Pembanding: [CheckoutNotifTests.cs](./solusi/latihan-2/CheckoutNotifTests.cs).

3. **Latihan 3 · Siklus TDD Red-Green-Refactor (`KalkulatorCicilanTests.cs`)**: Rancang terlebih dahulu tes `[Theory]` dan kasus error untuk aturan cicilan (`<= 6` bulan bunga 0%, `> 6` bulan bunga 5%, menolak tenor/pokok <= 0), lalu implementasikan `KalkulatorCicilan` di `solusi/latihan-3/`.
   *Kriteria selesai:* `dotnet test` lulus memverifikasi kasus 6 bulan (`1_000_000.00`), 12 bulan (`1_050_000.00`), serta error tenor `0`. Pembanding: [KalkulatorCicilanTests.cs](./solusi/latihan-3/KalkulatorCicilanTests.cs).

4. **Latihan 4 · Pengukuran Code Coverage Coverlet >= 85% (`Latihan4Coverage.slnx`)**: Pisahkan library `src/Latihan4.Domain` (`DiskonGrosir`) dan proyek test `tests/Latihan4.Tests` (`DiskonGrosirTests`) di `solusi/latihan-4/`, lalu uji seluruh cabang kuantitas biasa, kuantitas grosir `>= 10`, dan input error.
   *Kriteria selesai:* `dotnet test --collect:"XPlat Code Coverage"` menghasilkan `line-rate >= 0.85` pada XML Cobertura. Pembanding: [DiskonGrosir.cs](./solusi/latihan-4/src/Latihan4.Domain/DiskonGrosir.cs) dan [DiskonGrosirTests.cs](./solusi/latihan-4/tests/Latihan4.Tests/DiskonGrosirTests.cs).

---

## Ringkasan

- Bangun jaring pengaman otomatis berdasarkan [piramida test](../../../05-lampiran/glosarium.md#piramida-test) dengan porsi terbesar pada [unit test](../../../05-lampiran/glosarium.md#unit-test) cepat menggunakan [xUnit](../../../05-lampiran/glosarium.md#xunit) (`[Fact]`, `[Theory]` + `[InlineData]`) dan struktur [Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert).
- Isolasi logika bisnis dari jam OS, jaringan, dan database menggunakan `TimeProvider` serta [test double](../../../05-lampiran/glosarium.md#test-double) yang sesuai perannya ([Stub](../../../05-lampiran/glosarium.md#stub), [Fake](../../../05-lampiran/glosarium.md#fake), dan [Mock](../../../05-lampiran/glosarium.md#mock) via [NSubstitute](../../../05-lampiran/glosarium.md#nsubstitute)).
- Terapkan disiplin [TDD](../../../05-lampiran/glosarium.md#tdd) (Red-Green-Refactor) dan pakai pengukuran [code coverage](../../../05-lampiran/glosarium.md#code-coverage) Coverlet (`XPlat Code Coverage`) sebagai pendeteksi celah cabang logika yang belum tersentuh pengujian.

---

## Referensi resmi

- [Microsoft Learn — Unit Testing C# with xUnit and .NET](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-with-dotnet-test)
- [xUnit.net Official Documentation — Writing `[Fact]` and `[Theory]` Tests](https://xunit.net/docs/getting-started/netcore/cmdline)
- [NSubstitute Documentation — Creating Substitutes, Return Values & Received Calls](https://nsubstitute.github.io/help/getting-started/)
- [Microsoft Learn — Use Code Coverage for Unit Testing & `TimeProvider` Testing](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-code-coverage)

---

← [14 · Package, build tool & struktur project](../14-package-build-tool-dan-struktur-project/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [16 · Clean code, SOLID & design patterns](../16-clean-code-solid-dan-design-patterns/README.md) →
