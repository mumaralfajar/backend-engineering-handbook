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
