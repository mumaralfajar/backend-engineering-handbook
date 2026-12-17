using System.Diagnostics;

var outbox = new Queue<(string Key, string SoNumber, decimal Qty)>();
var processedKeys = new HashSet<string>();
decimal stock = 100m;
bool inventoryUp = false;

string status = Confirm("SO-1", 30m);
Debug.Assert(status == "PendingReservation" && stock == 100m);

inventoryUp = true;
Flush();
Flush(); // Replay kedua tidak boleh mengurangi stok dua kali
Debug.Assert(stock == 70m);
Console.WriteLine("LULUS: OfflineInventoryOutbox");

string Confirm(string so, decimal qty)
{
    if (!inventoryUp)
    {
        outbox.Enqueue(($"key:{so}", so, qty));
        return "PendingReservation";
    }
    return "Confirmed";
}

void Flush()
{
    if (!inventoryUp) return;
    while (outbox.Count > 0)
    {
        var item = outbox.Dequeue();
        if (processedKeys.Add(item.Key))
        {
            stock -= item.Qty;
        }
    }
}
