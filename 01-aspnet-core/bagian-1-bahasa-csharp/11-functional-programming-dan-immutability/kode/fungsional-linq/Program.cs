// File: fungsional-linq/Program.cs
using System.Collections.Immutable;
using Belajar.Fungsional.FungsionalLinq;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Functional & Immutability C# ===");

// 1. Immutable record, ImmutableList, dan 'with' expression
var itemAwal = new ItemKatalog(
    "KRS-JTI",
    "Kursi",
    1_200_000m,
    5,
    ["Jati", "Indoor"]);

var itemPromo = itemAwal with
{
    HargaSatuan = 1_050_000m,
    Tag = itemAwal.Tag.Add("Promo")
};
Console.WriteLine(
    $"ImmutableWith: awal={itemAwal.HargaSatuan.FormatRupiah()} tag={itemAwal.Tag.Count} | " +
    $"baru={itemPromo.HargaSatuan.FormatRupiah()} tag={itemPromo.Tag.Count}");

// 2. Delegate, Func, Action, dan Lambda (pure calculation)
AturanDiskonGudang diskonGrosir = (item, qty) => qty >= 10 ? item.HargaSatuan * qty * 0.1m : 0m;
Func<ItemKatalog, bool> filterKursiMahal = KalkulatorFungsionalGudang.BuatFilterKategoriDanHargaMinimal("Kursi", 1_000_000m);
var catatanLog = new List<string>();
Action<string> catatAudit = pesan => catatanLog.Add(pesan);

decimal bersih = KalkulatorFungsionalGudang.HitungSubtotalSetelahDiskon(itemAwal, 10, diskonGrosir);
catatAudit($"GROSIR_10={bersih.FormatRupiah()}");
Console.WriteLine($"DelegateFuncAction: {catatanLog[0]} | cocokFilter={filterKursiMahal(itemAwal)}");

// 3. Deferred Execution LINQ: query didefinisikan dulu, dieksekusi tiap kali diiterasi!
var sumberDinamis = new List<ItemKatalog>
{
    itemAwal,
    new("MJ-01", "Meja", 3_000_000m, 0, ["Jati"]),
    new("KRS-ROT", "Kursi", 850_000m, 4, ["Rotan"])
};

int jumlahEvaluasiPredikat = 0;
IEnumerable<string> queryMethod = sumberDinamis
    .HanyaTersedia()
    .Where(x =>
    {
        jumlahEvaluasiPredikat++;
        return x.Kategori == "Kursi";
    })
    .OrderByDescending(x => x.HargaSatuan)
    .Select(x => $"{x.Sku}:{x.HargaSatuan.FormatRupiah()}");

// Query query-syntax ekuivalen untuk agregasi ringkasan
var ringkasanQuerySyntax =
    from item in sumberDinamis
    where item.StokTersedia > 0
    group item by item.Kategori into g
    orderby g.Key
    select new RingkasanKategori(
        g.Key,
        g.Count(),
        g.Sum(i => i.HargaSatuan * i.StokTersedia));

Console.WriteLine($"DeferredSebelumIterasi: hit={jumlahEvaluasiPredikat}");
sumberDinamis.Add(new ItemKatalog("KRS-BAR", "Kursi", 1_600_000m, 2, ["Jati"]));
var hasilMaterialisasi = queryMethod.ToList(); // Baru dieksekusi sekarang dengan data terbaru!
int hitSetelahToList = jumlahEvaluasiPredikat;
var kedua = hasilMaterialisasi.Count; // Tidak mengulang evaluasi predikat!
Console.WriteLine(
    $"DeferredSesudahToList: hit={hitSetelahToList} | top={hasilMaterialisasi[0]} | jumlah={kedua} | grup={ringkasanQuerySyntax.Count()}");
