var faktur = new PembentukFaktur()
    .DenganNomor("INV-10")
    .Total(500_000m)
    .Bangun();

bool sama = ReferenceEquals(KonfigurasiTunggal.Instans, KonfigurasiTunggal.Instans);
Console.WriteLine($"CREATIONAL_OK | {faktur.Nomor}={faktur.Nominal} | SingletonSame={sama}");

internal sealed record FakturSimple(string Nomor, decimal Nominal);

internal sealed class PembentukFaktur
{
    private string _no = "";
    private decimal _nom;
    public PembentukFaktur DenganNomor(string no) { _no = no; return this; }
    public PembentukFaktur Total(decimal nom) { _nom = nom; return this; }
    public FakturSimple Bangun() => new(_no, _nom);
}

internal sealed class KonfigurasiTunggal
{
    private static readonly Lazy<KonfigurasiTunggal> Pembuat = new(() => new KonfigurasiTunggal());
    private KonfigurasiTunggal() {}
    public static KonfigurasiTunggal Instans => Pembuat.Value;
}
