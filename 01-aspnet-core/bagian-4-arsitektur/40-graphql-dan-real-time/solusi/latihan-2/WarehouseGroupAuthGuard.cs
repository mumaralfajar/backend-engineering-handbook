using System.Diagnostics;

Debug.Assert(CanJoinGroup("WH01", "warehouse:WH01"));
Debug.Assert(!CanJoinGroup("WH01", "warehouse:WH02"));
Console.WriteLine("LULUS: WarehouseGroupAuthGuard");

static bool CanJoinGroup(string userWarehouseClaim, string groupName)
    => string.Equals(groupName, $"warehouse:{userWarehouseClaim}", StringComparison.OrdinalIgnoreCase);
