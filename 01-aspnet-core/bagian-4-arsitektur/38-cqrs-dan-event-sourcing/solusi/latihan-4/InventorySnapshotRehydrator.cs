using System.Diagnostics;

var snapshot = new StockSnapshot(Version: 2, Balance: 150m);
List<StoredStockEvent> stream =
[
    new(1, 100m),
    new(2, 50m),
    new(3, -30m)
];

decimal balance = snapshot.Balance;
int replayed = 0;
foreach (var ev in stream.Where(e => e.Version > snapshot.Version))
{
    balance += ev.Delta;
    replayed++;
}

Debug.Assert(replayed == 1 && balance == 120m);
Console.WriteLine("LULUS: InventorySnapshotRehydrator");

sealed record StockSnapshot(long Version, decimal Balance);
sealed record StoredStockEvent(long Version, decimal Delta);
