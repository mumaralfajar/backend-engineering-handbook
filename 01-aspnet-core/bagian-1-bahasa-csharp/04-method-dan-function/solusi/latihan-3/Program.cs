using System.Globalization;

namespace Belajar.MethodDanFunction.Latihan3;

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    // Overload 1: diskon nominal langsung
    public static decimal HitungHargaAkhir(decimal harga, decimal diskonNominal)
    {
        static void PastikanNonNegatif(decimal nilai, string nama)
        {
            if (nilai < 0m) throw new ArgumentOutOfRangeException(nama);
        }

        PastikanNonNegatif(harga, nameof(harga));
        PastikanNonNegatif(diskonNominal, nameof(diskonNominal));
        return Math.Max(0m, harga - diskonNominal);
    }

    // Overload 2: diskon berdasarkan jumlah persentase integer + tambahan kupon opsional
    public static decimal HitungHargaAkhir(decimal harga, int diskonPersen, decimal kuponTambahan = 0m)
    {
        static decimal PotongPersen(decimal dasar, int pct) =>
            Math.Round(dasar * (pct / 100m), 0, MidpointRounding.AwayFromZero);

        if (harga < 0m || diskonPersen < 0 || diskonPersen > 50 || kuponTambahan < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(diskonPersen));
        }
        decimal setelahPersen = harga - PotongPersen(harga, diskonPersen);
        return Math.Max(0m, setelahPersen - kuponTambahan);
    }

    public static int Main()
    {
        decimal hargaNominal = HitungHargaAkhir(2_000_000m, 250_000m);
        decimal hargaPersen = HitungHargaAkhir(2_000_000m, 15, 50_000m);
        Console.WriteLine($"Overload nominal: {hargaNominal.ToString("C0", BudayaId)}");
        Console.WriteLine($"Overload persen : {hargaPersen.ToString("C0", BudayaId)}");
        return 0;
    }
}
