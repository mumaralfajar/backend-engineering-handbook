using System.Globalization;

if (args.Length < 2 || string.IsNullOrWhiteSpace(args[0]) || !int.TryParse(args[1], CultureInfo.InvariantCulture, out int stok))
{
    Console.Error.WriteLine("Pemakaian: <SKU> <stokBilanganBulat>");
    return 2;
}

try
{
    ItemInventori item = new(args[0], stok);
    Console.WriteLine($"INVENTORI_OK sku={item.Sku} stok={item.Stok}");
    return 0;
}
catch (ArgumentException ex)
{
    Console.Error.WriteLine(ex.Message);
    return 2;
}

sealed class ItemInventori
{
    public string Sku { get; }
    public int Stok { get; }

    public ItemInventori(string sku, int stok)
    {
        if (string.IsNullOrWhiteSpace(sku)) throw new ArgumentException("SKU wajib diisi.");
        if (stok < 0) throw new ArgumentOutOfRangeException(nameof(stok), "Stok awal tidak boleh negatif.");
        Sku = sku.Trim().ToUpperInvariant();
        Stok = stok;
    }
}
