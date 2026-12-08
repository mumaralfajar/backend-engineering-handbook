<!-- status:draft -->

# Modul 03 · Control flow

**Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±3 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menulis percabangan yang jernih memakai `if`/`else`, operator ternary (`?:`), serta membedakan kapan memilih `switch` statement klasik versus `switch` expression modern C#.
2. Memanfaatkan relational pattern (`>=`, `<`), logical combinator (`and`, `or`), tuple pattern, dan klausa `when` di dalam `switch` expression sambil menjaga exhaustiveness cabang discard (`_`).
3. Memilih jenis perulangan yang tepat di antara `for` (berbasis indeks), `foreach` (membaca koleksi secara aman), `while` (kondisi dinamis berbatas), dan `do-while` (eksekusi minimal satu kali).
4. Mengendalikan alur iterasi secara presisi menggunakan `continue` untuk melewati baris tidak relevan dan `break` untuk berhenti lebih cepat saat batas bisnis tercapai.
5. Meratakan logika validasi bersarang (arrow code) memakai pola **guard clause** dan early return yang umum diterapkan di handler endpoint dan service layer ASP.NET Core.

---

## Konsep

Ketika aplikasi inventaris **PT Jati Rekaan Furnitama** menyusun manifest pengiriman truk dari Gudang Jepara ke Surabaya, program tidak pernah sekadar berjalan lurus dari baris pertama ke baris terakhir. Di setiap baris antrean purchase order, kode harus memutuskan ribuan kemungkinan: apakah diler aktif dan limit kreditnya memadai, apakah barang dibatalkan sehingga wajib dilewati, apakah bobot kiriman akan melampaui kapasitas bak truk 150 kg sehingga pemuatan harus berhenti, serta tarif pengiriman ekspres mana yang berlaku menurut kombinasi kota tujuan dan total nilai order.

Keseluruhan mekanisme untuk mengatur urutan eksekusi kode—percabangan keputusan, perulangan berbatas, dan penghentian dini—disebut **control flow**. Di dunia backend, control flow yang rapi bukan hanya memastikan hasil hitungan tepat, tetapi juga menentukan apakah kode bisnis Anda terbaca dalam lima detik oleh rekan tim saat mengatasi insiden di pukul dua pagi atau berubah menjadi labirin `if` bersarang lima lapis yang menyembunyikan bug.

### Percabangan `if`/`else`, operator ternary (`?:`), dan pola `is`

Percabangan **`if` / `else if` / `else`** mengevaluasi ekspresi bertipe `bool` murni secara berurutan dari atas ke bawah. Berbeda dari JavaScript atau C lama, C# **melarang keras** menuliskan angka atau objek langsung di dalam `if (jumlahUnit)`—kondisi wajib berupa ekspresi `bool` eksplisit seperti `if (jumlahUnit > 0)` agar tidak ada konversi boolean diam-diam.

Saat menyusun syarat majemuk (misalnya memeriksa kelayakan kredit diler maupun rentang kuantitas), pahami urutan evaluasi **short-circuit**: pada `if (!terverifikasiKredit && totalNilai > 10_000_000m)`, apabila sisi kiri sudah bernilai `false`, CLR langsung melompat keluar tanpa mengevaluasi sisi kanan. Selain itu, C# modern mendukung ekspresi pola **`is`** beserta combinator `and`, `or`, dan `not` langsung di dalam kondisi `if`, misalnya `if (kodeToko is null or "")` atau `if (qty is >= 1 and <= 500)`. Pola ini membaca rentang batas jauh lebih jernih dan meminimalkan salah ketik mengulang nama variabel (`qty >= 1 && qty <= 500`).

Untuk keputusan dua cabang sederhana yang menghasilkan satu nilai bertipe sama, C# menyediakan operator **ternary** (`kondisi ? nilaiBenar : nilaiSalah`), misalnya `string kategoriBeban = totalBeratKg >= 100 ? "MUATAN_BERAT" : "MUATAN_RINGAN";`. Kapan ternary tepat dipakai, dan kapan ia justru merusak keterbacaan?

- **Gunakan ternary** untuk memilih satu nilai pendek dari dua kemungkinan di dalam assignment variabel atau interpolasi teks log.
- **Hindari nested ternary** (ternary di dalam ternary seperti `a ? b : c ? d : e`). Begitu kondisi bercabang tiga atau lebih, beralihlah ke `switch` expression atau rangkaian `if`/`else` agar logika tidak memaksa pembaca menelusuri tanda titik dua secara bertingkat.

