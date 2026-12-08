using System.Globalization;

WaktuTerkendali clock = new(new DateTimeOffset(2026, 8, 10, 8, 0, 0, TimeSpan.Zero));
TimeZoneInfo tzWib = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");
DateOnly jatuhTempo = new(2026, 8, 12);

static (string WaktuTeks, bool Buka, int TelatHari) Evaluasi(TimeProvider tp, TimeZoneInfo tz, DateOnly tempo)
{
    DateTimeOffset wib = TimeZoneInfo.ConvertTime(tp.GetUtcNow(), tz);
    DateOnly tanggalLokal = DateOnly.FromDateTime(wib.DateTime);
    TimeOnly jamLokal = TimeOnly.FromDateTime(wib.DateTime);
    bool buka = jamLokal.IsBetween(new TimeOnly(8, 0), new TimeOnly(17, 0));
    int telat = Math.Max(0, tanggalLokal.DayNumber - tempo.DayNumber);
    return (wib.ToString("yyyy-MM-dd HH:mm zzz", CultureInfo.InvariantCulture), buka, telat);
}

var awal = Evaluasi(clock, tzWib, jatuhTempo);
Console.WriteLine($"WIB={awal.WaktuTeks} | JamBuka={awal.Buka} | Telat={awal.TelatHari} hari");

clock.MajukanHari(5);
var sesudah = Evaluasi(clock, tzWib, jatuhTempo);
Console.WriteLine($"SesudahMajukan 5h -> Telat={sesudah.TelatHari} hari");

sealed class WaktuTerkendali(DateTimeOffset utcAwal) : TimeProvider
{
    private DateTimeOffset _sekarang = utcAwal;
    public override DateTimeOffset GetUtcNow() => _sekarang;
    public void MajukanHari(int hari) => _sekarang = _sekarang.AddDays(hari);
}
