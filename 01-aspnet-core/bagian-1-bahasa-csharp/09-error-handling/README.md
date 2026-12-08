<!-- status:draft -->
# Modul 09 · Error handling

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Memahami hierarki [Exception](../../../05-lampiran/glosarium.md#exception) di .NET serta membedakan kesalahan validasi terduga dari kegagalan infrastruktur maupun exception fatal runtime CLR.
2. Menggunakan blok `try`/`catch`/`finally` bersama [exception filter](../../../05-lampiran/glosarium.md#exception-filter) `when` di C# untuk menangani error secara selektif tanpa membongkar stack sebelum kondisi terpenuhi.
3. Membuktikan perbedaan kritis antara `throw;` dan `throw ex;` dalam menjaga keutuhan [stack trace](../../../05-lampiran/glosarium.md#stack-trace) debugging pada insiden gudang **PT Jati Rekaan Furnitama**.
4. Merancang custom exception ber-[cause chaining](../../../05-lampiran/glosarium.md#cause-chaining) (`InnerException`) serta menjamin pembersihan resource deterministik memakai `using` / `await using` dengan [IDisposable](../../../05-lampiran/glosarium.md#idisposable) dan [IAsyncDisposable](../../../05-lampiran/glosarium.md#iasyncdisposable).
5. Memutuskan secara sadar kapan memakai [Result pattern](../../../05-lampiran/glosarium.md#result-pattern) (`HasilOperasi<T>`) vs melempar `Exception` agar API ASP.NET Core cepat, jelas kontraknya, dan bebas penyalahgunaan kontrol alur.

---

## Konsep

Setiap sistem backend pasti bertemu kegagalan: klien mengirim payload jumlah kursi `-3`, stok di gudang Semarang kalah cepat oleh order lain, koneksi ke gateway logistik terputus, atau memori pod habis diserbu request raksasa. Kesalahan terbesar tim backend pemula adalah menyamaratakan seluruh situasi tersebut ke dalam satu blok `catch (Exception ex) { return Ok(); }` yang menelan error diam-diam, atau sebaliknya melempar exception mahal untuk validasi form sederhana ratusan kali per detik!

C# tidak memiliki checked exception ala Java — seluruh exception di .NET bersifat unchecked (compiler tidak memaksa `try/catch`). Kebebasan ini membuat kode tetap ringkas, sekaligus menuntut disiplin tinggi dalam membedakan **error yang seharusnya diekspresikan lewat tipe kembalian `Result<T>`** dari **exception nyata yang ditangani oleh global exception handler ASP.NET Core**.

### Analogi penanganan gangguan di PT Jati Rekaan Furnitama

Bayangkan ruang kendali operasional gudang **PT Jati Rekaan Furnitama**:

- **`Result<T>` (`HasilOperasi<T>`)** ibarat formulir tolakan rutin kasir saat stok kursi di sistem tercatat kurang atau input jumlah <= 0: staf tidak menyalakan sirene darurat pabrik (stack trace exception), cukup menyerahkan kartu penolakan jelas berlabel kode `STOK_KURANG` kepada pemesan supaya cepat menyesuaikan order.
- **`Exception` + `StokGudangException`** ibarat alarm darurat gudang ketika mesin sinkronisasi stok terputus di tengah transaksi database. Karena operasi tidak dapat dilanjutkan secara bermakna di level method itu, alarm naik ke koordinator atas sambil membawa keterangan asli (`InnerException`) tentang apa yang mula-mula putus.
- **`using` (`IDisposable`) / `await using` (`IAsyncDisposable`)** ibarat mekanisme pintu gembok otomatis gudang atau keran pemadam: entah pekerjaan berakhir mulus atau mendadak kacau di tengah jalan karena error, pintu kunci ruangan (`SesiKunciGudang`) dijamin terkunci/terlepas rapi begitu petugas meninggalkan ruangan.

### Hierarki Exception di .NET

Semua exception yang sah dilempar dan ditangkap di C# harus mewarisi `System.Exception`. Berikut peta percabangan terpenting yang sering ditemui saat membangun API ASP.NET Core:

| Tipe Exception .NET | Kapan muncul / dilempar | Boleh ditangkap di kode bisnis? | Alternatif modern C# / .NET 10 |
| :--- | :--- | :--- | :--- |
| `ArgumentException` / `ArgumentNullException` / `ArgumentOutOfRangeException` | Kontrak parameter method dilanggar (bug pemanggil / validasi guard) | Biasanya tidak — dibiarkan gagal cepat saat test/DI | `ArgumentNullException.ThrowIfNull(x)` & `ArgumentOutOfRangeException.ThrowIfNegative(n)` |
| `InvalidOperationException` | State objek tidak mengizinkan aksi (mis. akses setelah `Dispose`) | Ya, atau dibungkus dengan konteks bisnis bila perlu | `ObjectDisposedException.ThrowIf(_disposed, this)` |
| `IOException` / `HttpRequestException` / `TimeoutException` | Gangguan sementara jaringan eksternal, disk, atau API mitra | **Ya** — ideal untuk retry, circuit breaker, atau fallback terukur | Tangkap pakai filter `when` / Polly resilience pipeline |
| `OperationCanceledException` | Request HTTP dibatalkan klien atau pod shutting down (`CancellationToken`) | Jangan ditelan! Perlakukan sebagai pembatalan wajar, bukan bug `500` | Biarkan naik ke middleware ASP.NET Core |
| `StackOverflowException` / `OutOfMemoryException` | Proses kehabisan call stack atau RAM total | **Tidak bisa / jangan ditangkap!** Proses CLR langsung terminated | Perbaiki rekursi tak berujung / kebocoran alokasi di sumbernya |

### Blok try/catch/finally dan Exception Filter (when)

Ketika Anda memakai `try/catch`, susun blok `catch` dari tipe paling spesifik menuju tipe lebih umum (`ArgumentOutOfRangeException` sebelum `ArgumentException`, lalu terakhir baru `Exception` bila berada di lapisan batas luar global). Blok **`finally`** selalu berjalan setelah `try` selesai maupun saat `catch` gagal atau bahkan saat ada `return` di dalam `try` — meski untuk manajemen resource `IDisposable`, sintaks `using` jauh lebih ringkas dan anti-lupa daripada menulis blok `finally` manual.

C# 6+ juga memperkenalkan **[exception filter](../../../05-lampiran/glosarium.md#exception-filter)** dengan kata kunci **`when`**:

```csharp
catch (StokGudangException ex) when (ex.KodeError == "STOK_HABIS")
{
    // Hanya dieksekusi bila KodeError cocok; kalau false, stack TIDAK dibongkar!
}
```

Mengapa `catch (StokGudangException ex) when (...)` jauh lebih unggul daripada menulis `catch (StokGudangException ex) { if (ex.KodeError != "STOK_HABIS") throw; }`? Pertama, saat kondisi `when` bernilai `false`, CLR langsung melewati blok tersebut **tanpa membongkar stack frame (stack unwinding)** maupun memicu filter debugger/first-chance corruption — menjaga seluruh konteks variabel lokal tetap hidup bila kelak ditangkap lebih tinggi atau menghasilkan crash dump! Kedua, filter `when` sangat nyaman memfilter kode status HTTP (`catch (HttpRequestException ex) when (ex.StatusCode == HttpStatusCode.TooManyRequests)`) tanpa mengganggu penanganan status error lain.

### Jebakan fatal throw vs throw ex

Saat sebuah blok `catch` hanya bertugas mencatat log sementara sebelum membiarkan exception naik ke pemanggil atasnya, menuliskan `throw ex;` alih-alih `throw;` adalah salah satu bug paling merusak diagnosa produksi di C#:

- **`throw;` (tanpa nama variabel)**: melempar ulang objek exception yang sama sambil **mempertahankan utuh seluruh [stack trace](../../../05-lampiran/glosarium.md#stack-trace)** termasuk baris dan nama method terdalam asal kejadian (`LangkahDalamValidasi`).
- **`throw ex;` (menyebut variabel `ex`)**: CLR menulis ulang properti `StackTrace` pada objek `ex` mulai dari baris `throw ex;` tersebut — **menghapus jejak method penyebab sebenarnya!** Ketika tim membuka log production, mereka hanya melihat exception berasal dari wrapper `UjiRethrowRusak` dan buta sama sekali pada baris kode tempat bug meledak. Bahkan analyzer Roslyn `CA2200` secara aktif memberi peringatan keras terhadap penulisan `throw ex;`.

Jika Anda memang **sengaja** menerjemahkan error teknis tingkat rendah menjadi custom exception domain yang lebih bermakna, jangan pakai `throw ex;` — bungkuslah ke objek baru sambil menyertakan exception lama sebagai **`InnerException`** (`throw new StokGudangException("STOK_HABIS", sku, "Sinkron gagal", penyebabAsli);`) sehingga baik pesan tingkat bisnis maupun seluruh jejak akar penyebab tetap terekam rapi di sistem observability!

### Custom Exception, using, IDisposable, dan IAsyncDisposable

Saat membuat custom exception di .NET (`public sealed class StokGudangException : Exception`), batasi pembuatannya untuk kasus error terstruktur yang benar-benar ingin dibedakan secara programatik oleh handler atas (atau berisi data terstruktur aman seperti `KodeError` dan `Sku`, bukan membocorkan data sensitif seperti PIN atau password ke pesan exception!). Pastikan selalu menyediakan constructor yang menerima `Exception? inner = null` dan meneruskannya ke `: base(pesan, inner)`.

Untuk objek yang memegang sumber daya tak terkelola (file handle, lock database, socket jaringan, `DbContext`, transaksi SQL, atau semaphore), .NET tidak menunggu Garbage Collector membersihkan memori secara tidak menentu (finalizer). Pembersihan wajib bersifat deterministik via:

1. **`IDisposable` + `using`** (deklarasi ringkas `using SesiKunciGudang sesi = new(...);` yang mulai berlaku sejak C# 8 dan otomatis memanggil `sesi.Dispose()` tepat di penutup kurung kurawal scope `{ ... }`, meskipun terjadi exception di tengah blok!). Pastikan implementasi `Dispose()` bersifat **idempotent** (aman dipanggil lebih dari satu kali tanpa error, misalnya menjaga flag `bool _disposed`).
2. **`IAsyncDisposable` + `await using`**: standar modern ASP.NET Core saat menutup koneksi database async (`NpgsqlConnection`), `Utf8JsonWriter` atas stream HTTP, atau transaction scope yang pembebasannya memerlukan pemanggilan I/O jaringan non-blocking (`ValueTask DisposeAsync()`). Jangan pernah memanggil `.Dispose()` sinkron secara paksa pada resource yang mengimplementasikan `IAsyncDisposable` di dalam endpoint async karena berpotensi memicu thread starvation (`.Result`/`.Wait()`).

### Anatomi Stack Unwinding, Biaya Performa, dan Exception pada Operasi Async

Memahami mekanisme di balik layar CLR membantu Anda mengambil keputusan arsitektur yang tepat antara melempar exception dengan mengembalikan `Result<T>`:

1. **Dua fase eksekusi CLR (two-pass exception handling)**: Saat perintah `throw` dieksekusi di runtime .NET 10, CLR tidak langsung meloncat ke baris `catch`. Pada pass pertama, CLR menyusuri stack frame dari method terdalam ke arah `Main()` untuk mencari blok `catch` yang cocok sekaligus mengevaluasi ekspresi `when (...)`. Selama pass pertama ini, frame method belum dihancurkan! Barulah setelah target `catch` terpilih, CLR memasuki pass kedua—menjalankan seluruh blok `finally` dan pemanggilan `Dispose()` (`using` / `await using`) dari dalam ke luar sebelum menyerahkan kendali ke `catch`. Itulah sebabnya `when` filter dapat menolak exception tanpa merusak konteks debug, sedangkan membaca atau menangkap ulang ribuan exception per detik sangat membebani CPU karena proses traversal stack metadata pada setiap `throw`.
2. **Perilaku exception pada `async` dan `Task`**: Di dalam method `async Task<T>` maupun `async Task`, exception yang dilempar tidak langsung meledak di thread pemanggil sebelum di-`await`; CLR membungkusnya ke properti `Task.Exception` (`AggregateException`). Ketika pemanggil menuliskan `await EksekusiAsync()`, compiler membuka pembungkus tersebut dan melempar ulang exception aslinya secara bersih sehingga `catch (StokGudangException ex)` tetap berfungsi alami. Namun bila seseorang memanggil tugas latar belakang tanpa `await` (fire-and-forget tanpa `try/catch` internal), kegagalan masuk ke `TaskScheduler.UnobservedTaskException` saat GC berjalan dan pesan error kritis berisiko lenyap tak terlacak di server log!
3. **Pembatalan terkoordinasi via `OperationCanceledException`**: Dalam API ASP.NET Core, ketika pengguna menutup tab browser saat permintaan laporan gudang masih berjalan, token `CancellationToken` otomatis berubah status menjadi dibatalkan dan memicu `OperationCanceledException` (atau turunannya `TaskCanceledException`). Jangan menelan atau mencatatnya sebagai insiden server level `Error` (`500`)—perlakukan sebagai pembatalan normal agar metrik SLI error rate layanan **PT Jati Rekaan Furnitama** tidak tercemar alarm palsu.
4. **Global boundary dengan `IExceptionHandler` dan `AppDomain`**: Di ASP.NET Core 8–10, daftarkan class handler yang mengimplementasikan `IExceptionHandler` (`ValueTask<bool> TryHandleAsync(...)`) melalui `builder.Services.AddExceptionHandler<GlobalExceptionHandler>()` serta `builder.Services.AddProblemDetails()`. Dengan satu titik batas global ini, seluruh controller Minimal API tidak perlu menulis `try/catch (Exception)` berulang-ulang hanya untuk merakit respons JSON `500`. Meanwhile di proses console worker atau background service non-HTTP, pasang handler pada `AppDomain.CurrentDomain.UnhandledException` atau pembungkus `try/catch` per iterasi loop worker agar crash fatal masih sempat mengirim telemetry terakhir sebelum container dimatikan orkestrator.

### Kapan Exception vs Result pattern

Kapan sebaiknya kode bisnis melempar `Exception` dan kapan lebih tepat mengembalikan `Result<T>` seperti `readonly record struct HasilOperasi<T>`?

| Dimensi pertimbangan | Pakai `Result<T>` pattern (`HasilOperasi<T>`) | Lempar `Exception` (+ global handler) |
| :--- | :--- | :--- |
| Sifat kegagalan | Kondisi domain yang **wajar dan terduga** terjadi di operasi sehari-hari (stok kurang, saldo tak cukup, SKU tak ada, kupon kedaluwarsa) | Kondisi **tak terduga / pelanggaran kontrak** (koneksi database putus, konfigurasi korup, invariant bug pemanggil `null` tak sah) |
| Kejelasan signature | Pemanggil langsung melihat bahwa fungsi bisa gagal dari tipe return-nya (`HasilOperasi<decimal>`) | Tidak terlihat di signature method C# (implicit control flow) |
| Biaya performa | Sangat ringan (hanya `readonly record struct` tanpa alokasi stack trace) | Mahal bila terjadi ribuan kali per menit karena CLR harus mengumpulkan seluruh frame [stack trace](../../../05-lampiran/glosarium.md#stack-trace) |
| Posisi di ASP.NET Core | Di service & domain layer, lalu dipetakan oleh endpoint ke `400 Bad Request` / `422` / `404` / `409` dengan Problem Details | Di boundary tak tertangani, ditangkap sekali di Middleware / `IExceptionHandler` menjadi `500 Internal Server Error` aman |

> [!IMPORTANT]
> **Di production:** Jangan pernah menggunakan blok `try/catch` sebagai kontrol alur untuk kondisi umum seperti "cari data di Dictionary" (`try { return dict[key]; } catch (KeyNotFoundException) { ... }`) atau "parsing angka form" (`int.Parse` dalam `try/catch`)! Gunakan `TryGetValue`, `int.TryParse`, dan **`Result<T>`** untuk skenario validasi domain terduga, dan sisakan exception untuk error nyata di jalur infrastruktur atau invariant bug — dengan satu `IExceptionHandler` terpusat di ASP.NET Core yang memetakan error internal menjadi respons RFC 9457 Problem Details tanpa membocorkan stack trace mentah ke pengguna publik.

> [!WARNING]
> **Jebakan:** Di dalam blok `finally` maupun di dalam method `Dispose()` / `DisposeAsync()`, usahakan kode cleanup tidak pernah melempar exception baru! Jika blok `try` baru saja melempar `InvalidOperationException` yang krusial lalu `Dispose()` di blok `using` ikut melempar exception lain, exception baru dari `Dispose()` akan **menimpa dan menghilangkan total exception asli** dari dalam blok `try`!

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada .NET 8–10, ekosistem ASP.NET Core mendorong pola penanganan error terpusat melalui interface **`IExceptionHandler`** bersama `AddProblemDetails()` — menggantikan kebiasaan lama menulis middleware `try/catch` manual yang panjang. Selain itu, guard helper modern seperti `ObjectDisposedException.ThrowIf(...)`, `ArgumentNullException.ThrowIfNull(...)`, dan `ArgumentOutOfRangeException.ThrowIfNegativeOrZero(...)` di .NET 8–10 memangkas boilerplate validasi sekaligus menjaga kode pembantu tetap cepat untuk JIT inlining.

---

## Praktik

Pada direktori `kode/penanganan-error/`, proyek konsol **PT Jati Rekaan Furnitama** mendemonstrasikan kelima skenario utama secara nyata dan diuji deterministik tanpa flaky timing:

Konfigurasi proyek `kode/penanganan-error/PenangananError.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.ErrorHandling.PenangananError</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Implementasi lengkap domain model error, custom exception, resource disposable sinkron/asinkron, pembuktian `throw;` vs `throw ex;`, dan `HasilOperasi<T>` di `ModelErrorGudang.cs` serta eksekusinya di `Program.cs`:

```csharp
// File: penanganan-error/ModelErrorGudang.cs
using System.Globalization;

namespace Belajar.ErrorHandling.PenangananError;

// 1. Custom domain exception menyimpan metadata terstruktur + inner exception chaining
public sealed class StokGudangException : Exception
{
    public string KodeError { get; }
    public string Sku { get; }

    public StokGudangException(string kodeError, string sku, string pesan, Exception? inner = null)
        : base(pesan, inner)
    {
        KodeError = kodeError;
        Sku = sku;
    }
}

// 2. Result pattern untuk penolakan bisnis terduga tanpa biaya stack trace
public readonly record struct HasilOperasi<T>(bool Berhasil, T? Nilai, string? KodeError, string? Pesan)
{
    public static HasilOperasi<T> Ok(T nilai) => new(true, nilai, null, null);
    public static HasilOperasi<T> Gagal(string kodeError, string pesan) => new(false, default, kodeError, pesan);
}

// 3. Deterministic cleanup via IDisposable & IAsyncDisposable
public sealed class SesiKunciGudang(string kodeGudang, List<string> logAudit) : IDisposable
{
    public string KodeGudang { get; } = kodeGudang;
    private bool _disposed;

    public void CatatAktivitas(string aktivitas)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        logAudit.Add($"[{KodeGudang}] {aktivitas}");
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        logAudit.Add($"DISPOSED_SYNC:{KodeGudang}");
    }
}

public sealed class KoneksiAuditAsync(string target, List<string> logAudit) : IAsyncDisposable
{
    public async ValueTask CatatAsync(string eventText)
    {
        await Task.Yield();
        logAudit.Add($"ASYNC_LOG({target}):{eventText}");
    }

    public async ValueTask DisposeAsync()
    {
        await Task.Yield();
        logAudit.Add($"DISPOSED_ASYNC:{target}");
    }
}

public static class LayananErrorGudang
{
    public static readonly CultureInfo IdCulture = CultureInfo.GetCultureInfo("id-ID");

    // Helper pembuktian stack trace: throw; vs throw ex;
    private static void LangkahDalamValidasi()
    {
        throw new InvalidOperationException("Gagal validasi internal di LangkahDalamValidasi");
    }

    public static void UjiRethrowBenar()
    {
        try
        {
            LangkahDalamValidasi();
        }
        catch (InvalidOperationException)
        {
            // Benar: mempertahankan stack trace asli LangkahDalamValidasi
            throw;
        }
    }

    public static void UjiRethrowRusak()
    {
        try
        {
            LangkahDalamValidasi();
        }
        catch (InvalidOperationException ex)
        {
#pragma warning disable CA2200 // Sengaja didemokan sebagai anti-pattern untuk membuktikan terhapusnya stack frame asal
            throw ex;
#pragma warning restore CA2200
        }
    }

    // Domain method memakai Result<decimal> (bukan exception) untuk stok kurang
    public static HasilOperasi<decimal> HitungNilaiAmbil(
        IReadOnlyDictionary<string, (int Stok, decimal Harga)> katalog,
        string sku,
        int qty)
    {
        if (qty <= 0)
        {
            return HasilOperasi<decimal>.Gagal("QTY_INVALID", "Jumlah pengambilan harus > 0.");
        }
        if (!katalog.TryGetValue(sku, out var info))
        {
            return HasilOperasi<decimal>.Gagal("SKU_TIDAK_ADA", $"SKU '{sku}' tidak ditemukan.");
        }
        if (info.Stok < qty)
        {
            return HasilOperasi<decimal>.Gagal("STOK_KURANG", $"Stok {sku} tersisa {info.Stok}, diminta {qty}.");
        }
        return HasilOperasi<decimal>.Ok(info.Harga * qty);
    }

    // Operasi infrastruktur melempar custom exception berantai (inner exception)
    public static void SinkronisasiEksternal(string sku, int stokTersedia, int qtyMinta)
    {
        if (stokTersedia < qtyMinta)
        {
            InvalidOperationException penyebab = new($"Defisit {qtyMinta - stokTersedia} unit di gudang utama");
            throw new StokGudangException("STOK_HABIS", sku, $"Sinkron gagal untuk {sku}", penyebab);
        }
    }
}
```

```csharp
// File: penanganan-error/Program.cs
using Belajar.ErrorHandling.PenangananError;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Error Handling C# ===");

// 1. Pembuktian throw; menjaga stack frame asal vs throw ex; memotong stack frame
bool throwBenarJagaFrame = false;
try
{
    LayananErrorGudang.UjiRethrowBenar();
}
catch (InvalidOperationException ex)
{
    throwBenarJagaFrame = ex.StackTrace?.Contains(nameof(LayananErrorGudang)) == true
        && ex.StackTrace.Contains("LangkahDalamValidasi");
}

bool throwRusakHilangFrame = false;
try
{
    LayananErrorGudang.UjiRethrowRusak();
}
catch (InvalidOperationException ex)
{
    throwRusakHilangFrame = !(ex.StackTrace?.Contains("LangkahDalamValidasi") ?? false);
}
Console.WriteLine($"StackTrace: throw; jagaFrame={throwBenarJagaFrame} | throw ex; hilangFrame={throwRusakHilangFrame}");

// 2. Exception filter 'when' + custom exception + InnerException
string hasilFilter = string.Empty;
try
{
    LayananErrorGudang.SinkronisasiEksternal("JATI-KRS-01", 2, 10);
}
catch (StokGudangException ex) when (ex.KodeError == "STOK_HABIS")
{
    hasilFilter = $"Tertangkap filter when: kode={ex.KodeError}, sku={ex.Sku}, inner={ex.InnerException?.GetType().Name}";
}
Console.WriteLine(hasilFilter);

// 3. Deterministic IDisposable (using) & IAsyncDisposable (await using)
List<string> audit = [];
try
{
    using SesiKunciGudang sesi = new("SMG-01", audit);
    sesi.CatatAktivitas("AMBIL_STOK");
    throw new InvalidOperationException("Simulasi error tengah transaksi");
}
catch (InvalidOperationException)
{
    audit.Add("CAUGHT_SYNC");
}
Console.WriteLine($"IDisposable walau exception: {string.Join(" -> ", audit)}");

List<string> auditAsync = [];
await using (KoneksiAuditAsync conn = new("PG-AUDIT", auditAsync))
{
    await conn.CatatAsync("CEK_OPNAME");
}
Console.WriteLine($"IAsyncDisposable urut: {string.Join(" -> ", auditAsync)}");

// 4. Result<T> pattern vs exception untuk validasi domain rutin
Dictionary<string, (int Stok, decimal Harga)> katalog = new(StringComparer.OrdinalIgnoreCase)
{
    ["JATI-MJA-02"] = (Stok: 5, Harga: 2_400_000m)
};
HasilOperasi<decimal> ok = LayananErrorGudang.HitungNilaiAmbil(katalog, "JATI-MJA-02", 2);
HasilOperasi<decimal> gagal = LayananErrorGudang.HitungNilaiAmbil(katalog, "JATI-MJA-02", 99);
Console.WriteLine(string.Format(
    LayananErrorGudang.IdCulture,
    "Result OK={0} (Rp {1:N0}) | Result Gagal={2} ({3})",
    ok.Berhasil,
    ok.Nilai,
    gagal.Berhasil,
    gagal.KodeError));
```

Jalankan dengan `dotnet run --project .\kode\penanganan-error\PenangananError.csproj` atau uji menyeluruh via `pwsh -NoProfile -File .\kode\uji.ps1`. Output konsol persis yang tercetak adalah:

```text
=== PT Jati Rekaan Furnitama — Error Handling C# ===
StackTrace: throw; jagaFrame=True | throw ex; hilangFrame=True
Tertangkap filter when: kode=STOK_HABIS, sku=JATI-KRS-01, inner=InvalidOperationException
IDisposable walau exception: [SMG-01] AMBIL_STOK -> DISPOSED_SYNC:SMG-01 -> CAUGHT_SYNC
IAsyncDisposable urut: ASYNC_LOG(PG-AUDIT):CEK_OPNAME -> DISPOSED_ASYNC:PG-AUDIT
Result OK=True (Rp 4.800.000) | Result Gagal=False (STOK_KURANG)
```

Bukti dari output nyata tersebut sangat gamblang: baris pertama mengonfirmasi bahwa `throw;` memelihara frame `LangkahDalamValidasi` (`jagaFrame=True`), sedangkan `throw ex;` menghapus jejaknya (`hilangFrame=True`). Baris ketiga juga membuktikan urutan pembersihan deterministik `using`: `DISPOSED_SYNC:SMG-01` selalu dijalankan sebelum eksekusi masuk ke blok `CAUGHT_SYNC`, sehingga kunci ruang gudang tidak pernah menggantung sekalipun transaksi melempar `InvalidOperationException`.

---

## Konvensi & best practice production

1. **Selalu pakai `throw;` tanpa nama variabel jika hendak melempar ulang exception yang sama**, dan sertakan parameter `innerException` bila memang membungkusnya ke custom domain exception baru.
2. **Jangan pernah mengembalikan `catch (Exception) {}` kosong tanpa logging atau aksi pemulihan.** Menelan error secara diam-diam ("pokemon exception handling") menyembunyikan data korup hingga berminggu-minggu kemudian baru ditemukan oleh bagian keuangan.
3. **Bungkus seluruh `IDisposable` dalam `using` dan seluruh `IAsyncDisposable` dalam `await using`.** Untuk class buatan sendiri yang menampung resource eksternal, jadikan method `Dispose()` idempotent dan lindungi method lain dengan `ObjectDisposedException.ThrowIf(_disposed, this)`.
4. **Gunakan `Result<T>` untuk kegagalan validasi bisnis rutin, dan biarkan exception dipakai hanya untuk kegagalan infrastruktur maupun pelanggaran kontrak tak terduga.** Di level endpoint ASP.NET Core, petakan `Result.Gagal` menjadi `Results.UnprocessableEntity(...)` / `Results.Conflict(...)` secara eksplisit tanpa biaya stack trace.
5. **Terapkan exception filter `when` bila hanya kondisi atau kode status tertentu yang ingin ditangani**, sambil membiarkan error lainnya naik utuh dengan stack aslinya ke `IExceptionHandler` global.

---

## Kesalahan umum (anti-pattern)

1. **Menulis `catch (Exception ex) { Log(ex); throw ex; }` di lapisan repository atau service.** Baris `throw ex;` langsung memutus riwayat call stack asli sehingga tim tidak tahu apakah error berasal dari mapping baris 15 atau parsing baris 90. Pakai `throw;`!

```csharp
// Pseudo-code (salah — merusak stack trace asli sehingga debugging production terhambat)
try
{
    SimpanKeDatabase();
}
catch (Exception ex)
{
    Console.WriteLine(ex.Message);
    throw ex; // Salah! Wajib pakai 'throw;' saja.
}
```

2. **Menggunakan `try/catch` sebagai pengganti logika `if` pada validasi atau lookup rutin.** Memanggil `decimal.Parse(input)` dalam loop lalu menangkap `FormatException` untuk puluhan ribu baris CSV bermasalah membuat throughput turun puluhan kali lipat karena CLR harus membangun objek stack trace di tiap baris gagal. Gunakan `TryParse`.
3. **Lupa memanggil `DisposeAsync()` atau mengabaikan `using` pada `HttpResponseMessage` / `Stream` / `NpgsqlTransaction`.** Kebocoran koneksi TCP atau file lock membuat pool koneksi database cepat penuh (`Timeout expired. The timeout period elapsed prior to obtaining a connection from the pool`).
4. **Membocorkan pesan `ex.ToString()` dan stack trace mentah ke response JSON API production.** Selain tampak tidak profesional bagi klien, informasi jalur file server, nama tabel SQL, dan versi library internal membantu penyerang memetakan celah sistem. Catat stack trace secara penuh hanya di structured log server (`ILogger`), dan kirimkan kode error terstruktur (`ProblemDetails`) ke client eksternal.

```csharp
// Pseudo-code (salah — menelan exception diam-diam tanpa jejak log maupun pemulihan)
try
{
    KirimEmailInvoice(orderId);
}
catch (Exception)
{
    // Pelanggan tidak pernah menerima invoice, dan developer tidak tahu kegagalan terjadi!
}
```

---

## Di dunia nyata

Di backend ASP.NET Core **PT Jati Rekaan Furnitama**, proses pemesanan barang memisahkan jalur kegagalan dengan garis batas yang tegas. Di dalam domain service pemesanan, fungsi seperti `HitungNilaiAmbil` memulangkan `HasilOperasi<decimal>` untuk skenario bisnis yang lazim terjadi — seperti permintaan melebihi stok gudang Semarang atau kuantitas tidak valid — sehingga endpoint Minimal API dapat memetakannya secara instan menjadi `409 Conflict` (`STOK_KURANG`) dengan payload JSON Problem Details ramah UI tanpa menaikkan satu pun alokasi exception stack trace.

Di sisi lain, ketika transaksi memang perlu memanggil gudang eksternal atau menulis batch log ke PostgreSQL, seluruh koneksi dan lock transaksi dipegang di dalam scope `await using` (`IAsyncDisposable`) agar koneksi dijamin langsung dikembalikan ke connection pool bahkan ketika terjadi timeout jaringan. Jika panggilan ke API mitra gagal sementara dengan kode status `503 Service Unavailable`, handler menggunakan exception filter `when` untuk memutuskan retry dengan backoff, sedangkan error fatal yang masih lolos dari handler service akan ditampung secara terpusat oleh `IExceptionHandler` ASP.NET Core untuk dicatat beserta correlation ID-nya dan dikembalikan sebagai respons `500` yang aman ke pengguna.

```
Request POST /api/order-gudang
  └─► Endpoint Minimal API (validasi format payload DTO)
        └─► Service Domain: HitungNilaiAmbil(...)
              ├─ Gagal bisnis (STOK_KURANG) ──► return HasilOperasi<decimal>
              │     └─► Endpoint memetakan langsung ke HTTP 409 ProblemDetails (0 stack trace)
              └─ Gangguan IO / Npgsql / Mitra
                    ├─ Filter 'when' sementara (503/timeout) ──► Retry pipeline terukur
                    └─ Error tak terduga + InnerException
                          └─► Scope 'await using' menutup koneksi Npgsql deterministik
                          └─► IExceptionHandler global -> Structured Log + HTTP 500 aman
```

Secara praktis, pola pemisahan dua jalur ini menjaga metrik latensi p99 endpoint pemesanan **PT Jati Rekaan Furnitama** tetap stabil di bawah lonjakan trafik promo gudang. Saat seribu agen lapangan mengirim order bersamaan dan dua ratus di antaranya kalah cepat berebut kursi terakhir di gudang Semarang, dua ratus permintaan tersebut selesai dalam hitungan mikrodetik via nilai return `HasilOperasi<decimal>` tanpa alokasi string [stack trace](../../../05-lampiran/glosarium.md#stack-trace) maupun guncangan garbage collector. Pada waktu yang sama, setiap kegagalan kritis yang benar-benar menandakan kerusakan jaringan atau database tetap tercatat lengkap hingga ke `InnerException` terdalam dan dipastikan tidak meninggalkan satu pun transaksi atau stream terbuka.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk domain **PT Jati Rekaan Furnitama**, lalu uji seluruhnya secara otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Filter `when` dan pembuktian `throw;` menjaga stack trace asal

Buat program single-file `solusi/latihan-1/FilterWhenDanThrow.cs` yang melempar `TimeoutException("SEMENTARA: jaringan timeout")` dari method `ProsesDalam()`, menangkapnya menggunakan `catch (TimeoutException ex) when (ex.Message.Contains("SEMENTARA"))`, melempar ulang dengan `throw;`, lalu memverifikasi bahwa `ex.StackTrace` di outer `catch` masih memuat nama method `ProsesDalam`.

- *Kriteria selesai:* Output mencetak tepat `FilterTransient=True | ThrowJagaAsal=True` saat dijalankan lewat `dotnet run .\solusi\latihan-1\FilterWhenDanThrow.cs`.

### Latihan 2 · Custom Exception `OrderDitolakException` dan `InnerException` chaining

Buat proyek `solusi/latihan-2/CustomExceptionDanInner.csproj` yang mendefinisikan `OrderDitolakException` berproperti `Kode` dan membungkus `ArgumentOutOfRangeException` ke dalamnya saat `qty <= 0`.

- *Kriteria selesai:* Outer `catch` mencetak tepat `Kode=ORDER_DITOLAK | Inner=ArgumentOutOfRangeException`.

### Latihan 3 · Cleanup deterministik via `IDisposable` dan `IAsyncDisposable`

Buat proyek `solusi/latihan-3/ResourceUsingDispose.csproj` yang mengimplementasikan satu resource `IDisposable` (`using`) dan satu resource `IAsyncDisposable` (`await using`), memverifikasi keduanya terpanggil deterministik saat keluar scope.

- *Kriteria selesai:* Output mencetak tepat `SyncDisposed=True | AsyncDisposed=True`.

### Latihan 4 · CLI `Result` pattern vs penolakan stok

Buat aplikasi CLI `solusi/latihan-4/ResultVsExceptionCli.csproj` yang menerima argumen `<SKU> <qty>`, mengecek stok menggunakan `readonly record struct HasilCek`, mencetak `SUKSES total=...` (exit `0`) jika valid atau menulis error ke `Console.Error` dan keluar dengan kode `2` jika stok kurang atau SKU tak ditemukan.

- *Kriteria selesai:* Menjalankan `-- 'JATI-KRS-01' '3'` mencetak `SUKSES total=2550000`, sedangkan `'JATI-KRS-01' '999'` keluar dengan exit code `2`.

---

## Ringkasan

- Gunakan **`throw;`** (jangan pernah `throw ex;`) agar stack trace asli tetap utuh, dan pakai **`InnerException`** saat membungkus error rendah ke custom exception domain.
- Manfaatkan **exception filter `when`** untuk menyaring error secara selektif sebelum stack dibongkar, menjaga konteks diagnostik runtime tetap bersih.
- Pastikan seluruh resource eksternal dibersihkan secara deterministik dengan **`using` (`IDisposable`)** atau **`await using` (`IAsyncDisposable`)**.
- Pilih **`Result<T>` (`HasilOperasi<T>`)** untuk penolakan validasi domain yang terduga agar performa tetap ringan dan alur gagal eksplisit di tipe return, dan cadangkan **`Exception`** untuk error tak terduga yang ditangani di `IExceptionHandler` global ASP.NET Core.

---

## Referensi resmi

- [Exceptions and Exception Handling (C# Programming Guide)](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/exceptions/)
- [How to: Filter Exceptions (when clause in C#)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/keywords/when)
- [Implementing a Dispose & DisposeAsync Method (.NET Docs)](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/implementing-disposeasync)
- [Handle Errors in ASP.NET Core & IExceptionHandler (.NET 10 Docs)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/error-handling)
- [CA2200: Rethrow to preserve stack details (.NET Code Quality Rules)](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2200)

---

← [08 · OOP 2: inheritance, polymorphism & interface](../08-oop-inheritance-polymorphism-dan-interface/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [10 · Generics & null safety](../10-generics-dan-null-safety/README.md) →