Pada kode bisnis yang kompleks, pastikan juga tanda kurung pengelompokan `(...)` selalu ditulis eksplisit ketika mencampur `&&` dan `||`, karena `&&` memiliki prioritas (precedence) lebih tinggi daripada `||`. Menulis syarat campuran tanpa tanda kurung kerap memicu bug otorisasi halus ketika pesanan diler nonaktif tetap lolos karena kondisi lain memakai `||`.

### `switch` statement vs `switch` expression di C# modern

Selama bertahun-tahun, developer menulis cabang bertingkat memakai `switch` statement klasik yang panjang dan rawan kelupaan pernyataan `break;`. Di C#, **`switch` statement** memaksa setiap blok `case` berisikan eksekusi pernyataan ditutup dengan `break;`, `return;`, atau `throw`—berbeda dengan Java klasik/C, C# secara aturan bahasa melarang fall-through tidak sengaja di antara dua case berisi kode (kecuali case kosong bertumpuk seperti `case "KACA": case "CERMIN":`).

Walaupun begitu, sejak C# 8 hingga C# 14 (.NET 10), pendekatan paling idiomatik ketika tujuannya **memetakan kondisi ke sebuah nilai** adalah **`switch` expression**:

| Aspek pembanding | `switch` statement (klasik) | `switch` expression (modern) |
|---|---|---|
| Tujuan utama | Menjalankan aksi prosedural multi-baris di tiap cabang | Mengevaluasi langsung menjadi satu nilai / hasil |
| Penutup cabang | Wajib `break;`, `return;`, atau `throw` di tiap cabang | Pemisah tanda panah `=>` diikuti nilai ekspresi dan koma `,` |
| Dukungan pattern canggih | Terbatas pada konstanta atau deklarasi pola dasar | Mendukung tuple `(kota, nilai, ekspres)`, relational (`>=`, `<`), `or`/`and`, dan guard `when` |
| Pengecekan kelengkapan | Compiler jarang menegur cabang yang terlewat bila tidak me-return | Compiler Roslyn memberi peringatan CS8509 (menjadi error bila `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`) jika ada pola belum tertangani |

Perhatikan kecanggihan `switch` expression pada penentuan prioritas pengiriman barang di kode praktik modul ini:

1. **Tuple pattern `(zonaKota, nilaiOrder, ekspres) switch`:** Anda dapat mencocokkan kombinasi tiga nilai sekaligus tanpa menulis sembilan blok `if` dengan `&&`.
2. **Combinator `or` / `and`:** Menggabungkan kondisi konstan maupun rentang numerik menjadi jauh lebih ringkas dan terbaca seperti kalimat natural: `("JEPARA" or "SEMARANG" or "SURABAYA", >= 2_000_000m, _)` atau `>= 1 and <= 5`.
3. **Klausa `when` dan discard `_`:** `when` menambahkan syarat boolean tambahan yang melibatkan perbandingan lebih kompleks, sedangkan simbol underscore **`_`** bertindak sebagai cabang fallback terakhir (pengganti `default:` pada `switch` klasik).

> [!IMPORTANT]
> **Di production:** selalu aktifkan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` di `.csproj` dan gunakan `switch` expression ketika memetakan enum, kode status, atau rentang nominal ke nilai tarif. Compiler langsung menghentikan proses build jika suatu hari Anda menambah status baru dan lupa memperbarui `switch` tersebut.

### Perulangan `for`, `foreach`, `while`, dan `do-while`

Memilih jenis loop yang tepat memperjelas maksud kode sekaligus mengurangi risiko bug batas indeks (off-by-one):

1. **`foreach` (pilihan utama membaca koleksi data):** Ketika menelusuri `List<ItemAntrean>`, array, atau hasil query koleksi secara berurutan dari awal sampai akhir tanpa perlu memodifikasi struktur koleksi maupun menghitung nomor indeks manual, selalu utamakan `foreach (ItemAntrean item in antrean)`. Sintaks ini paling bersih, bekerja konsisten pada `List`, `Array`, maupun koleksi `IEnumerable` hasil EF Core, serta bebas kesalahan akses indeks di luar batas array (`IndexOutOfRangeException`).
2. **`for` (ketika indeks angka atau langkah tertentu memang dibutuhkan):** Pakai `for (int segel = 1; segel <= 3; segel++)` ketika posisi indeks `i` ikut menentukan perhitungan (misalnya mencetak nomor segel `#01..#03`, membaca dua elemen bersebelahan `data[i]` dan `data[i + 1]`, atau melakukan iterasi mundur `i--` saat menghapus elemen list berdasarkan indeks tanpa merusak urutan elemen tersisa). Jangan menulis loop `for` manual hanya untuk membaca item list bila `foreach` sudah mencukupi.
3. **`while` (perulangan berdasar kondisi dinamis yang jumlah iterasinya belum pasti):** Dipakai saat kondisi berhenti bergantung pada keadaan eksternal atau sisa pekerjaan yang terus berkurang di tiap langkah (misalnya membagi sisa muatan `120 kg` ke dalam batch truk berkapasitas `50 kg` sampai `sisaMuatanKg > 0m`). Karena pengecekan dilakukan di awal, badan loop `while` bisa tidak berjalan sama sekali (0 kali) bila syarat sudah tidak terpenuhi sejak awal.
4. **`do-while` (dijalankan minimal satu kali sebelum memeriksa kondisi):** Karena kondisi diperiksa di akhir blok, badan loop `do { ... } while (...);` pasti tereksekusi sekurang-kurangnya satu putaran penuh—ideal untuk alur konfirmasi manifest atau percobaan pengiriman notifikasi awal sebelum memeriksa apakah retry masih diperlukan.

