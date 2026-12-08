using System.Globalization;

if (args.Length < 2 || !int.TryParse(args[1], CultureInfo.InvariantCulture, out int qty))
{
    Console.Error.WriteLine("Pemakaian: <SKU> <qty>");
    return 2;
}

Dictionary<string, (int Stok, decimal Harga)> stok = new(StringComparer.OrdinalIgnoreCase)
{
    ["JATI-KRS-01"] = (Stok: 10, Harga: 850_000m)
};

HasilCek res = Ambil(stok, args[0], qty);
if (!res.Ok)
{
    Console.Error.WriteLine($"GAGAL kode={res.KodeError}");
    return 2;
}

Console.WriteLine($"SUKSES total={res.Total:0}");
return 0;

static HasilCek Ambil(Dictionary<string, (int Stok, decimal Harga)> db, string sku, int qty)
{
    if (qty <= 0) return new(false, 0m, "QTY_INVALID");
    if (!db.TryGetValue(sku.Trim(), out var info)) return new(false, 0m, "SKU_TIDAK_DITEMUKAN");
    if (info.Stok < qty) return new(false, 0m, "STOK_KURANG");
    return new(true, info.Harga * qty, null);
}

readonly record struct HasilCek(bool Ok, decimal Total, string? KodeError);
