Queue<string> antreanPo = new(["PO-01", "PO-02", "PO-03"]);
List<string> keluar = [];
while (keluar.Count < 2 && antreanPo.TryDequeue(out string? item))
{
    keluar.Add(item);
}

Stack<string> riwayatRevisi = new();
riwayatRevisi.Push("REVISI-A");
riwayatRevisi.Push("REVISI-B");
riwayatRevisi.TryPop(out string? revisiUndo);

LinkedList<string> rute = new(["A", "B", "C"]);
LinkedListNode<string>? nodeB = rute.Find("B");
if (nodeB is not null)
{
    rute.AddBefore(nodeB, "VIP");
}

Console.WriteLine($"Antrean FIFO keluar: {string.Join(", ", keluar)}");
Console.WriteLine($"Undo LIFO: {revisiUndo}");
Console.WriteLine($"Rute final: {string.Join(" -> ", rute)}");
