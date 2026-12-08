// File: furnitama-workspace/src/Furnitama.Cli/Program.cs
using Furnitama.Aplikasi;
using Furnitama.Domain;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Multi-Project Solution & CPM ===");

#if DEBUG
const string modeBuild = "DEBUG";
#else
const string modeBuild = "RELEASE";
#endif

var pesanan = new[]
{
    new PesananMeja("JTF-01", "meja_makan_jati", 2, 3_500_000m),
    new PesananMeja("JTF-02", "kursi_teras_rotan", 4, 850_000m)
};

var layanan = new LayananRingkasPesanan();
foreach (PesananMeja item in pesanan)
{
    Console.WriteLine(layanan.RingkasBaris(item));
}

decimal total = layanan.HitungTotal(pesanan);
Console.WriteLine($"MODE={modeBuild} | Total={total}");
