#:property TargetFramework=net10.0
#:property Nullable=enable
#:property ImplicitUsings=enable

// File: solusi/latihan-1/KartuStok.cs
// Solusi Latihan 1: program file-based menampilkan kartu stok item furnitur.

const string sku = "JRF-KRS-01";
const string namaItem = "Kursi Makan Jati";
const string gudang = "Gudang Jepara";
const int stok = 4;
const int batasMinimum = 5;

string status = stok < batasMinimum ? "KRITIS" : "AMAN";

Console.WriteLine($"SKU    : {sku}");
Console.WriteLine($"Item   : {namaItem}");
Console.WriteLine($"Lokasi : {gudang}");
Console.WriteLine($"Stok   : {stok} unit [{status}]");
