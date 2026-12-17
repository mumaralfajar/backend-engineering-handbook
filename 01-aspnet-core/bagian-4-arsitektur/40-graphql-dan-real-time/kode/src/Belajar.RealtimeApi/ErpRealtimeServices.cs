using System.Collections.Concurrent;

namespace Belajar.RealtimeApi;

public sealed record SupplierNode(string Code, string Name);
public sealed record PoLineNode(string Sku, decimal Qty);
public sealed record PoGraphQlNode(string PoNumber, string Status, SupplierNode Supplier, List<PoLineNode> Lines);
public sealed record PoGraphQlResponse(List<PoGraphQlNode> Items, int DbQueryCount);
public sealed record StockReorderAlert(string WarehouseCode, string Sku, decimal Available, decimal ReorderPoint, DateTimeOffset OccurredAt);

public sealed class PoGraphQlDataLoaderService
{
    private readonly List<(string PoNumber, string Status, string SupplierCode)> _pos =
    [
        ("PO-001", "APPROVED", "SUP-01"),
        ("PO-002", "RECEIVED", "SUP-02"),
        ("PO-003", "APPROVED", "SUP-01")
    ];

    private readonly Dictionary<string, SupplierNode> _suppliers = new()
    {
        ["SUP-01"] = new SupplierNode("SUP-01", "PT Baja Nusantara"),
        ["SUP-02"] = new SupplierNode("SUP-02", "CV Aluminium Jaya")
    };

    private readonly Dictionary<string, List<PoLineNode>> _lines = new()
    {
        ["PO-001"] = [new PoLineNode("RM-STL-01", 100m)],
        ["PO-002"] = [new PoLineNode("RM-ALU-02", 50m)],
        ["PO-003"] = [new PoLineNode("RM-STL-01", 75m)]
    };

    public PoGraphQlResponse QueryPurchaseOrders(string? statusFilter)
    {
        int dbQueryCount = 0;

        // Query 1: ambil PO terfilter
        dbQueryCount++;
        var filtered = string.IsNullOrWhiteSpace(statusFilter)
            ? _pos
            : _pos.Where(p => string.Equals(p.Status, statusFilter, StringComparison.OrdinalIgnoreCase)).ToList();

        // Query 2: BatchDataLoader untuk semua Supplier sekaligus
        dbQueryCount++;
        var supplierMap = filtered.Select(p => p.SupplierCode).Distinct()
            .ToDictionary(code => code, code => _suppliers[code]);

        // Query 3: BatchDataLoader untuk semua Lines sekaligus
        dbQueryCount++;
        var lineMap = filtered.Select(p => p.PoNumber)
            .ToDictionary(po => po, po => _lines.GetValueOrDefault(po, []));

        var items = filtered.Select(p =>
            new PoGraphQlNode(p.PoNumber, p.Status, supplierMap[p.SupplierCode], lineMap[p.PoNumber])).ToList();

        return new PoGraphQlResponse(items, dbQueryCount);
    }
}

public sealed class WarehouseSignalRHubService
{
    private readonly ConcurrentDictionary<string, List<StockReorderAlert>> _groupAlerts = new();

    public StockReorderAlert PublishReorderAlert(string warehouseCode, string sku, decimal available, decimal reorderPoint)
    {
        var alert = new StockReorderAlert(warehouseCode, sku, available, reorderPoint, DateTimeOffset.UtcNow);
        var list = _groupAlerts.GetOrAdd($"warehouse:{warehouseCode}", _ => []);
        lock (list)
        {
            list.Add(alert);
        }
        return alert;
    }

    public IReadOnlyList<StockReorderAlert> ReadGroupAlerts(string warehouseCode)
    {
        if (!_groupAlerts.TryGetValue($"warehouse:{warehouseCode}", out var list))
        {
            return [];
        }
        lock (list)
        {
            return list.ToList();
        }
    }
}
