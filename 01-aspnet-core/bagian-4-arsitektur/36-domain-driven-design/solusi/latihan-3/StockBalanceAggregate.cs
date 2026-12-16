using System.Diagnostics;

var stock = new StockBalance("RM-STL-01", 100m);
var ev = stock.Reserve(40m);
Debug.Assert(ev.Reserved == 40m && stock.Available == 60m);

bool exceeded = false;
try
{
    stock.Reserve(70m);
}
catch (InvalidOperationException)
{
    exceeded = true;
}
Debug.Assert(exceeded);
Console.WriteLine("LULUS: StockBalanceAggregate");

sealed record StockReserved(string Sku, decimal Reserved);

sealed class StockBalance(string sku, decimal onHand)
{
    public decimal OnHand { get; private set; } = onHand;
    public decimal Reserved { get; private set; }
    public decimal Available => OnHand - Reserved;

    public StockReserved Reserve(decimal qty)
    {
        if (qty <= 0m || Available < qty) throw new InvalidOperationException("Stok tidak cukup");
        Reserved += qty;
        return new StockReserved(sku, Reserved);
    }

    public void Release(decimal qty)
    {
        if (qty <= 0m || Reserved < qty) throw new InvalidOperationException("Release invalid");
        Reserved -= qty;
    }
}
