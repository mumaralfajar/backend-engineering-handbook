using System.Globalization;

namespace Belajar.ControlFlow.Latihan2;

internal sealed record BarisPo(string KodePo, decimal NilaiRupiah, bool Dibatalkan);

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static int Main(string[] args)
    {
        decimal anggaranMaks = 5_000_000m;
        if (args.Length > 0 && !decimal.TryParse(args[0], NumberStyles.Number, CultureInfo.InvariantCulture, out anggaranMaks))
        {
            Console.Error.WriteLine("Error: anggaran maksimal harus berupa angka desimal.");
            return 1;
        }

        var antrean = new List<BarisPo>
        {
            new("PO-JPR-01", 1_500_000m, false),
            new("PO-JPR-02", 2_000_000m, true),  // dibatalkan -> continue
            new("PO-JPR-03", 2_200_000m, false),
            new("PO-JPR-04", 2_000_000m, false), // melampaui anggaran 5 juta -> break
            new("PO-JPR-05", 400_000m, false),
        };

        decimal totalTerpakai = 0m;
        int diproses = 0;

        foreach (BarisPo po in antrean)
        {
            if (po.Dibatalkan)
            {
                Console.WriteLine($"[LEWATI] {po.KodePo} berstatus batal.");
                continue;
            }
            if (totalTerpakai + po.NilaiRupiah > anggaranMaks)
            {
                Console.WriteLine($"[BERHENTI] {po.KodePo} melebihi sisa anggaran.");
                break;
            }
            totalTerpakai += po.NilaiRupiah;
            diproses++;
            Console.WriteLine($"[PROSES] {po.KodePo}: {po.NilaiRupiah.ToString("C0", BudayaId)}");
        }

        Console.WriteLine($"Total PO diproses: {diproses} | Total nilai: {totalTerpakai.ToString("C0", BudayaId)}");
        return 0;
    }
}
