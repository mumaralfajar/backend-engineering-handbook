using System.Globalization;

ProdukBaru item = new()
{
    Kode = "KRS-01",
    Harga = 750_000m
};

bool tolakNegatif = false;
try
{
    item.Harga = -500m;
}
catch (ArgumentOutOfRangeException)
{
    tolakNegatif = true;
}

Console.WriteLine(string.Format(
    CultureInfo.GetCultureInfo("id-ID"),
    "Produk={0} | Harga=Rp {1:N0} | Tolak={2}",
    item.Kode,
    item.Harga,
    tolakNegatif));

sealed class ProdukBaru
{
    public required string Kode { get; init; }

    public decimal Harga
    {
        get => field;
        set => field = value < 0m
            ? throw new ArgumentOutOfRangeException(nameof(value), "Harga tidak boleh negatif.")
            : value;
    }
}