> [!WARNING]
> **Jebakan:** loop `while` tanpa pembatas maksimum iterasi (iteration guard) dapat memicu **infinite loop** yang menguras CPU 100% dan membekukan thread server bila kondisi berhenti (seperti `sisaMuatanKg` atau respons eksternal) tidak pernah turun menuju nol. Selalu pasang konstanta batas aman (misalnya `const int maksBatch = 20;`) di dalam loop `while` dan `do-while` produksi.

Berikut panduan ringkas kapan memilih setiap jenis perulangan di codebase backend ASP.NET Core:

| Kebutuhan skenario di backend | Loop paling tepat | Alasan pemilihan |
|---|---|---|
| Memproses semua baris item PO atau hasil query | `foreach` | Bebas kesalahan indeks, otomatis memakai enumerator aman koleksi |
| Mencetak nomor urut tetap atau membandingkan dua indeks tetangga | `for` | Memberi akses indeks eksplisit dan kontrol penuh langkah perubahan indeks |
| Memproses antrean sisa muatan/halaman sampai habis (boleh 0 kali) | `while` + batas maks | Mengevaluasi kondisi dinamis di pintu masuk sebelum pekerjaan dilakukan |
| Mengirim konfirmasi atau prompt validasi minimal satu kali sebelum ulang | `do-while` + batas maks | Menjamin eksekusi minimal satu kali sebelum mengevaluasi apakah perlu diulang |

### Mengendalikan iterasi dengan `break` dan `continue`

Dua kata kunci kontrol loop ini bekerja seperti rem dan tuas lompat pada proses iterasi koleksi:

- **`continue`:** Langsung menghentikan iterasi **saat ini saja** untuk elemen tertentu, lalu melompat ke evaluasi iterasi elemen berikutnya. Di pemuatan antrean pesanan, ketika `item.Dibatalkan` bernilai `true`, memanggil `continue;` membuat sisa perhitungan berat, validasi, dan ongkir packing untuk barang tersebut dilewati bersih tanpa perlu membungkus 20 baris kode di dalam `if (!item.Dibatalkan) { ... }`.
- **`break`:** Menghentikan **keseluruhan loop seketika** dan melanjutkan eksekusi ke baris pertama tepat sesudah penutup kurung kurawal loop. Pada simulasi pemuatan truk berkapasitas `150 kg`, begitu `JTI-LM-04` berpotensi melebihi batas bak truk, `break;` menghentikan proses pemuatan dengan segera agar urutan antrean di belakang tidak terserobot sembarangan oleh item lebih kecil secara sepihak.

### Guard clause: meratakan piramida `if` bersarang

Pemula kerap menulis validasi secara positif dengan membungkus langkah berikutnya di dalam blok `if` demi `if`: validasi kode toko di luar, di dalamnya validasi jumlah unit, di dalamnya lagi validasi nilai order, lalu validasi kredit. Hasilnya adalah kode berbentuk panah menjorok jauh ke kanan (**arrow code**) di mana blok `else` pesan error tersebar puluhan baris di bawah kondisi pemicunya.

```mermaid
flowchart TD
    IN["ValidasiKelayakan\n(kodeToko, qty, totalNilai, kredit)"] --> G1{"kodeToko kosong?"}
    G1 -- Ya --> R1["return DITOLAK: kode diler wajib"]
    G1 -- Tidak --> G2{"qty <= 0 atau > 500?"}
    G2 -- Ya --> R2["return DITOLAK: qty harus 1..500"]
    G2 -- Tidak --> G3{"totalNilai <= 0?"}
    G3 -- Ya --> R3["return DITOLAK: nilai harus > 0"]
    G3 -- Tidak --> G4{"!kredit && nilai > 10jt?"}
    G4 -- Ya --> R4["return DITOLAK: butuh verifikasi kredit"]
    G4 -- Tidak --> OK["return DISETUJUI\n(Alur utama rata di level dasar)"]
```

