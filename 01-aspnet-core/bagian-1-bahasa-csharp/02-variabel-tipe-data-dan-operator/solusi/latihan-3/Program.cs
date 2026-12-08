namespace Belajar.Variabel.Latihan3;

internal struct SlotDimensi
{
    public int PanjangCm;
    public int LebarCm;
}

internal sealed class LabelPengiriman
{
    public readonly string KodeKirim;
    public string? GudangAsal;
    public string? Catatan;

    public LabelPengiriman(string kodeKirim, string? gudangAsal, string? catatan)
    {
        KodeKirim = kodeKirim;
        GudangAsal = gudangAsal;
        Catatan = catatan;
    }
}

public static class Program
{
    public static int Main(string[] args)
    {
        // 1. Value type (struct) menyalin seluruh isi field
        var dimensiAsli = new SlotDimensi { PanjangCm = 200, LebarCm = 90 };
        var dimensiSalinan = dimensiAsli;
        dimensiSalinan.PanjangCm = 240;

        Console.WriteLine($"Value type: asli={dimensiAsli.PanjangCm}cm, salinan={dimensiSalinan.PanjangCm}cm");

        // 2. Reference type (class) menyalin pointer objek di heap
        string? inputGudang = args.Length > 0 && !string.IsNullOrWhiteSpace(args[0]) ? args[0].Trim() : null;
        string? inputCatatan = args.Length > 1 && !string.IsNullOrWhiteSpace(args[1]) ? args[1].Trim() : null;

        var labelUtama = new LabelPengiriman("KRM-JPR-09", inputGudang, inputCatatan);
        var aliasLabel = labelUtama;

        // Operator ??= hanya mengisi jika properti bernilai null
        aliasLabel.GudangAsal ??= "Gudang Jepara Pusat";
        string catatanTampil = aliasLabel.Catatan ?? "Tanpa catatan khusus";
        int? panjangCatatan = labelUtama.Catatan?.Length;

        Console.WriteLine($"Reference type: Kode={labelUtama.KodeKirim}, GudangAsal='{labelUtama.GudangAsal}'");
        Console.WriteLine($"Catatan='{catatanTampil}', PanjangNullable={(panjangCatatan?.ToString() ?? "null")}");
        return 0;
    }
}
