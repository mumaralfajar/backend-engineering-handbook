using System;
using System.Collections.Generic;
using System.Diagnostics.CodeAnalysis;

internal static class Program
{
    private static bool CobaAmbilLabel(
        Dictionary<string, string> peta,
        string? kode,
        [NotNullWhen(true)] out string? label)
    {
        if (string.IsNullOrWhiteSpace(kode))
        {
            label = null;
            return false;
        }
        return peta.TryGetValue(kode, out label);
    }

    private static decimal TerapkanDiskon(decimal harga, decimal? diskonPersen)
    {
        decimal persen = diskonPersen ?? 0m;
        return harga * (1m - (persen / 100m));
    }

    private static void Main()
    {
        var peta = new Dictionary<string, string> { ["MJ-01"] = "Meja Makan 6 Kursi" };
        string hasil = CobaAmbilLabel(peta, "MJ-01", out var label)
            ? label.ToUpperInvariant()
            : "TIDAK_ADA";
        decimal total = TerapkanDiskon(2_000_000m, null);
        Console.WriteLine($"NotNullWhen={hasil} | HargaNullDiskon={total:F0}");
    }
}
