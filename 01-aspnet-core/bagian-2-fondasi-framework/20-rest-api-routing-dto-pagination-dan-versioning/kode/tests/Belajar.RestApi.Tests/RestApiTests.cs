// File: tests/Belajar.RestApi.Tests/RestApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Belajar.RestApi.Contracts;
using Belajar.RestApi.Domain;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Belajar.RestApi.Tests;

public sealed class RestApiTests
{
    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    [Fact]
    public async Task VersioningDanDtoMapping_MembedakanV1VsV2DanMenyembunyikanHppCostIdr()
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var v1Res = await client.GetAsync("/api/v1/products/2");
        Assert.Equal(HttpStatusCode.OK, v1Res.StatusCode);
        Assert.True(v1Res.Headers.TryGetValues("api-supported-versions", out var versions));
        Assert.Contains("1.0", string.Join(",", versions));

        var v1Raw = await v1Res.Content.ReadAsStringAsync();
        Assert.DoesNotContain("hppCostIdr", v1Raw, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("\"notes\"", v1Raw, StringComparison.OrdinalIgnoreCase);
        using var v1Doc = JsonDocument.Parse(v1Raw);
        Assert.Equal("Meja", v1Doc.RootElement.GetProperty("category").GetString());
        Assert.Equal(3450000m, v1Doc.RootElement.GetProperty("unitPriceIdr").GetDecimal());

        var v2Res = await client.GetAsync("/api/v2/products/2");
        Assert.Equal(HttpStatusCode.OK, v2Res.StatusCode);
        using var v2Doc = await v2Res.Content.ReadFromJsonAsync<JsonDocument>();
        var pricing = v2Doc!.RootElement.GetProperty("pricing");
        Assert.Equal(3450000m, pricing.GetProperty("unitPriceIdr").GetDecimal());
        Assert.Equal("IDR", pricing.GetProperty("currency").GetString());
        Assert.True(v2Doc.RootElement.GetProperty("availability").GetProperty("readyToShip").GetBoolean());
    }

    [Fact]
    public async Task RouteConstraintDanPagination_OffsetCursorFilteringDanSortAllowList()
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var invalidIdRes = await client.GetAsync("/api/v1/products/0");
        Assert.Equal(HttpStatusCode.NotFound, invalidIdRes.StatusCode);

        var badSortRes = await client.GetAsync("/api/v1/products?sort=DROP_TABLE");
        Assert.Equal(HttpStatusCode.BadRequest, badSortRes.StatusCode);

        var filteredRes = await client.GetAsync("/api/v1/products?category=Kursi&sort=price_desc&page=1&pageSize=2");
        Assert.Equal(HttpStatusCode.OK, filteredRes.StatusCode);
        using var filteredDoc = await filteredRes.Content.ReadFromJsonAsync<JsonDocument>();
        Assert.Equal(2, filteredDoc!.RootElement.GetProperty("totalCount").GetInt32());
        Assert.Equal(1250000m, filteredDoc.RootElement.GetProperty("items")[0].GetProperty("unitPriceIdr").GetDecimal());

        var page1 = await client.GetFromJsonAsync<JsonDocument>("/api/v1/products/cursor?limit=4");
        Assert.True(page1!.RootElement.GetProperty("hasMore").GetBoolean());
        var nextCursor = page1.RootElement.GetProperty("nextCursor").GetString();
        Assert.False(string.IsNullOrWhiteSpace(nextCursor));

        var page2 = await client.GetFromJsonAsync<JsonDocument>($"/api/v1/products/cursor?limit=4&cursor={Uri.EscapeDataString(nextCursor!)}");
        Assert.False(page2!.RootElement.GetProperty("hasMore").GetBoolean());
        Assert.Equal(2, page2.RootElement.GetProperty("items").GetArrayLength());
    }

    [Fact]
    public async Task CreateEndpoint_Mengembalikan201CreatedLocationDanTimestampTimeProvider()
    {
        var fixedNow = new DateTimeOffset(2026, 12, 8, 12, 0, 0, TimeSpan.Zero);

        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.ConfigureServices(services =>
                {
                    services.RemoveAll<TimeProvider>();
                    services.AddSingleton<TimeProvider>(new FixedTimeProvider(fixedNow));
                });
            });

        using var client = factory.CreateClient();
        var payload = new CreateProductRequest(
            "JRF-M99",
            "Meja Konsol Jati",
            ProductCategory.Meja,
            2750000m,
            1650000m,
            5,
            null);

        var postRes = await client.PostAsJsonAsync("/api/v1/products", payload);
        Assert.Equal(HttpStatusCode.Created, postRes.StatusCode);
        Assert.NotNull(postRes.Headers.Location);
        Assert.Contains("/api/v1/products/", postRes.Headers.Location!.ToString());

        using var bodyDoc = await postRes.Content.ReadFromJsonAsync<JsonDocument>();
        Assert.Equal(fixedNow, bodyDoc!.RootElement.GetProperty("createdAtUtc").GetDateTimeOffset());
    }
}
