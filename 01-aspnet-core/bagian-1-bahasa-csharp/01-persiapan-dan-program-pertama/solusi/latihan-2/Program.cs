// File: solusi/latihan-2/Program.cs
// Menghitung total nilai stok dan menyaring item di bawah batas argumen CLI.

int batas = 5;
if (args.Length > 0 && (!int.TryParse(args[0], out batas) || batas < 0))
{
    Console.Error.WriteLine("Error: argumen batas stok harus berupa bilangan bulat >= 0.");
    return 1;
}

(string Sku, string Nama, int Stok, decimal Harga)[] katalog =
[
    ("JRF-KRS-01", "Kursi Makan Jati", 4, 850_000m),
    ("JRF-MJA-02", "Meja Makan Trembesi", 8, 4_250_000m),
    ("JRF-LMR-03", "Lemari Pakaian 3 Pintu", 2, 6_750_000m),
];

decimal totalNilaiKritis = 0m;
int jumlahKritis = 0;

Console.WriteLine($"Item dengan stok < {batas}:");
foreach (var item in katalog)
{
    if (item.Stok < batas)
    {
        jumlahKritis++;
        totalNilaiKritis += item.Stok * item.Harga;
        Console.WriteLine($"- {item.Sku} ({item.Nama}): {item.Stok} unit");
    }
}

Console.WriteLine($"Jumlah item kritis : {jumlahKritis}");
Console.WriteLine($"Nilai stok kritis  : Rp {totalNilaiKritis:N0}");
return 0;
