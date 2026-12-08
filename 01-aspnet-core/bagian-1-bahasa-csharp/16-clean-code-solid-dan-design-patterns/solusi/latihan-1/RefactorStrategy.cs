IStrategiPotongan aturan = args.Length > 0 && args[0] == "GROSIR"
    ? new PotonganGrosir()
    : new PotonganStandar();

decimal hasil = HitungTotalAkhir(2_000_000m, aturan);
Console.WriteLine($"STRATEGY_OK | {aturan.Nama}={hasil}");

static decimal HitungTotalAkhir(decimal subtotal, IStrategiPotongan strategi)
    => subtotal - strategi.Hitung(subtotal);

internal interface IStrategiPotongan
{
    string Nama { get; }
    decimal Hitung(decimal subtotal);
}

internal sealed class PotonganStandar : IStrategiPotongan
{
    public string Nama => "STANDAR";
    public decimal Hitung(decimal subtotal) => 0m;
}

internal sealed class PotonganGrosir : IStrategiPotongan
{
    public string Nama => "GROSIR";
    public decimal Hitung(decimal subtotal) => subtotal * 0.15m;
}
