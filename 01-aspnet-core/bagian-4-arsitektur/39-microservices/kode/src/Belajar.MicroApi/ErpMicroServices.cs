using System.Collections.Concurrent;

namespace Belajar.MicroApi;

public sealed record ConfirmOrderRequest(string SoNumber, string Sku, decimal Qty, bool SimulatePostReserveFailure);

public sealed record SagaOrderResult(string SoNumber, string Status, decimal InventoryAvailable);

public sealed record OutboxReservationItem(string IdempotencyKey, string SoNumber, string Sku, decimal Qty, bool Processed);

public sealed class SalesReservationSagaService
{
    private readonly ConcurrentDictionary<string, decimal> _inventoryStock = new();
    private readonly ConcurrentDictionary<string, string> _orderStatuses = new();
    private readonly ConcurrentDictionary<string, OutboxReservationItem> _outbox = new();
    private readonly HashSet<string> _processedKeys = [];
    private bool _inventoryOnline = true;

    public SalesReservationSagaService()
    {
        _inventoryStock["FG-BOLT-10"] = 100m;
    }

    public bool SetInventoryOnline(bool online)
    {
        _inventoryOnline = online;
        return _inventoryOnline;
    }

    public SagaOrderResult ConfirmSalesOrder(ConfirmOrderRequest req)
    {
        string idempotencyKey = $"reserve:{req.SoNumber}:{req.Sku}";
        if (!_inventoryOnline)
        {
            _orderStatuses[req.SoNumber] = "PendingReservation";
            _outbox[idempotencyKey] = new OutboxReservationItem(idempotencyKey, req.SoNumber, req.Sku, req.Qty, false);
            return new SagaOrderResult(req.SoNumber, "PendingReservation", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        if (!TryReserveIdempotent(idempotencyKey, req.Sku, req.Qty))
        {
            _orderStatuses[req.SoNumber] = "ReservationFailed";
            return new SagaOrderResult(req.SoNumber, "ReservationFailed", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        if (req.SimulatePostReserveFailure)
        {
            // Kompensasi Saga: lepas reservasi agar stok kembali utuh
            _inventoryStock[req.Sku] = _inventoryStock.GetValueOrDefault(req.Sku) + req.Qty;
            _orderStatuses[req.SoNumber] = "ReservationFailed";
            return new SagaOrderResult(req.SoNumber, "ReservationFailed", _inventoryStock.GetValueOrDefault(req.Sku));
        }

        _orderStatuses[req.SoNumber] = "Confirmed";
        return new SagaOrderResult(req.SoNumber, "Confirmed", _inventoryStock.GetValueOrDefault(req.Sku));
    }

    public int FlushPendingOutbox()
    {
        if (!_inventoryOnline) return 0;

        int flushed = 0;
        foreach (var kv in _outbox.ToArray())
        {
            if (kv.Value.Processed) continue;

            if (TryReserveIdempotent(kv.Value.IdempotencyKey, kv.Value.Sku, kv.Value.Qty))
            {
                _orderStatuses[kv.Value.SoNumber] = "Confirmed";
                _outbox[kv.Key] = kv.Value with { Processed = true };
                flushed++;
            }
        }
        return flushed;
    }

    public string GetOrderStatus(string soNumber) => _orderStatuses.GetValueOrDefault(soNumber, "NotFound");

    private bool TryReserveIdempotent(string key, string sku, decimal qty)
    {
        if (!_processedKeys.Add(key))
        {
            return true;
        }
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

public sealed class YarpRoutePolicy
{
    public string ResolveCluster(string path)
    {
        if (path.StartsWith("/api/v1/inventory", StringComparison.OrdinalIgnoreCase))
        {
            return "inventory-cluster";
        }
        if (path.StartsWith("/api/v1/sales", StringComparison.OrdinalIgnoreCase)
            || path.StartsWith("/api/v1/micro", StringComparison.OrdinalIgnoreCase))
        {
            return "monolith-cluster";
        }
        throw new ArgumentException($"Rute YARP tidak dikenal: {path}");
    }
}
