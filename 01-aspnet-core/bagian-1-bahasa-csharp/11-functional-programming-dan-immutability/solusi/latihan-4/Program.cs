using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

var katalog = new List<StokItem>
{
    new("KRS-01", "Kursi", 1_200_000m),
    new("KRS-02", "Kursi", 800_000m),
    new("MJ-01", "Meja", 3_000_000m),
};

if (args.Length < 1)
{
    Console.Error.WriteLine("Pemakaian: <kategori>");
    return 2;
}

string kategori = args[0].Trim();
var cocok = katalog.Where(x => string.Equals(x.Kategori, kategori, StringComparison.OrdinalIgnoreCase)).ToList();
if (cocok.Count == 0)
{
    Console.Error.WriteLine($"KATEGORI_KOSONG={kategori}");
    return 2;
}

decimal total = cocok.Sum(x => x.Harga);
Console.WriteLine(string.Format(CultureInfo.InvariantCulture, "LAPORAN_OK jumlah={0} total={1:F0}", cocok.Count, total));
return 0;

public sealed record StokItem(string Sku, string Kategori, decimal Harga);
