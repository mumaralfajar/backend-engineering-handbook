using System.Globalization;

KurirBase reg = new KurirReguler(5m);
KurirBase kilat = new KurirKilat(5m);
CultureInfo id = CultureInfo.GetCultureInfo("id-ID");

Console.WriteLine(string.Format(id, "Reguler=Rp {0:N0} | Kilat=Rp {1:N0}", reg.Total(), kilat.Total()));

abstract class KurirBase(decimal beratKg)
{
    protected decimal BeratKg { get; } = beratKg;
    public abstract decimal OngkosDasar();
    public virtual decimal BiayaAdmin() => 20_000m;
    public decimal Total() => OngkosDasar() + BiayaAdmin();
}

class KurirReguler(decimal beratKg) : KurirBase(beratKg)
{
    public override decimal OngkosDasar() => BeratKg * 20_000m;
}

sealed class KurirKilat(decimal beratKg) : KurirReguler(beratKg)
{
    public override decimal OngkosDasar() => BeratKg * 36_000m;
    public sealed override decimal BiayaAdmin() => 40_000m;
}
