// File: src/Belajar.RestApi/Domain/ProductCatalog.cs
using System.Collections.Concurrent;
using System.Text;

namespace Belajar.RestApi.Domain;

public enum ProductCategory
{
    Kursi,
    Meja,
    Lemari
}

public sealed class ProductEntity
{
    public int Id { get; init; }
    public string Sku { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public ProductCategory Category { get; init; }
    public decimal UnitPriceIdr { get; init; }
    public decimal HppCostIdr { get; init; }
    public int StockQty { get; init; }
    public string? Notes { get; init; }
    public DateTimeOffset CreatedAtUtc { get; init; }
}

public sealed record PagedSlice<T>(
    IReadOnlyList<T> Items,
    int TotalCount,
    int Page,
    int PageSize,
    bool HasNextPage
);

public sealed record CursorSlice<T>(
    IReadOnlyList<T> Items,
    string? NextCursor,
    bool HasMore
);

public sealed class ProductCatalog
{
    private readonly ConcurrentDictionary<int, ProductEntity> _items = new();
    private int _nextId;

    private static readonly IReadOnlySet<string> AllowedSorts = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "name_asc",
        "price_asc",
        "price_desc",
        "id_asc"
    };

    public ProductCatalog()
    {
        var baseTime = new DateTimeOffset(2026, 12, 1, 8, 0, 0, TimeSpan.Zero);
        Seed(new ProductEntity { Sku = "JRF-K01", Name = "Kursi Makan Jati Jepara", Category = ProductCategory.Kursi, UnitPriceIdr = 1250000m, HppCostIdr = 780000m, StockQty = 24, Notes = "Finishing melamin matte", CreatedAtUtc = baseTime.AddHours(1) });
        Seed(new ProductEntity { Sku = "JRF-M01", Name = "Meja Kerja Minimalis 140", Category = ProductCategory.Meja, UnitPriceIdr = 3450000m, HppCostIdr = 2100000m, StockQty = 10, Notes = null, CreatedAtUtc = baseTime.AddHours(2) });
        Seed(new ProductEntity { Sku = "JRF-L01", Name = "Lemari Arsip 2 Pintu", Category = ProductCategory.Lemari, UnitPriceIdr = 4900000m, HppCostIdr = 3150000m, StockQty = 6, Notes = "Kunci pengaman baja", CreatedAtUtc = baseTime.AddHours(3) });
        Seed(new ProductEntity { Sku = "JRF-K02", Name = "Kursi Teras Santai", Category = ProductCategory.Kursi, UnitPriceIdr = 950000m, HppCostIdr = 560000m, StockQty = 18, Notes = null, CreatedAtUtc = baseTime.AddHours(4) });
        Seed(new ProductEntity { Sku = "JRF-M02", Name = "Meja Rapat Kayu Solid", Category = ProductCategory.Meja, UnitPriceIdr = 8750000m, HppCostIdr = 5800000m, StockQty = 3, Notes = "Kapasitas 8 orang", CreatedAtUtc = baseTime.AddHours(5) });
        Seed(new ProductEntity { Sku = "JRF-L02", Name = "Lemari Pakaian Jati Klasik", Category = ProductCategory.Lemari, UnitPriceIdr = 6200000m, HppCostIdr = 3950000m, StockQty = 0, Notes = "Pre-order 14 hari", CreatedAtUtc = baseTime.AddHours(6) });
    }

    private void Seed(ProductEntity entity)
    {
        var id = Interlocked.Increment(ref _nextId);
        _items[id] = new ProductEntity
        {
            Id = id,
            Sku = entity.Sku,
            Name = entity.Name,
            Category = entity.Category,
            UnitPriceIdr = entity.UnitPriceIdr,
            HppCostIdr = entity.HppCostIdr,
            StockQty = entity.StockQty,
            Notes = entity.Notes,
            CreatedAtUtc = entity.CreatedAtUtc
        };
    }

