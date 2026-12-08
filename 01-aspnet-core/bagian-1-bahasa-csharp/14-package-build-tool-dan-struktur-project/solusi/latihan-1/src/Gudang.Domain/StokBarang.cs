namespace Gudang.Domain;

public sealed record StokBarang(string Kode, decimal HargaSatuan, int Qty)
{
    public decimal NilaiStok() => HargaSatuan * Qty;
}
