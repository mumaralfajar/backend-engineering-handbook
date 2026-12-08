// File: pola-modern/ModelPolaModern.cs
namespace Belajar.Modern.PolaModern;

// 1. Hierarki tipe untuk type, property, dan relational pattern
public abstract record InstruksiGudang(string Kode);

public sealed record OrderReguler(string Kode, int JumlahUnit, string KotaTujuan)
    : InstruksiGudang(Kode);

public sealed record OrderEkspres(string Kode, decimal NilaiRupiah, bool HariLibur)
    : InstruksiGudang(Kode);

// 2. Class dengan required member + C# 14 'field' backing keyword + null-conditional assignment support
public sealed class KonfigCabangGudang
{
    public required string KodeCabang { get; init; }
    public string? CatatanOperasional { get; set; }

    public int BatasAntrean
    {
        get;
        set => field = value is >= 1 and <= 1000
            ? value
            : throw new ArgumentOutOfRangeException(nameof(value), "Batas harus 1..1000");
    } = 100;
}

// 3. C# 14 Extension Members: menambah extension property & extension method dalam blok extension(...)
public static class EkstensiModernGudang
{
    extension(OrderReguler order)
    {
        public bool SkalaBesar => order.JumlahUnit >= 50;

        public string LabelRingkas() =>
            $"{order.Kode}:{order.KotaTujuan} ({order.JumlahUnit} unit)";
    }

    extension(string sku)
    {
        public string NormalisasiSku() => sku.Trim().ToUpperInvariant();
    }
}

public static class MesinEvaluasiPola
{
    // Type + property + relational pattern pada switch expression
    public static string KlasifikasiInstruksi(InstruksiGudang instruksi) => instruksi switch
    {
        OrderReguler { JumlahUnit: <= 0 } => "INVALID_UNIT",
        OrderReguler { KotaTujuan: "Semarang", JumlahUnit: >= 100 } => "PRIORITAS_LOKAL_BESAR",
        OrderReguler r when r.SkalaBesar => "REGULER_BORONGAN",
        OrderReguler => "REGULER_STANDAR",
        OrderEkspres { HariLibur: true, NilaiRupiah: >= 10_000_000m } => "EKSPRES_LIBUR_VIP",
        OrderEkspres => "EKSPRES_STANDAR",
        _ => "LAINNYA",
    };

    // List pattern (C# 11+) untuk menganalisis deret SKU tanpa indeks manual rentan out-of-range
    public static string AnalisisRuteSku(ReadOnlySpan<string> daftarSku) => daftarSku switch
    {
        [] => "KOSONG",
        [var tunggal] => $"TUNGGAL:{tunggal}",
        [var pertama, .., var terakhir] when pertama != terakhir => $"RENTANG:{pertama}->{terakhir}",
        [var awal, .. var sisa] => $"SAMA_UJUNG:{awal} (+{sisa.Length})",
    };

    // Raw string literal ($$""") untuk template JSON bersih tanpa backslash escaping
    public static string FormatPayloadJson(string cabang, int totalOrder, string status) =>
        $$"""
        {
          "cabang": "{{cabang}}",
          "totalOrder": {{totalOrder}},
          "status": "{{status}}"
        }
        """.Replace("\r\n", "\n");
}
