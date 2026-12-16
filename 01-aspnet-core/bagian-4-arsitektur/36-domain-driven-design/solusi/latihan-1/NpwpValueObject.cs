using System.Diagnostics;

var npwp = new Npwp("01.234.567.8-901.0001");
Debug.Assert(npwp.Digits == "0123456789010001");

bool invalid = false;
try
{
    _ = new Npwp("01234");
}
catch (ArgumentException)
{
    invalid = true;
}
Debug.Assert(invalid);
Console.WriteLine("LULUS: NpwpValueObject");

sealed record Npwp
{
    public string Digits { get; }
    public Npwp(string raw)
    {
        string clean = new string((raw ?? string.Empty).Where(char.IsDigit).ToArray());
        if (clean.Length != 16)
        {
            throw new ArgumentException("NPWP wajib 16 digit");
        }
        Digits = clean;
    }
}
