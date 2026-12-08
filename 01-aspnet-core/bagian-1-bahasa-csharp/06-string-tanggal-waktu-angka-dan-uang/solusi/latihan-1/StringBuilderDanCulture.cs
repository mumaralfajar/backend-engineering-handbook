using System.Globalization;
using System.Text;

string teksAwal = "SJ-202608";
string teksGabung = teksAwal + "-001";
bool refSama = object.ReferenceEquals(teksAwal, teksGabung);

StringBuilder sb = new(capacity: 48);
sb.Append(teksGabung).Append(" | Gudang Semarang");

decimal nominal = 3_500_000.50m;
CultureInfo idCulture = CultureInfo.GetCultureInfo("id-ID");

Console.WriteLine($"Immutability refSama={refSama} | {sb}");
Console.WriteLine(string.Format(idCulture, "ID=Rp {0:N2} | INV={1}", nominal, nominal.ToString("N2", CultureInfo.InvariantCulture)));
