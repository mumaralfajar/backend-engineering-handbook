// File: furnitama-workspace/src/Furnitama.Domain/PesananMeja.cs
namespace Furnitama.Domain;

public sealed record PesananMeja(string KodeSku, string NamaProduk, int Jumlah, decimal HargaSatuan)
{
    public decimal HitungSubtotal()
    {
        if (Jumlah <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(Jumlah), "Jumlah pesanan minimal 1 unit.");
        }

        if (HargaSatuan < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(HargaSatuan), "Harga satuan tidak boleh negatif.");
        }

        return Jumlah * HargaSatuan;
    }
}
