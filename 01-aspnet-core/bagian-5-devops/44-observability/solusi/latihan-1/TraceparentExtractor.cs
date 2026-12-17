using System.Diagnostics;
using System.Text.RegularExpressions;

string traceId = ExtractTraceId("00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01");
Debug.Assert(traceId == "4bf92f3577b34da6a3ce929d0e0e4736");
Console.WriteLine("LULUS: TraceparentExtractor");

static string ExtractTraceId(string header)
{
    var parts = header.Split('-');
    if (parts.Length < 2 || !Regex.IsMatch(parts[1], "^[0-9a-fA-F]{32}$")) throw new ArgumentException("Invalid");
    return parts[1];
}
