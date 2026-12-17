using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.RealtimeApi.Tests;

public sealed class RealtimeIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task GraphQlPurchaseOrdersMenggunakanDataLoaderBebasNPlusOne()
    {
        using var client = factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/v1/realtime/graphql/purchase-orders", new { status = "APPROVED" });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var body = await res.Content.ReadFromJsonAsync<PoGraphQlResponse>();
        Assert.NotNull(body);
        Assert.Equal(2, body.Items.Count);
        Assert.Equal(3, body.DbQueryCount);
    }

    [Fact]
    public async Task AlertGudangTerisolasiDanSseMengembalikanTextEventStream()
    {
        using var client = factory.CreateClient();

        await client.PostAsJsonAsync("/api/v1/realtime/alerts/reorder", new
        {
            warehouseCode = "WH01",
            sku = "RM-STL-01",
            available = 5m,
            reorderPoint = 20m
        });

        using var forbiddenReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/realtime/alerts/warehouse/WH01");
        forbiddenReq.Headers.Add("X-Allowed-Warehouse", "WH02");
        var forbiddenRes = await client.SendAsync(forbiddenReq);
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenRes.StatusCode);

        using var okReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/realtime/alerts/warehouse/WH01");
        okReq.Headers.Add("X-Allowed-Warehouse", "WH01");
        var okRes = await client.SendAsync(okReq);
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);

        var alerts = await okRes.Content.ReadFromJsonAsync<List<StockReorderAlert>>();
        Assert.NotNull(alerts);
        Assert.Single(alerts);

        var sseRes = await client.GetAsync("/api/v1/realtime/events/sse");
        Assert.Equal("text/event-stream", sseRes.Content.Headers.ContentType?.MediaType);
    }
}
