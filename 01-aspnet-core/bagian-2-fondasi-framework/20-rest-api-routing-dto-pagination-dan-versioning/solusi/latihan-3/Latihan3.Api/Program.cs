using System.Text;

namespace Latihan3.Api;

public sealed record CatalogItem(int Id, string Name, decimal PriceIdr);

public sealed record CursorPageResult(IReadOnlyList<CatalogItem> Items, string? NextCursor, bool HasMore);

public static class CatalogQueryEngine
{
    private static readonly IReadOnlySet<string> ValidSorts = new HashSet<string>(StringComparer.Ordinal)
    {
        "price_asc",
        "price_desc"
    };

    public static IReadOnlyList<CatalogItem> QuerySortedOffset(
        IReadOnlyList<CatalogItem> source,
        string sort,
        int page,
        int pageSize)
    {
        if (!ValidSorts.Contains(sort))
        {
            throw new ArgumentException($"Sort tidak didukung: {sort}", nameof(sort));
        }

        var ordered = sort == "price_asc"
            ? source.OrderBy(x => x.PriceIdr).ThenBy(x => x.Id)
            : source.OrderByDescending(x => x.PriceIdr).ThenBy(x => x.Id);

        return ordered.Skip((Math.Max(1, page) - 1) * pageSize).Take(pageSize).ToList();
    }

    public static CursorPageResult QueryByCursor(
        IReadOnlyList<CatalogItem> source,
        string? cursor,
        int limit)
    {
        int afterId = 0;
        if (!string.IsNullOrWhiteSpace(cursor))
        {
            var decoded = Encoding.UTF8.GetString(Convert.FromBase64String(cursor));
            afterId = int.Parse(decoded);
        }

        var list = source.Where(x => x.Id > afterId).OrderBy(x => x.Id).Take(limit + 1).ToList();
        bool hasMore = list.Count > limit;
        var pageItems = hasMore ? list.Take(limit).ToList() : list;
        string? nextCursor = hasMore && pageItems.Count > 0
            ? Convert.ToBase64String(Encoding.UTF8.GetBytes(pageItems[^1].Id.ToString()))
            : null;

        return new CursorPageResult(pageItems, nextCursor, hasMore);
    }
}
