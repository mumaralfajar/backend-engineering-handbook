using System.Diagnostics;

static (string First, string Second) OrderLockIds(string a, string b) =>
    string.CompareOrdinal(a, b) <= 0 ? (a, b) : (b, a);

Debug.Assert(OrderLockIds("SBY-01", "JPR-01") == ("JPR-01", "SBY-01"));
Debug.Assert(OrderLockIds("JPR-01", "SBY-01") == ("JPR-01", "SBY-01"));
Console.WriteLine("Latihan 3 OK");
