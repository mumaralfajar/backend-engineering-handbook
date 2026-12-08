// File: pola-desain/SolidDanPola.cs
namespace PolaDesain;

// --- 1. SOLID (SRP, OCP, DIP) + Strategy + Factory ---
public interface IStrategiDiskon
{
    string NamaTier { get; }
    decimal HitungDiskon(decimal subtotal);
}

public sealed class DiskonReguler : IStrategiDiskon
{
    public string NamaTier => "REGULER";
    public decimal HitungDiskon(decimal subtotal) => 0m;
}

public sealed class DiskonGrosir : IStrategiDiskon
{
    public string NamaTier => "GROSIR";
    public decimal HitungDiskon(decimal subtotal) => subtotal >= 5_000_000m ? subtotal * 0.10m : 0m;
}

public sealed class DiskonVip : IStrategiDiskon
{
    public string NamaTier => "VIP";
    public decimal HitungDiskon(decimal subtotal) => decimal.Round(subtotal * 0.15m, 2, MidpointRounding.AwayFromZero);
}

public static class PabrikDiskon
{
    public static IStrategiDiskon Buat(string tier) => tier.ToUpperInvariant() switch
    {
        "GROSIR" => new DiskonGrosir(),
        "VIP" => new DiskonVip(),
        "REGULER" => new DiskonReguler(),
        _ => throw new ArgumentException($"Tier diskon tidak dikenal: {tier}", nameof(tier))
    };
}

// --- 2. Builder (objek immutable tervalidasi) + Options ---
public sealed record OpsiPajakFurnitama(decimal TarifPpn);

public sealed record PesananFurnitur(string KodePesanan, string NamaPelanggan, decimal Subtotal, string AlamatKirim);

public sealed class PembentukPesanan
{
    private string _kode = string.Empty;
    private string _pelanggan = string.Empty;
    private decimal _subtotal;
    private string _alamat = "Gudang Pusat";

    public PembentukPesanan DenganKode(string kode) { _kode = kode; return this; }
    public PembentukPesanan UntukPelanggan(string nama) { _pelanggan = nama; return this; }
    public PembentukPesanan DenganSubtotal(decimal subtotal) { _subtotal = subtotal; return this; }
    public PembentukPesanan DikirimKe(string alamat) { _alamat = alamat; return this; }

    public PesananFurnitur Bangun()
    {
        if (string.IsNullOrWhiteSpace(_kode) || string.IsNullOrWhiteSpace(_pelanggan))
        {
            throw new InvalidOperationException("Kode pesanan dan nama pelanggan wajib diisi.");
        }
        if (_subtotal <= 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(_subtotal), "Subtotal harus lebih dari nol.");
        }
        return new PesananFurnitur(_kode, _pelanggan, _subtotal, _alamat);
    }
}

// --- 3. Adapter + Decorator + Facade ---
public interface ILayananKirim
{
    string KirimBarang(string kodePesanan, string alamatTujuan);
}

// Library SDK kurir pihak ketiga yang signature-nya tidak cocok langsung dengan ILayananKirim
public sealed class KurirLamaSdk
{
    public int JadwalkanAntar(string referensi, string kota) => referensi.Length + kota.Length;
}

public sealed class AdaptorKurirLama(KurirLamaSdk sdk) : ILayananKirim
{
    public string KirimBarang(string kodePesanan, string alamatTujuan)
    {
        int nomorResi = sdk.JadwalkanAntar(kodePesanan, alamatTujuan);
        return $"RESI-{nomorResi}";
    }
}

public sealed class DekoratorLogKirim(ILayananKirim inti, List<string> jejakLog) : ILayananKirim
{
    public string KirimBarang(string kodePesanan, string alamatTujuan)
    {
        string resi = inti.KirimBarang(kodePesanan, alamatTujuan);
        jejakLog.Add($"LOG_KIRIM:{kodePesanan}->{resi}");
        return resi;
    }
}

// --- 4. Observer ---
public interface IPengamatPesanan
{
    void SaatCheckoutSelesai(string kodePesanan, decimal totalAkhir);
}

public sealed class PenerbitEventPesanan
{
    private readonly List<IPengamatPesanan> _pengamat = [];

    public void Daftar(IPengamatPesanan pengamat) => _pengamat.Add(pengamat);

    public void TerbitkanCheckout(string kodePesanan, decimal totalAkhir)
    {
        foreach (IPengamatPesanan p in _pengamat)
        {
            p.SaatCheckoutSelesai(kodePesanan, totalAkhir);
        }
    }
}

// --- 5. Facade (menyatukan Strategi, Options, Kirim, Observer) ---
public sealed class FasadCheckoutFurnitama(
    OpsiPajakFurnitama opsiPajak,
    ILayananKirim layananKirim,
    PenerbitEventPesanan eventBus)
{
    public (decimal TotalAkhir, string Resi) ProsesCheckout(PesananFurnitur pesanan, IStrategiDiskon diskon)
    {
        decimal potongan = diskon.HitungDiskon(pesanan.Subtotal);
        decimal dpp = pesanan.Subtotal - potongan;
        decimal ppn = decimal.Round(dpp * opsiPajak.TarifPpn, 2, MidpointRounding.AwayFromZero);
        decimal totalAkhir = dpp + ppn;
        string resi = layananKirim.KirimBarang(pesanan.KodePesanan, pesanan.AlamatKirim);
        eventBus.TerbitkanCheckout(pesanan.KodePesanan, totalAkhir);
        return (totalAkhir, resi);
    }
}

// --- 6. Template Method ---
public abstract class EksporLaporanTemplate
{
    public string Ekspor() => $"{FormatHeader()} | {AmbilBaris()}";
    protected virtual string FormatHeader() => "LAPORAN_JATI_REKAAN";
    protected abstract string AmbilBaris();
}

public sealed class EksporLaporanRingkas(string ringkasan) : EksporLaporanTemplate
{
    protected override string AmbilBaris() => ringkasan;
}

// --- 7. Chain of Responsibility (Middleware gaya ASP.NET Core) ---
public sealed record KonteksHttpMini(string TokenAuth, string Path);

public sealed class MiddlewarePipeline
{
    private readonly List<Func<KonteksHttpMini, Func<string>, string>> _komponen = [];

    public MiddlewarePipeline Tambah(Func<KonteksHttpMini, Func<string>, string> middleware)
    {
        _komponen.Add(middleware);
        return this;
    }

    public string Jalankan(KonteksHttpMini ctx, Func<KonteksHttpMini, string> endpointAkhir)
    {
        Func<string> rantai = () => endpointAkhir(ctx);
        for (int i = _komponen.Count - 1; i >= 0; i--)
        {
            var komponenSaatIni = _komponen[i];
            var lanjutBerikutnya = rantai;
            rantai = () => komponenSaatIni(ctx, lanjutBerikutnya);
        }
        return rantai();
    }
}
