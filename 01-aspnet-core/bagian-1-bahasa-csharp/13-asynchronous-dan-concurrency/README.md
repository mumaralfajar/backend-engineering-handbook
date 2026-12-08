<!-- status:draft -->

# Modul 13 · Asynchronous & concurrency

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±6 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan konsep [thread](../../../05-lampiran/glosarium.md#thread) sistem operasi dan .NET [thread pool](../../../05-lampiran/glosarium.md#thread-pool) serta memahami mengapa operasi I/O jaringan dan database harus ditulis non-blocking agar server ASP.NET Core tidak mengalami kelaparan thread (thread pool starvation).
2. Menulis alur non-blocking menggunakan [Task](../../../05-lampiran/glosarium.md#task) / `Task<T>`, [ValueTask](../../../05-lampiran/glosarium.md#valuetask) untuk jalur cepat cache hit, dan sintaks [async/await](../../../05-lampiran/glosarium.md#async-await).
3. Mengoordinasikan banyak operasi paralel secara efisien memakai `Task.WhenAll` dan `Task.WhenAny`, serta menyebarkan pembatalan kooperatif memakai [CancellationToken](../../../05-lampiran/glosarium.md#cancellationtoken).
4. Mendiagnosis penyebab deadlock klasik (`.Result` / `.Wait()` di lingkungan bersinkronisasi konteks) dan memahami peran `ConfigureAwait(false)` dalam library bersama.
5. Menjaga [thread safety](../../../05-lampiran/glosarium.md#thread-safety) saat state dibagikan antar-thread dengan memadukan `System.Threading.Lock` (.NET 9–10), `Interlocked`, dan `ConcurrentDictionary<TKey, TValue>`.
6. Merancang jalur produsen-konsumen bertekanan balik (backpressure) memakai `Channel<T>` dan mengonsumsi aliran data asinkron menggunakan [IAsyncEnumerable](../../../05-lampiran/glosarium.md#iasyncenumerable) (`await foreach`).

---

## Konsep

Setiap kali layanan pemesanan gudang **PT Jati Rekaan Furnitama** memanggil PostgreSQL, membaca stok cabang Semarang sekaligus cabang Jepara lewat HTTP client, atau mengalirkan ribuan event perubahan persediaan ke modul pelaporan, hampir seluruh waktu eksekusi habis untuk **menunggu I/O jaringan**, bukan menghitung di CPU. Jika sebuah thread web disuruh tidur menunggu lewat pemanggilan sinkron seperti `Thread.Sleep(...)` atau `.Result`, sistem operasi tetap menanggung biaya memori tumpukan (stack ~1 MB per thread) serta perpindahan konteks tanpa melakukan pekerjaan produktif.

Solusi inti di .NET adalah **[asynchronous](../../../05-lampiran/glosarium.md#asynchronous) I/O berbasis mesin status `async/await` di atas `.NET ThreadPool`**: saat kode bertemu `await Task.Delay(...)` atau `await httpClient.GetAsync(...)`, thread dikembalikan segera ke pool untuk melayani permintaan klien lain, lalu lanjutan (continuation) kode Anda dijadwalkan kembali tepat ketika kernel sistem operasi memberi sinyal data jaringan telah tiba.

```
Eksekusi Request Konkuren di PT Jati Rekaan Furnitama (.NET 10)
   │
   ├──► I/O Paralel Non-Blocking (Bebas Blokir ThreadPool)
   │       ├─► Task.WhenAll (cabang Semarang + Jepara) & Task.WhenAny (mirror tercepat)
   │       ├─► ValueTask<T> (0 alokasi heap saat cache hit sinkron)
   │       └─► CancellationToken (stop otomatis saat timeout / klien memutus koneksi)
   │
   ├──► State Bersama Thread-Safe (Zero Race Condition)
   │       └─► System.Threading.Lock (.NET 9-10) | Interlocked | ConcurrentDictionary
   │
   └──► Streaming Asinkron Berkapasitas Terbatas
           └─► Bounded Channel<T> (Producer) ──► IAsyncEnumerable<T> ('await foreach' Consumer)
```

### 1. Thread, `.NET ThreadPool`, dan Perbedaan I/O-Bound vs CPU-Bound

Mengerti beda antara konkurensi I/O dan paralelisme CPU adalah kunci menghindari server hang:

- **Thread vs `.NET ThreadPool`**: Membuat thread OS mentah (`new Thread(...)`) mahal dan lambat. .NET mengelola kolam pekerja bernama **`ThreadPool`** yang mendaur ulang sejumlah kecil thread pekerja secara efisien sesuai jumlah core CPU dan mendeteksi otomatis jika terjadi lonjakan antrean (algoritma hill-climbing).
- **I/O-bound (`async/await`)**: Operasi seperti query database, baca tulis disk, atau panggilan HTTP eksternal tidak membutuhkan core CPU saat menunggu paket TCP datang. Menulis `await db.SaveChangesAsync(ct)` membebaskan thread 100% selama waktu tunggu.
- **CPU-bound (`Task.Run`)**: Apabila Anda harus mengenkripsi ratusan dokumen PDF faktur atau memadatkan gambar katalog berdurasi lama, pekerjaan tersebut benar-benar membakar siklus CPU. Membungkusnya di `Task.Run(...)` memindahkannya ke thread pool pekerja latar belakang hanya bila diperlukan—**jangan membungkus panggilan async I/O biasa dengan `Task.Run`** di ASP.NET Core karena ASP.NET Core sudah menjalankan handler di ThreadPool sehingga `Task.Run` ekstra hanya membuang penjadwalan konteks!

### 2. `Task<T>`, `ValueTask<T>`, `Task.WhenAll`, dan `Task.WhenAny`

Di .NET, objek [`Task`](../../../05-lampiran/glosarium.md#task) merepresentasikan operasi asinkron yang sedang atau akan selesai di masa depan. Untuk performa tinggi dan koordinasi tugas, perhatikan empat primitif ini:

| Primitif .NET | Peran & Perilaku | Kapan Dipakai & Catatan Penting |
| :--- | :--- | :--- |
| **`Task<T>`** | Reference type di heap yang fleksibel | Standar default hampir seluruh method async; aman di-`await` berulang kali dan diteruskan ke `WhenAll` |
| **`ValueTask<T>`** | Struct ringkas (tersimpan langsung tanpa alokasi heap bila selesai sinkron) | Khusus jalur super-panas yang 80%+ sering selesai seketika dari cache (`ValueTask.FromResult(harga)`). Wajib di-`await` **tepat satu kali** |
| **`Task.WhenAll(...)`** | Menunggu seluruh tugas selesai paralel | Saat Anda butuh data dari 2 gudang independen bersamaan (total latensi = cabang terlambat, bukan jumlah keduanya!) |
| **`Task.WhenAny(...)`** | Selesai begitu **satu** tugas pertama tuntas | Untuk pola hedged request ke mirror cadangan atau batas tunggu tercepat (`Timeout`), tetap ingat membungkus pembatalan cabang sisanya via `CancellationToken` |

Waspadai aturan keras **[`ValueTask<T>`](../../../05-lampiran/glosarium.md#valuetask)**: berbeda dari `Task<T>`, jangan pernah melakukan `await` dua kali pada variabel `ValueTask<T>` yang sama, jangan memanggil `Task.WhenAll` langsung atas `ValueTask` tanpa `.AsTask()`, dan **jangan pernah** mengakses `.Result` sebelum `.IsCompleted` bernilai `true`. Jika ragu, gunakan `Task<T>` biasa.

### 3. `CancellationToken` (Pembatalan Kooperatif)

Di arsitektur backend, pengguna sering menutup tab browser sebelum laporan tahunan gudang selesai dihitung, atau batas SLA timeout 3 detik habis saat menghubungi API ekspedisi. Tanpa mekanisme pembatalan, server tetap membakar CPU dan menahan koneksi SQL untuk pengguna yang sudah pergi!

.NET menggunakan model **pembatalan kooperatif** via **`CancellationTokenSource`** (sumber pengirim sinyal batal) dan struct **`CancellationToken`** (diteruskan ke seluruh method async sebagai argumen terakhir berdefault `ct = default`):

1. Pemanggil membuat `using var cts = new CancellationTokenSource(batasMs);` (untuk timeout otomatis) atau memanggil `cts.Cancel()` eksplisit.
2. Seluruh method di hilir meneruskan `ct` ke `Task.Delay(..., ct)`, `NpgsqlCommand`, atau `HttpClient.GetAsync(..., ct)`, serta memeriksa `ct.ThrowIfCancellationRequested()` pada setiap iterasi loop berat.
3. Ketika sinyal dibatalkan, runtime melempar `OperationCanceledException` agar seluruh resource `using` terlepas seketika dan thread pool bebas.

2. **Kurangi pekerjaan sia-sia lewat `CreateLinkedTokenSource` & `CancelAfter`**: Ketika sebuah handler butuh berhenti baik bila klien memutus koneksi (`requestCt`) maupun bila proses melampaui SLA internal 2 detik, gabungkan kedua sinyal itu memakai `using var slaCts = new CancellationTokenSource(TimeSpan.FromSeconds(2)); using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(requestCt, slaCts.Token);`. Begitu salah satu sinyal menyala, `linkedCts.Token` langsung membatalkan seluruh panggilan `HttpClient` dan EF Core yang terhubung dengannya! Untuk batas waktu otomatis yang dipicu ulang, `cts.CancelAfter(durasi)` juga lebih aman daripada membuat timer eksternal sendiri.

### 4. Jebakan Deadlock (`.Result`/`.Wait()`) dan `ConfigureAwait(false)`

Mengapa banyak aplikasi .NET legacy maupun library UI mengalami hang total (deadlock) sesudah seseorang menulis `var x = AmbilDataAsync().Result;`?

Di lingkungan yang memiliki **`SynchronizationContext`** khusus berthread utama tunggal (seperti aplikasi desktop WPF/WinForms atau ASP.NET Framework klasik zaman dulu):
1. Thread utama memanggil `.Result` atau `.Wait()`, lalu **memblokir dirinya sendiri** sambil menunggu `Task` selesai.
2. Di dalam `AmbilDataAsync()`, ketika `await Task.Delay(...)` selesai di thread pool, default perilaku `await` mencoba menjadwalkan kelanjutan method kembali ke `SynchronizationContext` **thread utama yang tadi**.
3. Thread utama sedang terblokir menunggu `.Result`, sementara `AmbilDataAsync()` menunggu thread utama bebas untuk menjalankan kelanjutannya—keduanya saling menunggu selamanya!

Meskipun ASP.NET Core modern menghapus `SynchronizationContext` per-request sehingga deadlock itu lebih jarang terjadi di controller HTTP biasa, aturan emas production tetap mutlak: **pakai `async/await` dari atas sampai bawah (async all the way), dilarang keras memanggil `.Result` atau `.Wait()` pada kode asinkron.** Di dalam reusable library NuGet yang tidak bergantung pada konteks UI atau request lokal, tambahkan `.ConfigureAwait(false)` pada setiap `await` (`await Task.Delay(jedaMs, ct).ConfigureAwait(false);`) supaya kelanjutan dapat berjalan di sembarang thread ThreadPool tanpa membebani penjadwalan konteks.

### 5. Thread Safety: `System.Threading.Lock`, `Interlocked`, dan `ConcurrentDictionary`

Ketika puluhan task atau thread membaca dan menulis variabel yang sama secara bersamaan tanpa koordinasi, terjadilah **[race condition](../../../05-lampiran/glosarium.md#race-condition)**: dua thread membaca nilai penghitung `10`, keduanya menambah `1`, lalu menulis `11` ke memori—satu pembaruan lenyap diam-diam! Untuk menjamin **[thread safety](../../../05-lampiran/glosarium.md#thread-safety)**, .NET 10 menyediakan tiga tingkatan alat sesuai kebutuhannya:

- **`Interlocked.Increment(ref nilai)` / `Interlocked.Add(...)`**: Instruksi atomik di level CPU (lock-free). Jauh lebih cepat daripada mutex untuk penghitung metrik sederhana atau flag boolean atomik (`Interlocked.Exchange`).
- **`System.Threading.Lock` (C# 13+ / .NET 9–10)**: Dahulu C# memakai `private readonly object _kunci = new();` di dalam `lock (_kunci) { ... }`, yang berisiko tercampur antara penguncian dengan referensi objek umum. Kini .NET 9–10 memperkenalkan tipe **`Lock`** khusus! Ketika compiler C# 13/14 melihat `lock (kunciEksklusif)` pada variabel bertipe `System.Threading.Lock`, compiler menurunkannya menjadi `EnterScope()` yang jauh lebih cepat, eksplisit, dan hemat overhead dibandingkan `Monitor.Enter(object)` lama! Ingat pula: di dalam blok `lock (...)`, dilarang memakai kata kunci `await`; bila Anda butuh penguncian lintas batas `await`, gunakan `SemaphoreSlim(1, 1)` dengan `await sem.WaitAsync(ct)`.
- **`ConcurrentDictionary<TKey, TValue>`**: Kamus hash thread-safe bawaan .NET dengan partisi lock per bucket dan operasi atomik aman seperti `.TryAdd(...)` maupun `.AddOrUpdate("SMG", 1, (_, lama) => lama + 1)` yang wajib menggantikan `Dictionary<K, V>` setiap kali diakses dari beberapa task paralel sekaligus.

### 6. `Channel<T>` dan `IAsyncEnumerable<T>` (`await foreach`)

Bagaimana menghubungkan produsen yang memproduksi event gudang cepat dengan konsumen yang memproses database lebih lambat tanpa kehabisan RAM?

Padukan **`System.Threading.Channels.Channel<T>`** dengan **[`IAsyncEnumerable<T>`](../../../05-lampiran/glosarium.md#iasyncenumerable)**:
- **`Channel.CreateBounded<string>(...)`**: Berperan sebagai antrean in-memory asinkron layaknya Go channel yang mendukung backpressure (`FullMode = BoundedChannelFullMode.Wait`). Ketika kapasitas 4 slot penuh, pemanggilan `await channel.Writer.WriteAsync(...)` otomatis menunda produsen secara non-blocking hingga konsumen membaca item berikutnya, dan diakhiri `channel.Writer.Complete()`.
- **`IAsyncEnumerable<string>` + `[EnumeratorCancellation]`**: Alih-alih menunggu seluruh ribuan event selesai terkumpul dalam `List<string>`, konsumen langsung membacanya per item begitu tersedia lewat `await foreach (string ev in ...)`! Atribut `[EnumeratorCancellation]` pada parameter `CancellationToken ct` memastikan sinyal batal yang diteruskan via `.WithCancellation(token)` di titik `await foreach` otomatis mengalir masuk ke produsen.

### 7. State Machine `async/await` dan `Parallel.ForEachAsync`

Apa yang sebenarnya dilakukan compiler Roslyn terhadap method `AmbilStokCabangAsync`? Compiler membongkar tubuh method di tiap titik `await` menjadi sebuah `struct IAsyncStateMachine` yang menyimpan nomor langkah saat ini (state), variabel lokal yang masih dibutuhkan, serta kelanjutan eksekusi. Saat hasil `Task` ternyata sudah selesai seketika secara sinkron, `async/await` melanjutkan eksekusi pada thread yang sama tanpa mengantre ulang ke `ThreadPool`. Baru ketika operasi benar-benar menunggu I/O jaringan, state machine mendaftarkan callback kelanjutan dan membebaskan thread pekerja agar melayani request lain.

Untuk skenario memanggil puluhan API gudang atau vendor secara paralel namun **terbatas lajunya** (misalnya memproses 200 SKU dengan maksimal 8 permintaan bersamaan agar gateway mitra tidak menolak akibat lonjakan trafik), .NET menyediakan **`Parallel.ForEachAsync`**:

```csharp
await Parallel.ForEachAsync(
    daftarSku,
    new ParallelOptions { MaxDegreeOfParallelism = 8, CancellationToken = ct },
    async (sku, token) => await SinkronSatuSkuAsync(sku, token));
```

Berbeda dari `Task.WhenAll(daftarSku.Select(...))` yang langsung meluncurkan seluruh 200 tugas pada milidetik nol, `Parallel.ForEachAsync` menampung maksimal 8 pekerja bersamaan sambil mewariskan pembatalan `CancellationToken` otomatis ke setiap iterasi.

> [!IMPORTANT]
> **Di production:** Jangan pernah memakai `async void` kecuali khusus untuk event handler UI klasik! Method `async void` tidak mengembalikan objek `Task` yang dapat ditunggu maupun ditangkap oleh blok `try/catch` pemanggil—setiap exception yang terlempar di dalamnya langsung mengguncang `ThreadPool` dan menjatuhkan keseluruhan proses aplikasi ASP.NET Core tanpa ampun! Selalu kembalikan `Task`, `Task<T>`, atau `ValueTask<T>`.

> [!WARNING]
> **Jebakan:** Menggunakan `Dictionary<string, int>` biasa tanpa penguncian pada task paralel (`Parallel.ForEachAsync` atau `Task.WhenAll`) bukan hanya merusak hasil hitungan—di .NET ia bisa merusak struktur hash internal bucket hingga memicu exception aneh atau bahkan infinite loop pemakaian CPU 100%! Selalu pakai `ConcurrentDictionary` atau lindungi dengan `Lock`.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada **C# 13–14 dan .NET 9–10**, kelas khusus **`System.Threading.Lock`** menjadi standar pengganti idiomatik `lock (new object())` untuk sinkronisasi memori lokal, sementara `Task.WhenEach` (.NET 9+) memungkinkan iterasi `await foreach (var tugas in Task.WhenEach(daftarTugas))` secara langsung begitu masing-masing tugas selesai tanpa lagi menulis pola loop memanggil `Task.WhenAny` plus penghapusan elemen manual berulang kali!

---

## Praktik

Pada latihan utama ini kita membangun layanan konkurensi gudang **PT Jati Rekaan Furnitama** di folder `01-aspnet-core/bagian-1-bahasa-csharp/13-asynchronous-dan-concurrency/kode/asinkron-konkurensi/` pada `.NET 10` (`net10.0`).

Konfigurasi proyek `kode/asinkron-konkurensi/AsinkronKonkurensi.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.Asinkron.AsinkronKonkurensi</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

### Layanan asinkron, thread safety, dan bounded channel: `asinkron-konkurensi/LayananKonkurensi.cs`

```csharp
// File: asinkron-konkurensi/LayananKonkurensi.cs
using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Threading.Channels;

namespace Belajar.Asinkron.AsinkronKonkurensi;

public static class LayananKonkurensi
{
    private static readonly ConcurrentDictionary<string, int> CacheTarif = new(StringComparer.OrdinalIgnoreCase)
    {
        ["KRS-01"] = 1_500_000,
    };

    // 1. Async/await dasar + ValueTask untuk jalur cepat (cache hit sinkron tanpa alokasi Task)
    public static async Task<int> AmbilStokCabangAsync(
        string cabang,
        int jedaMs,
        CancellationToken ct = default)
    {
        await Task.Delay(jedaMs, ct).ConfigureAwait(false);
        return cabang switch
        {
            "Semarang" => 42,
            "Jepara" => 35,
            _ => 10,
        };
    }

    public static ValueTask<int> AmbilTarifCepatAsync(string sku, CancellationToken ct = default)
    {
        if (CacheTarif.TryGetValue(sku, out int harga))
        {
            // Selesai langsung tanpa mengalokasikan objek Task di heap
            return ValueTask.FromResult(harga);
        }
        return new ValueTask<int>(AmbilDariSumberLuarAsync(sku, ct));
    }

    private static async Task<int> AmbilDariSumberLuarAsync(string sku, CancellationToken ct)
    {
        await Task.Delay(10, ct).ConfigureAwait(false);
        int hargaBaru = sku.Length * 100_000;
        CacheTarif[sku] = hargaBaru;
        return hargaBaru;
    }

    // 2. Thread safety: System.Threading.Lock (.NET 9-10), Interlocked, ConcurrentDictionary
    public static async Task<(int TotalInterlocked, int NilaiLock, int PetaSku)> UjiKonkurensiAmanAsync()
    {
        int penghitungInterlocked = 0;
        int penghitungLock = 0;
        Lock kunciEksklusif = new();
        var rekapPerCabang = new ConcurrentDictionary<string, int>();

        Task[] pekerja = Enumerable.Range(0, 20).Select(_ => Task.Run(() =>
        {
            Interlocked.Increment(ref penghitungInterlocked);
            lock (kunciEksklusif)
            {
                penghitungLock++;
            }
            rekapPerCabang.AddOrUpdate("SMG", 1, (_, lama) => lama + 1);
        })).ToArray();

        await Task.WhenAll(pekerja).ConfigureAwait(false);
        return (penghitungInterlocked, penghitungLock, rekapPerCabang["SMG"]);
    }

    // 3. Producer-Consumer bounded Channel<T> + IAsyncEnumerable<T>
    public static async IAsyncEnumerable<string> AlirkanBatchEventAsync(
        IReadOnlyList<string> daftarEvent,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        var channel = Channel.CreateBounded<string>(new BoundedChannelOptions(4)
        {
            SingleWriter = true,
            SingleReader = true,
            FullMode = BoundedChannelFullMode.Wait,
        });

        Task produsen = Task.Run(async () =>
        {
            try
            {
                foreach (string ev in daftarEvent)
                {
                    await channel.Writer.WriteAsync($"EV:{ev}", ct).ConfigureAwait(false);
                }
                channel.Writer.Complete();
            }
            catch (Exception ex)
            {
                channel.Writer.TryComplete(ex);
            }
        }, ct);

        await foreach (string item in channel.Reader.ReadAllAsync(ct).ConfigureAwait(false))
        {
            yield return item;
        }

        await produsen.ConfigureAwait(false);
    }
}
```

### Program demonstrasi utama: `asinkron-konkurensi/Program.cs`

```csharp
// File: asinkron-konkurensi/Program.cs
using Belajar.Asinkron.AsinkronKonkurensi;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Async & Concurrency C# ===");

// 1. Task.WhenAll (paralel non-blocking) & Task.WhenAny (mirror tercepat)
var tugasSmg = LayananKonkurensi.AmbilStokCabangAsync("Semarang", 15);
var tugasJpr = LayananKonkurensi.AmbilStokCabangAsync("Jepara", 15);
int[] hasilStok = await Task.WhenAll(tugasSmg, tugasJpr);

var cepat = await Task.WhenAny(
    Task.Delay(10).ContinueWith(_ => "MIRROR_UTAMA"),
    Task.Delay(80).ContinueWith(_ => "MIRROR_CADANGAN"));
Console.WriteLine($"WhenAllStok={hasilStok.Sum()} | WhenAnyTercepat={await cepat}");

// 2. ValueTask cache hit vs CancellationToken pembatalan kooperatif
int hargaHit = await LayananKonkurensi.AmbilTarifCepatAsync("KRS-01");
using var cts = new CancellationTokenSource();
cts.Cancel();
bool dibatalkan = false;
try
{
    await LayananKonkurensi.AmbilStokCabangAsync("Semarang", 50, cts.Token);
}
catch (OperationCanceledException)
{
    dibatalkan = true;
}
Console.WriteLine($"ValueTaskCache={hargaHit} | CancelledCleanly={dibatalkan}");

// 3. Thread safety (20 task paralel)
var (cntInterlocked, cntLock, cntMap) = await LayananKonkurensi.UjiKonkurensiAmanAsync();
Console.WriteLine($"ThreadSafety: interlocked={cntInterlocked} | lock={cntLock} | dict={cntMap}");

// 4. Channel<T> + await foreach IAsyncEnumerable<T>
var terkumpul = new List<string>();
await foreach (string ev in LayananKonkurensi.AlirkanBatchEventAsync(["MASUK", "TERKIRIM", "LUNAS"]))
{
    terkumpul.Add(ev);
}
Console.WriteLine($"ChannelAsyncStream={string.Join(',', terkumpul)}");
```

Jalankan langsung dari folder `kode/` dan amati hasil eksekusinya:

```powershell
dotnet run --project .\asinkron-konkurensi\AsinkronKonkurensi.csproj
```

```text
=== PT Jati Rekaan Furnitama — Async & Concurrency C# ===
WhenAllStok=77 | WhenAnyTercepat=MIRROR_UTAMA
ValueTaskCache=1500000 | CancelledCleanly=True
ThreadSafety: interlocked=20 | lock=20 | dict=20
ChannelAsyncStream=EV:MASUK,EV:TERKIRIM,EV:LUNAS
```

Amati bagaimana tiap komponen bekerja harmonis pada output di atas: kedua stok gudang (`42 + 35 = 77`) digabungkan dalam total waktu satu cabang lewat `Task.WhenAll`, `Task.WhenAny` langsung memilih `MIRROR_UTAMA` tanpa menunggu `MIRROR_CADANGAN` selesai, `AmbilTarifCepatAsync("KRS-01")` langsung memulangkan nilai cache `1500000` lewat `ValueTask` tanpa alokasi heap, `cts.Cancel()` membuktikan penghentian seketika via `OperationCanceledException`, kedua puluh task paralel konsisten di angka `20` pada `Interlocked`, `System.Threading.Lock`, dan `ConcurrentDictionary`, serta bounded channel mengalirkan tiga event berurutan via `await foreach`.

---

## Konvensi & best practice production

1. **Terapkan async all the way di seluruh pipeline ASP.NET Core** dan selalu akhiri nama method dengan sufiks konvensional `Async` serta terima `CancellationToken ct = default` sebagai parameter terakhir.
2. **Jangan blokir `Task` menggunakan `.Result` atau `.Wait()`.** Gunakan `await` secara konsisten supaya thread ThreadPool dikembalikan saat I/O berlangsung.
3. **Berikan `CancellationToken` dari `HttpContext.RequestAborted` terus hingga ke EF Core dan `HttpClient`**, sehingga pemutusan koneksi oleh klien langsung membatalkan query SQL berat yang tidak perlu dilanjutkan.
4. **Pilih `System.Threading.Lock` (.NET 9–10) untuk mutual exclusion sinkron lokal yang sangat singkat, `Interlocked` untuk penghitung atomik, `SemaphoreSlim(1, 1)` untuk penguncian yang memuat `await` di dalamnya, serta `ConcurrentDictionary` untuk kamus bersama.**
5. **Gunakan `Channel.CreateBounded<T>` alih-alih antrean tak terbatas (`CreateUnbounded`) untuk background worker internal** agar lonjakan trafik tidak mendorong pemakaian RAM meluap sebelum worker selesai menulis ke database.
6. **Sertakan `TaskCreationOptions.RunContinuationsAsynchronously` apabila membuat manual `new TaskCompletionSource<T>(...)`** supaya kode pemanggil yang men-`await` task tersebut tidak dieksekusi paksa di dalam thread milik komponen penyelesai (inline continuation), yang berisiko memicu deadlock atau membajak thread sinyal internal.
7. **Pantau metrik `ThreadPool` di production** (`ThreadPool.ThreadCount`, `ThreadPool.PendingWorkItemCount`, serta panjang antrean `Channel`) untuk mendeteksi sejak dini apakah lonjakan latensi disebabkan oleh kode blocking tersembunyi di library pihak ketiga sebelum thread starvation menjatuhkan health check Kubernetes.

---

## Kesalahan umum (anti-pattern)

### 1. Memanggil `.Result` / `.Wait()` di dalam kode sinkron atau endpoint

```csharp
// Pseudo-code (salah — memblokir ThreadPool & memicu deadlock bila ada SynchronizationContext!)
public int AmbilStokSinkron(string cabang)
{
    return LayananKonkurensi.AmbilStokCabangAsync(cabang, 50).Result;
}
```

Ketika 100 request datang bersamaan dan masing-masing memblokir satu thread lewat `.Result`, ThreadPool kehabisan pekerja dalam hitungan detik dan permintaan lain yang sebenarnya ringan pun ikut terkena timeout `504`. Ubah method pemanggil menjadi `async Task<int>` lalu gunakan `await`.

### 2. Menulis `async void` di method service atau helper latar belakang

Method `async void` menelan jejak status penyelesaiannya sehingga pemanggil tidak bisa menunggunya maupun menangkap errornya dengan `try/catch`. Di ASP.NET Core, exception yang tidak tertangkap di `async void` langsung membunuh seluruh proses server! Selalu kembalikan `Task` (atau bungkus task latar belakang dengan `IHostedService` / `BackgroundService` lengkap dengan handler error terstruktur).

### 3. Menggunakan `await` atau pemanggilan berat di dalam blok `lock`

C# melarang kata kunci `await` di dalam blok `lock (_kunci) { ... }` langsung karena kepemilikan thread mutex tidak dapat berpindah thread pool setelah jeda asinkron; selain itu menahan `lock` sambil melakukan panggilan HTTP atau tidur (`Thread.Sleep`) menahan seluruh antrean thread lain dalam waktu lama. Jaga bagian kritis `lock` hanya untuk mutasi struktur memori super singkat di bawah hitungan mikrodetik, atau gunakan `SemaphoreSlim.WaitAsync(ct)` bila harus menjaga batas konkurensi operasi async.

### 4. Membiarkan `Task` paralel mengabaikan error atau terus berlari setelah pembatalan

Ketika Anda memakai `Task.WhenAll(a, b, c)` atau `Task.WhenAny(...)` lalu satu tugas batal karena timeout, teruskan `CancellationToken` yang sama ke seluruh saudara tugas lain (`cts.Cancel()`) supaya panggilan eksternal yang tersisa juga cepat dihentikan dan tidak membuang kuota API eksternal di latar belakang.

### 5. Lupa meneruskan `CancellationToken` ke lapisan repository dan `HttpClient`

Menerima `CancellationToken ct` pada signature method controller lalu tidak meneruskannya ke `await httpClient.GetAsync(url)` maupun `await db.Orders.ToListAsync()` sama halnya membiarkan tombol pembatalan tidak tersambung ke mesin. Saat klien membatalkan ratusan request pencarian laporan besar, PostgreSQL tetap bekerja keras mengolah seluruh query yatim tersebut hingga tuntas dan membebani CPU database tanpa guna! Biasakan pula memanggil method helper `ThrowIfCancellationRequested()` tepat di awal iterasi loop komputasi atau transformasi koleksi besar agar beban kerja berhenti seketika pada baris iterasi tersebut ketika sinyal pembatalan berbunyi.

### 6. Membaca ulang atau mengubah objek `ValueTask<T>` lebih dari sekali

Berbeda dengan `Task<T>` yang aman disimpan dalam variabel lalu di-`await` berkali-kali oleh beberapa pemanggil, `ValueTask<T>` dapat merangkum sumber backing pool yang didaur ulang segera sesudah selesai pertama kali. Jika hasil dari satu panggilan async benar-benar perlu ditunggu oleh dua cabang berbeda, konversikan sekali menjadi `Task<T>` via `.AsTask()`, atau cukup biarkan tanda tangan method tersebut memakai `Task<T>` biasa yang ramah berbagai konsumen sekaligus.

---

## Di dunia nyata

Dalam layanan **ASP.NET Core 10** di **PT Jati Rekaan Furnitama**, seluruh primitif konkurensi modul ini bertemu langsung pada skenario berikut:

1. **Endpoint Minimal API Non-Blocking (`HttpContext.RequestAborted` + `Task.WhenAll`)**: Saat halaman detail produk membutuhkan stok terkini dari tiga gudang regional sekaligus, handler meneruskan `CancellationToken ct` bawaan framework ke tiga pemanggilan client async melalui `Task.WhenAll`—total waktu tunggu hanyalah latensi gudang paling lambat, dan bila pembeli menutup halaman lebih cepat, seluruh tiga panggilan HTTP dibatalkan serentak.
2. **Background Worker Antrean Event (`Channel<T>` + `BackgroundService` + `IAsyncEnumerable<T>`)**: Ketika pesanan dikonfirmasi, controller mengirim notifikasi ringkas ke bounded `Channel<T>` berkapasitas 500 entri lalu langsung mengembalikan HTTP `202 Accepted` ke klien tanpa menunggu email atau WhatsApp selesai terkirim. `BackgroundService` di latar belakang membaca channel terus-menerus via `await foreach (var pesan in channel.Reader.ReadAllAsync(stoppingToken))` secara teratur dan aman saat graceful shutdown pod.
3. **Cache Cepat Tanpa Alokasi Berlebih (`ValueTask<T>` + `ConcurrentDictionary`)**: Lookup tarif promo standar membaca `ConcurrentDictionary` in-memory melalui method `ValueTask<int>` sehingga ribuan request per detik dengan cache hit berjalan mulus di stack hampir tanpa beban tambahan Garbage Collector.

```
HTTP Request masuk ke Kestrel ASP.NET Core 10 (CancellationToken RequestAborted)
  ├─► Fast-path Cache Hit -> ConcurrentDictionary + ValueTask<T> (0 heap alloc)
  ├─► Agregasi Multi-Gudang -> Task.WhenAll(...) dengan await asinkron murni
  └─► Event Audit / Notif -> Bounded Channel<T> -> BackgroundService ('await foreach')
```

Penerapan penuh prinsip asinkron non-blocking beserta pengamanan state thread-safe ini membuat satu instance kontainer **PT Jati Rekaan Furnitama** mampu melayani lonjakan ribuan permintaan bersamaan dengan pemakaian memori tetap stabil, sambil tetap responsif membatalkan tugas yang tidak lagi dibutuhkan oleh pemanggil maupun melewati batas SLA layanan.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini pada domain **PT Jati Rekaan Furnitama**, lalu uji seluruhnya secara otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · `Task.WhenAll` dan Pembatalan Kooperatif (`WhenAllDanCancel.cs`)**: Buat program single-file `solusi/latihan-1/WhenAllDanCancel.cs` yang menjalankan dua tugas asinkron paralel memakai `Task.WhenAll`, serta membuktikan bahwa meneruskan token yang sudah dibatalkan lewat `cts.Cancel()` ke `Task.Delay(50, cts.Token)` melempar `OperationCanceledException`.
   *Kriteria selesai:* Output mencetak tepat `WhenAll=A+B | Cancel=True` saat dijalankan lewat `dotnet run .\solusi\latihan-1\WhenAllDanCancel.cs`. Pembanding: [Latihan 1](./solusi/latihan-1/WhenAllDanCancel.cs).

2. **Latihan 2 · Sinkronisasi Thread-Safe (`ThreadSafetyLockInterlocked`)**: Buat proyek `solusi/latihan-2/ThreadSafetyLockInterlocked.csproj` yang meluncurkan 50 task paralel via `Task.WhenAll(Enumerable.Range(0, 50).Select(...))` untuk menginkremen `Interlocked.Increment`, counter ber-`System.Threading.Lock`, dan `ConcurrentDictionary.AddOrUpdate`.
   *Kriteria selesai:* Ketiga penghitung selalu tepat konsisten mencetak `Lock=50 | Interlocked=50 | Dict=50`. Pembanding: [Latihan 2](./solusi/latihan-2/Program.cs).

3. **Latihan 3 · Bounded/Unbounded `Channel<T>` dan `IAsyncEnumerable<T>` (`ChannelAsyncStream`)**: Buat proyek `solusi/latihan-3/ChannelAsyncStream.csproj` yang menulis angka `10`, `20`, `30` ke dalam `Channel` pada background task lalu mengalirkannya lewat `async IAsyncEnumerable<int>` dengan `[EnumeratorCancellation]` untuk dikonsumsi memakai `await foreach`.
   *Kriteria selesai:* Output mencetak tepat `Stream=10-20-30`. Pembanding: [Latihan 3](./solusi/latihan-3/Program.cs).

4. **Latihan 4 · Simulator CLI Timeout Batch Gudang (`CekBatchGudangCli`)**: Buat aplikasi CLI async `solusi/latihan-4/CekBatchGudangCli.csproj` yang menerima argumen `<batasMs>`, memasang `new CancellationTokenSource(batasMs)`, dan menjalankan dua tugas `KerjaAsync(30, cts.Token)` secara paralel dengan `Task.WhenAll`.
   *Kriteria selesai:* Argumen `500` mencetak `BATCH_SELESAI count=2` (exit `0`), sedangkan argumen `1` terbatalkan oleh timeout dan keluar dengan kode `2`. Pembanding: [Latihan 4](./solusi/latihan-4/Program.cs).

---

## Ringkasan

- Gunakan [async/await](../../../05-lampiran/glosarium.md#async-await) dan [`Task`](../../../05-lampiran/glosarium.md#task) dari ujung ke ujung untuk operasi I/O agar worker [thread pool](../../../05-lampiran/glosarium.md#thread-pool) selalu bebas melayani request lain, serta terapkan [`ValueTask`](../../../05-lampiran/glosarium.md#valuetask) khusus di jalur cache cepat yang sangat sering selesai sinkron.
- Koordinasikan tugas paralel memakai `Task.WhenAll` dan `Task.WhenAny`, lalu sebarkan [`CancellationToken`](../../../05-lampiran/glosarium.md#cancellationtoken) sampai ke lapisan database serta HTTP client tanpa pernah memanggil `.Result` atau `.Wait()` yang berisiko deadlock maupun starvation.
- Pastikan [thread safety](../../../05-lampiran/glosarium.md#thread-safety) state bersama memakai `System.Threading.Lock` (.NET 9–10), `Interlocked`, atau `ConcurrentDictionary`, serta bangun alur streaming berkapasitas aman dengan `Channel<T>` dan [IAsyncEnumerable](../../../05-lampiran/glosarium.md#iasyncenumerable) (`await foreach`).
- Pilih `Parallel.ForEachAsync` dengan `MaxDegreeOfParallelism` saat harus membatasi jumlah pemanggilan paralel ke database maupun HTTP mitra eksternal, dan hindari sama sekali `async void` maupun blocking call `.Result` di aplikasi server ASP.NET Core agar ThreadPool tetap leluasa menghadapi lonjakan beban.

---

## Referensi resmi

- [Microsoft Learn — Asynchronous programming with `async` and `await` (C#)](https://learn.microsoft.com/en-us/dotnet/csharp/asynchronous-programming/)
- [Microsoft Learn — Cancellation in Managed Threads (`CancellationToken`)](https://learn.microsoft.com/en-us/dotnet/standard/threading/cancellation-in-managed-threads)
- [Microsoft Learn — Thread-safe Collections & `System.Threading.Lock`](https://learn.microsoft.com/en-us/dotnet/standard/collections/thread-safe/)
- [Microsoft Learn — System.Threading.Channels (`Channel<T>`)](https://learn.microsoft.com/en-us/dotnet/core/extensions/channels)
- [Stephen Toub — Understanding the Whys, Whats, and Whens of `ValueTask`](https://devblogs.microsoft.com/dotnet/understanding-the-whys-whats-and-whens-of-valuetask/)

---

← [12 · Pattern matching & fitur modern](../12-pattern-matching-dan-fitur-modern/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [14 · Package, build tool & struktur project](../14-package-build-tool-dan-struktur-project/README.md) →
