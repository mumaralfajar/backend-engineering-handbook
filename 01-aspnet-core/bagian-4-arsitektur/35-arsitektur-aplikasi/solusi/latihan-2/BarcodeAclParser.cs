using System.Diagnostics;

var cmd = ParseScannerFrame("WH01|RM-STL-01|25");
Debug.Assert(cmd.Warehouse == "WH01" && cmd.Sku == "RM-STL-01" && cmd.Qty == 25m);

bool invalid = false;
try
{
    ParseScannerFrame("BROKEN-FRAME");
}
catch (ArgumentException)
{
    invalid = true;
}
Debug.Assert(invalid);
Console.WriteLine("LULUS: BarcodeAclParser");

static MaterialCommand ParseScannerFrame(string frame)
{
    string[] parts = frame.Split('|', StringSplitOptions.TrimEntries);
    if (parts.Length != 3 || !decimal.TryParse(parts[2], out decimal qty) || qty <= 0m)
    {
        throw new ArgumentException("Frame scanner tidak valid");
    }
    return new MaterialCommand(parts[0], parts[1], qty);
}

sealed record MaterialCommand(string Warehouse, string Sku, decimal Qty);
