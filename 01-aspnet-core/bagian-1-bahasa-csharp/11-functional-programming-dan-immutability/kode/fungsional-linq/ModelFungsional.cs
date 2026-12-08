// File: fungsional-linq/ModelFungsional.cs
using System.Collections.Immutable;
using System.Globalization;

namespace Belajar.Fungsional.FungsionalLinq;

// 1. Custom delegate sebagai tipe kontrak fungsi bernama
public delegate decimal AturanDiskonGudang(ItemKatalog item, int jumlahOrder);

// 2. Record immutable dengan koleksi ImmutableList & with expression non-destruktif
public sealed record ItemKatalog(
    string Sku,
    string Kategori,
    decimal HargaSatuan,
    int StokTersedia,
    ImmutableList<string> Tag);

public sealed record RingkasanKategori(string Kategori, int JumlahSku, decimal NilaiPersediaan);

// 3. Extension methods statis untuk merangkai pipeline fungsional yang bersih dibaca
public static class EkstensiKatalogGudang
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static IEnumerable<ItemKatalog> HanyaTersedia(this IEnumerable<ItemKatalog> sumber) =>
        sumber.Where(item => item.StokTersedia > 0);

    public static string FormatRupiah(this decimal nominal) =>
        string.Format(BudayaId, "Rp {0:N0}", nominal);

    public static ImmutableList<ItemKatalog> NaikkanStokNonDestruktif(
        this ImmutableList<ItemKatalog> sumber,
        string sku,
        int tambahan) =>
        sumber.Select(item =>
            string.Equals(item.Sku, sku, StringComparison.OrdinalIgnoreCase)
                ? item with { StokTersedia = item.StokTersedia + tambahan }
                : item).ToImmutableList();
}

public static class KalkulatorFungsionalGudang
{
    // Pure function: keluaran hanya bergantung pada argumen tanpa mutasi state luar
    public static decimal HitungSubtotalSetelahDiskon(
        ItemKatalog item,
        int jumlahOrder,
        AturanDiskonGudang aturan)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(jumlahOrder);
        decimal kotor = item.HargaSatuan * jumlahOrder;
        decimal potongan = aturan(item, jumlahOrder);
        return Math.Max(0m, kotor - potongan);
    }

    // Higher-order function mengembalikan lambda Func<decimal, decimal>
    public static Func<ItemKatalog, bool> BuatFilterKategoriDanHargaMinimal(
        string kategori,
        decimal hargaMinimal) =>
        item => string.Equals(item.Kategori, kategori, StringComparison.OrdinalIgnoreCase)
                && item.HargaSatuan >= hargaMinimal;
}
