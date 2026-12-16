using System.Diagnostics;

List<StockEvent> stream =
[
    new StockInitialized(100m),
    new StockAdded(50m),
    new StockDeducted(35m)
];

decimal balance = 0m;
foreach (var ev in stream)
{
    balance = ev switch
    {
        StockInitialized init => init.OpeningQty,
        StockAdded add => balance + add.Qty,
        StockDeducted sub => balance - sub.Qty,
        _ => balance
    };
}
Debug.Assert(balance == 115m);
Console.WriteLine("LULUS: StockEventStoreReplay");

abstract record StockEvent;
sealed record StockInitialized(decimal OpeningQty) : StockEvent;
sealed record StockAdded(decimal Qty) : StockEvent;
sealed record StockDeducted(decimal Qty) : StockEvent;