Dengan pola **guard clause** (klausa penjaga), setiap kondisi kesalahan langsung ditangani di baris paling atas memakai kondisi negasi dan segera keluar via **`return`** (early return) atau melempar domain exception. Begitu eksekusi berhasil melewati seluruh baris penjaga tersebut, Anda membaca jalur utama bisnis (`"DISETUJUI"`) secara lurus di tingkat indentasi pertama tanpa kebingungan mencocokkan kurung kurawal penutup mana milik blok `if` yang mana. Prinsip pengurutan guard clause di backend adalah memeriksa parameter paling murah dan lokal terlebih dahulu (`string.IsNullOrWhiteSpace`, batas rentang `qty`), baru masuk ke kondisi yang menyentuh status akun atau query database sehingga request invalid langsung tertolak dalam hitungan mikrodetik.

> [!NOTE]
> **Yang baru di versi berikutnya:** Sejak C# 11 hingga C# 14 (.NET 10), pattern matching di dalam `switch` expression juga mendukung **list pattern** (seperti `args switch { [var zona, var berat] => ..., [] => ... }`) untuk memeriksa panjang sekaligus isi array secara ringkas—fitur ini akan kita perdalam lebih lanjut pada modul Collection dan Pattern Matching lanjutan di Bagian I.

---

## Praktik

Project contoh `kode/alur-pesanan/` mempraktikkan seluruh elemen control flow modul ini dalam skenario perencanaan muatan truk harian **PT Jati Rekaan Furnitama**.

### Langkah 1 · Guard clause dan `switch` expression di `ValidatorPesanan.cs`

Pastikan isi berkas `kode/alur-pesanan/ValidatorPesanan.cs` persis seperti berikut:

```csharp
// File: alur-pesanan/ValidatorPesanan.cs
// Mendemonstrasikan guard clause (early return), switch statement vs switch expression
// (relational pattern + when), serta ternary operator pada aturan pesanan PT Jati Rekaan Furnitama.

namespace Belajar.ControlFlow.AlurPesanan;

public sealed record ItemAntrean(string Sku, string Kategori, int Qty, int BeratKgPerUnit, decimal HargaSatuan, bool Dibatalkan);

public static class ValidatorPesanan
{
    // Guard clauses: menyingkirkan kasus tidak valid lebih awal agar alur utama rata tanpa piramida if bersarang.
    public static string ValidasiKelayakan(string? kodeToko, int qty, decimal totalNilai, bool terverifikasiKredit)
    {
        if (string.IsNullOrWhiteSpace(kodeToko))
        {
            return "DITOLAK: kode diler wajib diisi.";
        }
        if (qty <= 0 || qty > 500)
        {
            return "DITOLAK: jumlah unit harus berada di rentang 1..500.";
        }
        if (totalNilai <= 0m)
        {
            return "DITOLAK: total nilai pesanan harus lebih dari 0.";
        }
        if (!terverifikasiKredit && totalNilai > 10_000_000m)
        {
            return "DITOLAK: pesanan di atas Rp 10 juta butuh verifikasi kredit diler.";
        }

        return "DISETUJUI";
    }

    // Modern switch expression dengan relational pattern + kondisi when
    public static string TentukanPrioritasKirim(string zonaKota, decimal nilaiOrder, bool ekspres) =>
        (zonaKota.Trim().ToUpperInvariant(), nilaiOrder, ekspres) switch
        {
            (_, _, true) when nilaiOrder >= 5_000_000m => "PRIORITAS_VIP_EKSPRES",
            ("JEPARA" or "SEMARANG" or "SURABAYA", >= 2_000_000m, _) => "ARMADA_INTERNAL_REGULER",
            (_, >= 5_000_000m, false) => "KARGO_PRIORITAS",
            (_, >= 500_000m, false) => "KARGO_STANDAR",
            _ => "MENUNGGU_KONSOLIDASI"
        };

    // Klasik switch statement masih dipakai bila tiap cabang memicu aksi prosedural multi-baris
    public static decimal HitungBiayaPacking(string kategori)
    {
        decimal biaya;
        switch (kategori.Trim().ToUpperInvariant())
        {
            case "KACA":
            case "CERMIN":
                biaya = 175_000m; // peti kayu penuh + busa pengaman
                break;
            case "JATI_BESAR":
                biaya = 120_000m;
                break;
            default:
                biaya = 45_000m;
                break;
        }
        return biaya;
    }
}
```

