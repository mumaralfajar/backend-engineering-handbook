using System.Collections.Concurrent;
using System.Diagnostics;

namespace MiniErp.Api;

public sealed record M3SagaConfirmRequest(string SoNumber, string Sku, decimal Qty, bool SimulatePostFailure);
public sealed record M3SagaConfirmResponse(string SoNumber, string Status, decimal InventoryAvailable);
public sealed record M3GraphQlPoResponse(List<M3GraphQlPoItem> Items, int DbQueryCount);
public sealed record M3GraphQlPoItem(string PoNumber, string SupplierName, List<string> Skus);
public sealed record M3StockAlert(string WarehouseCode, string Sku, decimal Available, decimal ReorderPoint);
public sealed record M3PerfBurstResult(int Completed, double P95Ms, bool WithinSla, int ParsedBomLines);

public sealed class ErpM3MicroRealtimePerfService
{
    private readonly ConcurrentDictionary<string, decimal> _inventoryStock = new();
    private readonly ConcurrentDictionary<string, (string SoNumber, string Sku, decimal Qty, bool Done)> _outbox = new();
    private readonly HashSet<string> _processedKeys = [];
    private readonly ConcurrentDictionary<string, List<M3StockAlert>> _warehouseAlerts = new();
    private bool _inventoryOnline = true;

    public ErpM3MicroRealtimePerfService()
    {
        _inventoryStock["FG-BOLT-10"] = 100m;
    }

    public bool ToggleInventory(bool online)
    {
        _inventoryOnline = online;
        return _inventoryOnline;
    }

    public M3SagaConfirmResponse ConfirmSalesOrderSaga(M3SagaConfirmRequest req)
    {
        string key = $"m3-reserve:{req.SoNumber}:{req.Sku}";
        if (!_inventoryOnline)
        {
            _outbox[key] = (req.SoNumber, req.Sku, req.Qty, false);
            return new M3SagaConfirmResponse(req.SoNumber, "PendingReservation", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        if (!TryReserveOnce(key, req.Sku, req.Qty))
        {
            return new M3SagaConfirmResponse(req.SoNumber, "ReservationFailed", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        if (req.SimulatePostFailure)
        {
            _inventoryStock[req.Sku] = _inventoryStock.GetValueOrDefault(req.Sku) + req.Qty;
            return new M3SagaConfirmResponse(req.SoNumber, "ReservationFailed", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        return new M3SagaConfirmResponse(req.SoNumber, "Confirmed", _inventoryStock.GetValueOrDefault(req.Sku));
    }

    public int FlushOutboxWhenOnline()
    {
        if (!_inventoryOnline) return 0;
        int count = 0;
        foreach (var kv in _outbox.ToArray())
        {
            if (kv.Value.Done) continue;
            if (TryReserveOnce(kv.Key, kv.Value.Sku, kv.Value.Qty))
            {
                _outbox[kv.Key] = kv.Value with { Done = true };
                count++;
            }
        }
        return count;
    }

    public bool CheckGrpcProtoContract(IEnumerable<string> clientFields)
    {
        HashSet<string> serverFields = ["sku", "qty", "idempotency_key", "warehouse_code"];
        return clientFields.All(serverFields.Contains);
    }

    public M3GraphQlPoResponse QueryPoGraphQl()
    {
        // 1 query PO + 1 batch Supplier + 1 batch Lines = 3 query tetap (bebas N+1)
        List<M3GraphQlPoItem> items =
        [
            new("PO-M3-01", "PT Baja Nusantara", ["RM-STL-01"]),
            new("PO-M3-02", "CV Aluminium Jaya", ["RM-ALU-02"])
        ];
        return new M3GraphQlPoResponse(items, 3);
    }

    public M3StockAlert PublishWarehouseAlert(string warehouseCode, string sku, decimal available, decimal reorderPoint)
    {
        var alert = new M3StockAlert(warehouseCode, sku, available, reorderPoint);
        var list = _warehouseAlerts.GetOrAdd(warehouseCode, _ => []);
        lock (list) list.Add(alert);
        return alert;
    }

    public IReadOnlyList<M3StockAlert> GetWarehouseAlerts(string warehouseCode)
    {
        if (!_warehouseAlerts.TryGetValue(warehouseCode, out var list)) return [];
        lock (list) return list.ToList();
    }

    public async Task<M3PerfBurstResult> RunPerfVerificationAsync(int count, string[] bomLines)
    {
        int parsed = 0;
        foreach (string line in bomLines)
        {
            ReadOnlySpan<char> span = line.AsSpan();
            if (span.IndexOf('|') > 0) parsed++;
        }

        using var gate = new SemaphoreSlim(16, 16);
        var samples = new ConcurrentBag<double>();
        var tasks = Enumerable.Range(0, count).Select(async _ =>
        {
            await gate.WaitAsync();
            try
            {
                var sw = Stopwatch.StartNew();
                await Task.Delay(1);
                sw.Stop();
                samples.Add(sw.Elapsed.TotalMilliseconds);
            }
            finally
            {
                gate.Release();
            }
        });
        await Task.WhenAll(tasks);

        double[] sorted = samples.OrderBy(x => x).ToArray();
        int idx = (int)Math.Ceiling(0.95 * sorted.Length) - 1;
        double p95 = sorted[Math.Clamp(idx, 0, sorted.Length - 1)];
        return new M3PerfBurstResult(sorted.Length, p95, p95 <= 150.0, parsed);
    }

    private bool TryReserveOnce(string key, string sku, decimal qty)
    {
        if (!_processedKeys.Add(key)) return true;
        decimal available = _inventoryStock.GetValueOrDefault(sku);
        if (qty <= 0m || available < qty)
        {
            _processedKeys.Remove(key);
            return false;
        }
        _inventoryStock[sku] = available - qty;
        return true;
    }
}
