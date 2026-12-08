using System.Globalization;

namespace Belajar.Variabel.Latihan2;

public static class Program
{
    public const int TarifPerKilogram = 4500;

    public static int Main(string[] args)
    {
        if (args.Length < 3)
        {
            Console.Error.WriteLine("Pemakaian: KonverterMuatan <sku> <qty_int> <berat_per_unit_kg>");
            return 1;
        }

        string sku = args[0].Trim().ToUpperInvariant();

        if (!int.TryParse(args[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out int qty) || qty <= 0)
        {
            Console.Error.WriteLine($"Error: qty tidak valid ('{args[1]}').");
            return 1;
        }

        if (!decimal.TryParse(args[2], NumberStyles.Number, CultureInfo.InvariantCulture, out decimal beratPerUnitKg) || beratPerUnitKg <= 0m)
        {
            Console.Error.WriteLine($"Error: berat per unit tidak valid ('{args[2]}').");
            return 1;
        }

        try
        {
            decimal totalBeratKg = checked(qty * beratPerUnitKg);
            long totalGram = checked((long)Math.Round(totalBeratKg * 1000m, 0, MidpointRounding.AwayFromZero));
            int beratBulatKg = checked((int)Math.Ceiling(totalBeratKg));
            decimal ongkir = checked((decimal)beratBulatKg * TarifPerKilogram);

            CultureInfo budayaId = CultureInfo.GetCultureInfo("id-ID");
            Console.WriteLine($"SKU          : {sku}");
            Console.WriteLine($"Total Berat  : {totalBeratKg.ToString("F2", CultureInfo.InvariantCulture)} kg ({totalGram.ToString("N0", budayaId)} g)");
            Console.WriteLine($"Berat Tagih  : {beratBulatKg} kg (pembulatan ke atas)");
            Console.WriteLine($"Ongkos Kirim : {ongkir.ToString("C0", budayaId)}");
            return 0;
        }
        catch (OverflowException)
        {
            Console.Error.WriteLine("Error: kapasitas perhitungan muatan melampaui batas tipe numerik.");
            return 2;
        }
    }
}
