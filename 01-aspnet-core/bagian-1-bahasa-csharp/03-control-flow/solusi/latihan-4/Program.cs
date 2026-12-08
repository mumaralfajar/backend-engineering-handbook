using System.Globalization;

namespace Belajar.ControlFlow.Latihan4;

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static decimal HitungTarifPerKg(string zona, decimal beratKg) =>
        (zona.Trim().ToUpperInvariant(), beratKg) switch
        {
            ("JAWA", <= 50m) => 4_000m,
            ("JAWA", > 50m) => 3_500m,
            ("SUMATERA", <= 50m) => 7_500m,
            ("SUMATERA", > 50m) => 6_800m,
            ("KALIMANTAN", _) => 9_500m,
            _ => 0m
        };

    public static int Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        string? rawZona;
        string? rawTotalKg;
        string? rawKapasitasArmada;

        if (args.Length >= 3)
        {
            rawZona = args[0];
            rawTotalKg = args[1];
            rawKapasitasArmada = args[2];
        }
        else
        {
            Console.Write("Zona tujuan (JAWA/SUMATERA/KALIMANTAN): ");
            rawZona = Console.ReadLine();
            Console.Write("Total muatan (kg)                       : ");
            rawTotalKg = Console.ReadLine();
            Console.Write("Kapasitas per truk (kg)                 : ");
            rawKapasitasArmada = Console.ReadLine();
        }

        if (string.IsNullOrWhiteSpace(rawZona))
        {
            Console.Error.WriteLine("Error: zona tujuan wajib diisi.");
            return 1;
        }

        if (!decimal.TryParse(rawTotalKg, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal sisaMuatanKg) || sisaMuatanKg <= 0m)
        {
            Console.Error.WriteLine("Error: total muatan harus > 0.");
            return 1;
        }

        if (!decimal.TryParse(rawKapasitasArmada, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal kapasitasKg) || kapasitasKg <= 0m)
        {
            Console.Error.WriteLine("Error: kapasitas armada harus > 0.");
            return 1;
        }

        decimal tarifPerKg = HitungTarifPerKg(rawZona, sisaMuatanKg);
        if (tarifPerKg <= 0m)
        {
            Console.Error.WriteLine($"Error: zona '{rawZona}' tidak terdaftar di jaringan armada.");
            return 2;
        }

        // Loop while terbatas untuk membagi muatan ke beberapa batch armada
        int batchKe = 0;
        const int maksBatch = 20;
        decimal totalOngkir = 0m;

        while (sisaMuatanKg > 0m)
        {
            batchKe++;
            if (batchKe > maksBatch)
            {
                Console.Error.WriteLine("Error: muatan melebihi batas maksimal 20 armada per surat jalan.");
                return 2;
            }

            decimal muatanArmada = sisaMuatanKg >= kapasitasKg ? kapasitasKg : sisaMuatanKg;
            decimal ongkirBatch = Math.Round(muatanArmada * tarifPerKg, 0, MidpointRounding.AwayFromZero);
            totalOngkir += ongkirBatch;
            sisaMuatanKg -= muatanArmada;

            Console.WriteLine(
                $"Batch #{batchKe}: {muatanArmada.ToString("F1", CultureInfo.InvariantCulture)} kg x {tarifPerKg.ToString("C0", BudayaId)} = {ongkirBatch.ToString("C0", BudayaId)}");
        }

        Console.WriteLine($"Total Armada: {batchKe} | Total Ongkir: {totalOngkir.ToString("C0", BudayaId)}");
        return 0;
    }
}
