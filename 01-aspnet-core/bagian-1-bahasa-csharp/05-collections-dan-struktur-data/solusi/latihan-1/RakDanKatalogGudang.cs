using System.Globalization;

CultureInfo idCulture = CultureInfo.GetCultureInfo("id-ID");

int[,] rakGudang =
{
    { 10, 6, 4 },
    { 7, 5, 4 }
};

int totalUnit = 0;
foreach (int stok in rakGudang)
{
    totalUnit += stok;
}

string[] inputSku = ["KRS-01", "MJA-02", "krs-01", "LMR-03", "MJA-02"];
HashSet<string> skuUnik = new(inputSku, StringComparer.OrdinalIgnoreCase);

Dictionary<string, decimal> harga = new(StringComparer.OrdinalIgnoreCase)
{
    ["KRS-01"] = 750_000m,
    ["MJA-02"] = 2_250_000m,
    ["LMR-03"] = 4_800_000m
};

decimal totalOrder = harga.TryGetValue("mja-02", out decimal nilaiSatuan)
    ? nilaiSatuan * 2
    : 0m;

Console.WriteLine($"Total unit rak = {totalUnit} | SKU unik = {skuUnik.Count}");
Console.WriteLine(string.Format(idCulture, "Nilai 2x mja-02 = Rp {0:N0}", totalOrder));
