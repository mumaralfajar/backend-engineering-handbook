// File: solusi/latihan-4/Program.cs
// Exit code: 0 = semua stok aman, 2 = perlu terbitkan PO restock, 1 = argumen tidak valid.

namespace Belajar.SolusiLatihan4;

internal static class Program
{
    private static int Main(string[] args)
    {
        if (!TryParseArgs(args, out string? lokasiFilter, out bool strictMode))
        {
            Console.Error.WriteLine("Pemakaian: dotnet run -- [--gudang <kota>] [--ketat]");
            return 1;
        }

        (string Gudang, string Sku, int Stok, int MinStok, decimal HargaRestock)[] data =
        [
            ("Jepara", "JRF-KYU-01", 8, 10, 450_000m),
            ("Jepara", "JRF-FIN-02", 25, 10, 125_000m),
            ("Surabaya", "JRF-KRS-01", 6, 5, 850_000m),
        ];

        int butuhPo = 0;
        decimal estimasiBiayaPo = 0m;

        foreach (var row in data)
        {
            if (lokasiFilter is not null && !row.Gudang.Equals(lokasiFilter, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (row.Stok < row.MinStok)
            {
                butuhPo++;
                int kurang = row.MinStok - row.Stok;
                decimal biaya = kurang * row.HargaRestock;
                estimasiBiayaPo += biaya;
                Console.WriteLine($"[RESTOCK] {row.Gudang} | {row.Sku} kurang {kurang} unit (estimasi Rp {biaya:N0})");
            }
            else
            {
                Console.WriteLine($"[AMAN]    {row.Gudang} | {row.Sku} stok {row.Stok}/{row.MinStok}");
            }
        }

        Console.WriteLine($"Ringkasan: {butuhPo} item perlu PO, total estimasi Rp {estimasiBiayaPo:N0}");
        return strictMode && butuhPo > 0 ? 2 : 0;
    }

    private static bool TryParseArgs(string[] args, out string? lokasiFilter, out bool strictMode)
    {
        lokasiFilter = null;
        strictMode = false;

        for (int i = 0; i < args.Length; i++)
        {
            if (args[i] == "--ketat")
            {
                strictMode = true;
            }
            else if (args[i] == "--gudang")
            {
                if (i + 1 >= args.Length) return false;
                lokasiFilter = args[++i];
            }
            else
            {
                return false;
            }
        }
        return true;
    }
}
