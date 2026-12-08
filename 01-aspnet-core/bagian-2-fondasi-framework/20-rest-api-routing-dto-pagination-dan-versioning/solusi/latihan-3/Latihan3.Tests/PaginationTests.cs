using Latihan3.Api;
using Xunit;

namespace Latihan3.Tests;

public sealed class PaginationTests
{
    private static readonly IReadOnlyList<CatalogItem> Seed =
    [
        new(1, "Kursi A", 800000m),
        new(2, "Meja B", 3200000m),
        new(3, "Lemari C", 5100000m),
        new(4, "Bangku D", 450000m),
        new(5, "Rak E", 1950000m)
    ];

    [Fact]
    public void OffsetAllowListDanCursor_BekerjaSesuaiKontrak()
    {
        Assert.Throws<ArgumentException>(() => CatalogQueryEngine.QuerySortedOffset(Seed, "hacked", 1, 2));

        var topTwo = CatalogQueryEngine.QuerySortedOffset(Seed, "price_desc", 1, 2);
        Assert.Equal(5100000m, topTwo[0].PriceIdr);
        Assert.Equal(3200000m, topTwo[1].PriceIdr);

        var p1 = CatalogQueryEngine.QueryByCursor(Seed, null, 3);
        Assert.True(p1.HasMore);
        Assert.Equal(3, p1.Items.Count);

        var p2 = CatalogQueryEngine.QueryByCursor(Seed, p1.NextCursor, 3);
        Assert.False(p2.HasMore);
        Assert.Equal([4, 5], p2.Items.Select(x => x.Id).ToArray());
    }
}
