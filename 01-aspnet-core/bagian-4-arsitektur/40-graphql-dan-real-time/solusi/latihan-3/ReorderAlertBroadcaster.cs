using System.Diagnostics;

List<string> sentGroups = [];
CheckAndAlert("WH01", "RM-STL-01", available: 8m, reorderPoint: 20m, g => sentGroups.Add(g));
CheckAndAlert("WH01", "RM-ALU-02", available: 50m, reorderPoint: 20m, g => sentGroups.Add(g));

Debug.Assert(sentGroups.Count == 1 && sentGroups[0] == "warehouse:WH01");
Console.WriteLine("LULUS: ReorderAlertBroadcaster");

static void CheckAndAlert(string wh, string sku, decimal available, decimal reorderPoint, Action<string> sendToGroup)
{
    if (available < reorderPoint)
    {
        sendToGroup($"warehouse:{wh}");
    }
}
