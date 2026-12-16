using System.Collections.Concurrent;

namespace Belajar.JobsApi;

public sealed record MrpSuggestion(string ItemCode, decimal NetRequirement, decimal PlannedQty);
public sealed record MrpRunResult(List<MrpSuggestion> Suggestions);

public sealed class ErpMrpJobService
{
    private readonly TimeProvider _time;
    private readonly ConcurrentDictionary<string, DateTimeOffset> _reservations = new();
    private string? _lockOwner;
    private DateTimeOffset _lockUntil = DateTimeOffset.MinValue;
    private readonly object _lockSync = new();

    public ErpMrpJobService(TimeProvider time)
    {
        _time = time;
        _reservations["SO-001"] = time.GetUtcNow().AddDays(-15);
        _reservations["SO-002"] = time.GetUtcNow().AddDays(-5);
    }

    public bool TryAcquireLock(string instanceId, TimeSpan lease)
    {
        lock (_lockSync)
        {
            DateTimeOffset now = _time.GetUtcNow();
            if (_lockOwner is not null && now < _lockUntil && _lockOwner != instanceId)
                return false;

            _lockOwner = instanceId;
            _lockUntil = now.Add(lease);
            return true;
        }
    }

    public void ReleaseLock(string instanceId)
    {
        lock (_lockSync)
        {
            if (_lockOwner == instanceId)
            {
                _lockOwner = null;
                _lockUntil = DateTimeOffset.MinValue;
            }
        }
    }

    public static decimal ComputePlannedQty(
        decimal onHand,
        decimal scheduledReceipts,
        decimal grossRequirement,
        decimal safetyStock,
        decimal orderMultiple,
        decimal minOrderQty)
    {
        decimal projected = onHand + scheduledReceipts - grossRequirement;
        decimal net = Math.Max(0m, safetyStock - projected);
        if (net == 0m) return 0m;
        decimal rounded = Math.Ceiling(net / orderMultiple) * orderMultiple;
        return Math.Max(minOrderQty, rounded);
    }

    public MrpRunResult RunMrp(string instanceId)
    {
        if (!TryAcquireLock(instanceId, TimeSpan.FromMinutes(5)))
            throw new InvalidOperationException($"Lock MRP sedang dipegang oleh {_lockOwner}");

        try
        {
            decimal km01 = ComputePlannedQty(30m, 50m, 200m, 20m, 10m, 10m);
            decimal jatiGross = km01 * 0.025m * 1.10m;
            decimal jatiPlanned = ComputePlannedQty(2.0m, 0.5m, jatiGross, 1.0m, 0.5m, 1.0m);

            return new MrpRunResult([
                new MrpSuggestion("KM-01", 140m, km01),
                new MrpSuggestion("JATI-PAPAN", 2.35m, jatiPlanned)
            ]);
        }
        finally
        {
            ReleaseLock(instanceId);
        }
    }

    public int SweepExpiredReservations()
    {
        DateTimeOffset cutoff = _time.GetUtcNow().AddDays(-14);
        int released = 0;
        foreach (var kvp in _reservations)
        {
            if (kvp.Value < cutoff && _reservations.TryRemove(kvp.Key, out _))
                released++;
        }
        return released;
    }
}
