using System;
using System.Security.Cryptography;
using System.Text;

static bool IsValidToken(string provided, string expected)
{
    var a = Encoding.UTF8.GetBytes(provided);
    var b = Encoding.UTF8.GetBytes(expected);
    return a.Length == b.Length && CryptographicOperations.FixedTimeEquals(a, b);
}

if (!IsValidToken("tok-123", "tok-123") || IsValidToken("bad", "tok-123"))
    throw new Exception("Anti-forgery check gagal");

Console.WriteLine("LULUS AntiForgeryTokenValidator");
