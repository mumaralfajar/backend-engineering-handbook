// File: furnitama-workspace/tests/Furnitama.UnitCheck/Program.cs
using Furnitama.Aplikasi;
using Furnitama.Domain;

var layanan = new LayananRingkasPesanan();
var item = new PesananMeja("JTF-09", "bangku_jati_minimalis", 3, 1_200_000m);

if (item.HitungSubtotal() != 3_600_000m)
{
    throw new InvalidOperationException("Perhitungan subtotal domain tidak cocok.");
}

string baris = layanan.RingkasBaris(item);
if (!baris.Contains("Bangku Jati Minimalis") || !baris.Contains("3 units"))
{
    throw new InvalidOperationException($"Format Humanizer tidak sesuai: {baris}");
}

Console.WriteLine($"UNIT_CHECK_OK | {baris}");
