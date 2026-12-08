// File: generik-dan-null/Program.cs
using System.Globalization;
using Belajar.GenericsNull.GenerikDanNull;

CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("id-ID");

Console.WriteLine("=== PT Jati Rekaan Furnitama — Generics & Null Safety C# ===");

// 1. Generic repository + constraint where + [NotNullWhen(true)]
var repo = new RepositoriGudang<KursiJati>();
var kursi = new KursiJati("KRS-01", "Kursi Teras Ulin", 1_500_000m, "Natural Oil");
repo.Simpan(kursi);

if (repo.CobaCari("krs-01", out var ditemukan))
{
    // Compiler otomatis tahu 'ditemukan' tidak null tanpa perlu operator '!'
    Console.WriteLine($"Cari SKU=Ketemu:{ditemukan.Nama} ({ditemukan.Finishing})");
}

string tidakAda = repo.TransformasiJikaAda("TIDAK-ADA", x => x.Nama, "SKU_BELUM_TERDAFTAR");
Console.WriteLine($"Generic Method Fallback={tidakAda}");

// 2. Covariance (out) & Contravariance (in)
ISumberKatalog<KursiJati> sumberKursi = new SumberKursiJati(kursi);
ISumberKatalog<ProdukGudang> sumberUmum = sumberKursi; // Covariant: KursiJati -> ProdukGudang

IPemeriksaKepatuhan<ProdukGudang> pemeriksaUmum = new PemeriksaProdukUmum();
IPemeriksaKepatuhan<KursiJati> pemeriksaKursi = pemeriksaUmum; // Contravariant: ProdukGudang -> KursiJati

Console.WriteLine($"Variance Out->In={pemeriksaKursi.EvaluasiLabel((KursiJati)sumberUmum.AmbilUtama())}");

// 3. Nullable value type (decimal?, int?) vs pattern null-safe vs bahaya '!'
decimal hargaTanpaDiskon = KalkulatorHargaNullSafe.HitungHargaBersih(kursi, null, null);
decimal hargaDiskon10 = KalkulatorHargaNullSafe.HitungHargaBersih(kursi, 10m, 5);
Console.WriteLine($"Nullable Value Type: TanpaDiskon=Rp {hargaTanpaDiskon:N0} | Diskon10+5Poin=Rp {hargaDiskon10:N0}");

int panjangAman = KalkulatorHargaNullSafe.PanjangCatatanAman(null);
bool lemparNreSaatPakaiBang = false;
try
{
    KalkulatorHargaNullSafe.PanjangCatatanBerbahayaJikaNull(null);
}
catch (NullReferenceException)
{
    lemparNreSaatPakaiBang = true;
}
Console.WriteLine($"Null-Safe Pattern={panjangAman} | BahayaBangNull={lemparNreSaatPakaiBang}");
