// File: furnitama-workspace/src/Furnitama.Aplikasi/LayananRingkasPesanan.cs
using System.Globalization;
using Furnitama.Domain;
using Humanizer;

namespace Furnitama.Aplikasi;

public sealed class LayananRingkasPesanan
{
    private static readonly CultureInfo BudayaId = CultureInfo.GetCultureInfo("id-ID");

    public string RingkasBaris(PesananMeja pesanan)
    {
        ArgumentNullException.ThrowIfNull(pesanan);
        string namaJudul = pesanan.NamaProduk.Titleize();
        string jumlahLabel = "unit".ToQuantity(pesanan.Jumlah);
        decimal subtotal = pesanan.HitungSubtotal();
        return $"{pesanan.KodeSku} | {namaJudul} ({jumlahLabel}) = Rp{subtotal.ToString("N0", BudayaId)}";
    }

    public decimal HitungTotal(IEnumerable<PesananMeja> daftarPesanan)
    {
        ArgumentNullException.ThrowIfNull(daftarPesanan);
        decimal total = 0m;
        foreach (PesananMeja item in daftarPesanan)
        {
            total += item.HitungSubtotal();
        }
        return total;
    }
}
