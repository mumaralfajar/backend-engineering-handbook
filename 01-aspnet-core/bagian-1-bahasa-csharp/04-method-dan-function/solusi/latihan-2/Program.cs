using System.Globalization;

namespace Belajar.MethodDanFunction.Latihan2;

public readonly record struct DimensiPeti(int PanjangCm, int LebarCm, int TinggiCm);

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static long HitungVolumeCm3(in DimensiPeti peti) =>
        (long)peti.PanjangCm * peti.LebarCm * peti.TinggiCm;

    public static void TerapkanPenyesuaianStok(ref int stokSaatIni, int deltaPerubahan) =>
        stokSaatIni += deltaPerubahan;

    public static bool TryHitungDiskon(decimal subtotal, decimal persen, out decimal nominalDiskon)
    {
        if (subtotal <= 0m || persen < 0m || persen > 50m)
        {
            nominalDiskon = 0m;
            return false;
        }
        nominalDiskon = Math.Round(subtotal * (persen / 100m), 0, MidpointRounding.AwayFromZero);
        return true;
    }

    public static int Main(string[] args)
    {
        var peti = new DimensiPeti(150, 80, 100);
        long volume = HitungVolumeCm3(in peti);
        int stok = 20;
        TerapkanPenyesuaianStok(ref stok, -6);

        decimal persen = args.Length > 0 && decimal.TryParse(args[0], NumberStyles.Number, CultureInfo.InvariantCulture, out decimal p)
            ? p
            : 15m;

        bool valid = TryHitungDiskon(4_000_000m, persen, out decimal diskon);
        Console.WriteLine($"Volume (in)={volume.ToString("N0", BudayaId)} cm3 | Stok (ref)={stok}");
        Console.WriteLine($"TryHitungDiskon (out)={valid}, diskon={diskon.ToString("C0", BudayaId)}");
        return valid ? 0 : 1;
    }
}
