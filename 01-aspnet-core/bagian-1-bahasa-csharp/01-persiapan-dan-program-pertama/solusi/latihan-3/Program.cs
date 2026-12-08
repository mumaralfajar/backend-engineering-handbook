// File: solusi/latihan-3/Program.cs

namespace Belajar.SolusiLatihan3;

internal static class Program
{
    private static int Main(string[] args)
    {
        string? filterKode = args.Length > 0 ? args[0].Trim().ToUpperInvariant() : null;
        var daftar = InventarisKantor.AmbilSemua();

        var zonaWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        var waktuWib = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, zonaWib);

        int ditemukan = 0;
        Console.WriteLine($"Snapshot Gudang ({waktuWib:yyyy-MM-dd HH:mm} WIB):");

        foreach (var g in daftar)
        {
            if (filterKode is not null && g.Kode != filterKode)
            {
                continue;
            }
            ditemukan++;
            Console.WriteLine($"- {g.Kode} ({g.Kota}): {g.TotalUnit} unit, nilai Rp {g.NilaiPersediaan:N0}");
        }

        if (ditemukan == 0)
        {
            Console.Error.WriteLine($"Gudang dengan kode '{filterKode}' tidak ditemukan.");
            return 1;
        }

        return 0;
    }
}
