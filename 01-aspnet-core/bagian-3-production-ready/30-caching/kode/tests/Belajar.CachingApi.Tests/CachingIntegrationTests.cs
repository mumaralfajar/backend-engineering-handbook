using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Caching.Hybrid;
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

        Assert.NotNull(factory.Services.GetService<HybridCache>());
        var svc = factory.Services.GetRequiredService<ErpCatalogCacheService>();
        HttpClient client = factory.CreateClient();

        var parallel = Enumerable.Range(0, 8).Select(_ => svc.GetItemAsync("MM-160"));
        await Task.WhenAll(parallel);
        Assert.Equal(1, svc.SourceReads);

        HttpResponseMessage firstHttp = await client.GetAsync("/api/v1/items/MM-160");
        firstHttp.EnsureSuccessStatusCode();
        string? etag = firstHttp.Headers.ETag?.Tag;
        Assert.False(string.IsNullOrWhiteSpace(etag));
        ItemCatalog? hit = await firstHttp.Content.ReadFromJsonAsync<ItemCatalog>();
        Assert.Equal(1_500_000m, hit!.UnitPrice);
        Assert.True(svc.Hits >= 1);

        using var conditionalReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/items/MM-160");
        conditionalReq.Headers.TryAddWithoutValidation("If-None-Match", etag);
        HttpResponseMessage notModified = await client.SendAsync(conditionalReq);
        Assert.Equal(HttpStatusCode.NotModified, notModified.StatusCode);

        await client.PutAsJsonAsync("/api/v1/items/MM-160", new { unitPrice = 1_650_000m });
        HttpResponseMessage afterEvictRes = await client.GetAsync("/api/v1/items/MM-160");
        afterEvictRes.EnsureSuccessStatusCode();
        Assert.NotEqual(etag, afterEvictRes.Headers.ETag?.Tag);
        ItemCatalog? afterEvict = await afterEvictRes.Content.ReadFromJsonAsync<ItemCatalog>();
        Assert.Equal(1_650_000m, afterEvict!.UnitPrice);

        clock.Now = clock.Now.AddMinutes(6);
        await client.GetFromJsonAsync<ItemCatalog>("/api/v1/items/MM-160");
        Assert.Equal(3, svc.SourceReads);

        HttpResponseMessage stockRes = await client.GetAsync("/api/v1/stock/MM-160/live");
        stockRes.EnsureSuccessStatusCode();
        Assert.Contains("no-store", stockRes.Headers.CacheControl!.ToString());
    }
}
