#:property TargetFramework=net10.0
#:property Nullable=enable
#:property ImplicitUsings=enable

using System.Globalization;

// Solusi Latihan 1: file-based app mendeklarasikan const & seluruh 7 tipe dasar C#.
const decimal MarginMinimum = 0.15m;
CultureInfo budayaId = CultureInfo.GetCultureInfo("id-ID");

int jumlahPaket = 8;
long estimasiOmzetRupiah = 28_000_000L;
double beratRataKg = 14.75;
decimal hargaModal = 2_500_000m;
bool tersediaStok = true;
char kategoriGudang = 'B';
string namaItem = "Bufet Pendek Jati Rekaan";

decimal hargaJualMinimum = hargaModal * (1m + MarginMinimum);

Console.WriteLine($"[{kategoriGudang}] {namaItem} | Paket: {jumlahPaket} | Stok: {tersediaStok}");
Console.WriteLine($"Berat: {beratRataKg.ToString("F2", CultureInfo.InvariantCulture)} kg | Omzet potensial: {estimasiOmzetRupiah.ToString("C0", budayaId)}");
Console.WriteLine($"Harga modal: {hargaModal.ToString("C0", budayaId)} -> Jual min (+15%): {hargaJualMinimum.ToString("C2", budayaId)}");
