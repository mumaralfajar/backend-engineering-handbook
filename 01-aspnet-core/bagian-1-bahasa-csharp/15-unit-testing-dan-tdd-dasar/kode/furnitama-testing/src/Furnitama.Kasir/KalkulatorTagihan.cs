// File: furnitama-testing/src/Furnitama.Kasir/KalkulatorTagihan.cs
namespace Furnitama.Kasir;

public sealed class KalkulatorTagihan(
    IKatalogDiskon katalog,
    INotifikasiPesanan notifikasi,
    TimeProvider waktu)
{
    public decimal HitungTotalAkhir(PesananKasir pesanan)
    {
        ArgumentNullException.ThrowIfNull(pesanan);
        if (pesanan.Subtotal < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(pesanan), "Subtotal tidak boleh negatif.");
        }

        int jamUtc = waktu.GetUtcNow().Hour;
        if (jamUtc is < 2 or >= 14)
        {
            throw new InvalidOperationException("Kasir hanya memproses checkout pada jam operasional 09:00-21:00 WIB.");
        }

        decimal persenDiskon = katalog.AmbilPersenDiskon(pesanan.KodePromo);
        decimal potongan = pesanan.Subtotal * (persenDiskon / 100m);
        decimal total = decimal.Round(pesanan.Subtotal - potongan, 2, MidpointRounding.AwayFromZero);

        if (pesanan.KirimNotif)
        {
            notifikasi.KirimStruk(pesanan.IdPelanggan, total);
        }

        return total;
    }
}
