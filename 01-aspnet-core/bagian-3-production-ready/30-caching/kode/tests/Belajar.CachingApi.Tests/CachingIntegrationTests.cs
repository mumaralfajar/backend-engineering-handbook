using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Belajar.CachingApi.Tests;

public sealed class CachingIntegrationTests
{
    private sealed class MutableTime(DateTimeOffset init) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = init;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public async Task CacheHitMissTtlStampedeTagEvictDanNoStoreBerjalanBenar()
    {
        var clock = new MutableTime(new DateTimeOffset(2026, 6, 15, 8, 0, 0, TimeSpan.Zero));
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.ConfigureServices(s =>
            {
                s.RemoveAll<TimeProvider>();
                s.AddSingleton<TimeProvider>(clock);
            }));

        var svc = factory.Services.GetRequiredService<ErpCatalogCacheService>();
        HttpClient client = factory.CreateClient();

        var parallel = Enumerable.Range(0, 8).Select(_ => svc.GetItemAsync("MM-160"));
        await Task.WhenAll(parallel);
        Assert.Equal(1, svc.SourceReads);

        ItemCatalog? hit = await client.GetFromJsonAsync<ItemCatalog>("/api/v1/items/MM-160");
        Assert.Equal(1_500_000m, hit!.UnitPrice);
        Assert.True(svc.Hits >= 1);

        await client.PutAsJsonAsync("/api/v1/items/MM-160", new { unitPrice = 1_650_000m });
        ItemCatalog? afterEvict = await client.GetFromJsonAsync<ItemCatalog>("/api/v1/items/MM-160");
        Assert.Equal(1_650_000m, afterEvict!.UnitPrice);

        clock.Now = clock.Now.AddMinutes(6);
        await client.GetFromJsonAsync<ItemCatalog>("/api/v1/items/MM-160");
        Assert.Equal(3, svc.SourceReads);

        HttpResponseMessage stockRes = await client.GetAsync("/api/v1/stock/MM-160/live");
        stockRes.EnsureSuccessStatusCode();
        Assert.Contains("no-store", stockRes.Headers.CacheControl!.ToString());
    }
}
