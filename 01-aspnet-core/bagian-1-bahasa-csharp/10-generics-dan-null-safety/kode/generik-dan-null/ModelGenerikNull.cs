// File: generik-dan-null/ModelGenerikNull.cs
using System.Diagnostics.CodeAnalysis;

namespace Belajar.GenericsNull.GenerikDanNull;

// 1. Hierarki entitas gudang untuk demonstrasi constraint + variance
public interface IEntitasGudang
{
    string Sku { get; }
}

public record ProdukGudang(string Sku, string Nama, decimal HargaRupiah) : IEntitasGudang;

public sealed record KursiJati(string Sku, string Nama, decimal HargaRupiah, string Finishing)
    : ProdukGudang(Sku, Nama, HargaRupiah);

// 2. Covariance (out) & Contravariance (in)
// Aman memakai 'out T' karena T hanya muncul sebagai tipe kembalian (producer)
public interface ISumberKatalog<out T> where T : IEntitasGudang
{
    T AmbilUtama();
}

// Aman memakai 'in T' karena T hanya muncul sebagai parameter input (consumer)
public interface IPemeriksaKepatuhan<in T> where T : IEntitasGudang
{
    string EvaluasiLabel(T item);
}

public sealed class SumberKursiJati(KursiJati sampel) : ISumberKatalog<KursiJati>
{
    public KursiJati AmbilUtama() => sampel;
}

public sealed class PemeriksaProdukUmum : IPemeriksaKepatuhan<ProdukGudang>
{
    public string EvaluasiLabel(ProdukGudang item) =>
        $"{item.Sku} ({item.Nama}) = Rp {item.HargaRupiah:N0}";
}

// 3. Generic repository dengan multiple constraints: class + interface
public sealed class RepositoriGudang<T> where T : class, IEntitasGudang
{
    private readonly Dictionary<string, T> _penyimpanan = new(StringComparer.OrdinalIgnoreCase);

    public void Simpan(T entitas)
    {
        ArgumentNullException.ThrowIfNull(entitas);
        _penyimpanan[entitas.Sku] = entitas;
    }

    // Pola TryGet dengan [NotNullWhen(true)] agar compiler paham entitas non-null saat return true
    public bool CobaCari(string? sku, [NotNullWhen(true)] out T? hasil)
    {
        if (string.IsNullOrWhiteSpace(sku))
        {
            hasil = null;
            return false;
        }
        return _penyimpanan.TryGetValue(sku.Trim(), out hasil);
    }

    // Generic method pada class generic
    public THasil TransformasiJikaAda<THasil>(
        string? sku,
        Func<T, THasil> proyeksi,
        THasil nilaiCadangan)
    {
        ArgumentNullException.ThrowIfNull(proyeksi);
        return CobaCari(sku, out var ditemukan)
            ? proyeksi(ditemukan)
            : nilaiCadangan;
    }
}

// 4. Helper Nullable Value Types (decimal?, int?) & Null-safe patterns
public static class KalkulatorHargaNullSafe
{
    public static decimal HitungHargaBersih(
        ProdukGudang produk,
        decimal? diskonPersen,
        int? bonusPoin = null)
    {
        ArgumentNullException.ThrowIfNull(produk);

        // Nullable value type (Nullable<decimal>) memakai ??, HasValue, dan guard range
        decimal persen = diskonPersen ?? 0m;
        if (persen is < 0m or > 50m)
        {
            throw new ArgumentOutOfRangeException(nameof(diskonPersen), "Diskon harus 0..50%.");
        }

        int poinDipakai = bonusPoin.GetValueOrDefault(0);
        decimal potonganPoin = poinDipakai > 0 ? poinDipakai * 1000m : 0m;
        decimal setelahPersen = produk.HargaRupiah * (1m - (persen / 100m));
        return Math.Max(0m, setelahPersen - potonganPoin);
    }

    // Memperagakan bahaya null-forgiving (!) vs pattern matching aman
    public static int PanjangCatatanAman(string? catatan) =>
        catatan is { Length: > 0 } ? catatan.Trim().Length : 0;

    public static int PanjangCatatanBerbahayaJikaNull(string? catatan)
    {
        // Anti-pattern: memaksa compiler bungkam dengan '!' tanpa check runtime
        return catatan!.Length;
    }
}
