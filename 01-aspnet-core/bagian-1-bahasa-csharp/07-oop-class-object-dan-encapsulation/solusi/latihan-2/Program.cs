GudangMini g = GudangMini.Buat("smg-02", 50);
g.Masuk(35);
bool over = g.Masuk(30);

Console.WriteLine($"Gudang={g.Kode}, Stok={g.Stok}, Overditolak={!over}, TotalInstance={GudangMini.Jumlah}");

sealed class GudangMini(string kode, int kapasitas)
{
    private static int _jumlah;
    private int _stok;

    public string Kode { get; } = kode.Trim().ToUpperInvariant();
    public int Kapasitas { get; } = kapasitas;
    public int Stok => _stok;
    public static int Jumlah => _jumlah;

    public static GudangMini Buat(string kode, int kapasitas)
    {
        _jumlah++;
        return new GudangMini(kode, kapasitas);
    }

    public bool Masuk(int qty)
    {
        if (qty <= 0 || _stok + qty > Kapasitas) return false;
        _stok += qty;
        return true;
    }
}
