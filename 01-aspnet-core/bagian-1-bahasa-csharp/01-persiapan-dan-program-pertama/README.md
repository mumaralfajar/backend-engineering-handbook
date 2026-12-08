<!-- status:draft -->
# Modul 01 · Persiapan & program pertama

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±3 jam
>
> **Prasyarat:** [F01 · Cara kerja komputer & program](../../../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md), [F02 · Terminal & lingkungan kerja](../../../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md), serta instalasi .NET 10 SDK dan IDE sesuai [SETUP.md bagian 4](../../../SETUP.md#4-track-aspnet-core-net-10-sdk).

Modul ini mengajak Anda menyiapkan lingkungan kerja C# dan .NET 10, memahami perjalanan sebaris kode C# sampai dieksekusi prosesor, serta menulis dan men-debug tiga program pertama: skrip file tunggal (*file-based app*), project console dengan *top-level statements*, dan project dengan method `Main` eksplisit. Bekal ini penting agar perintah `dotnet` CLI, struktur `.csproj`, dan pesan kesalahan kompilasi tidak terasa seperti kotak hitam saat nanti Anda membangun API ASP.NET Core.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memverifikasi kesiapan .NET 10 SDK dan memilih IDE yang tepat untuk pengembangan C# di Windows.
2. Menjelaskan alur kompilasi dan eksekusi .NET: source code C# → compiler Roslyn → Intermediate Language (IL) → Common Language Runtime (CLR) → JIT compiler.
3. Menggunakan perintah inti `dotnet` CLI (`new`, `build`, `run`, `clean`, dan opsi `-c Release` / `--no-build`) untuk mengelola project console.
4. Membedakan penulisan program C# menggunakan *top-level statements*, method `Main` eksplisit, dan file `.csproj` dasar.
5. Menjalankan skrip C# tunggal secara langsung menggunakan fitur *file-based app* .NET 10 dan mengonversinya menjadi project standar memakai `dotnet project convert`.
6. Memasang breakpoint dan memeriksa nilai variabel melalui debugger di VS Code (atau Visual Studio / Rider).

---

## Konsep

### Masalah yang diselesaikan

Bayangkan Anda baru bergabung sebagai junior backend engineer di perusahaan manufaktur kayu **PT Jati Rekaan Furnitama** di Jepara. Sebelum menulis REST API pengadaan atau integrasi faktur pajak, Anda perlu menjalankan simulasi pengecekan stok bahan baku di mesin sendiri, memahami kenapa kode yang di-build di laptop Anda memakai aturan ketat tertentu di server CI, dan membaca pesan error saat program gagal start.

Jika Anda langsung melompat ke `dotnet new webapi` tanpa mengenal fondasi di bawahnya, beberapa masalah hampir pasti muncul sejak minggu pertama:

- **Bingung membaca file project:** Anda tidak tahu fungsi `<Nullable>enable</Nullable>`, `<TargetFramework>net10.0</TargetFramework>`, atau folder `bin/` dan `obj/` yang muncul tiba-tiba.
- **Salah memilih SDK vs runtime:** Program jalan di laptop, tetapi gagal di server build karena yang terpasang di server hanyalah runtime tanpa compiler SDK.
- **Bergantung pada hasil tebak saat error:** Ketika aplikasi berhenti diam-diam atau membuang nilai nol tanpa pesan jelas, developer yang tidak memahami debugger dan exit code menghabiskan waktu menebak-nebak dengan puluhan baris `Console.WriteLine`.
- **Kesulitan membaca kode warisan korporasi:** Kode .NET modern sering memakai *top-level statements* yang ringkas, sedangkan codebase perusahaan lama memakai `namespace`, `class Program`, dan `static int Main(string[] args)`. Anda perlu mengenal keduanya sejak hari pertama.

Modul ini menyelesaikan keempat celah tersebut dari dasar, dengan memakai .NET 10 LTS dan C# 14 sebagai baseline kerja.

### Menyiapkan .NET 10 SDK dan memilih IDE

Pada ekosistem .NET, terdapat dua jenis paket distribusi yang kerap tertukar di awal belajar:

1. **.NET Runtime** (dan **ASP.NET Core Runtime**): Hanya berisi mesin eksekusi untuk menjalankan aplikasi yang sudah di-compile. Paket ini dipasang di server production yang tugasnya menjalankan binary jadi, bukan meng-compile kode.
2. **.NET SDK (Software Development Kit)**: Berisi semua komponen untuk menulis, meng-compile, menguji, dan memaketkan program: runtime, `dotnet` CLI, compiler C# (**Roslyn**), serta base class library bawaan. Saat belajar dan melakukan build di CI, Anda **wajib memasang SDK**.

Ikuti langkah instalasi di [SETUP.md bagian 4](../../../SETUP.md#4-track-aspnet-core-net-10-sdk), lalu pastikan versi yang aktif adalah lini `10.0.x` (dukungan jangka panjang atau LTS hingga November 2028) dengan perintah PowerShell berikut:

```powershell
dotnet --list-sdks
dotnet --version
```

Anda mungkin melihat beberapa versi SDK terpasang berdampingan di mesin yang sama (misalnya `8.0.x` dan `10.0.x`). Secara bawaan `dotnet` CLI memilih SDK versi stabil tertinggi yang terpasang, kecuali folder tempat Anda bekerja memiliki file `global.json` yang mengunci versi tertentu.

Untuk editor dan IDE di Windows, tiga pilihan utama sama-sama mendukung C# 14 dan .NET 10:

| IDE / Editor | Kelebihan utama | Kapan tepat dipilih |
|---|---|---|
| **VS Code + C# Dev Kit** | Ringan, satu editor untuk SQL, Docker, YAML, dan TypeScript; integrasi terminal PowerShell menyatu. | Cocok untuk mengikuti seluruh kurikulum materi ini serta laptop dengan RAM 8–16 GB. |
| **Visual Studio 2026 Community** | Fitur debugging, profiler, dan manajemen solution besar sangat lengkap di Windows. | Tepat jika kantor Anda seluruhnya memakai ekosistem Visual Studio atau menangani kode legacy .NET Framework. |
| **JetBrains Rider** | Refactoring kode tajam, pencarian simbol cepat, pengalaman mirip IntelliJ IDEA. | Pilihan populer di tim profesional lintas OS (Windows, macOS, Linux). |

> [!NOTE]
> Sepanjang modul praktik ini kita memakai contoh perintah PowerShell dan VS Code agar bisa Anda ikuti tanpa menginstal IDE berbayar. Semua project `.csproj` tetap terbuka mulus di Visual Studio 2026 maupun Rider.

### Cara kerja .NET: dari source code C# sampai dieksekusi CPU

Pada [F01 · Cara kerja komputer & program](../../../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md), Anda sudah mempelajari perbedaan compiler, interpreter, dan bytecode. C# tidak langsung diterjemahkan menjadi instruksi biner khusus prosesor x86-64 atau ARM64 saat Anda menekan tombol build, dan juga tidak dijalankan baris demi baris dari teks mentah seperti skrip shell. Sebagai gantinya, platform .NET membagi perjalanan kode menjadi dua tahap besar: **build time** dan **runtime**.

```mermaid
flowchart LR
    CS["File Sumber C#<br/>Program.cs"] --> ROS["Roslyn Compiler<br/>(dotnet build)"]
    ROS --> IL["Assembly IL & Metadata<br/>Belajar.Persiapan.dll"]
    IL --> CLR[".NET Runtime / CLR<br/>Load & Type Verify"]
    CLR --> JIT["RyuJIT Compiler<br/>Compile saat dipanggil"]
    JIT --> CPU["Instruksi Mesin Asli<br/>x64 / ARM64 di CPU"]
```

Tahap pertama berlangsung di mesin developer atau server CI saat Anda menjalankan `dotnet build`:

1. **Compiler Roslyn** membaca file sumber `.cs` beserta aturan di `.csproj`. Roslyn memeriksa sintaks, mencocokkan seluruh tipe data, memvalidasi peringatan nullable, lalu berhenti jika ada kesalahan ketik atau ketidakcocokan tipe.
2. Jika lolos pemeriksaan, Roslyn menerjemahkan kode C# menjadi **Intermediate Language (IL)** (sering disebut juga CIL, Common Intermediate Language) di dalam file `.dll` (*managed assembly*). File IL bersifat portabel lintas arsitektur CPU: file `.dll` yang sama persis bisa di-copy ke server Linux x64 maupun container ARM64 tanpa mengulang penulisan kode.

Tahap kedua berlangsung ketika program dijalankan dengan `dotnet run` atau `dotnet NamaApp.dll`:

1. **CLR (Common Language Runtime)** memuat file `.dll`, membaca metadata tipe, mengelola alokasi heap dan Garbage Collector secara otomatis, lalu menyerahkan potongan kode IL yang akan dipanggil ke compiler berikutnya.
2. **JIT (Just-In-Time) compiler** bernama **RyuJIT** menerjemahkan method IL menjadi instruksi mesin asli yang cocok persis dengan prosesor komputer yang sedang menjalankan aplikasi. Hanya method yang benar-benar dipanggil saja yang di-compile oleh JIT, lalu hasilnya disimpan di memory agar pemanggilan berikutnya berjalan langsung dengan kecepatan native.
3. Dengan mode **Tiered Compilation** modern, method yang sering dipanggil berulang (*hot path*) akan di-compile ulang sekali lagi di latar belakang dengan optimasi lebih agresif agar throughput API tetap tinggi dalam waktu lama.

Kenapa arsitektur dua tahap ini penting bagi backend developer? Karena arsitektur inilah yang memberi dua keuntungan sekaligus: pengecekan tipe statis yang ketat sebelum program berjalan (melalui Roslyn) dan pengelolaan memory otomatis plus optimasi khusus CPU target saat aplikasi melayani ribuan request di server (melalui CLR dan RyuJIT).

### Mengenal `dotnet` CLI dan anatomi `.csproj`

Seluruh siklus pembuatan, kompilasi, pengujian, dan publikasi aplikasi .NET berpusat pada satu alat baris perintah bernama **`dotnet` CLI**. Berikut empat subperintah yang paling sering Anda pakai di awal:

- `dotnet new <template>` membuat kerangka project baru, misalnya `dotnet new console -n CekGudang` untuk aplikasi konsol atau `dotnet new webapi` nanti di Bagian II.
- `dotnet build` membaca file `.csproj`, mengunduh dependency bila ada, memanggil Roslyn, dan menulis file hasil ke `bin/Debug/net10.0/`.
- `dotnet run` secara bawaan menjalankan langkah build terlebih dahulu jika ada file yang berubah, lalu mengeksekusi hasil build.
- `dotnet clean` membersihkan artefak build sebelumnya dari folder `bin/` dan `obj/`.

Saat `dotnet new console` dijalankan, dua file utama akan muncul: `Program.cs` dan `<NamaProject>.csproj`. File `.csproj` menggunakan format XML ringkas bertipe SDK-style:

```xml
<!-- File: gudang-top-level/Belajar.Persiapan.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.Persiapan</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Setiap elemen di dalam `<PropertyGroup>` punya dampak langsung terhadap perilaku compiler:

- **`OutputType` (`Exe`)**: Memberi tahu compiler bahwa project ini menghasilkan program yang dapat dieksekusi langsung (memiliki titik masuk program), bukan sekadar library `.dll` yang diimpor project lain. Di Windows, `dotnet build` juga menghasilkan launcher kecil `.exe` di samping `.dll` agar aplikasi bisa dipanggil langsung lewat nama filenya.
- **`TargetFramework` (`net10.0`)**: Mengunci API dan perilaku runtime ke .NET 10 LTS.
- **`RootNamespace`**: Menentukan namespace default ketika Anda menambahkan file class baru di IDE agar sesuai dengan konvensi proyek (misalnya `Belajar.Persiapan` untuk modul belajar dan `MiniErp.*` nanti di capstone).
- **`ImplicitUsings` (`enable`)**: Secara otomatis menyertakan sekumpulan namespace standar paling umum (seperti `System`, `System.Collections.Generic`, `System.IO`) saat kompilasi sehingga setiap file tidak penuh dengan 5–8 baris `using` yang sama di bagian atas.
- **`Nullable` (`enable`)**: Mengaktifkan **Nullable Reference Types**. Compiler memperingatkan Anda setiap kali sebuah variabel berpotensi bernilai `null` diakses tanpa pemeriksaan terlebih dahulu — salah satu pengaman terpenting C# modern terhadap `NullReferenceException` di production.
- **`TreatWarningsAsErrors` (`true`)**: Memaksa setiap peringatan compiler menjadi error build. Kebiasaan menyalakan opsi ini menjaga kualitas kode tim agar warning nullable atau variabel tak terpakai tidak menumpuk di repository.

Selain `.csproj`, Anda juga akan melihat dua folder otomatis di dalam folder project: **`obj/`** berisi cache proses kompilasi bertahap dan file pembantu compiler, sedangkan **`bin/`** berisi hasil akhir `.dll` dan file konfigurasi runtime (`*.runtimeconfig.json`). Kedua folder ini selalu dihasilkan ulang dari kode sumber dan masuk ke `.gitignore` agar tidak memenuhi riwayat Git.

### *Top-level statements* vs method `Main` eksplisit

Sebelum C# 9, setiap program C# sekecil apa pun wajib dibungkus di dalam `namespace`, `class Program`, dan method `static void Main(string[] args)`. Untuk program kecil atau contoh modul, kerangka pembungkus ini sering mengaburkan inti kode yang sedang dipelajari.

Mulai C# 9 dan menjadi bawaan template console `.NET 6` sampai `.NET 10`, bahasa C# mendukung **top-level statements**: Anda cukup menulis pernyataan yang dapat dieksekusi langsung di file `Program.cs`. Di balik layar, compiler Roslyn tetap mensintesis class `Program` dan method entrypoint agar CLR tidak melihat perbedaan apa pun di dalam IL.

Aturan penting *top-level statements* yang wajib Anda ingat:

1. Dalam satu project, hanya **satu** file `.cs` yang boleh berisi *top-level statements*. Jika dua file memiliki pernyataan langsung di tingkat teratas, compiler berhenti dengan error CS8802 karena tidak tahu mana yang menjadi titik masuk program.
2. Variabel `args` (`string[]`) tersedia secara implisit di dalam file tersebut untuk membaca argumen dari terminal, dan Anda dapat mengembalikan `int` melalui `return 0;` atau `return 1;` sebagai exit code ke sistem operasi.
3. Deklarasi `class`, `record`, atau `struct` tambahan di file yang sama harus diletakkan **di bawah** pernyataan top-level.

Di sisi lain, penulisan **method `Main` eksplisit** (`internal static class Program` + `private static int Main(string[] args)`) masih sangat umum Anda temui di codebase enterprise, tool CLI kompleks, serta contoh dokumentasi sebelum C# modern. Menulis `Main` secara eksplisit membuat batas class `Program`, visibilitas member, serta namespace induk terlihat terang tanpa sintaks implisit.

### *File-based app* di .NET 10 dan konversinya (`dotnet project convert`)

Pada versi .NET sebelumnya, menjalankan satu skrip C# 25 baris untuk menghitung stok atau menguji API kecil tetap menuntut pembuatan folder dan file `.csproj` pendamping. Mulai **.NET 10 (GA)**, SDK menghadirkan **file-based app**: Anda dapat langsung menjalankan satu file `.cs` mandiri dengan perintah:

```powershell
dotnet run cek-stok.cs
```

Saat perintah itu dijalankan, .NET 10 SDK membuat project sementara secara otomatis di folder temp sistem (bukan di folder repository Anda), mengaktifkan opsi modern seperti `ImplicitUsings` dan `Nullable` secara bawaan, lalu meng-compile dan menjalankan file tersebut.

Bila skrip tunggal butuh konfigurasi compiler, paket NuGet, atau SDK web khusus tanpa membuat `.csproj` manual, Anda menuliskan **file-level directive** dengan awalan `#:` tepat di bagian atas file:

- `#:property TargetFramework=net10.0` dan `#:property Nullable=enable` mengatur properti MSBuild langsung di dalam file `.cs`.
- `#:sdk Microsoft.NET.Sdk.Web` mengganti SDK ke mode web jika Anda ingin membuat endpoint HTTP minimal di satu file.
- `#:package NamaPaket@Versi` mengimpor dependency NuGet ke dalam skrip tunggal.

Begitu skrip eksperimen tumbuh dan mulai membutuhkan pemisahan class atau unit test tersendiri, Anda tidak perlu memindahkan kode secara manual. .NET 10 menyediakan perintah bawaan untuk mempromosikan skrip file-based menjadi struktur project `.csproj` lengkap:

```powershell
dotnet project convert .\cek-stok.cs
```

Perintah tersebut otomatis membuat folder project baru berisi file `.csproj` dan memindahkan isi `#:property` maupun `#:package` ke tag XML yang sesuai.

### Debugging dasar di VS Code

Mencetak nilai variabel dengan `Console.WriteLine` berguna untuk pemeriksaan cepat, tetapi sangat tidak efisien saat menelusuri alur cabang kondisional atau memeriksa isi koleksi objek besar. Di VS Code bersama extension **C# Dev Kit**, debugger memungkinkan Anda menghentikan eksekusi program tepat di baris tertentu saat berjalan di CLR:

- **Breakpoint**: Titik henti di samping nomor baris (lingkaran merah atau tombol `F9`). Saat CLR mengeksekusi baris tersebut di mode Debug (`F5`), proses dijeda sementara.
- **Variables & Watch**: Panel sisi kiri memperlihatkan nilai lokal dan argumen `args` secara langsung. Panel Watch memungkinkan Anda memantau ekspresi seperti `item.Stok < batasMinimum` secara real-time saat melangkah.
- **Step Over (`F10`), Step Into (`F11`), Continue (`F5`)**: `F10` mengeksekusi satu baris penuh tanpa masuk ke detail method yang dipanggil; `F11` masuk ke dalam tubuh method tersebut; `F5` melanjutkan eksekusi hingga breakpoint berikutnya atau selesai.
- **Call Stack**: Menunjukkan rantai pemanggilan method mana yang mengantarkan program sampai ke baris aktif saat ini.

Selalu ingat bahwa debugging interaktif standar memakai konfigurasi **Debug** (berisi simbol PDB lengkap dan tanpa optimasi JIT yang menghilangkan variabel lokal), berbeda dengan build **Release** yang mengoptimasi kode untuk server production.

---

## Praktik

Semua kode di bagian ini tersimpan lengkap di folder [kode/](kode/README.md) modul ini. Sebaiknya Anda mengetik ulang kode di folder latihan pribadi Anda terlebih dahulu, lalu mencocokkan hasilnya dengan berkas di `kode/`.

### Langkah 1 · Memverifikasi .NET 10 SDK dan membuat skrip *file-based*

Buka PowerShell 7 di komputer Anda dan pastikan SDK .NET 10 terdeteksi sebelum memulai:

```powershell
dotnet --version
```

Pastikan keluaran diawali angka `10.0.`. Buat sebuah folder latihan terpisah (di luar folder materi asli), lalu buat file `cek-stok.cs` berikut untuk mengecek stok bahan dan item furnitur **PT Jati Rekaan Furnitama**. Perhatikan pemakaian directive `#:property` di tiga baris pertama dan tipe `decimal` (`850_000m`) untuk harga agar presisi uang terjaga:

```csharp
#:property TargetFramework=net10.0
#:property Nullable=enable
#:property ImplicitUsings=enable

// File: file-based/cek-stok.cs
// Program C# single-file (.NET 10 file-based app) — jalankan langsung: dotnet run cek-stok.cs

const string namaPerusahaan = "PT Jati Rekaan Furnitama";
const int batasMinimum = 5;

(string Sku, string Nama, int Stok, decimal HargaSatuan)[] daftarItem =
[
    ("JRF-KRS-01", "Kursi Makan Jati", 12, 850_000m),
    ("JRF-MJA-02", "Meja Makan Trembesi", 3, 4_250_000m),
    ("JRF-LMR-03", "Lemari Pakaian 3 Pintu", 2, 6_750_000m),
];

Console.WriteLine($"=== Laporan Stok Cepat · {namaPerusahaan} ===");
decimal totalNilai = 0m;

foreach (var item in daftarItem)
{
    var status = item.Stok < batasMinimum ? "PERLU RESTOCK" : "AMAN";
    var nilaiItem = item.Stok * item.HargaSatuan;
    totalNilai += nilaiItem;
    Console.WriteLine($"{item.Sku} | {item.Nama,-24} | Stok: {item.Stok,2} ({status})");
}

Console.WriteLine($"Total nilai persediaan: Rp {totalNilai:N0}");
```

Jalankan langsung file tersebut tanpa membuat `.csproj`:

```powershell
dotnet run .\file-based\cek-stok.cs
```

### Langkah 2 · Membuat project console dengan *top-level statements*

Ketika program perlu dikembangkan lebih jauh menjadi aplikasi terstruktur, buat project baru melalui CLI atau susun `.csproj` dan `Program.cs` seperti contoh pada `kode/gudang-top-level/`. Bila membuat dari nol lewat CLI:

```powershell
dotnet new console -n BelajarPersiapan --framework net10.0
```

Buka file project `kode/gudang-top-level/Belajar.Persiapan.csproj` dan pastikan opsi `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` serta `<Nullable>enable</Nullable>` aktif:

```xml
<!-- File: gudang-top-level/Belajar.Persiapan.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.Persiapan</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Isi `Program.cs` memakai *top-level statements* yang membaca parameter pertama baris perintah (`args`) untuk menentukan nama gudang, sekaligus mengonversi waktu UTC sistem ke zona waktu Indonesia Barat (`Asia/Jakarta`):

```csharp
// File: gudang-top-level/Program.cs
// Memakai top-level statements: compiler menghasilkan class Program dan method Main secara otomatis.

var zonaWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
var waktuUtc = DateTimeOffset.UtcNow;
var waktuWib = TimeZoneInfo.ConvertTime(waktuUtc, zonaWib);

string namaGudang = args.Length > 0 ? args[0] : "Gudang Jepara";

Console.WriteLine($"Ringkasan Operasional: {namaGudang}");
Console.WriteLine($"Runtime .NET         : {Environment.Version}");
Console.WriteLine($"Waktu UTC            : {waktuUtc:yyyy-MM-dd HH:mm:ss} UTC");
Console.WriteLine($"Waktu WIB            : {waktuWib:yyyy-MM-dd HH:mm:ss} WIB");
```

Kompilasi project dan jalankan hasilnya tanpa build ulang memakai `--no-build`. Perhatikan pemisah `--` setelah opsi `dotnet run`: segala argumen setelah `--` diteruskan langsung ke variabel `args` di `Program.cs`, bukan ditafsirkan sebagai flag milik `dotnet`:

```powershell
dotnet build .\gudang-top-level\Belajar.Persiapan.csproj
dotnet run --project .\gudang-top-level\Belajar.Persiapan.csproj --no-build -- "Gudang Surabaya"
```

### Langkah 3 · Membandingkan dengan method `Main` eksplisit dan exit code

Pada `kode/gudang-main-eksplisit/`, kita melihat gaya deklarasi `Main` klasik yang sering dipakai saat perusahaan menuntut kontrol penuh atas namespace dan pengembalian exit code numerik:

```csharp
// File: gudang-main-eksplisit/Program.cs
// Struktur Program + Main eksplisit yang sering ditemui di codebase enterprise .NET.

namespace Belajar.PersiapanEksplisit;

internal static class Program
{
    private static int Main(string[] args)
    {
        if (args.Length == 0)
        {
            Console.Error.WriteLine("Pemakaian: dotnet run -- <kode-gudang>");
            return 1;
        }

        string kodeGudang = args[0].Trim().ToUpperInvariant();
        decimal nilaiStokJati = 18_500_000m;

        Console.WriteLine($"[{kodeGudang}] Verifikasi awal persediaan selesai.");
        Console.WriteLine($"Saldo nilai bahan baku jati: Rp {nilaiStokJati:N0}");
        return 0;
    }
}
```

Uji kedua jalur: panggilan tanpa argumen harus menulis pesan error ke aliran `stderr` (`Console.Error`) serta menghasilkan `$LASTEXITCODE` bernilai `1`, sedangkan panggilan dengan argumen `jpr-01` mengembalikan `0`:

```powershell
dotnet run --project .\gudang-main-eksplisit\Belajar.PersiapanEksplisit.csproj
$LASTEXITCODE

dotnet run --project .\gudang-main-eksplisit\Belajar.PersiapanEksplisit.csproj -- jpr-01
$LASTEXITCODE
```

### Menjalankan dan menguji

Dari folder `kode/` modul ini, jalankan skrip pengujian otomatis `uji.ps1` untuk mem-build dan menguji ketiga program di `kode/` serta keempat project solusi di `solusi/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Keluaran yang diharapkan:

```text
LULUS  kode/file-based/cek-stok.cs
LULUS  kode/gudang-top-level
LULUS  kode/gudang-main-eksplisit (sukses & exit 1)
LULUS  solusi/latihan-1 (KartuStok.cs)
LULUS  solusi/latihan-2 (CekRestock)
LULUS  solusi/latihan-3 (RingkasanGudang)
LULUS  solusi/latihan-4 (ValidasiPo)
SEMUA LULUS (7/7 pemeriksaan Modul 01 C#).
```

Bila ingin mencoba mengonversi skrip *file-based* menjadi project penuh di folder terpisah sementara (agar file di `kode/` tidak ikut berpindah), Anda dapat menyalin `cek-stok.cs` ke folder temp lalu menjalankan:

```powershell
dotnet project convert .\cek-stok.cs
```

---

## Konvensi & best practice production

1. **Selalu aktifkan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` sejak hari pertama.** Pada codebase lama, menonaktifkan kedua opsi ini sering menutupi puluhan potensi `NullReferenceException` sampai meledak di production. Jika tim baru bermigrasi, aktifkan minimal lewat file `Directory.Build.props` di root repository agar seluruh project baru otomatis mewarisinya.
2. **Pisahkan aliran keluaran `Console.WriteLine` (`stdout`) dengan `Console.Error.WriteLine` (`stderr`) dan exit code non-nol.** Program backend, migrator skema database, maupun skrip CI harus mengembalikan `0` saat sukses dan nilai selain `0` (misalnya `1` atau `2`) saat gagal agar pipeline Docker atau GitHub Actions tidak mengira proses gagal sebagai sukses.
3. **Pakai `decimal` (akhiran `m`) untuk uang dan `DateTimeOffset.UtcNow` untuk waktu.** Meskipun contoh awal modul masih singkat, kebiasaan memakai `decimal` untuk nominal rupiah serta menghitung waktu dalam UTC menghindarkan tim dari bug pembulatan transaksi keuangan dan selisih hari antar-zona waktu gudang (WIB, WITA, WIT).
4. **Bedakan build Debug vs Release untuk pengujian beban.** Di laptop developer, `dotnet build` atau `dotnet run` secara default mem-build konfigurasi `Debug`. Sebelum mengukur kecepatan kode atau membuat image deployment di container, wajib pakai `-c Release` (`dotnet build -c Release`) agar RyuJIT melakukan optimasi penuh.

> [!IMPORTANT]
> **Di production:** jangan pernah men-commit folder `bin/`, `obj/`, file `*.user`, maupun secret di file konfigurasi lokal ke Git. Di container server nanti, aplikasi ASP.NET Core di-build memakai `dotnet publish -c Release` di stage SDK builder, lalu hanya artefak rilisnya yang disalin ke image runtime `.NET` yang jauh lebih kecil dan tanpa compiler.

> [!NOTE]
> **Yang baru di versi berikutnya:** .NET 11 (rilis STS November 2026) membawa pembaruan tambahan pada runtime dan tooling setelah .NET 10. Karena dukungan STS hanya 24 bulan (18 bulan pada rilis lama) dibandingkan 3 tahun pada rilis genap LTS, seluruh modul materi dan project production di kurikulum ini tetap menjadikan **.NET 10 LTS** sebagai baseline utama.

---

## Kesalahan umum (anti-pattern)

### 1. Lupa pemisah `--` saat mengirim argumen CLI ke `dotnet run`

Developer pemula sering mengetik argumen atau flag aplikasi langsung setelah `dotnet run` tanpa `--`, sehingga `dotnet` CLI menafsirkan argumen tersebut sebagai milik dirinya sendiri atau melempar error flag tidak dikenal.

```powershell
# Salah: flag --gudang coba dibaca oleh tool dotnet CLI, bukan Program.cs Anda
dotnet run --project .\gudang-main-eksplisit\Belajar.PersiapanEksplisit.csproj --gudang jpr-01
```

Akibatnya, perintah CLI berhenti langsung dengan error `Unrecognized command or argument '--gudang'` sebelum program C# Anda dijalankan.

```powershell
# Benar: taruh pemisah -- sebelum seluruh argumen aplikasi
dotnet run --project .\gudang-main-eksplisit\Belajar.PersiapanEksplisit.csproj -- --gudang jpr-01
```

### 2. Memakai `double` atau `float` untuk harga dan nilai persediaan

Karena tutorial dasar lintas bahasa sering mencontohkan harga memakai `double`, kebiasaan ini sering terbawa ke program stok dan akuntansi.

```csharp
// Pseudo-code (salah): memakai binary floating-point double untuk nominal uang
double hargaKursi = 850000.10;
double total = hargaKursi * 3; // Berisiko menghasilkan selisih pecahan biner seperti 2550000.3000000003
```

Akibatnya, rekonsiliasi invoice vs jurnal akuntansi di ERP manufaktur akan berselisih satu rupiah akibat akumulasi kesalahan representasi basis biner IEEE 754.

```csharp
// Benar: pakai tipe decimal dengan sufiks literal m untuk nilai keuangan
decimal hargaKursi = 850_000.10m;
decimal total = hargaKursi * 3; // Persis 2550000.30m tanpa error biner
```

### 3. Menganggap file `.csproj` dengan `Nullable` nonaktif lebih aman agar build "hijau"

Ketika melihat warning CS8600/CS8602 dari Roslyn, sebagian developer mematikan `<Nullable>disable</Nullable>` supaya daftar warning langsung hilang bersih.

```xml
<!-- Salah: menutup mata terhadap potensi null agar build cepat hijau -->
<PropertyGroup>
  <TargetFramework>net10.0</TargetFramework>
  <Nullable>disable</Nullable>
</PropertyGroup>
```

Akibatnya, compiler membiarkan pemanggilan method pada variabel yang sebenarnya bisa bernilai `null` saat runtime, lalu meledak sebagai `NullReferenceException` ketika data dari database atau request user kosong di server production.

```xml
<!-- Benar: pertahankan Nullable aktif dan perketat dengan TreatWarningsAsErrors -->
<PropertyGroup>
  <TargetFramework>net10.0</TargetFramework>
  <Nullable>enable</Nullable>
  <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
</PropertyGroup>
```

> [!WARNING]
> **Jebakan:** menyisipkan komentar `# File: ...` di file `.cs` akan memicu error kompilasi CS1024 (`Preprocessor directive expected`)! Di C#, awalan tanda `#` adalah directive preprosesor atau file-based directive (`#:property`, `#region`, `#if`). Komentar file atau catatan di C# harus selalu memakai garis miring ganda `//`.

---

## Di dunia nyata

Di perusahaan korporasi, asuransi, multifinance, dan manufaktur di Indonesia, .NET banyak dipilih karena kombinasi konsistensi tooling dan keteraturan struktur proyeknya. Saat Anda masuk ke repositori backend ASP.NET Core di tempat kerja:

- **Struktur multi-era yang hidup berdampingan:** Codebase ERP atau aplikasi back-office berusia 5–10 tahun sering masih memiliki gaya lama (`Program.cs` dengan `Main` eksplisit di bagian Web host maupun utilitas CLI migrasi data), sementara modul microservice atau worker baru ditulis memakai *top-level statements* dan *Minimal APIs*. Mengenal kedua gaya membuat Anda langsung produktif saat membaca repositori kantor.
- **Standarisasi build di tim besar:** Hampir semua proyek profesional .NET memusatkan aturan seperti `<TargetFramework>net10.0</TargetFramework>`, `<Nullable>enable</Nullable>`, dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` di file root bersama (`Directory.Build.props`) agar belasan project milik berbagai tim mengikuti standar mutu yang sama tanpa menyalin isi `.csproj` berkali-kali.
- **Utility operasional berbasis `dotnet run file.cs`:** Di tim platform atau integrasi ERP, insinyur kerap menyimpan skrip diagnostik kecil satu file untuk mengecek konektivitas, menguji format dokumen XML faktur, atau menyimulasikan penghitungan saldo stok harian tanpa mencemari solution utama sebelum alat tersebut resmi dipromosikan via `dotnet project convert`.

---

## Latihan

Kerjakan seluruh latihan di folder pribadi Anda di luar folder `kode/` dan `solusi/`. Bandingkan solusi Anda dengan isi [folder solusi/](solusi/latihan-1/README.md) setelah selesai mencoba.

1. **[Dasar]** Buat program *file-based app* (`KartuStok.cs`) yang mendeklarasikan `#:property Nullable=enable` di baris atas, lalu mencetak SKU, nama item furnitur fiktif, lokasi `Gudang Jepara`, jumlah stok, serta status `"KRITIS"` jika stok di bawah `5` atau `"AMAN"` jika `>= 5`.
   - *Kriteria selesai:* perintah `dotnet run .\KartuStok.cs` berjalan tanpa membuat `.csproj`, menampilkan status `[KRITIS]` ketika stok bernilai `4`, dan lulus build tanpa warning.
2. **[Menengah]** Buat project console `CekRestock.csproj` memakai *top-level statements* yang menerima 1 argumen opsional batas minimum stok dari CLI (default `5`), menyaring item furnitur di bawah batas tersebut, menghitung total nilai persediaan kritis memakai tipe `decimal`, serta menolak argumen negatif atau bukan angka.
   - *Kriteria selesai:* menjalankan `dotnet run -- -5` menulis pesan error ke `Console.Error` dan menghasilkan exit code `1`; menjalankan `dotnet run -- 5` menghitung jumlah item kritis dan nilai persediaan dengan benar (`exit code 0`).
3. **[Menengah]** Buat project multi-file (`RingkasanGudang.csproj`, `Gudang.cs`, dan `Program.cs`) yang memisahkan record data gudang ke file terpisah di bawah satu `namespace`, memakai method `Main` eksplisit, memfilter gudang berdasarkan argumen kode gudang (`JPR-01` / `SBY-02`), dan mencetak timestamp saat ini dalam zona `Asia/Jakarta` (WIB) hasil konversi dari `DateTimeOffset.UtcNow`.
   - *Kriteria selesai:* build sukses dengan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, memasukkan kode `jpr-01` menampilkan data `JPR-01 (Jepara)` (`exit code 0`), dan kode gudang asing mengembalikan `exit code 1`.
4. **[Tantangan]** Buat program validator pra-PO `ValidasiPo.csproj` memakai `Main` eksplisit dengan dukungan dua flag CLI opsional: `--gudang <kota>` dan `--ketat`. Program memvalidasi apakah argumen valid (bila salah: pesan usage ke `stderr` dan `exit code 1`), lalu melaporkan item yang stoknya kurang dari batas minimum beserta estimasi biaya restock (`decimal`). Jika mode `--ketat` aktif dan masih ada item yang butuh PO, program mengembalikan `exit code 2`.
   - *Kriteria selesai:* menjalankan dengan `--ketat` saja mengembalikan `exit code 2`, sedangkan menjalankan `--gudang Surabaya --ketat` (semua item Surabaya aman) mengembalikan `exit code 0` dan mencetak `0 item perlu PO`.

---

## Ringkasan

- `.NET SDK` berisi compiler, CLI, dan runtime untuk pengembangan; server production hanya perlu runtime atau binary publish.
- Compiler **Roslyn** memeriksa sintaks serta tipe data statis dari `.cs` menjadi **IL** di `.dll`, lalu **CLR** memuatnya dan **RyuJIT** meng-compile ke instruksi mesin spesifik CPU saat dibutuhkan.
- File `.csproj` mengontrol versi `.NET`, mode eksekusi (`Exe`), `ImplicitUsings`, `Nullable`, serta `TreatWarningsAsErrors`.
- C# modern menyediakan *top-level statements* dan *file-based app* (`dotnet run app.cs` serta `dotnet project convert`) untuk memulai cepat, sementara `Main` eksplisit tetap penting di codebase enterprise dan aplikasi multi-entry.
- Argumen aplikasi pada `dotnet run` selalu diletakkan sesudah tanda pemisah `--`, dan seluruh nilai uang wajib memakai tipe `decimal`.

---

## Referensi resmi

- [.NET 10 documentation & What's new in .NET 10](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-10/overview)
- [.NET CLI overview (`dotnet build`, `dotnet run`, `dotnet project convert`)](https://learn.microsoft.com/en-us/dotnet/core/tools/)
- [Top-level statements — C# guide](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/program-structure/top-level-statements)
- [File-based apps in .NET 10](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/program-structure/file-based-programs)
- [.NET project SDKs & `.csproj` properties](https://learn.microsoft.com/en-us/dotnet/core/project-sdk/overview)

---

[Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [02 · Variabel, tipe data & operator](../02-variabel-tipe-data-dan-operator/README.md) →