    public static bool IsValidSort(string sort) => AllowedSorts.Contains(sort);

    public ProductEntity? FindById(int id) => _items.GetValueOrDefault(id);

    public ProductEntity Create(
        string sku,
        string name,
        ProductCategory category,
        decimal unitPriceIdr,
        decimal hppCostIdr,
        int stockQty,
        string? notes,
        DateTimeOffset nowUtc)
    {
        var id = Interlocked.Increment(ref _nextId);
        var created = new ProductEntity
        {
            Id = id,
            Sku = sku.Trim().ToUpperInvariant(),
            Name = name.Trim(),
            Category = category,
            UnitPriceIdr = unitPriceIdr,
            HppCostIdr = hppCostIdr,
            StockQty = stockQty,
            Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim(),
            CreatedAtUtc = nowUtc
        };
        _items[id] = created;
        return created;
    }

    public PagedSlice<ProductEntity> QueryOffset(
        int page,
        int pageSize,
        ProductCategory? category,
        decimal? minPriceIdr,
        string sort)
    {
        IEnumerable<ProductEntity> filtered = _items.Values;
        if (category is not null)
        {
            filtered = filtered.Where(p => p.Category == category.Value);
        }
        if (minPriceIdr is not null)
        {
            filtered = filtered.Where(p => p.UnitPriceIdr >= minPriceIdr.Value);
        }

        IOrderedEnumerable<ProductEntity> sorted = sort.ToLowerInvariant() switch
        {
            "price_asc" => filtered.OrderBy(p => p.UnitPriceIdr).ThenBy(p => p.Id),
            "price_desc" => filtered.OrderByDescending(p => p.UnitPriceIdr).ThenBy(p => p.Id),
            "id_asc" => filtered.OrderBy(p => p.Id),
            _ => filtered.OrderBy(p => p.Name, StringComparer.Ordinal).ThenBy(p => p.Id)
        };

        var all = sorted.ToList();
        var clampedPage = Math.Max(1, page);
        var clampedSize = Math.Clamp(pageSize, 1, 50);
        var slice = all.Skip((clampedPage - 1) * clampedSize).Take(clampedSize).ToList();
        var hasNext = clampedPage * clampedSize < all.Count;

        return new PagedSlice<ProductEntity>(slice, all.Count, clampedPage, clampedSize, hasNext);
    }

    public CursorSlice<ProductEntity> QueryCursor(
        string? cursor,
        int limit,
        ProductCategory? category,
        out bool invalidCursor)
    {
        invalidCursor = false;
        int afterId = 0;

        if (!string.IsNullOrWhiteSpace(cursor))
        {
            try
            {
                var raw = Encoding.UTF8.GetString(Convert.FromBase64String(cursor));
                if (!raw.StartsWith("id:", StringComparison.Ordinal)
                    || !int.TryParse(raw.AsSpan(3), out afterId)
                    || afterId < 0)
                {
                    invalidCursor = true;
                    return new CursorSlice<ProductEntity>([], null, false);
                }
            }
            catch (FormatException)
            {
                invalidCursor = true;
                return new CursorSlice<ProductEntity>([], null, false);
            }
        }

        var clampedLimit = Math.Clamp(limit, 1, 50);
        IEnumerable<ProductEntity> query = _items.Values.Where(p => p.Id > afterId);
        if (category is not null)
        {
            query = query.Where(p => p.Category == category.Value);
        }

        var fetched = query.OrderBy(p => p.Id).Take(clampedLimit + 1).ToList();
        var hasMore = fetched.Count > clampedLimit;
        var pageItems = hasMore ? fetched.Take(clampedLimit).ToList() : fetched;
        string? nextCursor = hasMore && pageItems.Count > 0
            ? Convert.ToBase64String(Encoding.UTF8.GetBytes($"id:{pageItems[^1].Id}"))
            : null;

        return new CursorSlice<ProductEntity>(pageItems, nextCursor, hasMore);
    }
}
