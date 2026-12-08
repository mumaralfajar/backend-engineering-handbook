<!-- status:draft -->

# Modul 14 · Package, build tool & struktur project

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memahami peran [solution (.slnx)](../../../05-lampiran/glosarium.md#solution-slnx) dan berkas [csproj](../../../05-lampiran/glosarium.md#csproj) SDK-style, serta memisahkan lapisan kode memakai `<ProjectReference>` antar-project.
2. Mengelola package eksternal melalui [NuGet](../../../05-lampiran/glosarium.md#nuget), membaca aturan [semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning) (`MAJOR.MINOR.PATCH`), serta mencegah perbedaan versi tersembunyi di seluruh solusi.
3. Memusatkan konfigurasi compiler lewat `Directory.Build.props` dan menyatukan pengendalian versi dependensi melalui [Central Package Management](../../../05-lampiran/glosarium.md#central-package-management) (`Directory.Packages.props`).
4. Membedakan perilaku konfigurasi build `Debug` versus `Release` pada kompiler Roslyn dan mengemas artefak siap deploy melalui `dotnet publish`.
5. Menyusun hierarki direktori standar backend `src/` dan `tests/` supaya repositori tim siap berkembang menuju ASP.NET Core pada Bagian II.

---

## Konsep

Sepanjang Modul 01 sampai Modul 13, Anda sering menyusun program tunggal di dalam satu berkas `.csproj` atau bahkan single-file `.cs`. Pendekatan satu project tersebut efektif untuk melatih sintaks inti bahasa, tetapi begitu sistem produksi seperti platform ERP dan pemesanan **PT Jati Rekaan Furnitama** mulai melayani proses kalkulasi stok kayu, aturan diskon grosir, integrasi API pembayaran, pengiriman email, serta unit test otomatis, menumpuk ratusan class dalam satu `.csproj` langsung mendatangkan masalah: batas arsitektur antar-lapisan kabur, kode domain tercampur library infrastruktur, pengubahan satu baris di CLI memaksa rebuild seluruh file, dan setiap project bisa memakai versi package NuGet berbeda.

Ekosistem **.NET 10** dan **MSBuild** menyelesaikan masalah skalabilitas struktur tersebut secara terpusat melalui lima instrumen utama: format solution modern **`.slnx`**, definisi project **`.csproj` SDK-style**, pengikatan dependensi lewat **`<ProjectReference>`** vs **NuGet**, pewarisan properti di **`Directory.Build.props`** + **`Directory.Packages.props`**, serta pemisahan profil kompilasi **`Debug`** vs **`Release`** beserta output **`dotnet publish`**.

```
Arsitektur Multi-Project Solution PT Jati Rekaan Furnitama (.NET 10)
furnitama-workspace/
   ├── Furnitama.slnx                  (peta XML ramping daftar project /src & /tests)
   ├── Directory.Build.props           (warisan otomatis: net10.0, Nullable, TreatWarningsAsErrors)
   ├── Directory.Packages.props        (CPM: ManagePackageVersionsCentrally=true + Humanizer 2.14.1)
   ├── src/
   │   ├── Furnitama.Domain/           (pure record & business rule, 0 package eksternal)
   │   ├── Furnitama.Aplikasi/         (ProjectReference -> Domain + NuGet Humanizer.Core)
   │   └── Furnitama.Cli/              (Exe entrypoint, ProjectReference -> Aplikasi)
   └── tests/
       └── Furnitama.UnitCheck/        (pengujian terisolasi, ProjectReference -> Aplikasi)
```

### 1. Solution (`.slnx`) dan Project (`.csproj`) SDK-Style

Dalam terminologi .NET, sebuah **project** (`.csproj`) adalah unit kompilasi terkecil yang menghasilkan tepat satu assembly keluaran (`.dll` untuk `<OutputType>Library</OutputType>`, atau `.dll` plus launcher eksekutabel `.exe`/host binary untuk `<OutputType>Exe</OutputType>`). Sebaliknya, sebuah **[solution (.slnx)](../../../05-lampiran/glosarium.md#solution-slnx)** bukanlah artefak kompilasi runtime; solution merupakan file indeks tingkat repositori yang memberitahu IDE (Visual Studio, Rider, VS Code C# Dev Kit) dan command `dotnet build` / `dotnet test` kelompok project mana saja yang membentuk satu sistem kohesif beserta urutan ketergantungan build di antaranya.

Mulai **.NET 9 SDK sampai matang penuh di .NET 10**, Microsoft memperkenalkan format solution XML ringkas **`.slnx`** untuk menggantikan format `.sln` lawas yang terkenal ruwet oleh baris GUID heksadesimal, daftar konfigurasi berulang, serta sering memicu merge conflict di Git setiap kali developer menambah satu project. Bandingkan keringkasan `.slnx`: tidak ada lagi GUID acak; Anda cukup mendefinisikan `<Folder Name="/src/">` dan `<Project Path="..." />`. Anda bahkan dapat mengelolanya langsung dari terminal dengan CLI standar: `dotnet new sln -n Nama --format slnx`, `dotnet sln add ...`, maupun `dotnet sln Furnitama.slnx list`.

Sementara itu, file **[csproj](../../../05-lampiran/glosarium.md#csproj)** SDK-style (`<Project Sdk="Microsoft.NET.Sdk">`) mengadopsi konvensi file system bawaan (convention over configuration). Dengan model SDK-style, setiap berkas `.cs` di dalam direktori project otomatis diikutsertakan saat kompilasi tanpa perlu didaftarkan manual baris demi baris seperti era .NET Framework lama, sementara direktori `bin/` dan `obj/` otomatis diabaikan dari input sumber.

Untuk menghubungkan dua modul milik sendiri di dalam satu solution, selalu pakai `<ProjectReference Include="..\Furnitama.Domain\Furnitama.Domain.csproj" />`! MSBuild otomatis menyusun graf ketergantungan searah (directed acyclic graph), meng-compile `Furnitama.Domain` terlebih dahulu sebelum `Furnitama.Aplikasi`, dan meneruskan perubahan kode domain seketika tanpa perlu menerbitkan paket ke registry luar. Perhatikan aturan pentingnya: **graf `<ProjectReference>` tidak boleh membentuk siklus melingkar** (Project A mereferensikan B, lalu B mereferensikan A). Jika muncul kebutuhan saling panggil, ekstrak kontrak interface atau record bersama ke project ketiga yang lebih rendah seperti `Furnitama.Domain`.

### 2. NuGet dan Semantic Versioning (SemVer)

Ketika proyek membutuhkan library eksternal dari komunitas atau vendor—mulai dari serializer, client database, mapper, hingga utilitas manipulasi string seperti `Humanizer.Core`—di ekosistem .NET library tersebut didistribusikan sebagai arsip terkompresi `.nupkg` lewat **[NuGet](../../../05-lampiran/glosarium.md#nuget)** (`api.nuget.org` atau private feed perusahaan seperti Azure Artifacts / GitHub Packages). Perbedaan mendasar antara NuGet dan `npm`: satu arsip `.nupkg` diunduh sekali ke cache lokal global (`~/.nuget/packages` atau `%USERPROFILE%\.nuget\packages` di Windows) lalu dibagikan secara read-only ke semua repositori di mesin Anda tanpa menyalin folder `node_modules` raksasa ke tiap direktori project.

Setiap versi paket NuGet mematuhi konvensi **[semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning)** (`MAJOR.MINOR.PATCH`), misalnya `2.14.1`:
1. **`MAJOR` (`2`)**: berubah apabila terjadi breaking change yang memutus kompatibilitas API publik dari versi sebelumnya (misalnya menghapus method, mengubah signature parameter, atau mengubah perilaku fundamental).
2. **`MINOR` (`14`)**: bertambah ketika pengembang menambahkan fitur, overload, atau tipe baru secara **backward-compatible** sehingga kode lama tetap terkompilasi tanpa error.
3. **`PATCH` (`1`)**: naik hanya untuk perbaikan bug internal atau tambalan keamanan tanpa menambah ataupun merusak kontrak publik.

Di NuGet, penulisan `<PackageReference Include="Humanizer.Core" Version="2.14.1" />` berarti **minimum inclusive version (`>= 2.14.1`)**, berbeda dengan npm di mana `"2.14.1"` berarti persis tepat versi tersebut! Apabila Anda ingin mengunci versi persis tanpa toleransi naik diam-diam saat ada dependency lain yang meminta versi minor lebih tinggi, gunakan sintaks rentang kurung siku `[2.14.1]`. Lebih penting lagi di CI/CD produksi: aktifkan `<RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>` apabila ingin menghasilkan `packages.lock.json` dan jalankan `dotnet restore --locked-mode` di pipeline build agar instalasi di server produksi persis identik bit-demi-bit dengan laptop pengembang (mencegah serangan atau regresi dari [supply chain security](../../../05-lampiran/glosarium.md#supply-chain-security)).

### 3. `Directory.Build.props` dan Central Package Management (`Directory.Packages.props`)

Bayangkan sebuah solusi ASP.NET Core memiliki 12 project `.csproj`: `Domain`, `Aplikasi`, `Infrastruktur`, `Api`, `Worker`, dan 7 project test. Apabila setiap `.csproj` mengulang deklarasi `<TargetFramework>net10.0</TargetFramework>`, `<Nullable>enable</Nullable>`, dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, maka saat tim berencana upgrade ke .NET 11 tahun depan atau menyalakan aturan analyzer baru, Anda harus menyunting 12 file satu per satu.

MSBuild mengatasi duplikasi ini secara elegan melalui mekanisme pencarian file ke atas di pohon direktori:
- **`Directory.Build.props`**: saat mem-build sebuah `.csproj`, MSBuild mencari file bernama persis `Directory.Build.props` ke folder induk hingga akar drive (atau berhenti saat menemukan yang terdekat). Properti yang diletakkan di akar solution `furnitama-workspace/Directory.Build.props` otomatis diwarisi oleh seluruh `.csproj` di sub-folder `src/` maupun `tests/`. Setiap project baru cukup menentukan `<OutputType>` saja, dan tetap dapat menimpa properti tertentu jika benar-benar memerlukan kondisi khusus.
- **Central Package Management (`Directory.Packages.props`)**: dalam proyek multi-project tanpa CPM, tidak jarang `Furnitama.Api.csproj` mengacu `Serilog` versi `4.0.0` sedangkan `Furnitama.Worker.csproj` masih tertinggal di `3.1.1`. Masalah klasik ketidaksinkronan versi ("diamond dependency mismatch") ini sering menimbulkan error runtime sulit dilacak. Dengan **[Central Package Management](../../../05-lampiran/glosarium.md#central-package-management)**, Anda meletakkan `<ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>` beserta daftar `<PackageVersion Include="..." Version="..." />` di berkas `Directory.Packages.props` pada akar workspace. Konsekuensinya: berkas `.csproj` tiap sub-project **dilarang mencantumkan atribut `Version="..."`** dan cukup menulis `<PackageReference Include="Humanizer.Core" />`. Bila ada developer yang lupa dan tetap menulis `Version` di `.csproj`, compiler NuGet langsung menolaknya dengan error **`NU1008`** saat build!

Perbandingan peran empat berkas kunci tata kelola build .NET 10 dapat dirangkum sebagai berikut:

| Nama Berkas | Scope Pengaruh | Isi Utama | Kesalahan Fatal Bila Dilanggar |
| :--- | :--- | :--- | :--- |
| **`Furnitama.slnx`** | Seluruh workspace | Peta folder virtual (`/src/`, `/tests/`) & daftar jalur relatif `.csproj` | Memasukkan project sementara lokal tanpa commit -> rekan tim gagal build solusi |
| **`Directory.Build.props`** | Semua `.csproj` di bawah folder | `<TargetFramework>`, `<Nullable>`, `<ImplicitUsings>`, `<TreatWarningsAsErrors>` | Menaruh properti berbeda-beda di tiap `.csproj` hingga terjadi inkonsistensi warning/nullability |
| **`Directory.Packages.props`** | Seluruh dependensi NuGet | `<ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>` & `<PackageVersion>` | Menulis atribut `Version=` di dalam `.csproj` saat CPM aktif -> memicu error `NU1008` |
| **`*.csproj`** | Satu unit assembly kompilasi | `<OutputType>`, `<ProjectReference>`, dan `<PackageReference Include="..." />` | Membentuk siklus `<ProjectReference>` melingkar antar-project (`CS0433` / cycle failure) |

### 4. Konfigurasi Build (`Debug` vs `Release`) dan `dotnet publish`

Saat mengetik `dotnet build` atau `dotnet run`, secara bawaan .NET SDK memakai konfigurasi **`Debug`**. Apa bedanya dengan **`Release`** dan mengapa kita wajib membedakan keduanya sebelum merilis aplikasi ke server **PT Jati Rekaan Furnitama**?

| Aspek Teknis | Konfigurasi `Debug` (Default Development) | Konfigurasi `Release` (Wajib untuk Production) |
| :--- | :--- | :--- |
| **Optimasi Compiler JIT/Roslyn** | Dimatikan (`<Optimize>false</Optimize>`); variabel lokal dipertahankan penuh untuk stepping debugger | **Diaktifkan penuh** (`<Optimize>true</Optimize>`); method kecil di-inline, variabel mati dibuang |
| **Simbol Preprocessor** | Simbol **`DEBUG`** dan `TRACE` didefinisikan (`#if DEBUG` aktif) | Simbol `DEBUG` dihapus; hanya kode blok `#else` yang masuk ke biner IL final |
| **Debug Symbols (`.pdb`)** | `full` / `portable` maksimal untuk attach breakpoint langkah demi langkah | `portable` ringan (atau disisipkan) khusus membaca nomor baris stack trace exception |
| **Kecepatan Eksekusi & Alokasi** | Lebih lambat; alokasi stack frame tidak dioptimalkan agresif | Performa maksimal CLR (.NET 10 Tiered PGO dan vectorization berjalan optimal) |

Penting pula membedakan `dotnet build` versus `dotnet publish`:
- **`dotnet build -c Release`** hanya mengompilasi kode milik Anda dan meletakkan keluaran di `bin/Release/net10.0/`, namun belum menyalin seluruh dependensi runtime pihak ketiga maupun aset publikasi ke satu bundel mandiri yang siap didistribusikan (bergantung pada folder cache global `.nuget` saat dijalankan dari folder build).
- **`dotnet publish -c Release -o <folder>`** mengumpulkan seluruh assembly project, dependensi `.dll` dari NuGet (`Humanizer.Core.dll` di modul ini), berkas konfigurasi `*.deps.json` & `*.runtimeconfig.json`, serta menyiapkan launcher eksekutabel siap angkut ke dalam container Docker produksi (yang akan kita terapkan pada Bagian V).

Mode default `dotnet publish` bersifat **framework-dependent** (membutuhkan .NET 10 runtime di mesin target sehingga ukuran bundel sangat kecil, umumnya belasan MB). Jika server tujuan sama sekali tidak terpasang .NET runtime, Anda dapat menambahkan flag `--self-contained -r linux-x64` untuk membundel seluruh runtime CLR sekaligus ke dalam output publikasi. Di lingkungan cloud/container modern berbasis base image resmi `mcr.microsoft.com/dotnet/aspnet:10.0`, mode framework-dependent lebih digemari karena ukuran container image jauh lebih ramping dan cepat ditarik oleh cluster Kubernetes.

### 5. Konvensi Struktur Folder (`src/` dan `tests/`)

Repositori .NET profesional hampir selalu memisahkan kode produksi dan kode pengujian ke dalam dua direktori teratas sejajar: **`src/`** dan **`tests/`** (seperti pola `furnitama-workspace/src/...` dan `furnitama-workspace/tests/...`), ditambah berkas solution `.slnx`, `Directory.Build.props`, dan `Directory.Packages.props` tepat di akar workspace.

Mengapa pemisahan `src/` dan `tests/` ini begitu krusial dibanding meletakkan folder `Tests` di dalam project produksi?
1. **Kebersihan dependensi build & publish**: project produksi di `src/` tidak boleh tercemar library testing seperti `xUnit`, `NSubstitute`, atau `FluentAssertions`. Saat melakukan `dotnet publish src/Furnitama.Cli/Furnitama.Cli.csproj -c Release`, nol berkas unit test ikut terbawa ke server produksi.
2. **Keamanan perintah wildcard CI/CD**: di pipeline GitHub Actions maupun skrip container Docker, perintah `COPY src/ .` menyalin seluruh kode aplikasi tanpa membawa berkas uji, sedangkan `dotnet test tests/` langsung menjalankan seluruh proyek pengujian secara otomatis tanpa salah menganggap aplikasi CLI biasa sebagai runner test.
3. **Alur ketergantungan searah**: project di `tests/` selalu menunjuk ke project di `src/` melalui `<ProjectReference>`, sedangkan project di `src/` tidak pernah mengetahui keberadaan project di `tests/`. Di dalam `src/` sendiri, arah ketergantungan dijaga tetap konsisten dari luar ke dalam (`Cli` -> `Aplikasi` -> `Domain`), menanamkan fondasi Clean Architecture bahkan sebelum kita mengenal ASP.NET Core Web API!

> [!IMPORTANT]
> **Di production:** Selalu aktifkan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` di dalam `Directory.Build.props` dan jalankan pipeline CI dengan **`dotnet publish -c Release --locked-mode`** (bila lockfile dipakai) sehingga tidak ada satu pun warning nullable ataupun ketidakcocokan versi paket NuGet yang lolos ke server produksi!

> [!WARNING]
> **Jebakan:** Jangan pernah meng-commit folder hasil kompilasi dan artefak sementara (`bin/`, `obj/`, folder hasil `publish/`, maupun file `.user`/`.vs/`) ke dalam repositori Git! Selain menggelembungkan ukuran riwayat commit dengan biner ribuan file yang terus berubah di setiap build, file biner `bin/` hasil laptop Windows bisa bertabrakan saat CI/CD mem-build di runner Linux container. Selalu pastikan aturan `.gitignore` standar .NET terpasang sejak hari pertama inisiasi repo.

> [!NOTE]
> **Yang baru di versi berikutnya:** Sejak **.NET 9 SDK dan berlanjut penuh di .NET 10**, format solution berbasis XML **`.slnx`** sudah didukung penuh secara native oleh perintah `dotnet new sln --format slnx`, `dotnet sln`, Visual Studio, JetBrains Rider, dan VS Code C# Dev Kit tanpa ekstensi pihak ketiga. Bagi proyek lama yang masih memakai `.sln` klasik dengan ribuan baris GUID, Anda dapat mengonversinya dalam satu detik menggunakan perintah bawaan `dotnet sln NamaLama.sln migrate`.

---

## Praktik

Pada latihan utama ini kita membangun workspace multi-project nyata untuk **PT Jati Rekaan Furnitama** di folder `01-aspnet-core/bagian-1-bahasa-csharp/14-package-build-tool-dan-struktur-project/kode/furnitama-workspace/`, menerapkan `.slnx`, `Directory.Build.props`, Central Package Management (`Directory.Packages.props`), tiga project di `src/`, serta satu project verifikasi di `tests/`.

Berkas indeks solusi `kode/furnitama-workspace/Furnitama.slnx`:

```xml
<Solution>
  <Folder Name="/src/">
    <Project Path="src/Furnitama.Aplikasi/Furnitama.Aplikasi.csproj" />
    <Project Path="src/Furnitama.Cli/Furnitama.Cli.csproj" />
    <Project Path="src/Furnitama.Domain/Furnitama.Domain.csproj" />
  </Folder>
  <Folder Name="/tests/">
    <Project Path="tests/Furnitama.UnitCheck/Furnitama.UnitCheck.csproj" />
  </Folder>
</Solution>
```

Konfigurasi warisan compiler global `kode/furnitama-workspace/Directory.Build.props`:

```xml
<Project>
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Pusat versi NuGet `kode/furnitama-workspace/Directory.Packages.props`:

```xml
<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
  </PropertyGroup>
  <ItemGroup>
    <PackageVersion Include="Humanizer.Core" Version="2.14.1" />
  </ItemGroup>
</Project>
```

Perhatikan betapa bersihnya definisi `kode/furnitama-workspace/src/Furnitama.Domain/Furnitama.Domain.csproj` dan `kode/furnitama-workspace/src/Furnitama.Aplikasi/Furnitama.Aplikasi.csproj` setelah dua berkas `Directory.*.props` di atas aktif. Definisi `Furnitama.Aplikasi.csproj` mereferensikan project domain sekaligus paket `Humanizer.Core` tanpa menuliskan nomor versi lagi:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Library</OutputType>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\Furnitama.Domain\Furnitama.Domain.csproj" />
    <PackageReference Include="Humanizer.Core" />
  </ItemGroup>
</Project>
```

### Lapisan Domain Murni: `PesananMeja.cs`

```csharp
// File: furnitama-workspace/src/Furnitama.Domain/PesananMeja.cs
namespace Furnitama.Domain;

public sealed record PesananMeja(string KodeSku, string NamaProduk, int Jumlah, decimal HargaSatuan)
{
    public decimal HitungSubtotal()
    {
        if (Jumlah <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(Jumlah), "Jumlah pesanan minimal 1 unit.");
        }

        if (HargaSatuan < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(HargaSatuan), "Harga satuan tidak boleh negatif.");
        }

        return Jumlah * HargaSatuan;
    }
}
```

### Lapisan Aplikasi Pemakai NuGet + Domain: `LayananRingkasPesanan.cs`

```csharp
// File: furnitama-workspace/src/Furnitama.Aplikasi/LayananRingkasPesanan.cs
using System.Globalization;
using Furnitama.Domain;
using Humanizer;

namespace Furnitama.Aplikasi;

public sealed class LayananRingkasPesanan
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public string RingkasBaris(PesananMeja pesanan)
    {
        ArgumentNullException.ThrowIfNull(pesanan);
        string namaJudul = pesanan.NamaProduk.Titleize();
        string jumlahLabel = "unit".ToQuantity(pesanan.Jumlah);
        decimal subtotal = pesanan.HitungSubtotal();
        return $"{pesanan.KodeSku} | {namaJudul} ({jumlahLabel}) = Rp{subtotal.ToString("N0", BudayaId)}";
    }

    public decimal HitungTotal(IEnumerable<PesananMeja> daftarPesanan)
    {
        ArgumentNullException.ThrowIfNull(daftarPesanan);
        decimal total = 0m;
        foreach (PesananMeja item in daftarPesanan)
        {
            total += item.HitungSubtotal();
        }
        return total;
    }
}
```

### Entrypoint CLI & Pengujian Konfigurasi `Debug`/`Release`: `Program.cs`

```csharp
// File: furnitama-workspace/src/Furnitama.Cli/Program.cs
using Furnitama.Aplikasi;
using Furnitama.Domain;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Multi-Project Solution & CPM ===");

#if DEBUG
const string modeBuild = "DEBUG";
#else
const string modeBuild = "RELEASE";
#endif

var pesanan = new[]
{
    new PesananMeja("JTF-01", "meja_makan_jati", 2, 3_500_000m),
    new PesananMeja("JTF-02", "kursi_teras_rotan", 4, 850_000m)
};

var layanan = new LayananRingkasPesanan();
foreach (PesananMeja item in pesanan)
{
    Console.WriteLine(layanan.RingkasBaris(item));
}

decimal total = layanan.HitungTotal(pesanan);
Console.WriteLine($"MODE={modeBuild} | Total={total}");
```

### Verifikasi Modul di `tests/Furnitama.UnitCheck/Program.cs`

Sebelum kita mempelajari framework test lengkap xUnit di Modul 15, kita menempatkan smoke-check project terpisah di folder `tests/` agar struktur solusi dari awal sudah mematuhi batas dependensi `tests/` -> `src/`:

```csharp
// File: furnitama-workspace/tests/Furnitama.UnitCheck/Program.cs
using Furnitama.Aplikasi;
using Furnitama.Domain;

var layanan = new LayananRingkasPesanan();
var item = new PesananMeja("JTF-09", "bangku_jati_minimalis", 3, 1_200_000m);

if (item.HitungSubtotal() != 3_600_000m)
{
    throw new InvalidOperationException("Perhitungan subtotal domain tidak cocok.");
}

string baris = layanan.RingkasBaris(item);
if (!baris.Contains("Bangku Jati Minimalis") || !baris.Contains("3 units"))
{
    throw new InvalidOperationException($"Format Humanizer tidak sesuai: {baris}");
}

Console.WriteLine($"UNIT_CHECK_OK | {baris}");
```

Jalankan seluruh rangkaian pemeriksaan otomatis (daftar `.slnx`, run `Debug`, `UnitCheck`, `dotnet publish -c Release` ke folder sementara yang dibersihkan lagi, plus empat latihan) lewat `pwsh -NoProfile -File .\kode\uji.ps1`. Output eksekusi `Furnitama.Cli` mode `Debug` mencetak persis:

```text
=== PT Jati Rekaan Furnitama — Multi-Project Solution & CPM ===
JTF-01 | Meja Makan Jati (2 units) = Rp7.000.000
JTF-02 | Kursi Teras Rotan (4 units) = Rp3.400.000
MODE=DEBUG | Total=10400000
```

Sedangkan saat biner hasil `dotnet publish -c Release` dijalankan oleh skrip uji, baris terakhir berganti menjadi `MODE=RELEASE | Total=10400000`, membuktikan bahwa kode di balik `#if DEBUG` sepenuhnya tersisih dari assembly produksi dan formatting IDR memakai `CultureInfo.GetCultureInfo("id-ID")` tetap konsisten di lingkungan mana pun.

---

## Konvensi & best practice production

1. **Adopsi format `.slnx` di repo baru .NET 10** guna menghindari merge conflict berkas solusi akibat GUID acak dan duplikasi baris konfigurasi platform di setiap PR tim.
2. **Tarik seluruh setelan standar compiler ke `Directory.Build.props` di akar workspace** (`net10.0`, `Nullable=enable`, `ImplicitUsings=enable`, `TreatWarningsAsErrors=true`, plus metadata analyzer tim) alih-alih menyalin konfigurasi tersebut ke puluhan file `.csproj`.
3. **Wajibkan Central Package Management (`Directory.Packages.props`)** untuk workspace dengan lebih dari satu project agar seluruh assembly produksi maupun test merujuk tepat satu versi paket NuGet yang teraudit keamanannya.
4. **Pisahkan project `Domain` murni dari dependensi infrastruktur eksternal** supaya business rule inti **PT Jati Rekaan Furnitama** bebas di-compile dalam hitungan milidetik dan diuji tanpa database ataupun klien HTTP.
5. **Selalu publikasikan artefak produksi memakai `dotnet publish -c Release`** (bukan `dotnet build` atau `Debug`), dan verifikasi hasil publikasi dalam folder terpisah sebelum disalin ke stage runtime Dockerfile multi-stage.
6. **Jaga konvensi `src/` dan `tests/` beserta `.gitignore` ketat** guna memastikan tidak ada biner `bin/`, `obj/`, ataupun direktori hasil publikasi lokal yang pernah masuk ke riwayat Git.

---

## Kesalahan umum (anti-pattern)

### 1. Menulis atribut `Version="..."` di `.csproj` ketika Central Package Management aktif

```xml
<!-- Salah ketika Directory.Packages.props memiliki ManagePackageVersionsCentrally=true -->
<PackageReference Include="Humanizer.Core" Version="2.14.1" />
```

Tindakan ini langsung mematahkan build dengan kode kesalahan **`NU1008`**, karena tujuan CPM adalah memusatkan kendali versi secara tunggal di `Directory.Packages.props`. Bila satu project khusus memang butuh menimpa versi sementara waktu secara eksplisit, gunakan fitur `VersionOverride` hanya bila diperlukan, atau samakan versinya di pusat.

### 2. Mengubah semua dependensi eksternal menjadi menyebar di layer `Domain`

Memasukkan package pihak ketiga (seperti EF Core, Dapper, driver HTTP, atau formatter UI) ke `Furnitama.Domain.csproj` mencemari inti bisnis: setiap perubahan library infrastruktur memaksa domain ikut di-upgrade, menyulitkan pengujian murni, dan memicu ketergantungan transitif ke seluruh project konsumen. Pertahankan `Domain` bergantung hampir seluruhnya pada BCL standar .NET (`System`).

### 3. Menciptakan Circular Reference antar `.csproj`

Ketika `Furnitama.Aplikasi` memiliki `<ProjectReference>` ke `Furnitama.Domain`, lalu developer secara tidak sengaja menambahkan `<ProjectReference>` balik dari `Domain` ke `Aplikasi` demi meminjam satu helper format, MSBuild langsung menggagalkan kompilasi seluruh solusi karena graf ketergantungan menjadi siklik. Pindahkan kontrak bersama atau type inti ke lapisan paling dasar (`Domain`), bukan menarik ketergantungan dari atas ke bawah.

### 4. Menjalankan beban produksi memakai konfigurasi `Debug` atau menyalin `bin/Debug` ke Docker

Selain hilangnya optimasi JIT/Roslyn dan menyalanya percabangan `#if DEBUG` (yang kadang berisi logging verbose atau bypass diagnostik lokal), menyalin isi `bin/Debug` kerap gagal di server karena tidak menyertakan dependensi NuGet eksternal sebagaimana paket lengkap hasil `dotnet publish -c Release`.

### 5. Meng-commit berkas `bin/`, `obj/`, `publish/` ataupun tidak menyertakan `Directory.Build.props` di Docker context

Kesalahan klasik lain saat masuk fase kontainerisasi: Dockerfile menyalin hanya subfolder `src/Furnitama.Cli/`, lupa menyalin `Directory.Build.props` dan `Directory.Packages.props` dari direktori induk workspace! Akibatnya `dotnet publish` di dalam container gagal seketika karena `<TargetFramework>` dan nomor versi NuGet ternyata tersimpan dua folder di atas file `.csproj`. Selalu salin root workspace (`*.slnx`, `Directory.*.props`, `src/`) saat membangun container image.

---

## Di dunia nyata

Dalam pipeline rekayasa **PT Jati Rekaan Furnitama** dengan **ASP.NET Core 10**, struktur workspace di modul ini langsung bertransformasi menjadi arsitektur aplikasi produksi:

1. **Pemetaan Lapisan Clean Architecture / Modular Monolith**: folder `src/` memisahkan `Furnitama.Domain` (entity & invariant harga), `Furnitama.Application` (use case & validasi DTO), `Furnitama.Infrastructure` (EF Core DbContext, migrasi PostgreSQL, integrasi SeaweedFS), dan `Furnitama.Api` (controller & Minimal API endpoints), sementara folder `tests/` menampung `Furnitama.UnitTests` (cepat tanpa DB) dan `Furnitama.IntegrationTests` (memakai Testcontainers).
2. **Audit Keamanan NuGet Otomatis di CI**: cukup memelihara satu file `Directory.Packages.props` dan memadukannya dengan `dotnet list package --vulnerable --include-transitive`, tim keamanan dapat melihat dan menambal satu paket NuGet bermasalah untuk seluruh microservice atau project secara serempak.
3. **Cache Build Super-Cepat di Multi-Stage Docker Build**: pada langkah `COPY *.slnx Directory.*.props ./` diikuti penyalinan file `.csproj` saja lalu `dotnet restore`, layer cache Docker tetap bertahan selama daftar package NuGet tidak berubah, memotong waktu build CI dari menit menjadi beberapa detik.

```
GitHub Actions / Docker Multi-Stage Build PT Jati Rekaan Furnitama
  1. Restore sekali:   COPY *.slnx Directory.*.props src/*/*.csproj -> dotnet restore --locked-mode
  2. Test di CI:       dotnet test -c Release --no-restore
  3. Artefak rilis:    dotnet publish src/Furnitama.Api -c Release --no-restore -o /app/publish
  4. Runtime container: COPY --from=build /app/publish . -> non-root image 100 MB (nol file src / tests)
```

Fondasi tata kelola solution `.slnx`, pewarisan properti, dan isolasi direktori `src/` vs `tests/` ini membuat transisi menuju unit testing xUnit pada Modul 15 dan arsitektur web ASP.NET Core 10 pada Bagian II terasa konsisten sejak baris konfigurasi pertama.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji seluruhnya melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Mini Solution `.slnx` dan `<ProjectReference>` (`Gudang.slnx`)**: Buat solution `Gudang.slnx` di `solusi/latihan-1/` yang membungkus `src/Gudang.Domain` (`record StokBarang`) dan `src/Gudang.App` (console app yang mereferensikan domain via `<ProjectReference>`).
   *Kriteria selesai:* Perintah `dotnet sln Gudang.slnx list` memuat kedua `.csproj`, dan `dotnet run` mencetak `SOLUSI_SLNX_OK | KAYU-JATI-01=1800000`. Pembanding: [Gudang.slnx](./solusi/latihan-1/Gudang.slnx) dan [Program.cs](./solusi/latihan-1/src/Gudang.App/Program.cs).

2. **Latihan 2 · `Directory.Build.props` dan Central Package Management (`Directory.Packages.props`)**: Buat pasangan file props di `solusi/latihan-2/` untuk mengaktifkan `net10.0`, `TreatWarningsAsErrors`, dan CPM bagi paket `Humanizer.Core` (`2.14.1`), lalu pakai dari `KatalogCpm.csproj` tanpa menulis atribut `Version` di `.csproj`.
   *Kriteria selesai:* Project lolos compile dan mencetak `CPM_OK | Rak Buku Minimalis (5 units)`. Pembanding: [Directory.Packages.props](./solusi/latihan-2/Directory.Packages.props) dan [Program.cs](./solusi/latihan-2/Program.cs).

3. **Latihan 3 · Konfigurasi `Debug` vs `Release` + `dotnet publish` (`ReleasePublishDemo`)**: Buat console project di `solusi/latihan-3/` yang mencetak `KONFIG=DEBUG` pada mode `Debug` dan `KONFIG=RELEASE` saat di-publish dengan `-c Release`.
   *Kriteria selesai:* Hasil `dotnet run -c Debug` menghasilkan `KONFIG=DEBUG`, sedangkan eksekusi DLL hasil `dotnet publish -c Release` menghasilkan `KONFIG=RELEASE`. Pembanding: [Program.cs](./solusi/latihan-3/Program.cs).

4. **Latihan 4 · Aplikasi CLI Pemeriksa Struktur Workspace (`CekStrukturSolusiCli`)**: Buat CLI di `solusi/latihan-4/` yang menerima satu argumen path direktori, memvalidasi keberadaan file `*.slnx`, `Directory.Build.props`, folder `src`, serta folder `tests`, lalu mencetak status valid atau keluar dengan kode `2` bila tidak lengkap.
   *Kriteria selesai:* Menerima `kode/furnitama-workspace` mencetak `STRUKTUR_VALID | root=furnitama-workspace` (exit `0`), sedangkan folder kosong mencetak pesan ke stderr dan keluar kode `2`. Pembanding: [Program.cs](./solusi/latihan-4/Program.cs).

---

## Ringkasan

- Gunakan [solution (.slnx)](../../../05-lampiran/glosarium.md#solution-slnx) untuk memetakan daftar [csproj](../../../05-lampiran/glosarium.md#csproj) secara ramping tanpa merge conflict GUID, dan hubungkan project internal melalui `<ProjectReference>` searah tanpa siklus.
- Konsumsi library pihak ketiga lewat [NuGet](../../../05-lampiran/glosarium.md#nuget) sambil memahami aturan [semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning), serta pusatkan setelan compiler di `Directory.Build.props` dan penguncian versi di `Directory.Packages.props` ([Central Package Management](../../../05-lampiran/glosarium.md#central-package-management)).
- Bedakan tujuan `Debug` vs `Release` dan gunakan `dotnet publish -c Release` untuk mengemas seluruh assembly serta dependensi siap produksi dalam struktur terpisah `src/` dan `tests/`.
- Jangan pernah menulis `Version` ganda di `.csproj` saat CPM aktif (`NU1008`), jangan meng-commit folder `bin/` maupun `obj/`, serta selalu sertakan file `Directory.*.props` root saat melakukan build container image.

---

## Referensi resmi

- [Microsoft Learn — Solutions (`.slnx`) & `.csproj` Project File Overview](https://learn.microsoft.com/en-us/visualstudio/ide/solutions-and-projects-in-visual-studio)
- [Microsoft Learn — Central Package Management (NuGet)](https://learn.microsoft.com/en-us/nuget/consume-packages/central-package-management)
- [Microsoft Learn — Customize Your Build (`Directory.Build.props`)](https://learn.microsoft.com/en-us/visualstudio/msbuild/customize-by-directory)
- [Microsoft Learn — `.NET` Application Publishing (`dotnet publish`)](https://learn.microsoft.com/en-us/dotnet/core/deploying/)

---

← [13 · Asynchronous & concurrency](../13-asynchronous-dan-concurrency/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [15 · Unit testing & TDD dasar](../15-unit-testing-dan-tdd-dasar/README.md) →
