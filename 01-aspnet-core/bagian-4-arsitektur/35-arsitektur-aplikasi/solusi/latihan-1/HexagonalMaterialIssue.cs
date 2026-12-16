using System.Diagnostics;

var port = new FakeStockPort();
var useCase = new IssueMaterialUseCase(port);

decimal remaining = useCase.Issue("WH01", "RM-STL-01", 30m);
Debug.Assert(remaining == 70m);

bool threw = false;
try
{
    useCase.Issue("WH01", "RM-STL-01", 80m);
}
catch (InvalidOperationException)
{
    threw = true;
}
Debug.Assert(threw);
Console.WriteLine("LULUS: HexagonalMaterialIssue");

interface IStockPort
{
    decimal Available(string wh, string sku);
    decimal Deduct(string wh, string sku, decimal qty);
}

sealed class FakeStockPort : IStockPort
{
    private decimal _balance = 100m;
    public decimal Available(string wh, string sku) => _balance;
    public decimal Deduct(string wh, string sku, decimal qty) => _balance -= qty;
}

sealed class IssueMaterialUseCase(IStockPort port)
{
    public decimal Issue(string wh, string sku, decimal qty)
    {
        if (port.Available(wh, sku) < qty)
        {
            throw new InvalidOperationException("Stok kurang");
        }
        return port.Deduct(wh, sku, qty);
    }
}
