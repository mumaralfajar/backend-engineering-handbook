using System.Diagnostics;

Debug.Assert(IsAllowed("ErpModules.Sales.OrderService", "ErpModules.Inventory.Contracts.IInventoryApi"));
Debug.Assert(!IsAllowed("ErpModules.Sales.OrderService", "ErpModules.Inventory.Internal.StockDbContext"));
Debug.Assert(IsAllowed("ErpModules.Inventory.InventoryService", "ErpModules.Inventory.Internal.StockDbContext"));
Console.WriteLine("LULUS: InternalBoundaryChecker");

static bool IsAllowed(string callerType, string targetType)
{
    string callerMod = callerType.Split('.')[1];
    string targetMod = targetType.Split('.')[1];
    if (callerMod == targetMod) return true;
    return !targetType.Contains(".Internal.", StringComparison.Ordinal);
}
