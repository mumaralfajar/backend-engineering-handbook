IPembayaran pembayar = new DekoratorValidasiBayar(new AdaptorGatewayLama(new GatewayLama()));
var fasad = new FasadBayar(pembayar);
Console.WriteLine($"STRUCTURAL_OK | {fasad.Proses("ORD-7", 300_000m)}");

internal interface IPembayaran
{
    string Eksekusi(string refKode, decimal nilai);
}

internal sealed class GatewayLama
{
    public string BayarRupiah(string id, long nilai) => $"GW_LAMA:{id}:{nilai}";
}

internal sealed class AdaptorGatewayLama(GatewayLama gw) : IPembayaran
{
    public string Eksekusi(string refKode, decimal nilai) => gw.BayarRupiah(refKode, (long)nilai);
}

internal sealed class DekoratorValidasiBayar(IPembayaran inti) : IPembayaran
{
    public string Eksekusi(string refKode, decimal nilai)
        => nilai <= 0m ? throw new ArgumentOutOfRangeException(nameof(nilai)) : $"VALID->{inti.Eksekusi(refKode, nilai)}";
}

internal sealed class FasadBayar(IPembayaran bayar)
{
    public string Proses(string id, decimal total) => bayar.Eksekusi(id, total);
}
