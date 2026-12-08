using System;
using System.Collections.Generic;

internal sealed class ProfilCabang
{
    public required string Kode { get; init; }
}

internal static class Program
{
    private static void Main()
    {
        var p = new ProfilCabang { Kode = "BDG-01" };
        List<string> a = ["KRS", "MJ"];
        List<string> b = ["LMR"];
        string[] gabung = [.. a, .. b, "RAK"];
        string raw = $$"""{"kode":"{{p.Kode}}","total":{{gabung.Length}}}""";
        Console.WriteLine(raw);
    }
}
