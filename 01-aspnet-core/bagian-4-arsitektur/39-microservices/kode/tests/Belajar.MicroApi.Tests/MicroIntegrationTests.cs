using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.MicroApi.Tests;

public sealed class MicroIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task OfflineInventoryMasukPendingLaluFlushIdempotenDanKompensasiBerjalan()
    {
        using var client = factory.CreateClient();

        await client.PostAsync("/api/v1/micro/inventory/toggle?online=false", null);
        var pendingRes = await client.PostAsJsonAsync("/api/v1/micro/sales-orders/confirm", new
        {
            soNumber = "SO-M39-01",
            sku = "FG-BOLT-10",
            qty = 20m,
            simulatePostReserveFailure = false
        });
        Assert.Equal(HttpStatusCode.OK, pendingRes.StatusCode);
        var pendingBody = await pendingRes.Content.ReadFromJsonAsync<SagaOrderResult>();
        Assert.Equal("PendingReservation", pendingBody!.Status);

        await client.PostAsync("/api/v1/micro/inventory/toggle?online=true", null);
        var flushRes = await client.PostAsync("/api/v1/micro/outbox/flush", null);
        using var flushDoc = JsonDocument.Parse(await flushRes.Content.ReadAsStringAsync());
        Assert.Equal(1, flushDoc.RootElement.GetProperty("flushedCount").GetInt32());

        var compRes = await client.PostAsJsonAsync("/api/v1/micro/sales-orders/confirm", new
        {
            soNumber = "SO-M39-02",
            sku = "FG-BOLT-10",
            qty = 30m,
            simulatePostReserveFailure = true
        });
        var compBody = await compRes.Content.ReadFromJsonAsync<SagaOrderResult>();
        Assert.Equal("ReservationFailed", compBody!.Status);
        Assert.Equal(80m, compBody.InventoryAvailable);
    }

    [Fact]
    public async Task YarpRouteResolverMemetakanClusterTujuan()
    {
        using var client = factory.CreateClient();
        var res = await client.GetAsync("/api/v1/micro/yarp/resolve?path=/api/v1/inventory/stock");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        Assert.Equal("inventory-cluster", doc.RootElement.GetProperty("cluster").GetString());
    }
}
