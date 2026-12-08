// File: solusi/latihan-3/Gudang.cs

namespace Belajar.SolusiLatihan3;

internal sealed record DataGudang(string Kode, string Kota, int TotalUnit, decimal NilaiPersediaan);

internal static class InventarisKantor
{
    internal static DataGudang[] AmbilSemua() =>
    [
        new("JPR-01", "Jepara", 120, 94_500_000m),
        new("SBY-02", "Surabaya", 45, 38_250_000m),
    ];
}
