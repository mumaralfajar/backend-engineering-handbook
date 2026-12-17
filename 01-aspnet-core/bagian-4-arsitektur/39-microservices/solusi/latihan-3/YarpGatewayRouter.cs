using System.Diagnostics;

Debug.Assert(ResolveCluster("/api/v1/inventory/stock") == "inventory-cluster");
Debug.Assert(ResolveCluster("/api/v1/sales/orders") == "monolith-cluster");
Console.WriteLine("LULUS: YarpGatewayRouter");

static string ResolveCluster(string path)
{
    if (path.StartsWith("/api/v1/inventory", StringComparison.OrdinalIgnoreCase)) return "inventory-cluster";
    if (path.StartsWith("/api/v1/sales", StringComparison.OrdinalIgnoreCase)) return "monolith-cluster";
    throw new ArgumentException("Rute tidak dikenal");
}
