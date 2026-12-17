using System.Diagnostics;

var parsed = ParseBomSpan("FG-CHAIR-01|RM-STL-01|4.5");
Debug.Assert(parsed.Finished == "FG-CHAIR-01" && parsed.Component == "RM-STL-01" && parsed.Qty == 4.5m);
Console.WriteLine("LULUS: SpanBomLineParser");

static (string Finished, string Component, decimal Qty) ParseBomSpan(string line)
{
    ReadOnlySpan<char> span = line.AsSpan();
    int p1 = span.IndexOf('|');
    ReadOnlySpan<char> fin = span[..p1];
    ReadOnlySpan<char> rest = span[(p1 + 1)..];
    int p2 = rest.IndexOf('|');
    ReadOnlySpan<char> comp = rest[..p2];
    decimal qty = decimal.Parse(rest[(p2 + 1)..]);
    return (fin.ToString(), comp.ToString(), qty);
}