Perhatikan bagaimana `TentukanPrioritasKirim` memeriksa tuple tiga argumen sekaligus: cabang pertama menggunakan wildcard `_` untuk kota dan `nilaiOrder`, lalu mensyaratkan ekspres `true` disertai `when nilaiOrder >= 5_000_000m`. Cabang kedua langsung menyatukan tiga kota pengiriman utama dengan operator pola `or`.

### Langkah 2 · Loop pemuatan antrean, `continue`, `break`, dan loop berbatas di `Program.cs`

Sekarang periksa berkas `kode/alur-pesanan/Program.cs` yang mengorkestrasi seluruh antrean item dengan `foreach`, `for`, `while`, `do-while`, serta ternary:

```csharp
// File: alur-pesanan/Program.cs
// Menjalankan demonstrasi ternary, guard clause, switch expression, foreach + continue + break,
// for berindeks, while dengan batas iterasi, serta do-while.

using System.Globalization;

namespace Belajar.ControlFlow.AlurPesanan;

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        string kodeToko = args.Length > 0 ? args[0] : "DLR-SBY-01";
        string kotaTujuan = args.Length > 1 ? args[1] : "Surabaya";
        bool modeEkspres = args.Length > 2 && bool.TryParse(args[2], out bool ek) && ek;

        var antrean = new List<ItemAntrean>
        {
            new("JTI-MJ-01", "JATI_BESAR", 2, 45, 3_500_000m, false),
            new("JTI-KR-02", "STANDAR", 4, 10, 650_000m, true),     // dibatalkan -> dilewati continue
            new("JTI-CR-03", "CERMIN", 1, 25, 1_800_000m, false),
            new("JTI-LM-04", "JATI_BESAR", 3, 70, 4_200_000m, false) // melebihi sisa kapasitas -> break
        };

        const int kapasitasTrukKg = 150;
        int totalBeratKg = 0;
        int totalUnitTermuat = 0;
        decimal totalNilaiMuatan = 0m;
        decimal totalPacking = 0m;

        Console.WriteLine("=== Simulasi Pemuatan Truk · PT Jati Rekaan Furnitama ===");

        // 1. foreach dengan continue (skip item batal) & break (berhenti saat kapasitas penuh)
        foreach (ItemAntrean item in antrean)
        {
            if (item.Dibatalkan)
            {
                Console.WriteLine($"[SKIP] {item.Sku} dibatalkan (continue).");
                continue;
            }

            int beratBaris = item.Qty * item.BeratKgPerUnit;
            if (totalBeratKg + beratBaris > kapasitasTrukKg)
            {
                Console.WriteLine($"[STOP] {item.Sku} ({beratBaris} kg) melewati batas {kapasitasTrukKg} kg (break).");
                break;
            }

            decimal nilaiBaris = item.Qty * item.HargaSatuan;
            string statusValid = ValidatorPesanan.ValidasiKelayakan(kodeToko, item.Qty, nilaiBaris, terverifikasiKredit: true);
            if (!statusValid.StartsWith("DISETUJUI", StringComparison.Ordinal))
            {
                Console.WriteLine($"[TOLAK] {item.Sku}: {statusValid}");
                continue;
            }

            totalBeratKg += beratBaris;
            totalUnitTermuat += item.Qty;
            totalNilaiMuatan += nilaiBaris;
            totalPacking += ValidatorPesanan.HitungBiayaPacking(item.Kategori);
            Console.WriteLine($"[MUAT] {item.Sku} x{item.Qty} ({beratBaris} kg) -> {nilaiBaris.ToString("C0", BudayaId)}");
        }

        // 2. Ternary operator & switch expression
        string kategoriBeban = totalBeratKg >= 100 ? "MUATAN_BERAT" : "MUATAN_RINGAN";
        string prioritas = ValidatorPesanan.TentukanPrioritasKirim(kotaTujuan, totalNilaiMuatan, modeEkspres);

        // 3. for klasik untuk mencetak jadwal pemeriksaan 3 segel gudang
        Console.Write("Segel QC   : ");
        for (int segel = 1; segel <= 3; segel++)
        {
            Console.Write(segel < 3 ? $"#0{segel}, " : $"#0{segel}");
        }
        Console.WriteLine();

        // 4. while dengan batas maksimum iterasi untuk simulasi konfirmasi manifest berulang
        int percobaanKirimNotifikasi = 0;
        const int maksPercobaan = 3;
        bool notifikasiTerkirim = false;
        while (percobaanKirimNotifikasi < maksPercobaan && !notifikasiTerkirim)
        {
            percobaanKirimNotifikasi++;
            if (percobaanKirimNotifikasi == 2)
            {
                notifikasiTerkirim = true; // simulasi sukses di percobaan ke-2
            }
        }

        // 5. do-while memastikan pengecekan manifest berjalan minimal 1 kali
        int cekMinimalSatuKali = 0;
        do
        {
            cekMinimalSatuKali++;
        } while (cekMinimalSatuKali < 1);

        Console.WriteLine(
            $"Ringkasan  : {totalUnitTermuat} unit | {totalBeratKg} kg ({kategoriBeban}) | Prioritas: {prioritas}");
        Console.WriteLine(
            $"Nilai/Pack : {totalNilaiMuatan.ToString("C0", BudayaId)} + Packing {totalPacking.ToString("C0", BudayaId)} | Notif attempt: {percobaanKirimNotifikasi}");
        return totalUnitTermuat > 0 ? 0 : 1;
    }
}
```

