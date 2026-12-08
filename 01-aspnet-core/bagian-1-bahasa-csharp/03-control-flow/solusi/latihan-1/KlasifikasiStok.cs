#:property TargetFramework=net10.0
#:property Nullable=enable
#:property ImplicitUsings=enable

// Solusi Latihan 1: klasifikasi stok memakai if/else, ternary, dan switch expression relational pattern.
int stokGudang = args.Length > 0 && int.TryParse(args[0], out int s) ? s : 4;

string prioritasRestock = stokGudang switch
{
    < 0 => "DATA_TIDAK_VALID",
    0 => "HABIS_TUTUP_ETALASE",
    >= 1 and <= 5 => "KRITIS_SEGERA_PO",
    >= 6 and <= 20 => "MENIPIS_PANTAU",
    _ => "AMAN"
};

string tindakanSingkat;
if (stokGudang < 0)
{
    Console.Error.WriteLine("Error: stok tidak boleh bernilai negatif.");
    return 1;
}
else if (stokGudang <= 5)
{
    tindakanSingkat = "Terbitkan PO darurat ke Gudang Jepara";
}
else
{
    tindakanSingkat = "Pertahankan stok pengaman";
}

string badge = stokGudang <= 5 ? "[URGENT]" : "[OK]";
Console.WriteLine($"{badge} Stok={stokGudang} | Status={prioritasRestock} | Aksi: {tindakanSingkat}");
return 0;
