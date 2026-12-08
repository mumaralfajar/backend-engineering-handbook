using System.Globalization;

namespace Belajar.ControlFlow.Latihan3;

public static class Program
{
    public static string EvaluasiDiskonDiler(string? statusDiler, int qty, decimal totalBelanja, bool bayarTunai)
    {
        // Guard clauses meratakan logika tanpa 4 level if bersarang
        if (string.IsNullOrWhiteSpace(statusDiler) || statusDiler.Equals("SUSPENDED", StringComparison.OrdinalIgnoreCase))
        {
            return "DITOLAK: diler tidak aktif atau disuspend.";
        }
        if (qty < 5)
        {
            return "TANPA_DISKON: pembelian di bawah 5 unit.";
        }
        if (totalBelanja < 5_000_000m)
        {
            return "DISKON_5_PERSEN";
        }
        if (!bayarTunai)
        {
            return "DISKON_10_PERSEN_TEMPO";
        }

        return "DISKON_15_PERSEN_TUNAI";
    }

    public static int Main(string[] args)
    {
        if (args.Length < 4)
        {
            Console.WriteLine(EvaluasiDiskonDiler("AKTIF", 8, 7_500_000m, true));
            return 0;
        }

        string status = args[0];
        if (!int.TryParse(args[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out int qty) ||
            !decimal.TryParse(args[2], NumberStyles.Number, CultureInfo.InvariantCulture, out decimal total) ||
            !bool.TryParse(args[3], out bool tunai))
        {
            Console.Error.WriteLine("Error: argumen harus <status> <qty_int> <total_decimal> <tunai_bool>.");
            return 1;
        }

        string hasil = EvaluasiDiskonDiler(status, qty, total, tunai);
        Console.WriteLine(hasil);
        return hasil.StartsWith("DITOLAK", StringComparison.Ordinal) ? 2 : 0;
    }
}
