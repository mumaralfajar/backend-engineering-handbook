// File: polimorfisme-pengiriman/ModelPengiriman.cs
using System.Globalization;

namespace Belajar.Oop2.PolimorfismePengiriman;

public interface IKalkulatorTarif
{
    string NamaKurir { get; }
    decimal HitungBiaya(decimal beratKg);

    // Default interface method (C# 8+): implementasi tidak wajib men-override kecuali perlu kustom
    string LabelStandar(decimal beratKg) =>
        string.Format(CultureInfo.GetCultureInfo("id-ID"), "{0}: Rp {1:N0}", NamaKurir, HitungBiaya(beratKg));
}

public interface IPencatatAudit
{
    void Catat(string pesan);
}

public sealed class AuditMemori : IPencatatAudit
{
    private readonly List<string> _entri = [];
    public IReadOnlyList<string> Entri => _entri.AsReadOnly();
    public void Catat(string pesan) => _entri.Add(pesan);
}

// Abstract base class dengan constructor, member abstract wajib, dan virtual opsional
public abstract class PengirimanBase(string kodeResi, decimal beratKg)
{
    public string KodeResi { get; } = !string.IsNullOrWhiteSpace(kodeResi)
        ? kodeResi.Trim().ToUpperInvariant()
        : throw new ArgumentException("Kode resi wajib diisi.", nameof(kodeResi));

    public decimal BeratKg { get; } = beratKg > 0m
        ? beratKg
        : throw new ArgumentOutOfRangeException(nameof(beratKg), "Berat harus > 0 kg.");

    public abstract decimal BiayaDasar();

    // Virtual dapat di-override subclass
    public virtual decimal BiayaPacking() => 25_000m;

    public decimal TotalTagihan() => BiayaDasar() + BiayaPacking();
}

// Subclass menengah mengunci 'sealed override' agar cucu turunan tidak mengubah BiayaPacking lagi
public class PengirimanEkspedisi(string kodeResi, decimal beratKg) : PengirimanBase(kodeResi, beratKg)
{
    public override decimal BiayaDasar() => BeratKg * 12_000m;

    public sealed override decimal BiayaPacking() => 50_000m;
}

// Sealed class menghentikan hierarki inheritance lebih lanjut
public sealed class PengirimanKargoKilat(string kodeResi, decimal beratKg)
    : PengirimanEkspedisi(kodeResi, beratKg)
{
    public override decimal BiayaDasar() => BeratKg * 18_000m + 40_000m;
    // Tidak bisa lagi override BiayaPacking karena sudah 'sealed override' di PengirimanEkspedisi
}

// Jebakan 'new' hiding vs 'override': method 'new' dipanggil berdasarkan tipe variabel statis!
public class BasisDiskon
{
    public virtual string JenisDiskon() => "Dasar";
    public string InfoStatis() => "Basis";
}

public sealed class DiskonHiding : BasisDiskon
{
    public override string JenisDiskon() => "OverrideDinamis";
    public new string InfoStatis() => "HiddenBaru";
}

// Composition over inheritance: menggabungkan perilaku via interface yang disuntikkan
public sealed class KurirInternalJati : IKalkulatorTarif
{
    public string NamaKurir => "Armada-Jati";
    public decimal HitungBiaya(decimal beratKg) => beratKg * 10_000m + 30_000m;
}

public sealed class LayananPengiriman(IKalkulatorTarif kalkulator, IPencatatAudit audit)
{
    public decimal ProsesKirim(string resi, decimal beratKg)
    {
        decimal biaya = kalkulator.HitungBiaya(beratKg);
        audit.Catat($"KIRIM:{resi}:{kalkulator.NamaKurir}:{biaya}");
        return biaya;
    }
}

// Override Equals, GetHashCode, ToString + IEquatable<T> secara konsisten pada class kustom
public sealed class KodeResi(string cabang, string nomor) : IEquatable<KodeResi>
{
    public string Cabang { get; } = cabang.ToUpperInvariant();
    public string Nomor { get; } = nomor.ToUpperInvariant();

    public bool Equals(KodeResi? other) =>
        other is not null && Cabang == other.Cabang && Nomor == other.Nomor;

    public override bool Equals(object? obj) => Equals(obj as KodeResi);

    public override int GetHashCode() => HashCode.Combine(Cabang, Nomor);

    public override string ToString() => $"{Cabang}-{Nomor}";
}
