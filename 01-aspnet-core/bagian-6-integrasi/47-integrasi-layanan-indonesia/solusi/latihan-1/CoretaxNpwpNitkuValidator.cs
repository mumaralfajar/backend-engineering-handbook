using System;
using System.Linq;

static bool IsValidNpwp16(string npwp) => npwp.Length == 16 && npwp.All(char.IsDigit);
static bool IsValidNitku22(string nitku) => nitku.Length == 22 && nitku.All(char.IsDigit);

if (!IsValidNpwp16("1234567890123456") || IsValidNpwp16("123"))
    throw new Exception("NPWP validation gagal");
if (!IsValidNitku22("1234567890123456789012") || IsValidNitku22("999"))
    throw new Exception("NITKU validation gagal");

Console.WriteLine("LULUS CoretaxNpwpNitkuValidator");
