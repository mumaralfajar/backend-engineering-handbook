using System.Globalization;

ITarifKurir kurir = new KurirLokal();
Console.WriteLine($"DIM Label={kurir.FormatLabel(5m)}");

interface ITarifKurir
{
    string Nama { get; }
    decimal Hitung(decimal kg);
    string FormatLabel(decimal kg) =>
        string.Format(CultureInfo.GetCultureInfo("id-ID"), "{0}: Rp {1:N0}", Nama, Hitung(kg));
}

sealed class KurirLokal : ITarifKurir
{
    public string Nama => "Kurir-Lokal";
    public decimal Hitung(decimal kg) => kg * 15_000m + 20_000m;
}
