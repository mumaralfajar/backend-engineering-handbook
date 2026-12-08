using System.Globalization;

double da = 0.1;
double db = 0.2;
decimal ma = 0.1m;
decimal mb = 0.2m;

decimal toEven = Math.Round(2.5m, 0, MidpointRounding.ToEven);
decimal away = Math.Round(2.5m, 0, MidpointRounding.AwayFromZero);
decimal ppn = Math.Round(1_000_005m * 0.11m, 0, MidpointRounding.AwayFromZero);

CultureInfo idCulture = CultureInfo.GetCultureInfo("id-ID");
Console.WriteLine($"IEEE754=(0.1+0.2==0.3:{(da + db) == 0.3}) | Decimal=(0.1+0.2==0.3:{(ma + mb) == 0.3m})");
Console.WriteLine(string.Format(idCulture, "2.5 ToEven={0}, AwayFromZero={1} | PPN=Rp {2:N0}", toEven, away, ppn));
