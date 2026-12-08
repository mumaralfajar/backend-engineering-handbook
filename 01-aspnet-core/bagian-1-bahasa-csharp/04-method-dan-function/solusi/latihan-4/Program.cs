using System.Globalization;

namespace Belajar.MethodDanFunction.Latihan4;

public sealed record SimpulBom(string Kode, string Nama, int Qty, decimal BiayaProses, params SimpulBom[] Anak);

public static class Program
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public static (decimal TotalBiaya, int TotalKomponen) AgregasiBom(
        SimpulBom node,
        int kedalaman = 0,
        int maksKedalaman = 8)
    {
        if (kedalaman > maksKedalaman)
        {
            throw new InvalidOperationException($"Kedalaman BOM melewati batas maksimal {maksKedalaman}.");
        }

        // Base case alami: jika node.Anak kosong, loop foreach dilewati 0 kali.
        decimal totalBiayaAnak = 0m;
        int totalJumlahAnak = 0;

        foreach (SimpulBom anak in node.Anak)
        {
            var hasilAnak = AgregasiBom(anak, kedalaman + 1, maksKedalaman);
            totalBiayaAnak += hasilAnak.TotalBiaya;
            totalJumlahAnak += hasilAnak.TotalKomponen;
        }

        decimal biayaTotalNode = node.Qty * (node.BiayaProses + totalBiayaAnak);
        int jumlahTotalNode = node.Qty * (1 + totalJumlahAnak);
        return (biayaTotalNode, jumlahTotalNode);
    }

    public static int Main(string[] args)
    {
        int maksKedalaman = 8;
        if (args.Length > 0 && (!int.TryParse(args[0], NumberStyles.Integer, CultureInfo.InvariantCulture, out maksKedalaman) || maksKedalaman < 0))
        {
            Console.Error.WriteLine("Error: argumen batas kedalaman harus integer >= 0.");
            return 1;
        }

        var lemariJati = new SimpulBom(
            "PRD-LM3", "Lemari Jati 3 Pintu", 1, 500_000m,
            new SimpulBom("SUB-RNG", "Rangka Utama", 1, 900_000m,
                new SimpulBom("KMP-TIANG", "Tiang Jati Solid", 4, 150_000m)),
            new SimpulBom("SUB-PNT", "Daun Pintu Ukir", 3, 250_000m,
                new SimpulBom("KMP-ENGSEL", "Engsel Kuningan", 2, 35_000m)));

        try
        {
            var (biaya, komponen) = AgregasiBom(lemariJati, maksKedalaman: maksKedalaman);
            Console.WriteLine($"BOM '{lemariJati.Nama}': {komponen} node komponen | Biaya {biaya.ToString("C0", BudayaId)}");
            return 0;
        }
        catch (InvalidOperationException ex)
        {
            Console.Error.WriteLine($"Ditolak: {ex.Message}");
            return 2;
        }
    }
}
