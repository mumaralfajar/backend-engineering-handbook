using System.Collections.Frozen;
using System.Collections.Immutable;
using System.Globalization;

int ukuran = 256;
if (args.Length > 0)
{
    if (!int.TryParse(args[0], CultureInfo.InvariantCulture, out ukuran) || ukuran <= 0)
    {
        Console.Error.WriteLine("Ukuran data harus bilangan bulat positif.");
        return 2;
    }
}

CultureInfo idCulture = CultureInfo.GetCultureInfo("id-ID");

FrozenDictionary<string, decimal> katalog = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase)
{
    ["kursi"] = 950_000m,
    ["meja"] = 2_300_000m
}.ToFrozenDictionary(StringComparer.OrdinalIgnoreCase);

ImmutableList<string> snapshotAwal = ["kursi", "meja"];
ImmutableList<string> snapshotBaru = snapshotAwal.Add("lemari");

Console.WriteLine(string.Format(
    idCulture,
    "Tarif kursi: Rp {0:N0} | Snapshot awal={1}, baru={2}",
    katalog["kursi"],
    snapshotAwal.Count,
    snapshotBaru.Count));

List<string> list = new(capacity: ukuran);
HashSet<string> set = new(capacity: ukuran, StringComparer.Ordinal);
for (int i = 1; i <= ukuran; i++)
{
    string kode = $"SKU-{i:D5}";
    list.Add(kode);
    set.Add(kode);
}

string target = $"SKU-{ukuran:D5}";
int langkahList = 0;
foreach (string item in list)
{
    langkahList++;
    if (item == target) break;
}

int langkahSet = set.Contains(target) ? 1 : 0;
Console.WriteLine($"N={ukuran} -> List O(n)={langkahList} vs HashSet O(1)={langkahSet}");
return 0;
