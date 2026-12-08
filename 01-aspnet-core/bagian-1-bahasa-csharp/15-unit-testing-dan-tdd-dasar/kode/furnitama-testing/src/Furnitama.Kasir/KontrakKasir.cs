// File: furnitama-testing/src/Furnitama.Kasir/KontrakKasir.cs
namespace Furnitama.Kasir;

public sealed record PesananKasir(
    string KodePesanan,
    string IdPelanggan,
    string KodePromo,
    decimal Subtotal,
    bool KirimNotif);

public interface IKatalogDiskon
{
    decimal AmbilPersenDiskon(string kodePromo);
}

public interface INotifikasiPesanan
{
    void KirimStruk(string idPelanggan, decimal totalDibayar);
}