Jalankan project dari folder `kode/`:

```powershell
dotnet run --project .\alur-pesanan\AlurPesanan.csproj -- DLR-SBY-01 Surabaya true
```

Output yang dihasilkan:

```text
=== Simulasi Pemuatan Truk · PT Jati Rekaan Furnitama ===
[MUAT] JTI-MJ-01 x2 (90 kg) -> Rp7.000.000
[SKIP] JTI-KR-02 dibatalkan (continue).
[MUAT] JTI-CR-03 x1 (25 kg) -> Rp1.800.000
[STOP] JTI-LM-04 (210 kg) melewati batas 150 kg (break).
Segel QC   : #01, #02, #03
Ringkasan  : 3 unit | 115 kg (MUATAN_BERAT) | Prioritas: PRIORITAS_VIP_EKSPRES
Nilai/Pack : Rp8.800.000 + Packing Rp295.000 | Notif attempt: 2
```

Amati bagaimana setiap elemen antrean diproses secara berurutan pada output tersebut:

1. `JTI-MJ-01` berbobot total `2 x 45 kg = 90 kg`, lulus guard `ValidasiKelayakan`, sehingga dimuat penuh dan dihitung biaya packing `JATI_BESAR` sebesar `Rp120.000`.
2. `JTI-KR-02` langsung terkena `if (item.Dibatalkan) continue;` sehingga tidak ikut menghabiskan kapasitas truk maupun mengacaukan total nilai pesanan.
3. `JTI-CR-03` (`25 kg`, kategori `CERMIN` dengan peti kayu `Rp175.000`) dimuat membuat total bobot `115 kg`, masih aman di bawah batas `150 kg`.
4. `JTI-LM-04` (`210 kg`) membuat `115 + 210 > 150`, sehingga cabang `break;` menghentikan pemuatan seketika sebelum antrean berlebih, lalu `TentukanPrioritasKirim` memilih `PRIORITAS_VIP_EKSPRES` karena `nilaiOrder >= 5_000_000m` dan `ekspres = true`.

Untuk memverifikasi seluruh contoh kode dan empat latihan sekaligus secara otomatis (termasuk skenario error dan exit code non-nol), jalankan:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

---

## Konvensi & best practice production

Pada pengembangan codebase backend tim ASP.NET Core, praktik control flow berikut menjaga kejelasan serta keamanan kode:

- **Gunakan guard clause untuk validasi masukan paling atas di setiap service dan endpoint handler:** Menolak input cacat lebih awal membuat pembaca fokus pada jalur bisnis sukses tanpa tersesat dalam indentasi bertingkat.
- **Utamakan `switch` expression alih-alih rangkaian panjang `if / else if` atau `switch` statement ketika tugasnya memetakan input ke satu hasil:** Sifat exhaustiveness memastikan penambahan opsi baru di domain tidak akan terlewat tanpa pemberitahuan compiler.
- **Pilih `foreach` untuk iterasi pembacaan seluruh elemen, dan batasi `for` hanya saat indeks dibutuhkan:** Jangan pernah memodifikasi isi `List<T>` (memanggil `.Remove` atau `.Add`) di dalam `foreach`—CLR akan melempar `InvalidOperationException: Collection was modified`.
- **Jangan pernah meninggalkan loop `while` tanpa kondisi pengaman maksimum iterasi atau `CancellationToken`:** Di aplikasi server backend, loop retry tanpa batas atas atau jeda berisiko mengunci worker thread secara permanen.
- **Pertahankan kurung kurawal `{ ... }` pada setiap blok `if`:** Meskipun C# membolehkan satu baris `if (syarat) return;` tanpa kurung kurawal, selalu memakai `{ ... }` mencegah bug fatal saat developer berikutnya menambahkan baris kedua tanpa sadar di bawah `if`.

