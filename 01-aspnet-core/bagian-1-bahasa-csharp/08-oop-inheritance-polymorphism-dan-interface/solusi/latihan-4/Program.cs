using System.Globalization;

if (args.Length < 2 || !decimal.TryParse(args[1], CultureInfo.InvariantCulture, out decimal kg) || kg <= 0m)
{
    Console.Error.WriteLine("Pemakaian: <REGULER|KILAT> <beratKgPositif>");
    return 2;
}

string mode = args[0].Trim().ToUpperInvariant();
IPengirimTarif? kurir = mode switch
{
    "REGULER" => new KurirRegulerCli(),
    "KILAT" => new KurirKilatCli(),
    _ => null
};

if (kurir is null)
{
    Console.Error.WriteLine($"Mode kurir tidak dikenal: {mode}");
    return 2;
}

Console.WriteLine($"TARIF mode={mode} biaya={kurir.Hitung(kg):0}");
return 0;

interface IPengirimTarif { decimal Hitung(decimal kg); }
sealed class KurirRegulerCli : IPengirimTarif { public decimal Hitung(decimal kg) => kg * 12_000m; }
sealed class KurirKilatCli : IPengirimTarif { public decimal Hitung(decimal kg) => kg * 20_000m + 40_000m; }
