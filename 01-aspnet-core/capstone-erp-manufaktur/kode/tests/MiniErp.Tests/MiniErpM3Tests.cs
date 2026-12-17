using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using MiniErp.Api;
using Xunit;

namespace MiniErp.Tests;

public sealed class MiniErpM3Tests
{
    private static WebApplicationFactory<Program> CreateFactory()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"erp_m3_{Guid.NewGuid():N}.db");
        return new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
            b.UseSetting("ConnectionStrings:MiniErp", $"Data Source={dbFile}"));
    }
    [Fact]
    public void ValueObjectDanAggregateM3MenegakkanInvariant()
    {
        var stock = new M3StockBalanceAggregate("RM-STL-01", 50m);
        stock.Reserve(new M3Quantity(30m));
        Assert.Equal(20m, stock.Available);
        Assert.Throws<InvalidOperationException>(() => stock.Reserve(new M3Quantity(25m)));

        var po = new M3PurchaseOrderAggregate("PO-M3-01", new M3Npwp("0123456789012345"));
        Assert.Throws<InvalidOperationException>(() => po.Approve());
        po.AddLine("RM-STL-01", new M3Quantity(10m), new M3Money(50_000m));
        po.Approve();
        Assert.Equal("APPROVED", po.Status);
    }

    [Fact]
    public async Task ModulithCqrsMicroservicesSagaDanGrpcContractBerjalan()
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();

        var modRes = await client.GetAsync("/api/v1/m3/modulith/verify");
        Assert.Equal(HttpStatusCode.OK, modRes.StatusCode);

        await client.PostAsJsonAsync("/api/v1/m3/cqrs/goods-receipt", new { sku = "RM-STL-01", qty = 40m });
        var dash = await client.GetFromJsonAsync<M3PpicDashboardView>("/api/v1/m3/cqrs/dashboard/ppic/RM-STL-01");
        Assert.NotNull(dash);
        Assert.Equal(140m, dash.CurrentStock);

        // Saga offline -> PendingReservation -> flush saat online
        await client.PostAsync("/api/v1/m3/micro/inventory/toggle?online=false", null);
        var pend = await client.PostAsJsonAsync("/api/v1/m3/micro/sales-orders/confirm", new
        {
            soNumber = "SO-M3-10",
            sku = "FG-BOLT-10",
            qty = 20m,
            simulatePostFailure = false
        });
        var pendBody = await pend.Content.ReadFromJsonAsync<M3SagaConfirmResponse>();
        Assert.Equal("PendingReservation", pendBody!.Status);

        await client.PostAsync("/api/v1/m3/micro/inventory/toggle?online=true", null);
        var flushRes = await client.PostAsync("/api/v1/m3/micro/outbox/flush", null);
        using var flushDoc = JsonDocument.Parse(await flushRes.Content.ReadAsStringAsync());
        Assert.Equal(1, flushDoc.RootElement.GetProperty("flushedCount").GetInt32());

        // Saga kompensasi saat post-step gagal
        var failRes = await client.PostAsJsonAsync("/api/v1/m3/micro/sales-orders/confirm", new
        {
            soNumber = "SO-M3-11",
            sku = "FG-BOLT-10",
            qty = 15m,
            simulatePostFailure = true
        });
        var failBody = await failRes.Content.ReadFromJsonAsync<M3SagaConfirmResponse>();
        Assert.Equal("ReservationFailed", failBody!.Status);
        Assert.Equal(80m, failBody.InventoryAvailable);

        // gRPC .proto contract check
        var grpcRes = await client.PostAsJsonAsync("/api/v1/m3/micro/grpc/contract-check", new[] { "sku", "qty", "idempotency_key" });
        using var grpcDoc = JsonDocument.Parse(await grpcRes.Content.ReadAsStringAsync());
        Assert.True(grpcDoc.RootElement.GetProperty("compatible").GetBoolean());
    }

    [Fact]
    public async Task GraphQlDataLoaderSignalRAccessDanPerfBurstBerjalan()
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();

        var gql = await client.GetFromJsonAsync<M3GraphQlPoResponse>("/api/v1/m3/graphql/purchase-orders");
        Assert.NotNull(gql);
        Assert.Equal(3, gql.DbQueryCount);

        await client.PostAsJsonAsync("/api/v1/m3/alerts/reorder", new
        {
            warehouseCode = "WH01",
            sku = "RM-STL-01",
            available = 5m,
            reorderPoint = 20m
        });

        using var forbiddenReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/m3/alerts/warehouse/WH01");
        forbiddenReq.Headers.Add("X-Allowed-Warehouse", "WH02");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.SendAsync(forbiddenReq)).StatusCode);

        using var okReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/m3/alerts/warehouse/WH01");
        okReq.Headers.Add("X-Allowed-Warehouse", "WH01");
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(okReq)).StatusCode);

        var perfRes = await client.PostAsJsonAsync("/api/v1/m3/perf/verify", new
        {
            count = 50,
            bomLines = new[] { "FG-CHAIR-01|RM-STL-01|4.5", "FG-TABLE-01|RM-ALU-02|2.0" }
        });
        var perf = await perfRes.Content.ReadFromJsonAsync<M3PerfBurstResult>();
        Assert.NotNull(perf);
        Assert.Equal(50, perf.Completed);
        Assert.Equal(2, perf.ParsedBomLines);
        Assert.True(perf.WithinSla);
    }
}