---

## Kesalahan umum (anti-pattern)

### 1. Menulis piramida `if` bersarang (arrow code) alih-alih guard clause

Menyusun aturan bisnis dengan membungkus logika inti jauh di lapisan ke-4 indentasi menyulitkan pemeliharaan:

```csharp
// Pseudo-code (salah — sulit dibaca dan error handler tersebar jauh di bawah)
if (diler != null) {
    if (diler.Aktif) {
        if (qty > 0) {
            // 30 baris perhitungan pesanan...
        } else { return "Qty salah"; }
    } else { return "Diler nonaktif"; }
} else { return "Diler wajib diisi"; }
```

Bila bertambah satu syarat lagi (misalnya limit kredit), pembaca harus mencocokkan kurung kurawal keempat dari bawah ke atas. Perbaikannya adalah membalik seluruh pengecekan ke pola guard clause (`if (diler == null) return ...;`).

### 2. Loop `while` tanpa pembaruan variabel kondisi atau tanpa batas atas

Mengandalkan variabel sisa muatan berkurang di dalam cabang tertentu tanpa batas aman:

```csharp
// Pseudo-code (salah — jika kapasitasKg bernilai 0, sisaMuatanKg tidak pernah berkurang!)
while (sisaMuatanKg > 0m) {
    decimal muat = Math.Min(sisaMuatanKg, kapasitasKg); // 0 jika kapasitasKg == 0
    sisaMuatanKg -= muat; // infinite loop selamanya!
}
```

Jika guard awal lupa memastikan `kapasitasKg > 0m` atau lupa batas iterasi `maksBatch`, proses terus berputar mengonsumsi CPU penuh tanpa pernah berhenti. Selalu pasang guard awal di atas loop dan `maksBatch` di dalam loop `while`.

### 3. Lupa urutan pola paling spesifik ke umum pada `switch` expression

Di dalam `switch` expression, pola dicocokkan dari atas ke bawah—cabang lebih umum di posisi atas menelan cabang spesifik di bawahnya:

```csharp
// Pseudo-code (salah — pola '>= 500_000m' di atas menelan pola '>= 5_000_000m' di bawah!)
string prioritas = nilaiOrder switch
{
    >= 500_000m => "KARGO_STANDAR",
    >= 5_000_000m => "KARGO_PRIORITAS", // error CS8510: pola unreachable!
    _ => "REGULER"
};
```

Untungnya compiler Roslyn membantu menangkap kesalahan urutan rentang (`CS8510: The pattern has already been handled by a previous arm`), namun bila pola berbeda tipe atau memakai `when`, letakkan selalu aturan paling ketat di baris paling atas.

---

## Di dunia nyata

Pada pengembangan aplikasi ERP **PT Jati Rekaan Furnitama** menggunakan ASP.NET Core, seluruh konsep control flow ini muncul secara langsung di tiga titik arsitektur terpenting:

- **Validasi aturan bisnis domain & State Machine (Bagian II & III):** Perubahan status PO (`Draft -> Disetujui -> Dikirim -> Diterima -> Ditutup`) dimodelkan menggunakan `switch` expression bertipe tuple `(statusLama, aksiBaru) switch` sehingga transisi terlarang (misalnya membatalkan PO yang sudah diterima gudang) langsung ditolak otomatis dan setiap penambahan status baru diverifikasi kelengkapannya oleh compiler saat CI build berjalan.
- **Endpoint controller, Minimal API Endpoint Filter, & MediatR handlers:** Lapisan handler maupun `IEndpointFilter` ASP.NET Core selalu diawali rangkaian guard clause berurutan—memeriksa keberadaan token tenant, validitas model DTO, otorisasi diler, kecukupan stok, serta batas tanggal pengiriman—sebelum satu perintah pun menyentuh database via Entity Framework Core `SaveChangesAsync()`. Pemisahan pemeriksaan prasyarat dengan jalur sukses menjaga kompleksitas siklomatik method tetap rendah dan mempermudah unit testing.
- **Batch worker pemrosesan manifest & LINQ vs loop eksplisit:** Job latar belakang yang mengekspor manifest pengiriman memakai `foreach` + `continue` untuk melewati baris yang dibatalkan, sementara pengelompokan muatan truk ke beberapa surat jalan bergantian memanfaatkan loop `while` berbatas konstanta maksimum agar kegagalan konfigurasi kapasitas tidak pernah menyebabkan thread pool worker terkunci terus-menerus. Di sisi lain, untuk memfilter daftar dari database, penyaringan awal dilakukan lewat `.Where(...)` di SQL sebelum hasil ringkasnya masuk ke iterasi `foreach` C#.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu bandingkan kode Anda dengan solusi terverifikasi di folder `solusi/`.

