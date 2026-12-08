#:property TargetFramework=net10.0
#:property Nullable=enable
#:property ImplicitUsings=enable

using System.Globalization;

// Solusi Latihan 1: optional/named parameter, params ReadOnlySpan<decimal>, dan expression-bodied helper.
static decimal Bulatkan(decimal angka) => Math.Round(angka, 0, MidpointRounding.AwayFromZero);

static decimal HitungTotalKirim(
    decimal tarifDasar,
    int jarakKm,
    decimal biayaPerKm = 3_500m,
    params ReadOnlySpan<decimal> biayaTambahan)
{
    decimal totalExtra = 0m;
    foreach (decimal ekstra in biayaTambahan)
    {
        totalExtra += ekstra;
    }
    return Bulatkan(tarifDasar + (jarakKm * biayaPerKm) + totalExtra);
}

var budayaId = CultureInfo.GetCultureInfo("id-ID");
decimal hasil1 = HitungTotalKirim(jarakKm: 40, tarifDasar: 100_000m);
decimal hasil2 = HitungTotalKirim(100_000m, 40, 4_000m, 25_000m, 15_000m);

Console.WriteLine($"Kirim reguler (named + default): {hasil1.ToString("C0", budayaId)}");
Console.WriteLine($"Kirim khusus (params Span)     : {hasil2.ToString("C0", budayaId)}");
