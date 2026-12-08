using System;
using System.Collections.Generic;
using System.Globalization;

if (args.Length < 1)
{
    Console.Error.WriteLine("Pemakaian: <sku> [diskonPersen]");
    return 2;
}

var katalog = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase)
{
    ["KRS-01"] = 1_500_000m,
    ["MJ-02"] = 3_200_000m,
};

if (!katalog.TryGetValue(args[0], out decimal hargaDasar))
{
    Console.Error.WriteLine($"SKU_TIDAK_ADA={args[0]}");
    return 2;
}

decimal? diskon = null;
if (args.Length >= 2)
{
    if (!decimal.TryParse(args[1], NumberStyles.Number, CultureInfo.InvariantCulture, out decimal parsed) || parsed is < 0m or > 50m)
    {
        Console.Error.WriteLine("DISKON_INVALID");
        return 2;
    }
    diskon = parsed;
}

decimal bersih = hargaDasar * (1m - ((diskon ?? 0m) / 100m));
Console.WriteLine(string.Format(CultureInfo.InvariantCulture, "HARGA_AKHIR={0:F0}", bersih));
return 0;
