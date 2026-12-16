using System.Collections.Concurrent;

namespace Belajar.CachingApi;

public sealed record ItemCatalog(string Code, string Name, decimal UnitPrice);

public sealed class ErpCatalogCacheService
{
    private sealed record CacheEntry(ItemCatalog Value, string Tag, DateTimeOffset ExpiresAtUtc);

    private readonly TimeProvider _time;
    private readonly ConcurrentDictionary<string, ItemCatalog> _source = new();
    private readonly ConcurrentDictionary<string, decimal> _liveStock = new();
    private readonly ConcurrentDictionary<string, CacheEntry> _cache = new();
    private readonly ConcurrentDictionary<string, Task<ItemCatalog>> _inFlight = new();
    private int _sourceReads;
    private int _hits;
    private int _misses;

    public ErpCatalogCacheService(TimeProvider time)
    {
        _time = time;
        _source["MM-160"] = new ItemCatalog("MM-160", "Meja Makan Jati 160", 1_500_000m);
        _liveStock["MM-160"] = 25m;
    }

    public int SourceReads => Volatile.Read(ref _sourceReads);
    public int Hits => Volatile.Read(ref _hits);
    public int Misses => Volatile.Read(ref _misses);

    public async Task<ItemCatalog> GetItemAsync(string code)
    {
        DateTimeOffset now = _time.GetUtcNow();
        if (_cache.TryGetValue(code, out CacheEntry? entry) && now < entry.ExpiresAtUtc)
        {
            Interlocked.Increment(ref _hits);
            return entry.Value;
        }

        Interlocked.Increment(ref _misses);
        Task<ItemCatalog> task = _inFlight.GetOrAdd(code, c => LoadAndCacheAsync(c, now));
        try
        {
            return await task;
        }
        finally
        {
            _inFlight.TryRemove(new KeyValuePair<string, Task<ItemCatalog>>(code, task));
        }
    }

    private async Task<ItemCatalog> LoadAndCacheAsync(string code, DateTimeOffset now)
    {
        await Task.Yield();
        Interlocked.Increment(ref _sourceReads);
        ItemCatalog item = _source[code];
        _cache[code] = new CacheEntry(item, $"item:{code}", now.AddMinutes(5));
        return item;
    }

    public ItemCatalog UpdateItemPrice(string code, decimal newPrice)
    {
        ItemCatalog current = _source[code];
        ItemCatalog updated = current with { UnitPrice = newPrice };
        _source[code] = updated;
        EvictByTag($"item:{code}");
        return updated;
    }

    public void EvictByTag(string tag)
    {
        foreach (var kvp in _cache)
        {
            if (kvp.Value.Tag == tag)
            {
                _cache.TryRemove(kvp.Key, out _);
            }
        }
    }

    public decimal GetLiveStock(string code) => _liveStock[code];
    public void SetLiveStockForTest(string code, decimal qty) => _liveStock[code] = qty;
}
