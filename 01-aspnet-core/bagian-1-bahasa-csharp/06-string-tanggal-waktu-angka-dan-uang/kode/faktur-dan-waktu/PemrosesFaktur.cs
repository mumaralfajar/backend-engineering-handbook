// File: faktur-dan-waktu/PemrosesFaktur.cs
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Belajar.UangWaktu.FakturDanWaktu;

public sealed class WaktuPalsuProvider(DateTimeOffset utcSekarang) : TimeProvider
{
    private DateTimeOffset _utcSekarang = utcSekarang;

    public override DateTimeOffset GetUtcNow() => _utcSekarang;

    public void MajukanHari(int hari) => _utcSekarang = _utcSekarang.AddDays(hari);
}

public static partial class PemrosesFaktur
{
    public static readonly CultureInfo IdCulture = CultureInfo.GetCultureInfo("id-ID");

    // GeneratedRegex compile-time dengan timeout 200ms untuk mencegah ReDoS
    [GeneratedRegex(@"^INV-(?<periode>\d{6})-(?<urut>\d{4})$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    private static partial Regex PolaKodeFaktur();

    // 1. Bukti string immutability & StringBuilder
    public static (bool ReferensiSamaSetelahConcat, string RingkasanBaris) DemoStringDanBuilder(
        string awalan,
        IReadOnlyList<string> itemSku)
    {
        string sebelum = awalan;
        string sesudah = awalan + "-FINAL";
        bool sama = object.ReferenceEquals(sebelum, sesudah);

        StringBuilder sb = new(capacity: 64);
        sb.Append(sesudah).Append(": ");
        for (int i = 0; i < itemSku.Count; i++)
        {
            if (i > 0) sb.Append(", ");
            sb.Append(itemSku[i]);
        }

        return (sama, sb.ToString());
    }

    // 2. Jebakan double (0.1 + 0.2) vs decimal & MidpointRounding
    public static (bool DoubleTepatNolKomaTiga, bool DecimalTepatNolKomaTiga, decimal ToEven, decimal AwayFromZero)
        DemoPresisiDanPembulatan(decimal nilaiTengah)
    {
        double a = 0.1;
        double b = 0.2;
        bool doubleOk = (a + b) == 0.3;

        decimal dA = 0.1m;
        decimal dB = 0.2m;
        bool decimalOk = (dA + dB) == 0.3m;

        decimal toEven = Math.Round(nilaiTengah, 0, MidpointRounding.ToEven);
        decimal away = Math.Round(nilaiTengah, 0, MidpointRounding.AwayFromZero);
        return (doubleOk, decimalOk, toEven, away);
    }

    public static decimal HitungPpnSebelasPersen(decimal dpp) =>
        Math.Round(dpp * 0.11m, 0, MidpointRounding.AwayFromZero);

    // 3. DateTimeOffset + TimeZoneInfo (WIB / WITA / WIT) & DateOnly / TimeOnly
    public static (string Wib, string Wita, string Wit) KonversiTigaZonaIndonesia(DateTimeOffset momenUtc)
    {
        TimeZoneInfo tzWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        TimeZoneInfo tzWita = TimeZoneInfo.FindSystemTimeZoneById("Asia/Makassar");
        TimeZoneInfo tzWit = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jayapura");

        DateTimeOffset wib = TimeZoneInfo.ConvertTime(momenUtc, tzWib);
        DateTimeOffset wita = TimeZoneInfo.ConvertTime(momenUtc, tzWita);
        DateTimeOffset wit = TimeZoneInfo.ConvertTime(momenUtc, tzWit);

        return (
            wib.ToString("yyyy-MM-dd HH:mm zzz", CultureInfo.InvariantCulture),
            wita.ToString("yyyy-MM-dd HH:mm zzz", CultureInfo.InvariantCulture),
            wit.ToString("yyyy-MM-dd HH:mm zzz", CultureInfo.InvariantCulture));
    }

    // 4. TimeProvider + DateOnly jatuh tempo vs TimeOnly operasional gudang
    public static (bool Terlambat, int HariTelat, bool GudangBuka) CekStatusFaktur(
        DateOnly tanggalTerbit,
        int terminHari,
        TimeProvider jamSistem)
    {
        TimeZoneInfo tzWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
        DateTimeOffset sekarangWib = TimeZoneInfo.ConvertTime(jamSistem.GetUtcNow(), tzWib);

        DateOnly jatuhTempo = tanggalTerbit.AddDays(terminHari);
        DateOnly hariIniWib = DateOnly.FromDateTime(sekarangWib.DateTime);
        TimeOnly jamWib = TimeOnly.FromDateTime(sekarangWib.DateTime);

        int selisih = hariIniWib.DayNumber - jatuhTempo.DayNumber;
        bool telat = selisih > 0;
        bool buka = jamWib.IsBetween(new TimeOnly(8, 0), new TimeOnly(17, 0));
        return (telat, Math.Max(0, selisih), buka);
    }

    // 5. GeneratedRegex parsing kode faktur
    public static bool TryParseKodeFaktur(string input, out string periode, out string nomorUrut)
    {
        Match m = PolaKodeFaktur().Match(input);
        if (!m.Success)
        {
            periode = string.Empty;
            nomorUrut = string.Empty;
            return false;
        }

        periode = m.Groups["periode"].Value;
        nomorUrut = m.Groups["urut"].Value;
        return true;
    }

    public static string FormatRupiah(decimal nominal) =>
        string.Format(IdCulture, "Rp {0:N0}", nominal);
}
