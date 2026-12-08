using System.Text.RegularExpressions;

string input = args.Length > 0 ? args[0] : "INV-202608-0001";
Match m = ValidatorRegex.KodeFaktur().Match(input);
if (!m.Success)
{
    Console.Error.WriteLine($"Format faktur tidak sah: '{input}'. Wajib INV-YYYYMM-NNNN.");
    return 2;
}

Console.WriteLine($"SAH periode={m.Groups["periode"].Value} nomor={m.Groups["nomor"].Value}");
return 0;

static partial class ValidatorRegex
{
    [GeneratedRegex(@"^INV-(?<periode>\d{6})-(?<nomor>\d{4})$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    public static partial Regex KodeFaktur();
}
