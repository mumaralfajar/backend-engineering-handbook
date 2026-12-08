using System;

if (args.Length < 1 || !int.TryParse(args[0], out int qty) || qty <= 0)
{
    Console.Error.WriteLine("QTY_INVALID");
    return 2;
}

string tier = qty switch
{
    >= 100 => "TIER_PARTAI_BESAR",
    >= 20 => "TIER_GROSIR",
    _ => "TIER_ECERAN",
};

Console.WriteLine($"KLASIFIKASI={tier}");
return 0;
