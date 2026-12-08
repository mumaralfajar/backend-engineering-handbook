// File: pola-desain/Program.cs
using PolaDesain;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Clean Code, SOLID & Design Patterns ===");

var pesanan = new PembentukPesanan()
    .DenganKode("JTF-2026-01")
    .UntukPelanggan("Bapak Hadi")
    .DenganSubtotal(10_000_000m)
    .DikirimKe("Semarang")
    .Bangun();

IStrategiDiskon strategi = PabrikDiskon.Buat("VIP");
var jejakLogKirim = new List<string>();
ILayananKirim layananKirim = new DekoratorLogKirim(new AdaptorKurirLama(new KurirLamaSdk()), jejakLogKirim);

var daftarEvent = new List<string>();
var eventBus = new PenerbitEventPesanan();
eventBus.Daftar(new PengamatNotifMemori(daftarEvent));

var fasad = new FasadCheckoutFurnitama(new OpsiPajakFurnitama(0.11m), layananKirim, eventBus);
var (totalAkhir, resi) = fasad.ProsesCheckout(pesanan, strategi);

Console.WriteLine($"Facade+Strategy+Builder | Total={totalAkhir} | Resi={resi}");
Console.WriteLine($"Decorator={jejakLogKirim[0]} | Observer={daftarEvent[0]}");
Console.WriteLine($"TemplateMethod={new EksporLaporanRingkas("OK").Ekspor()}");

var pipeline = new MiddlewarePipeline()
    .Tambah((ctx, next) => string.IsNullOrWhiteSpace(ctx.TokenAuth) ? "HTTP_401" : next())
    .Tambah((ctx, next) => $"LOG[{ctx.Path}]->{next()}");

Console.WriteLine($"MiddlewareValid={pipeline.Jalankan(new KonteksHttpMini("BEARER-123", "/checkout"), _ => "HTTP_200")}");
Console.WriteLine($"MiddlewareTolak={pipeline.Jalankan(new KonteksHttpMini("", "/checkout"), _ => "HTTP_200")}");

internal sealed class PengamatNotifMemori(List<string> rekaman) : IPengamatPesanan
{
    public void SaatCheckoutSelesai(string kodePesanan, decimal totalAkhir)
        => rekaman.Add($"NOTIF:{kodePesanan}:{totalAkhir}");
}
