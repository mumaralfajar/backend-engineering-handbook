using System.Collections.Concurrent;
using Microsoft.Extensions.Caching.Hybrid;

namespace Belajar.CachingApi;

public sealed record ItemCatalog(string Code, string Name, decimal UnitPrice);

public sealed class ErpCatalogCacheService
{
    public sealed record CachedItemEnvelope(ItemCatalog Item, DateTimeOffset ExpiresAtUtc);

    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(5);

    private readonly HybridCache _hybridCache;
    private readonly TimeProvider _time;
    private readonly ConcurrentDictionary<string, ItemCatalog> _source = new();
    private readonly ConcurrentDictionary<string, decimal> _liveStock = new();
    private int _sourceReads;
    private int _hits;
    private int _misses;

    public ErpCatalogCacheService(HybridCache hybridCache, TimeProvider time)
    {
        _hybridCache = hybridCache;
        _time = time;
        _source["MM-160"] = new ItemCatalog("MM-160", "Meja Makan Jati 160", 1_500_000m);
        _liveStock["MM-160"] = 25m;
    }

    public int SourceReads => Volatile.Read(ref _sourceReads);
    public int Hits => Volatile.Read(ref _hits);
    public int Misses => Volatile.Read(ref _misses);

    public async Task<ItemCatalog> GetItemAsync(string code, CancellationToken ct = default)
    {
        string cacheKey = $"erp:catalog:item:{code}";
        var entryOptions = new HybridCacheEntryOptions
        {
            Expiration = CacheTtl,
            LocalCacheExpiration = CacheTtl,
        };
        string[] tags = [$"item:{code}", "catalog"];

        bool factoryRan = false;
        CachedItemEnvelope envelope = await _hybridCache.GetOrCreateAsync(
            cacheKey,
            async token =>
            {
                factoryRan = true;
                return await LoadFromSourceAsync(code, token);
            },
            options: entryOptions,
            tags: tags,
            cancellationToken: ct);

        // Deterministic TimeProvider check for tests that advance fake clocks beyond MemoryCache tick time.
        if (envelope.ExpiresAtUtc <= _time.GetUtcNow())
        {
            await _hybridCache.RemoveAsync(cacheKey, ct);
            factoryRan = false;
            envelope = await _hybridCache.GetOrCreateAsync(
                cacheKey,
                async token =>
                {
                    factoryRan = true;
                    return await LoadFromSourceAsync(code, token);
                },
                options: entryOptions,
                tags: tags,
                cancellationToken: ct);
        }

        if (factoryRan)
        {
            Interlocked.Increment(ref _misses);
        }
        else
        {
            Interlocked.Increment(ref _hits);
        }

        return envelope.Item;
    }

    private async Task<CachedItemEnvelope> LoadFromSourceAsync(string code, CancellationToken ct)
    {
        await Task.Delay(15, ct);
        Interlocked.Increment(ref _sourceReads);
        ItemCatalog item = _source[code];
        return new CachedItemEnvelope(item, _time.GetUtcNow().Add(CacheTtl));
    }

    public async Task<ItemCatalog> UpdateItemPriceAsync(string code, decimal newPrice, CancellationToken ct = default)
    {
        ItemCatalog current = _source[code];
        ItemCatalog updated = current with { UnitPrice = newPrice };
        _source[code] = updated;
        await _hybridCache.RemoveByTagAsync($"item:{code}", ct);
        return updated;
    }

    public decimal GetLiveStock(string code) => _liveStock[code];
    public void SetLiveStockForTest(string code, decimal qty) => _liveStock[code] = qty;
}
