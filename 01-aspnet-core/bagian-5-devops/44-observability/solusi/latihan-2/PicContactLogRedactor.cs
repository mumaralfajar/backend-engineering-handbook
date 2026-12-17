using System.Diagnostics;

string masked = MaskContact("081234567890");
Debug.Assert(masked == "********7890" && !masked.Contains("08123456"));
Console.WriteLine("LULUS: PicContactLogRedactor");

static string MaskContact(string value)
    => value.Length <= 4 ? "****" : new string('*', value.Length - 4) + value[^4..];
