// File: layanan-hitung/KalkulatorFurnitur.cs
// Mendemonstrasikan return value/tuple, optional & named parameter, params ReadOnlySpan<T>,
// ref/out/in, method overloading, expression-bodied members, static local function, dan rekursi BOM.

namespace Belajar.MethodDanFunction.LayananHitung;

public readonly record struct DimensiBalok(int PanjangCm, int LebarCm, int TinggiCm);

public sealed record KomponenBom(string Nama, int JumlahPerInduk, decimal BiayaSatuan, params KomponenBom[] SubKomponen);

public static class KalkulatorFurnitur
{
    public const decimal PpnDefault = 0.11m;

    // Expression-bodied member (=>) ringkas untuk rumus satu ekspresi
    public static decimal BulatkanRupiah(decimal nilai) =>
        Math.Round(nilai, 0, MidpointRounding.AwayFromZero);

    // Parameter in: melewati readonly struct lewat referensi tanpa menyalin memory struct
    public static long HitungVolumeCm3(in DimensiBalok balok) =>
        (long)balok.PanjangCm * balok.LebarCm * balok.TinggiCm;

    // Optional parameter & return value tuple
    public static (decimal Subtotal, decimal Ppn, decimal Total) HitungTagihan(
        decimal hargaSatuan,
        int qty,
        decimal diskonPersen = 0m,
        decimal persenPpn = PpnDefault)
    {
        // static local function: bebas alokasi closure karena tidak menangkap variabel luar secara implisit
        static bool ValidasiRentang(decimal angka, decimal min, decimal max) =>
            angka >= min && angka <= max;

        if (!ValidasiRentang(qty, 1m, 1000m) || !ValidasiRentang(diskonPersen, 0m, 50m))
        {
            throw new ArgumentOutOfRangeException(nameof(qty), "Kuantitas atau persentase diskon di luar batas.");
        }

        decimal kotor = hargaSatuan * qty;
        decimal potongan = BulatkanRupiah(kotor * (diskonPersen / 100m));
        decimal subtotal = kotor - potongan;
        decimal ppn = BulatkanRupiah(subtotal * persenPpn);
        return (subtotal, ppn, subtotal + ppn);
    }

    // Method overloading #1: hitung rata-rata dari params ReadOnlySpan<decimal> (fitur C# 13/14 bebas alokasi array!)
    public static decimal JumlahkanBiaya(params ReadOnlySpan<decimal> komponenBiaya)
    {
        decimal total = 0m;
        foreach (decimal biaya in komponenBiaya)
        {
            total += biaya;
        }
        return total;
    }

    // Method overloading #2: nama method sama dengan daftar parameter berbeda (tarif dasar + faktor jarak)
    public static decimal JumlahkanBiaya(decimal biayaDasar, int jumlahTitikAntar, decimal tarifPerTitik) =>
        biayaDasar + (jumlahTitikAntar * tarifPerTitik);

    // Parameter out (pola Try... wajib mengisi nilai out di semua jalur return)
    public static bool TryPotongStok(ref int stokGudang, int diminta, out int sisaStokSetelahAmbil)
    {
        if (diminta <= 0 || diminta > stokGudang)
        {
            sisaStokSetelahAmbil = stokGudang;
            return false;
        }
        // ref mengubah langsung variabel stokGudang milik pemanggil
        stokGudang -= diminta;
        sisaStokSetelahAmbil = stokGudang;
        return true;
    }

    // Rekursi terstruktur dengan base case + batas kedalaman (maxDepth) untuk mencegah StackOverflowException
    public static decimal HitungTotalBiayaBom(KomponenBom node, int kedalaman = 0, int maksKedalaman = 10)
    {
        if (kedalaman > maksKedalaman)
        {
            throw new InvalidOperationException($"Kedalaman BOM melebihi batas aman {maksKedalaman} tingkat.");
        }

        // Base case & penggabungan cabang anak
        decimal biayaSub = 0m;
        foreach (KomponenBom anak in node.SubKomponen)
        {
            biayaSub += HitungTotalBiayaBom(anak, kedalaman + 1, maksKedalaman);
        }

        return node.JumlahPerInduk * (node.BiayaSatuan + biayaSub);
    }
}
