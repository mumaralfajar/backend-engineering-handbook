BeratStruct asal = new(10);
BeratStruct salin = asal;
salin.Kg = 25;

KotakClass kelasAsal = new() { Nilai = 10 };
KotakClass alias = kelasAsal;
alias.Nilai = 99;

TagRecord r1 = new("JATI-01", 2);
TagRecord r2 = new("JATI-01", 2);

Console.WriteLine($"StructAsalBerat={asal.Kg} vs Salin={salin.Kg} | ClassAsal={kelasAsal.Nilai} | RecordSama={r1 == r2}");

struct BeratStruct(int kg)
{
    public int Kg = kg;
}

sealed class KotakClass
{
    public int Nilai { get; set; }
}

sealed record TagRecord(string Sku, int Qty);
