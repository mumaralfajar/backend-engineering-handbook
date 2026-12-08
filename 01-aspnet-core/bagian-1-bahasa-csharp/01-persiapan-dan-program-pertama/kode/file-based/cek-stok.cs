#:property TargetFramework=net10.0
#:property Nullable=enable
#:property ImplicitUsings=enable

// File: file-based/cek-stok.cs
// Program C# single-file (.NET 10 file-based app) — jalankan langsung: dotnet run cek-stok.cs

const string namaPerusahaan = "PT Jati Rekaan Furnitama";
const int batasMinimum = 5;

(string Sku, string Nama, int Stok, decimal HargaSatuan)[] daftarItem =
[
    ("JRF-KRS-01", "Kursi Makan Jati", 12, 850_000m),
    ("JRF-MJA-02", "Meja Makan Trembesi", 3, 4_250_000m),
    ("JRF-LMR-03", "Lemari Pakaian 3 Pintu", 2, 6_750_000m),
];

Console.WriteLine($"=== Laporan Stok Cepat · {namaPerusahaan} ===");
decimal totalNilai = 0m;

foreach (var item in daftarItem)
{
    var status = item.Stok < batasMinimum ? "PERLU RESTOCK" : "AMAN";
    var nilaiItem = item.Stok * item.HargaSatuan;
    totalNilai += nilaiItem;
    Console.WriteLine($"{item.Sku} | {item.Nama,-24} | Stok: {item.Stok,2} ({status})");
}

Console.WriteLine($"Total nilai persediaan: Rp {totalNilai:N0}");