1. **[Dasar]** Buat skrip file-based `KlasifikasiStok.cs` yang membaca jumlah stok dari `args[0]` (default `4`), memakai guard `if` untuk menolak nilai `< 0` (`Console.Error` + exit code `1`), memetakan status restock memakai `switch` expression relational pattern (`0`, `>= 1 and <= 5`, `>= 6 and <= 20`, `_`), dan menambahkan label `[URGENT]` / `[OK]` menggunakan operator ternary.
   - *Kriteria selesai:* `dotnet run .\KlasifikasiStok.cs -- 4` mencetak `KRITIS_SEGERA_PO` dan `[URGENT]`; masukan `-1` mengembalikan exit code `1`.
2. **[Menengah]** Buat project console `PemrosesAntreanPo.csproj` yang mengiterasi daftar `BarisPo` menggunakan `foreach`, memakai `continue` untuk melewati baris `Dibatalkan == true`, dan `break` ketika akumulasi nilai PO berpotensi melebihi batas anggaran CLI (default `5_000_000m`).
   - *Kriteria selesai:* dari daftar contoh berisi `PO-JPR-01` (1,5 jt), `PO-JPR-02` (batal), `PO-JPR-03` (2,2 jt), `PO-JPR-04` (2 jt), program memproses tepat `2` PO senilai `Rp3.700.000` dan berhenti di `PO-JPR-04`.
3. **[Menengah]** Buat project `RefactorGuardClause.csproj` untuk merombak logika bersarang 4 lapis evaluasi diskon diler (`statusDiler`, `qty`, `totalBelanja`, `bayarTunai`) menjadi method `EvaluasiDiskonDiler` yang datar memakai guard clause.
   - *Kriteria selesai:* seluruh 4 tingkat aturan memiliki early return masing-masing di indentasi tingkat 1; masukan `AKTIF 8 7500000 true` mencetak `DISKON_15_PERSEN_TUNAI`, dan `SUSPENDED ...` mengembalikan exit code `2`.
4. **[Tantangan]** Buat perencana batch pengiriman truk `SimulasiPengirimanBatch.csproj` yang menentukan tarif per kg melalui tuple + relational `switch` expression berdasarkan zona (`JAWA`/`SUMATERA`/`KALIMANTAN`) dan bobot (`<= 50m` vs `> 50m`), kemudian membagi total muatan ke batch armada menggunakan loop `while` berbatas maksimal `20` batch (mendukung CLI args maupun `stdin`).
   - *Kriteria selesai:* argumen `JAWA 120 50` menghasilkan `Total Armada: 3` dengan total ongkir `Rp420.000`, `stdin` `SUMATERA 80 50` mencetak `Rp544.000`, dan zona asing mengembalikan exit code `2`.

---

## Ringkasan

- `if`/`else` mengevaluasi ekspresi boolean murni; pakai operator ternary `?:` hanya untuk keputusan pendek dua nilai, bukan nested ternary.
- Utamakan `switch` expression (dengan relational pattern, `and`/`or`, `when`, dan `_`) untuk memetakan nilai karena compiler Roslyn memverifikasi kelengkapan cabang (exhaustiveness).
- Pilih `foreach` untuk iterasi koleksi, `for` ketika membutuhkan indeks, serta sertai batas maksimum iterasi di loop `while` dan `do-while`.
- Gunakan `continue` untuk melewati elemen tertentu tanpa menambah indentasi dan `break` untuk menghentikan loop sepenuhnya saat kapasitas tercapai.
- Terapkan pola guard clause (early return) di awal setiap method agar kode bisnis bebas piramida `if` bersarang.

---

## Referensi resmi

- [Microsoft Learn — Selection statements (`if`, `switch`)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/selection-statements)
- [Microsoft Learn — Iteration statements (`for`, `foreach`, `while`, `do`)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/iteration-statements)
- [Microsoft Learn — `switch` expression & Pattern matching](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/switch-expression)
- [Microsoft Learn — Jump statements (`break`, `continue`, `return`)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/jump-statements)

---

← [02 · Variabel, tipe data & operator](../02-variabel-tipe-data-dan-operator/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [04 · Method & function](../04-method-dan-function/README.md) →
