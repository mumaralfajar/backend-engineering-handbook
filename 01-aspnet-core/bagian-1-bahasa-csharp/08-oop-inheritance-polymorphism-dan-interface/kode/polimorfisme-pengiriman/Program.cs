// File: polimorfisme-pengiriman/Program.cs
using System.Globalization;
using Belajar.Oop2.PolimorfismePengiriman;

CultureInfo id = CultureInfo.GetCultureInfo("id-ID");
Console.WriteLine("=== PT Jati Rekaan Furnitama — OOP 2: Inheritance, Polymorphism & Interface ===");

// 1. Polymorphism via List<PengirimanBase>
IReadOnlyList<PengirimanBase> antrean =
[
    new PengirimanEkspedisi("RESI-01", 10m),
    new PengirimanKargoKilat("RESI-02", 10m)
];
foreach (PengirimanBase p in antrean)
{
    Console.WriteLine(string.Format(id, "{0} ({1:N0} kg): total=Rp {2:N0}", p.KodeResi, p.BeratKg, p.TotalTagihan()));
}

// 2. Override virtual vs method hiding ('new')
BasisDiskon pol = new DiskonHiding();
DiskonHiding konkret = (DiskonHiding)pol;
Console.WriteLine(
    $"Polimorfik override={pol.JenisDiskon()} | 'new' via tipe Basis={pol.InfoStatis()} vs tipe Konkret={konkret.InfoStatis()}");

// 3. Interface default method + composition over inheritance
KurirInternalJati kurir = new();
IKalkulatorTarif asIface = kurir;
Console.WriteLine($"DIM interface={asIface.LabelStandar(12m)}");

AuditMemori audit = new();
LayananPengiriman layanan = new(kurir, audit);
decimal biayaKomposisi = layanan.ProsesKirim("RESI-03", 12m);
Console.WriteLine(string.Format(id, "Komposisi biaya=Rp {0:N0} | log={1}", biayaKomposisi, audit.Entri[0]));

// 4. Object overrides (Equals, GetHashCode, ToString) di HashSet
HashSet<KodeResi> setResi = [new KodeResi("smg", "001"), new KodeResi("SMG", "001")];
Console.WriteLine($"KodeResi HashSet unik={setResi.Count} | ToString={setResi.First()}");
