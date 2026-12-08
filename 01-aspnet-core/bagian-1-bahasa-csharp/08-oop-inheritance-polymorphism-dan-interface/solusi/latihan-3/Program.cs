using System.Globalization;

OrderService svc = new(new TarifFlatJawa());
decimal total = svc.HitungTotal(6m);

HashSet<NomorResi> set = [new NomorResi("jkt", "99"), new NomorResi("JKT", "99")];
Console.WriteLine(string.Format(
    CultureInfo.GetCultureInfo("id-ID"),
    "TotalKomposisi=Rp {0:N0} | SetUnik={1} | ToString={2}",
    total,
    set.Count,
    set.First()));

interface ITarif { decimal Hitung(decimal kg); }
sealed class TarifFlatJawa : ITarif { public decimal Hitung(decimal kg) => kg * 30_000m; }
sealed class OrderService(ITarif tarif) { public decimal HitungTotal(decimal kg) => tarif.Hitung(kg); }

sealed class NomorResi(string cabang, string urut) : IEquatable<NomorResi>
{
    public string Cabang { get; } = cabang.ToUpperInvariant();
    public string Urut { get; } = urut;
    public bool Equals(NomorResi? other) => other is not null && Cabang == other.Cabang && Urut == other.Urut;
    public override bool Equals(object? obj) => Equals(obj as NomorResi);
    public override int GetHashCode() => HashCode.Combine(Cabang, Urut);
    public override string ToString() => $"{Cabang}-{Urut}";
}
