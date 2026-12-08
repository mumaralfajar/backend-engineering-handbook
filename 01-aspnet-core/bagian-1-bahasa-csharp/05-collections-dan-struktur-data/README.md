<!-- status:draft -->
# Modul 05 · Collections & struktur data

> **Track:** ASP.NET Core (C#) · **Bagian I:** Bahasa dari nol (C#) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Memilih antara [array](#array-1d-2d-rektangular-jagged-array-dan-collection-expression) berdimensi satu, array multidimensi rektangular (`T[,]`), dan jagged array (`T[][]`) berdasarkan bentuk data serta tata letak memory di .NET.
2. Menggunakan [collection](#koleksi-inti-list-dictionary-hashset-queue-stack-linkedlist) standar `List<T>`, `Dictionary<TKey, TValue>`, `HashSet<T>`, `Queue<T>`, `Stack<T>`, dan `LinkedList<T>` sesuai pola akses datanya di domain gudang dan inventori **PT Jati Rekaan Furnitama**.
3. Membedakan kontrak `IEnumerable<T>`, `ICollection<T>`, `IList<T>`, `IReadOnlyCollection<T>`, dan `IReadOnlyList<T>` sehingga terhindar dari bug multiple enumeration pada lazy iterator maupun query EF Core.
4. Menerapkan [immutable collection](../../../05-lampiran/glosarium.md#immutable-collection) (`ImmutableArray<T>`, `ImmutableList<T>`) dan [frozen collection](../../../05-lampiran/glosarium.md#frozen-collection) (`FrozenDictionary<TKey, TValue>`, `FrozenSet<T>`) pada .NET 10 untuk katalog baca-banyak yang aman terhadap race condition.
5. Menilai trade-off kompleksitas waktu [Big-O notation](../../../05-lampiran/glosarium.md#big-o) (`O(1)`, `O(log n)`, `O(n)`, `O(n^2)`) serta efek cache locality CPU saat aplikasi melayani ribuan hingga jutaan entri.

---

## Konsep

Backend modern jarang memproses satu variabel tunggal yang berdiri sendiri; sebagian besar endpoint menerima daftar item pesanan, mencocokkan ratusan kode SKU terhadap katalog harga, memfilter hak akses pengguna, atau mengantrekan pekerjaan pengiriman ke background worker. Cara Anda menaruh data tersebut di memory menentukan apakah endpoint menjawab dalam beberapa milidetik atau justru membebani CPU serta memicu alokasi sampah memori berlebihan bagi garbage collector. Pada C# 14 di runtime .NET 10, ekosistem collection terbagi rapi ke dalam array berkapasitas tetap, collection generic di namespace `System.Collections.Generic`, hierarchy interface baca-tulis vs baca-saja, hingga struktur data immutable dan frozen yang dioptimalkan untuk konfigurasi startup.

### Analogi struktur data di gudang PT Jati Rekaan Furnitama

Bayangkan ruang kerja logistik **PT Jati Rekaan Furnitama** di Semarang:

- **Array `T[]` / `int[,]`** mirip deretan rak besi permanen bernomor 0 sampai 99 atau matriks blok gudang 2 baris x 3 kolom. Posisi rak langsung dihitung dari nomor indeks dalam satu langkah tanpa mencari satu per satu, tetapi Anda tidak bisa mendadak menyisipkan rak baru di tengah baris tanpa membongkar ulang seluruh rangka besi.
- **`List<T>`** mirip baris meja bongkar-muat beroda yang otomatis menyambung kapasitas lebih panjang ketika penuh. Membaca nomor urut ke-15 sangat cepat, menambah di ujung belakang biasanya instan, namun menyisip meja baru di indeks ke-2 memaksa seluruh meja di belakangnya bergeser satu slot.
- **`Dictionary<TKey, TValue>`** mirip buku indeks lokasi gudang berdasarkan kode SKU. Cukup masukkan kode SKU seperti `JATI-MJA-02`, rumus hash langsung menunjuk laci tempat harga dan stok tersimpan tanpa memindai isi buku dari halaman pertama.
- **`HashSet<T>`** mirip papan daftar SKU unik aktif hari ini: apabila SKU yang sama dilaporkan dua kali oleh scanner barcode, papan mencatatnya satu kali dan bisa dibandingkan cepat dengan papan milik gudang Surabaya untuk mencari irisan stok.
- **`Queue<T>` dan `Stack<T>`** mirip ban berjalan order masuk pertama-diproses-pertama (FIFO) berbanding tumpukan kartu revisi stok di mana revisi paling atas diambil paling awal saat operator menekan tombol undo (LIFO).
- **`LinkedList<T>`** mirip gerbong truk gandeng yang dihubungkan rantai pengait depan dan belakang. Jika Anda sudah memegang posisi gerbong tengah, menyambung truk prioritas di sebelahnya instan tanpa menggeser truk lain, tetapi mencari gerbong bernomor tertentu tetap harus berjalan berurutan dari gerbong paling depan.

### Array 1D, 2D rektangular, jagged array, dan collection expression

[Array](../../../05-lampiran/glosarium.md#array) di .NET menyimpan elemen secara bersebelahan (contiguous) di dalam satu blok heap. Karena setiap elemen berjarak ukuran byte yang persis sama dari awal blok, CPU dapat menghitung alamat `arr[i]` lewat satu operasi aritmetika pointer (`O(1)`), sekaligus memuat baris cache CPU di sebelahnya dengan sangat efisien. Panjang array ditetapkan saat alokasi dan tidak bisa diubah tanpa membuat array baru lewat `Array.Resize` (yang sebenarnya mengalokasikan blok baru lalu menyalin isinya).

Di C#, ada dua bentuk array dua dimensi yang sering tertukar oleh pemula:

1. **Multidimensional rectangular array (`int[,]`)**: satu blok memory rata untuk grid berukuran seragam di setiap baris, misalnya peta blok stok `2` baris rak kali `3` kolom rak. Anda mengakses elemennya dengan satu pasang kurung siku `stokRak[baris, kolom]` dan mengetahui ukuran dimensi lewat `stokRak.GetLength(0)` dan `stokRak.GetLength(1)`.
2. **Jagged array (`string[][]`)**: array yang setiap slotnya menunjuk ke array 1D terpisah di heap. Panjang tiap baris boleh berbeda, misalnya rute pengiriman Semarang memiliki 2 titik tujuan sedangkan rute Solo–Yogyakarta memiliki 3 titik tujuan. Karena tiap baris adalah array 1D murni, CLR bisa melakukan optimasi bounds-check per baris lebih agresif pada inner loop padat daripada `T[,]`, meski membutuhkan satu dereferensi pointer ekstra saat memasuki barisnya.

Sejak C# 12 dan dipertajam hingga C# 14, inisialisasi array dan collection ringkas ditulis dengan **collection expression** memakai kurung siku `[...]`. Operator spread `..` juga memungkinkan penggabungan beberapa sumber secara bersih ke dalam target array atau `List<T>` baru tanpa menulis loop manual atau panggilan `.Concat(...).ToArray()`.

```csharp
int[] stokHarian = [12, 8, 5];
int[,] petaRak =
{
    { 12, 8, 5 },
    { 10, 4, 9 }
};
string[][] ruteKirim =
[
    ["Semarang-Barat", "Demak"],
    ["Solo", "Klaten", "Yogyakarta"]
];
string[] gabungan = [.. ruteKirim[0], .. ruteKirim[1]];
```

Jangan pernah memakai class non-generic kuno `System.Collections.ArrayList` maupun `Hashtable` dalam kode .NET modern. Selain menghilangkan keamanan tipe di compile time, kedua class tersebut memaksa tiap tipe nilai seperti `int` atau `decimal` mengalami boxing menjadi `object` di heap saat disimpan lalu unboxing saat dibaca, yang menguras bandwidth memori secara sia-sia.

### Koleksi inti: List, Dictionary, HashSet, Queue, Stack, LinkedList

Namespace `System.Collections.Generic` menyimpan enam blok bangunan yang paling sering dipakai sepanjang karier seorang backend engineer ASP.NET Core:

1. **`List<T>`** membungkus array internal `_items` yang digandakan kapasitasnya (`2x`) setiap kali penuh. Saat Anda mengetahui perkiraan jumlah elemen sebelum mengisi loop — misalnya memetakan 1.000 baris query database ke DTO — lewatkan argumen kapasitas seperti `new List<OrderDto>(capacity: rows.Count)`. Pre-sizing mencegah serangkaian realokasi internal (`4 -> 8 -> 16 -> ... -> 1024`) serta mengurangi sampah array sementara yang harus dibersihkan GC generasi 0.
2. **`Dictionary<TKey, TValue>`** menyimpan entri ke dalam array bucket berdasarkan nilai `GetHashCode()` dari key. Untuk key bertipe `string` seperti SKU, ID transaksi, atau header HTTP, tentukan comparer secara eksplisit di constructor — misalnya `StringComparer.OrdinalIgnoreCase` jika pencocokan harus case-insensitive atau `StringComparer.Ordinal` jika peka huruf besar-kecil dan menginginkan performa tertinggi tanpa aturan budaya bahasa. Selalu akses elemen dengan `TryGetValue(key, out var nilai)` ketimbang indexer `dict[key]` langsung saat key berpotensi hilang, supaya jalur alur normal aplikasi tidak menanggung biaya pelemparan exception `KeyNotFoundException`.
3. **`HashSet<T>`** menggunakan mekanisme bucket hash yang sama tanpa menyimpan value pendamping. Keunggulan utamanya bukan hanya pengecekan keanggotaan rata-rata `O(1)` lewat `Contains`, tetapi juga operasi himpunan matematika berkinerja tinggi seperti `IntersectWith` (cari SKU yang ada di dua gudang sekaligus), `UnionWith` (gabungkan daftar unik), `ExceptWith` (cari SKU yang hanya ada di gudang pertama), dan `Overlaps`.
4. **`Queue<T>`** mengimplementasikan antrean FIFO di atas circular array buffer internal sehingga `Enqueue`, `Dequeue`, dan `TryDequeue` seluruhnya berjalan `O(1)` amortisasi tanpa perlu menggeser elemen indeks 0 setiap kali satu tugas selesai diambil. Bandingkan dengan penyalahgunaan `List<T>` memakai `.RemoveAt(0)`, yang selalu memindahkan `n - 1` elemen tiap panggilan (`O(n)`).
5. **`Stack<T>`** mengelola pola LIFO lewat `Push`, `Pop`, `TryPop`, dan `TryPeek` pada array internal yang bertambah dari belakang (`O(1)` amortisasi). Cocok untuk jejak undo perintah, validasi tanda kurung berpasangan, atau traversal tree non-rekursif yang mencegah batas call stack terlampaui.
6. **`LinkedList<T>`** mengaitkan setiap elemen ke dalam objek wrapper `LinkedListNode<T>` terpisah di heap yang menyimpan pointer ke node sebelum dan sesudahnya. Penyisipan dan penghapusan node pada posisi yang sudah dipegang referensinya (`AddAfter`, `AddBefore`, `Remove(node)`) berjalan `O(1)`. Namun, setiap elemen mengalokasikan objek node tambahan di heap dan tersebar acak di alamat memori, sehingga memindai satu per satu jauh lebih lambat akibat cache miss CPU dibanding `List<T>`.

| Struktur data | Pola akses utama | Operasi sisip atau hapus | Jaminan urutan | Kegunaan utama di backend |
| :--- | :--- | :--- | :--- | :--- |
| `T[]` / `T[,]` | Indeks `O(1)` | Ukuran tetap | Ya (berbasis indeks) | Buffer I/O, matriks koordinat tetap, array konstanta |
| `List<T>` | Indeks `O(1)`, cari `O(n)` | Akhir `O(1)` amortisasi, tengah `O(n)` | Ya (urutan sisip) | Daftar DTO API, agregasi hasil batch kecil–menengah |
| `Dictionary<K, V>` | Key `O(1)` rata-rata | `O(1)` rata-rata | Tidak dijamin untuk diandalkan | Indeks lookup SKU, agregasi grup berdasarkan ID |
| `HashSet<T>` | Cek anggota `O(1)` rata-rata | `O(1)` rata-rata | Tidak dijamin | Deduplikasi ID batch, filter allowlist, irisan izin |
| `Queue<T>` | Intip kepala `O(1)` | `Enqueue` / `TryDequeue` `O(1)` | FIFO ketat | Antrean order lokal, buffer worker in-memory |
| `Stack<T>` | Intip puncak `O(1)` | `Push` / `TryPop` `O(1)` | LIFO ketat | Riwayat undo aksi, evaluasi ekspresi, traversal iteratif |
| `LinkedList<T>` | Cari nilai `O(n)` | Di posisi node `O(1)` | Ya (berantai) | Cache LRU custom atau sisipan tengah dengan node dipegang |

> [!WARNING]
> **Jebakan:** Mengandalkan urutan iterasi `Dictionary<TKey, TValue>` atau `HashSet<T>` untuk logika bisnis adalah bug tersembunyi. Meskipun penghapusan diikuti penambahan baru kadang tampak mempertahankan celah slot internal, implementasi hash table bebas mengubah tata letak atau melakukan rehash ketika jumlah collision melewati ambang keamanan HashDoS. Jika urutan terurut mutlak dibutuhkan oleh kontrak API, pakailah `SortedDictionary<TKey, TValue>`, `SortedSet<T>`, atau urutkan hasilnya di akhir saat serialisasi.

### Kontrak IEnumerable vs ICollection vs IList dan jebakan multiple enumeration

Di C#, membedakan tipe parameter dan tipe kembalian interface jauh lebih menentukan kesehatan arsitektur modul dibanding sekadar memilih class konkretnya. Pohon interface utama di .NET memisahkan kemampuan iterasi dari kemampuan melihat ukuran, akses indeks, serta hak mutasi:

- **`IEnumerable<T>`** berada di puncak teratas sebagai kontrak paling longgar: hanya menjanjikan "nilai bisa dibaca maju satu per satu via `foreach`". `IEnumerable<T>` tidak menjamin data sudah berada di memori! Ia bisa membungkus metode `yield return`, stream jaringan, atau query LINQ yang belum dieksekusi ([deferred execution](../../../05-lampiran/glosarium.md#deferred-execution)). Setiap kali kode Anda memanggil `.Count()` lalu disusul `.Any()` atau `foreach` pada `IEnumerable<T>` yang sama, seluruh proses generasi ulang atau pembukaan ulang stream dari awal ikut dieksekusi berkali-kali.
- **`IReadOnlyCollection<T>`** dan **`IReadOnlyList<T>`** merupakan kontrak terbaik untuk tipe kembalian service layer dan DTO baca-saja. Kedua interface ini menjamin data sudah dimaterialisasi (atau setidaknya punya `Count` langsung tanpa iterasi penuh) sekaligus mencegah pemanggil meng-upcast dengan niat memodifikasi isi internal service tanpa izin lewat tipe statisnya.
- **`ICollection<T>`** menambah `Count`, `Contains`, `Add`, `Remove`, dan `Clear`. Gunakan interface ini sebagai parameter method hanya apabila method tersebut memang bertugas memutasi isi keranjang atau batch milik pemanggil.
- **`IList<T>`** mewarisi `ICollection<T>` dan menambahkan indeks acak `this[int index]`, `Insert`, dan `RemoveAt`. Batasi pemakaiannya untuk helper yang memerlukan pengubahan posisi item berdasarkan indeks.

Ringkasan panduan memilih tipe kontrak method di ASP.NET Core: terima parameter selonggar mungkin yang masih memenuhi kebutuhan pembacaan Anda (umumnya `IReadOnlyList<T>` jika butuh indeks atau pemindaian ganda, atau `IEnumerable<T>` jika cuma membaca satu kali lewat satu `foreach`), dan kembalikan tipe konkret baca-saja (`IReadOnlyList<T>` atau array) setelah data dimaterialisasi agar pemanggil tidak memicu query maupun alokasi berulang kali secara diam-diam.

### Immutable collections dan frozen collections di .NET

Pada aplikasi web ASP.NET Core yang melayani ratusan request paralel di thread pool secara bersamaan, membagi `Dictionary<string, decimal>` biasa lintas banyak request sangat berbahaya apabila masih ada thread lain yang bisa memanggil `.Add` atau mengubah isinya tanpa sinkronisasi (berakhir dengan `InvalidOperationException` atau korupsi data internal bucket). .NET modern menawarkan dua kelompok solusi yang masing-masing menukar biaya konstruksi dan mutasi untuk menjamin thread-safety baca:

1. **`System.Collections.Immutable` (`ImmutableArray<T>`, `ImmutableList<T>`, `ImmutableDictionary<TKey, TValue>`)**: dirancang untuk skenario **memelihara beberapa versi snapshot yang terus berevolusi sedikit demi sedikit**. Saat Anda memanggil `.Add(skuBaru)` pada `ImmutableList<string>`, list lama tetap utuh berisi item lamanya sedangkan pemanggil memperoleh referensi snapshot baru yang berbagi sebagian besar node pohon internal (structural sharing) dengan versi sebelumnya. Khusus `ImmutableArray<T>` adalah value type tipis yang membungkus array biasa; nilai `default(ImmutableArray<T>)` memiliki array `null` (`IsDefault == true`), jadi selalu inisialisasi lewat `[]` atau `ImmutableArray<T>.Empty` sebelum memanggil `.Length`.
2. **`System.Collections.Frozen` (`FrozenDictionary<TKey, TValue>`, `FrozenSet<T>`)**: hadir sejak .NET 8 dan matang di .NET 10 sebagai struktur data **write-once, read-many**. Saat `.ToFrozenDictionary(...)` dipanggil sekali ketika aplikasi startup, .NET menganalisis panjang string, karakteristik karakter pembeda, serta distribusi hash seluruh key yang masuk guna menyusun tabel pencarian paling ringkas di memory. Hasilnya, biaya pembangunan awal sedikit lebih lama, namun setiap lookup `TryGetValue` saat melayani ratusan ribu HTTP request jauh lebih cepat daripada `Dictionary<TKey, TValue>` maupun `ImmutableDictionary<TKey, TValue>`, tanpa alokasi, tanpa lock, dan kebal mutasi selamanya.

> [!IMPORTANT]
> **Di production:** Untuk data master yang di-load sekali saat boot ASP.NET Core dan dibaca terus oleh setiap request — misalnya tabel tarif layanan, whitelist domain tenant, konfigurasi kode pajak, atau daftar kode status — konversikan ke `FrozenDictionary<string, T>` atau `FrozenSet<string>` saat registrasi singleton. Hindari `ImmutableDictionary<string, T>` untuk lookup berkecepatan tinggi karena struktur internal AVL tree pada `ImmutableDictionary` membutuhkan beberapa dereferensi pointer (`O(log n)`) yang jauh lebih lambat dari tabel hash rata pada `FrozenDictionary`.

### Pengantar Big-O dan mekanisme memori

[Big-O notation](../../../05-lampiran/glosarium.md#big-o) menggambarkan laju pertumbuhan jumlah langkah operasi atau penggunaan memori terhadap ukuran input `n`, bukan kecepatan absolut untuk 5 item kecil. Memahami order pertumbuhan ini mencegah fitur yang lulus pengujian lokal dengan 10 data berubah menjadi insiden CPU 100% di production saat data membengkak menjadi 100.000 baris:

- **`O(1)` (konstan)**: membaca `array[42]`, `Queue.Enqueue`, `Stack.Push`, serta lookup `Dictionary.TryGetValue` atau `HashSet.Contains` pada kondisi hash normal. Jumlah langkah relatif tetap baik data berisi 10 maupun 1 juta entri.
- **`O(log n)` (logaritmik)**: pencarian biner pada array terurut (`Array.BinarySearch`, `List.BinarySearch`) maupun akses `SortedDictionary` / `SortedSet`. Untuk `1.024` item, pencarian biner paling buruk butuh `11` perbandingan; untuk `1.000.000` item paling buruk hanya sekitar `20` perbandingan.
- **`O(n)` (linear)**: memindai `List.Contains`, `Find`, `RemoveAt(0)`, atau menjumlahkan seluruh isi array. Jika ukuran data berlipat 10x, waktu CPU juga berlipat sekitar 10x.
- **`O(n^2)` (kuadratik)**: jebakan paling umum di kode backend, misalnya melakukan `foreach (var order in 10_000_orders)` lalu di dalamnya memanggil `catalogList.FirstOrDefault(x => x.Sku == order.Sku)` di atas 5.000 SKU (`50.000.000` iterasi untuk satu request!). Ubah inner list ke `Dictionary` atau `HashSet` terlebih dahulu sebelum loop dimulai (`O(n + m)` total), bukan `O(n * m)`!

Di sisi praktis hardware modern, jangan lupakan faktor konstanta cache locality CPU: untuk jumlah elemen sangat kecil (misalnya di bawah 8–12 item), pemindaian linear `O(n)` pada array kontigu atau `SearchValues<T>` sering lebih cepat dibanding menghitung hash di `HashSet<T>`, karena seluruh array muat di dalam satu cache line L1 prosesor. Namun begitu `n` melewati puluhan item dan dicek berulang di dalam loop, struktur berbasis hash segera menang telak secara asimtotik.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada .NET 9–10, `System.Buffers.SearchValues<string>` (ekspansi dari `SearchValues<char>` di .NET 8) mendukung pencarian beberapa string sekaligus — termasuk dengan mode `StringComparison.OrdinalIgnoreCase` — memanfaatkan instruksi vektor SIMD dan algoritma Aho–Corasick internal secara otomatis. Untuk menyaring teks dari daftar kata atau token tetap dalam skenario alokasi nol, `SearchValues.Create(daftar, StringComparison.OrdinalIgnoreCase)` melengkapi `FrozenSet<string>`.

---

## Praktik

Pada bagian ini kita membangun aplikasi kecil di direktori `kode/kelola-koleksi/` untuk menyimulasikan manajemen stok rak, antrean pengerjaan order, jejak undo revisi stok, kontrak koleksi baca-saja, katalog harga beku, serta perbandingan deterministik langkah pencarian Big-O bagi **PT Jati Rekaan Furnitama**. Seluruh program dikompilasi pada target .NET 10 dengan aturan ketat `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`.

Pertama, siapkan file konfigurasi proyek `.csproj` di `kode/kelola-koleksi/KelolaKoleksi.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Belajar.Collections.KelolaKoleksi</RootNamespace>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Selanjutnya, kita tempatkan seluruh logika teruji ke dalam `AnalisKoleksi.cs`. Perhatikan beberapa detail penting yang langsung siap pakai untuk standar production:

1. Format mata uang Rupiah selalu mengunci `CultureInfo.GetCultureInfo("id-ID")` dengan tipe `decimal` agar tidak bergantung pada setting regional komputer atau server kontainer Linux yang berlainan.
2. Semua `HashSet<string>` maupun `FrozenDictionary<string, decimal>` memakai `StringComparer.OrdinalIgnoreCase` eksplisit agar pencarian SKU `"jati-mja-02"` dan `"JATI-MJA-02"` bersifat deterministik tanpa risiko budaya bahasa lokal (seperti kasus Turkish-I).
3. `DemoMultipleEnumeration` menggunakan iterator generator lokal dengan counter agar terlihat konkret perbedaan jumlah pembacaan antara `IEnumerable<string>` (6 kali baca elemen untuk 3 item ketika dihitung `.Count()` lalu `string.Join`) vs materialisasi ke `IReadOnlyList<string>` (cukup 3 kali baca saat inisialisasi).
4. `BandingkanLangkahPencarian` menghitung jumlah langkah aktual perbandingan untuk target item paling terakhir dalam 1.024 SKU sehingga hasilnya deterministik di mesin mana pun saat diuji oleh `uji.ps1`.

```csharp
// File: kelola-koleksi/AnalisKoleksi.cs
using System.Collections.Frozen;
using System.Collections.Immutable;
using System.Globalization;

namespace Belajar.Collections.KelolaKoleksi;

public static class AnalisKoleksi
{
    public static readonly CultureInfo IdCulture = CultureInfo.GetCultureInfo("id-ID");

    public static string FormatRupiah(decimal nilai) =>
        string.Format(IdCulture, "Rp {0:N0}", nilai);

    // 1. Array 1D, multidimensional 2D [baris, kolom], jagged [][], dan collection expression
    public static (int TotalStokRak, string[] GabunganZona) RingkasPetaGudang(
        int[,] stokRak,
        string[][] ruteHarian)
    {
        int total = 0;
        for (int baris = 0; baris < stokRak.GetLength(0); baris++)
        {
            for (int kolom = 0; kolom < stokRak.GetLength(1); kolom++)
            {
                total += stokRak[baris, kolom];
            }
        }

        // Collection expression & spread operator (C# 12+)
        string[] gabungan = [.. ruteHarian[0], .. ruteHarian[1]];
        return (total, gabungan);
    }

    // 2. HashSet untuk deduplikasi dan irisan SKU aktif antar gudang
    public static (IReadOnlyList<string> Unik, IReadOnlyList<string> Irisan) AnalisisSkuGudang(
        IReadOnlyList<string> gudangSemarang,
        IReadOnlyList<string> gudangSurabaya)
    {
        HashSet<string> setSemarang = new(gudangSemarang, StringComparer.OrdinalIgnoreCase);
        HashSet<string> setSurabaya = new(gudangSurabaya, StringComparer.OrdinalIgnoreCase);

        HashSet<string> irisan = new(setSemarang, StringComparer.OrdinalIgnoreCase);
        irisan.IntersectWith(setSurabaya);

        List<string> urutUnik = [.. setSemarang];
        urutUnik.Sort(StringComparer.OrdinalIgnoreCase);

        List<string> urutIrisan = [.. irisan];
        urutIrisan.Sort(StringComparer.OrdinalIgnoreCase);
        return (urutUnik, urutIrisan);
    }

    // 3. Dictionary dengan TryGetValue + FrozenDictionary untuk lookup baca-banyak
    public static FrozenDictionary<string, decimal> BangunKatalogBeku(
        IEnumerable<KeyValuePair<string, decimal>> entriHarga) =>
        entriHarga.ToFrozenDictionary(StringComparer.OrdinalIgnoreCase);

    public static bool TryHitungNilaiOrder(
        FrozenDictionary<string, decimal> katalog,
        string sku,
        int qty,
        out decimal subtotal)
    {
        if (qty <= 0 || !katalog.TryGetValue(sku, out decimal hargaSatuan))
        {
            subtotal = 0m;
            return false;
        }

        subtotal = hargaSatuan * qty;
        return true;
    }

    // 4. Queue (FIFO), Stack (LIFO), dan LinkedList (sisip node tengah)
    public static (IReadOnlyList<string> HasilAntrean, string? RevisiTerakhir, IReadOnlyList<string> JalurFinal)
        SimulasiAlurGudang()
    {
        Queue<string> antreanKirim = new();
        antreanKirim.Enqueue("ORD-101");
        antreanKirim.Enqueue("ORD-102");
        antreanKirim.Enqueue("ORD-103");

        List<string> selesai = new(capacity: 2);
        while (selesai.Count < 2 && antreanKirim.TryDequeue(out string? kode))
        {
            selesai.Add(kode);
        }

        Stack<string> riwayatRevisi = new();
        riwayatRevisi.Push("RAK-A1:+5");
        riwayatRevisi.Push("RAK-B2:-2");
        riwayatRevisi.TryPop(out string? undoTerakhir);

        LinkedList<string> jalurMuat = new(["TRUK-01", "TRUK-02", "TRUK-04"]);
        LinkedListNode<string>? nodeTengah = jalurMuat.Find("TRUK-02");
        if (nodeTengah is not null)
        {
            jalurMuat.AddAfter(nodeTengah, "TRUK-VIP");
        }

        return (selesai, undoTerakhir, [.. jalurMuat]);
    }

    // 5. Jebakan multiple enumeration pada IEnumerable<T> vs IReadOnlyList<T>
    public static (int HitunganDenganEnumerable, int HitunganDenganList) DemoMultipleEnumeration(string[] sumber)
    {
        int panggilEnumerable = 0;
        IEnumerable<string> stream = BacaDenganCounter(() => panggilEnumerable++);
        int count1 = stream.Count();
        int count2 = string.Join(",", stream).Split(',').Length;
        _ = count1 + count2;

        int panggilList = 0;
        IReadOnlyList<string> materi = [.. BacaDenganCounter(() => panggilList++)];
        int countList1 = materi.Count;
        int countList2 = string.Join(",", materi).Split(',').Length;
        _ = countList1 + countList2;

        return (panggilEnumerable, panggilList);

        IEnumerable<string> BacaDenganCounter(Action onRead)
        {
            foreach (string sku in sumber)
            {
                onRead();
                yield return sku;
            }
        }
    }

    // 6. ImmutableList: mutasi menghasilkan snapshot baru tanpa merusak snapshot lama
    public static (ImmutableList<string> SnapshotAwal, ImmutableList<string> SnapshotBaru) TambahSnapshot(
        ImmutableList<string> awal,
        string skuBaru) =>
        (awal, awal.Add(skuBaru));

    // 7. Big-O deterministik: hitung jumlah langkah pencarian tepat
    public static (int LangkahLinear, int LangkahBinary, int LangkahHash) BandingkanLangkahPencarian(
        int ukuranData,
        string targetSku)
    {
        List<string> listTerurut = new(capacity: ukuranData);
        HashSet<string> setHash = new(capacity: ukuranData, StringComparer.Ordinal);
        for (int i = 1; i <= ukuranData; i++)
        {
            string sku = $"JATI-{i:D5}";
            listTerurut.Add(sku);
            setHash.Add(sku);
        }

        int langkahLinear = 0;
        foreach (string sku in listTerurut)
        {
            langkahLinear++;
            if (sku == targetSku)
            {
                break;
            }
        }

        int langkahBinary = 0;
        int kiri = 0;
        int kanan = listTerurut.Count - 1;
        while (kiri <= kanan)
        {
            langkahBinary++;
            int tengah = kiri + (kanan - kiri) / 2;
            int cmp = string.CompareOrdinal(listTerurut[tengah], targetSku);
            if (cmp == 0) break;
            if (cmp < 0) kiri = tengah + 1;
            else kanan = tengah - 1;
        }

        // Hash lookup membandingkan bucket langsung O(1) rata-rata
        int langkahHash = setHash.Contains(targetSku) ? 1 : 0;
        return (langkahLinear, langkahBinary, langkahHash);
    }
}
```

Sekarang kita buat titik masuk aplikasi `Program.cs` yang memanggil ketujuh fungsi di atas dan mencetak hasil verifikasi ke konsol:

```csharp
// File: kelola-koleksi/Program.cs
using System.Collections.Frozen;
using System.Collections.Immutable;
using Belajar.Collections.KelolaKoleksi;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Collections & Struktur Data ===");

// 1. Array 2D rectangular (baris rak x kolom posisi) dan jagged array rute kirim
int[,] stokRakGudang =
{
    { 12, 8, 5 },
    { 10, 4, 9 }
};
string[][] ruteKirim =
[
    ["Semarang-Barat", "Demak"],
    ["Solo", "Klaten", "Yogyakarta"]
];

(int totalRak, string[] semuaRute) = AnalisKoleksi.RingkasPetaGudang(stokRakGudang, ruteKirim);
Console.WriteLine($"Total unit di rak 2x3 = {totalRak}; rute gabungan ({semuaRute.Length}) = {string.Join(", ", semuaRute)}");

// 2. HashSet deduplikasi & irisan antar gudang
string[] skuSemarang = ["JATI-KRS-01", "JATI-MJA-02", "jati-krs-01", "JATI-LMR-03"];
string[] skuSurabaya = ["JATI-MJA-02", "JATI-BUF-04", "JATI-KRS-01"];
(IReadOnlyList<string> unikSemarang, IReadOnlyList<string> irisanSku) =
    AnalisKoleksi.AnalisisSkuGudang(skuSemarang, skuSurabaya);
Console.WriteLine($"Unik Semarang ({unikSemarang.Count}): {string.Join(", ", unikSemarang)}");
Console.WriteLine($"Irisan kedua gudang ({irisanSku.Count}): {string.Join(", ", irisanSku)}");

// 3. FrozenDictionary & TryGetValue aman
FrozenDictionary<string, decimal> katalog = AnalisKoleksi.BangunKatalogBeku(
[
    new("JATI-KRS-01", 850_000m),
    new("JATI-MJA-02", 2_450_000m),
    new("JATI-LMR-03", 5_200_000m)
]);

if (AnalisKoleksi.TryHitungNilaiOrder(katalog, "jati-mja-02", 3, out decimal subtotal))
{
    Console.WriteLine($"Order 3x jati-mja-02 = {AnalisKoleksi.FormatRupiah(subtotal)}");
}

if (!AnalisKoleksi.TryHitungNilaiOrder(katalog, "SKU-TIDAK-ADA", 1, out _))
{
    Console.WriteLine("Lookup SKU-TIDAK-ADA ditolak aman tanpa KeyNotFoundException.");
}

// 4. Queue, Stack, LinkedList
(IReadOnlyList<string> diproses, string? undo, IReadOnlyList<string> jalur) =
    AnalisKoleksi.SimulasiAlurGudang();
Console.WriteLine($"Queue diproses FIFO: {string.Join(" -> ", diproses)} | Stack undo LIFO: {undo}");
Console.WriteLine($"LinkedList jalur truk: {string.Join(" -> ", jalur)}");

// 5. Multiple enumeration IEnumerable vs materi IReadOnlyList
(int iterEnum, int iterList) = AnalisKoleksi.DemoMultipleEnumeration(["SKU-A", "SKU-B", "SKU-C"]);
Console.WriteLine($"Pembacaan sumber (3 item x 2 operasi): IEnumerable={iterEnum} langkah vs IReadOnlyList={iterList} langkah");

// 6. ImmutableList & ImmutableArray snapshot
ImmutableArray<string> zonaBeku = ["A1", "B2"];
ImmutableList<string> snapshot1 = ["JATI-KRS-01", "JATI-MJA-02"];
(ImmutableList<string> awal, ImmutableList<string> baru) = AnalisKoleksi.TambahSnapshot(snapshot1, "JATI-SOFA-05");
Console.WriteLine($"Zona={zonaBeku.Length} | Snapshot awal={awal.Count} item | Snapshot baru={baru.Count} item");

// 7. Perbandingan langkah Big-O (worst case item terakhir dari 1.024 SKU)
(int lLinear, int lBinary, int lHash) = AnalisKoleksi.BandingkanLangkahPencarian(1024, "JATI-01024");
Console.WriteLine($"Big-O 1024 SKU (target terakhir): Linear O(n)={lLinear} langkah, Binary O(log n)={lBinary} langkah, Hash O(1)={lHash} langkah");
```

Jalankan program dengan `dotnet run --project .\kode\kelola-koleksi\KelolaKoleksi.csproj` dari direktori modul ini (atau verifikasi menyeluruh bersama seluruh latihan dengan `pwsh -NoProfile -File .\kode\uji.ps1`). Output persis yang dihasilkan program utama adalah:

```text
=== PT Jati Rekaan Furnitama — Collections & Struktur Data ===
Total unit di rak 2x3 = 48; rute gabungan (5) = Semarang-Barat, Demak, Solo, Klaten, Yogyakarta
Unik Semarang (3): JATI-KRS-01, JATI-LMR-03, JATI-MJA-02
Irisan kedua gudang (2): JATI-KRS-01, JATI-MJA-02
Order 3x jati-mja-02 = Rp 7.350.000
Lookup SKU-TIDAK-ADA ditolak aman tanpa KeyNotFoundException.
Queue diproses FIFO: ORD-101 -> ORD-102 | Stack undo LIFO: RAK-B2:-2
LinkedList jalur truk: TRUK-01 -> TRUK-02 -> TRUK-VIP -> TRUK-04
Pembacaan sumber (3 item x 2 operasi): IEnumerable=6 langkah vs IReadOnlyList=3 langkah
Zona=2 | Snapshot awal=2 item | Snapshot baru=3 item
Big-O 1024 SKU (target terakhir): Linear O(n)=1024 langkah, Binary O(log n)=11 langkah, Hash O(1)=1 langkah
```

Perhatikan keselarasan angka keluarannya: pada array 1.024 item terurut (`indeks 0..1023`), pemindaian linear terhadap target paling belakang membutuhkan tepat 1.024 langkah, pencarian biner membelah ruang pencarian menjadi setengah secara berturut-turut dalam 11 langkah, sedangkan lookup `HashSet<string>` mengakses bucket sasaran dalam 1 operasi hash konstan.

---

## Konvensi & best practice production

1. **Pre-sizing `List<T>`, `Dictionary<TKey, TValue>`, dan `HashSet<T>` saat ukuran sudah diketahui.** Ketika membaca sejumlah baris dari database atau menerima payload array dengan panjang `n`, inisialisasikan `new List<T>(capacity: n)` atau `new Dictionary<string, T>(capacity: n, StringComparer.OrdinalIgnoreCase)`. Menghindari resize internal bertahap memotong setengah hingga dua pertiga alokasi memori sementara pada request padat.
2. **Tentukan `StringComparer` secara eksplisit pada semua collection berkunci string.** Gunakan `StringComparer.Ordinal` (tercepat, perbandingan bit-per-bit yang deterministik) untuk token atau SKU sensitif huruf besar-kecil, atau `StringComparer.OrdinalIgnoreCase` jika pencocokan harus mengabaikan kapitalisasi tanpa terpengaruh aturan kultur OS tempat server berjalan.
3. **Kembalikan `IReadOnlyList<T>`, `IReadOnlyCollection<T>`, atau koleksi beku dari service layer, bukan `List<T>` maupun `IEnumerable<T>` malas.** Mengembalikan `List<T>` mengizinkan pemanggil mengacaukan state internal lewat `.Clear()` atau `.Add()`. Sebaliknya, mengembalikan `IEnumerable<T>` hasil LINQ tanpa `.ToList()` berisiko mengeksekusi ulang query saat pemanggil membaca `.Count()` diikuti loop serialisasi JSON.
4. **Jangan mengembalikan `null` untuk tipe collection — kembalikan collection kosong.** Menggunakan `[]` atau `Array.Empty<T>()` untuk mengembalikan hasil kosong membuat setiap pemanggil langsung aman menjalankan `foreach` dan memeriksa `.Count == 0` tanpa perlu berulang-ulang menulis `if (list is not null)`.
5. **Selalu pakai `TryGetValue`, `TryDequeue`, atau `TryPop` sebelum membaca nilai opsional.** Menggunakan indexer `dict[key]` atau memanggil `queue.Dequeue()` pada antrean yang belum dipastikan terisi berisiko melempar exception di jalur bisnis normal, yang jauh lebih mahal biaya stack trace-nya daripada pengecekan boolean.
6. **Gunakan `FrozenDictionary<TKey, TValue>` dan `FrozenSet<T>` untuk lookup baca-banyak yang di-cache di singleton.** Setiap katalog harga, mapping role ke izin, atau daftar kode wilayah yang tidak berubah selama runtime jauh lebih efisien memakai struktur frozen daripada `Dictionary<TKey, TValue>` biasa maupun `ConcurrentDictionary<TKey, TValue>` yang membayar overhead bucket lock per partisi.
7. **Sertakan `IEqualityComparer<T>` yang konsisten apabila memakai key custom bukan `record`.** Dua object yang dianggap sama di `Equals` wajib mengembalikan nilai `GetHashCode` identik, dan seluruh field pembentuk hash harus immutable (hanya `readonly` atau `init`) agar entri di `Dictionary` maupun `HashSet` tidak pernah hilang bucket-nya.

---

## Kesalahan umum (anti-pattern)

1. **Modifikasi collection di tengah loop `foreach` memicu `InvalidOperationException`.** Setiap enumerator collection mutable di .NET menyimpan nomor versi internal; memanggil `list.Remove(...)` saat sedang mengiterasi `list` langsung menghentikan loop secara paksa. Kumpulkan item yang hendak dihapus ke collection terpisah, gunakan `list.RemoveAll(predicate)`, atau iterasi mundur dengan `for (int i = list.Count - 1; i >= 0; i--)` ketika memang harus memutasi `List<T>`.

```csharp
// Pseudo-code (salah — melempar InvalidOperationException saat runtime)
foreach (string sku in skuAktif)
{
    if (sku.StartsWith("TEMP-", StringComparison.Ordinal))
    {
        skuAktif.Remove(sku);
    }
}
```

2. **Pencocokan silang `O(n^2)` memakai `List.FirstOrDefault` di dalam loop `foreach`.** Pola ini sangat sering lolos pengujian lokal berjumlah 20 order, tetapi langsung menghabiskan CPU worker saat menimpa data ribuan baris pesanan dengan ribuan SKU katalog. Selalu bangun `Dictionary` atau `HashSet` sekali di luar loop terlebih dahulu.

```csharp
// Pseudo-code (salah — kompleksitas O(n * m) di dalam jalur panas endpoint)
foreach (var itemOrder in daftarOrder)
{
    var harga = katalogList.FirstOrDefault(x => x.Sku == itemOrder.Sku)?.Harga ?? 0m;
    total += harga * itemOrder.Qty;
}
```

3. **Memakai `.ToList()` diikuti `.RemoveAt(0)` sebagai queue tiruan.** Menghapus indeks `0` di `List<T>` menggeser semua item di belakangnya satu slot ke kiri, mengubah pekerjaan `n` item menjadi `O(n^2)`. Pakai `Queue<T>` dengan `Enqueue` dan `TryDequeue` yang benar-benar `O(1)`.
4. **Menyimpan `ImmutableArray<T>` yang tidak diinisialisasi sebagai field atau properti.** Berbeda dengan array maupun `List<T>` yang berupa reference type, `ImmutableArray<T>` adalah struct yang array internalnya bernilai `null` ketika masih default; mengakses `.Length` pada `default(ImmutableArray<string>)` memicu `NullReferenceException`. Pastikan deklarasi selalu diinisialisasi ke `[]` atau `ImmutableArray<string>.Empty`.
5. **Meng-overuse `LinkedList<T>` karena mengira lebih cepat dari `List<T>`.** Di atas kertas penyisipan node tengah adalah `O(1)`, namun operasi `Find()` untuk mencari posisi node itu tetap `O(n)`, dan pointer antar-node tersebar di RAM sehingga merusak hardware prefetcher CPU. Kecuali Anda benar-benar membangun struktur seperti LRU cache yang memetakan node langsung dari `Dictionary`, `List<T>` hampir selalu lebih hemat memori dan lebih cepat.

---

## Di dunia nyata

Dalam aplikasi API **PT Jati Rekaan Furnitama** untuk memproses impor ratusan baris purchase order sekaligus, endpoint menerima payload daftar order berisi SKU yang berpotensi ditulis ganda serta bercampur huruf kapital dan kecil. Layanan terlebih dahulu mengekstrak seluruh SKU unik permintaan ke dalam `HashSet<string>(StringComparer.OrdinalIgnoreCase)`, lalu mengirim satu query `WHERE sku = ANY(@skus)` ke PostgreSQL alih-alih melakukan query berulang N+1 di dalam loop (prinsip query database ini dibahas tuntas di Modul 26 dan Modul 28).

Setelah daftar harga dari database kembali atau dibaca dari singleton `FrozenDictionary<string, decimal>` yang disinkronkan saat startup aplikasi, kalkulator subtotal mencocokkan setiap baris order lewat `TryGetValue` dalam waktu `O(1)` tanpa melempar exception bila ada SKU tidak dikenal — SKU yang tidak ditemukan langsung dikumpulkan ke `List<string>` error validasi untuk dikembalikan serentak sebagai response `400 Bad Request` yang informatif. Sementara itu, antrean pembuatan label pengiriman PDF diserahkan ke `Queue<string>` di belakang `Channel<T>` (yang dibahas pada modul pemrograman asynchronous) agar alur pemrosesan order menjaga urutan FIFO secara adil tanpa mengunci endpoint HTTP terlalu lama.

---

## Latihan

Seluruh latihan di bawah ini berpatokan pada skenario gudang **PT Jati Rekaan Furnitama**. Selesaikan terlebih dahulu di proyek lokal Anda sebelum membandingkan dengan solusi referensi di direktori `solusi/`, lalu jalankan `pwsh -NoProfile -File .\kode\uji.ps1` untuk memverifikasi kelulusan seluruh pemeriksaan otomatis.

### Latihan 1 · Peta rak 2D, dedup HashSet, dan Dictionary aman

Buat program single-file `solusi/latihan-1/RakDanKatalogGudang.cs` yang membuat matriks `int[,]` `2x3` berisi stok `[10, 6, 4]` dan `[7, 5, 4]`, mendeduplikasi array SKU `["KRS-01", "MJA-02", "krs-01", "LMR-03", "MJA-02"]` memakai `HashSet<string>` dengan comparer `StringComparer.OrdinalIgnoreCase`, lalu menghitung total nilai `2x` `"mja-02"` dari `Dictionary<string, decimal>` ber-culture `id-ID`.

- *Kriteria selesai:* Mengeluarkan tepat `Total unit rak = 36 | SKU unik = 3` dan `Nilai 2x mja-02 = Rp 4.500.000`, serta berjalan mulus via `dotnet run .\solusi\latihan-1\RakDanKatalogGudang.cs`.

### Latihan 2 · Simulasi Queue FIFO, Stack LIFO, dan LinkedList rute

Buat proyek console di `solusi/latihan-2/AntreanDanUndoGudang.csproj` yang menyimulasikan `Queue<string>` berisi `["PO-01", "PO-02", "PO-03"]` dengan menarik 2 order pertama secara FIFO, melakukan `Push` `"REVISI-A"` dan `"REVISI-B"` lalu `TryPop` pada `Stack<string>`, serta menyisipkan `"VIP"` tepat sebelum node `"B"` pada `LinkedList<string>` `["A", "B", "C"]`.

- *Kriteria selesai:* Output mencetak `Antrean FIFO keluar: PO-01, PO-02`, `Undo LIFO: REVISI-B`, dan `Rute final: A -> VIP -> B -> C` dengan nol warning build.

### Latihan 3 · Kontrak interface dan deteksi multiple enumeration

Buat proyek `solusi/latihan-3/KontrakKoleksiDanEnumerasi.csproj` yang membandingkan berapa kali generator `yield return` terpanggil ketika hasilnya dilewatkan sebagai `IEnumerable<string>` (lalu dipanggil `.Count()` dan `.Last()`) vs dimaterialisasi dulu ke `IReadOnlyList<string>` (`[.. BacaStream(...)]`) kemudian diakses `.Count` dan `[^1]`. Sertakan pula method pembantu berparameter `ICollection<string>` untuk menambahkan item unik ke keranjang.

- *Kriteria selesai:* Dengan 4 elemen sumber, output menampilkan tepat `Panggilan sumber IEnumerable=8 kali | IReadOnlyList=4 kali` dan `Mutasi via ICollection berhasil, total=3`.

### Latihan 4 · Katalog FrozenDictionary, ImmutableList, dan uji CLI Big-O

Buat aplikasi CLI `solusi/latihan-4/KatalogBekuDanBigO.csproj` yang menerima argumen integer opsional `N` (default `256`). Jika argumen tidak valid atau `<= 0`, program menulis pesan kesalahan ke `Console.Error` dan keluar dengan exit code `2`. Program membangun `FrozenDictionary<string, decimal>` untuk `"kursi"` (`950_000m`) dan `"meja"` (`2_300_000m`), menguji snapshot `ImmutableList<string>` awal vs `.Add("lemari")`, serta membandingkan jumlah langkah lookup target paling belakang `SKU-{N:D5}` antara `List<string>` linear vs `HashSet<string>` `O(1)`.

- *Kriteria selesai:* Menjalankan `-- 512` mencetak `Tarif kursi: Rp 950.000 | Snapshot awal=2, baru=3` dan `N=512 -> List O(n)=512 vs HashSet O(1)=1`; menjalankan `-- 0` keluar dengan kode status `2`.

---

## Ringkasan

- Gunakan **array 1D/2D atau jagged array** untuk ukuran tetap serta performa cache CPU tinggi; gunakan **collection expression `[.. a, .. b]`** untuk konstruksi maupun penggabungan ringkas.
- Pilih struktur `System.Collections.Generic` berdasarkan kebutuhan operasi dominan: `List<T>` untuk daftar terurut dan akses indeks, `Dictionary<K, V>` dan `HashSet<T>` untuk lookup/deduplikasi `O(1)` dengan `StringComparer` eksplisit, `Queue<T>` dan `Stack<T>` untuk antrean FIFO serta tumpukan LIFO.
- Kembalikan **`IReadOnlyList<T>`** atau collection kosong `[]` daripada `IEnumerable<T>` malas atau `null` guna menghindari bug multiple enumeration dan `NullReferenceException`.
- Untuk konfigurasi dan katalog baca-banyak pada singleton ASP.NET Core, pilih **`FrozenDictionary<TKey, TValue>` / `FrozenSet<T>`**, sedangkan untuk versi snapshot bertahap pakai **`ImmutableList<T>` / `ImmutableArray<T>`**.
- Hindari jebakan **`O(n^2)`** seperti pencarian linear `FirstOrDefault` di dalam loop atau `List.RemoveAt(0)` berulang dengan selalu memindai kompleksitas Big-O sebelum kode naik ke production.

---

## Referensi resmi

- [Collections and Data Structures (.NET Docs)](https://learn.microsoft.com/en-us/dotnet/standard/collections/)
- [Thread-Safe and Immutable Collections (.NET Docs)](https://learn.microsoft.com/en-us/dotnet/standard/collections/thread-safe/)
- [FrozenDictionary&lt;TKey, TValue&gt; Class (.NET API Reference)](https://learn.microsoft.com/en-us/dotnet/api/system.collections.frozen.frozendictionary-2)
- [Collection expressions (C# Language Reference)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/collection-expressions)
- [Choosing a StringComparison (Best Practices)](https://learn.microsoft.com/en-us/dotnet/standard/base-types/best-practices-strings#specifying-string-comparisons-explicitly)

---

← [04 · Method & function](../04-method-dan-function/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [06 · String, tanggal-waktu, angka & uang](../06-string-tanggal-waktu-angka-dan-uang/README.md) →
