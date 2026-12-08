using System;
using System.Collections.Immutable;

public sealed record PaketOrder(string Id, decimal Total, ImmutableList<string> Sku);

internal static class Program
{
    private static void Main()
    {
        var awal = new PaketOrder("ORD-1", 500_000m, ["K-1"]);
        var revisi = awal with { Total = 750_000m, Sku = awal.Sku.Add("M-2") };
        Console.WriteLine($"AwalCount={awal.Sku.Count}:{awal.Total:F0} | RevisiCount={revisi.Sku.Count}:{revisi.Total:F0}");
    }
}
