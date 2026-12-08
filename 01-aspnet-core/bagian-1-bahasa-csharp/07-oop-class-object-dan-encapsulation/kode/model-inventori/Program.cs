// File: model-inventori/Program.cs
using Belajar.Oop1.ModelInventori;

Console.WriteLine("=== PT Jati Rekaan Furnitama — OOP 1: Class, Object & Encapsulation ===");

// 1. Object initializer + required init
PesananHeader header = new()
{
    Nomor = "PO-2026-01",
    Pemesan = "Showroom Semarang"
};
Console.WriteLine($"Header={header.Nomor}, Pemesan={header.Pemesan}, Catatan={header.Catatan}");

// 2. C# 14 'field' property validation & reference semantics pada class
ItemHargaProduk kursi = new("jati-krs-01", 850_000m);
ItemHargaProduk aliasKursi = kursi;
aliasKursi.HargaSatuan = 900_000m; // Mengubah lewat alias ikut memengaruhi 'kursi' (class = reference type)

bool tolakHargaNegatif = false;
try
{
    kursi.HargaSatuan = -10_000m;
}
catch (ArgumentOutOfRangeException)
{
    tolakHargaNegatif = true;
}
Console.WriteLine($"Class alias harga={kursi.FormatHarga()} | Tolak negatif={tolakHargaNegatif}");

// 3. Primary constructor + enkapsulasi & static factory
GudangCabang gudang = GudangCabang.BuatGudangSemarang();
bool masukOk = gudang.TryMasukStok(45);
bool overKapasitas = gudang.TryMasukStok(70);
bool keluarOk = gudang.TryKeluarkanStok(15);
Console.WriteLine(
    $"Gudang={gudang.Kode} (dibuat={GudangCabang.TotalGudangDibuat}): masuk={masukOk}, over={overKapasitas}, keluar={keluarOk}, sisa={gudang.StokTersimpan}");

// 4. Struct (value copy) vs Record (value equality + with)
DimensiPaket paketAsal = new(100, 60, 40);
DimensiPaket paketSalin = paketAsal with { TinggiCm = 50 };
Console.WriteLine($"Struct asal={paketAsal.VolumeCm3} cm3 | salin={paketSalin.VolumeCm3} cm3");

KatalogProduk p1 = new("JATI-MJA-02", "Meja Makan Jati", 2_450_000m);
KatalogProduk p2 = new("JATI-MJA-02", "Meja Makan Jati", 2_450_000m);
KatalogProduk pPromo = p1 with { Harga = 2_200_000m };
Console.WriteLine(
    $"Record p1==p2: {p1 == p2} | Promo={string.Format(ItemHargaProduk.IdCulture, "Rp {0:N0}", pPromo.Harga)}");
