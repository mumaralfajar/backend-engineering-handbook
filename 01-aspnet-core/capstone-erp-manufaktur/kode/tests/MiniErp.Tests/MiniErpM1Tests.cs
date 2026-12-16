using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace MiniErp.Api.Tests;

public sealed class MiniErpM1Tests
{
    private static WebApplicationFactory<Program> CreateFactory(string dbFile) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
            b.UseSetting("ConnectionStrings:MiniErp", $"Data Source={dbFile}"));

    [Fact]
    public async Task PurchaseApproval_EnforcesTwoStepsAndRejectsSelfApproval()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"erp_{Guid.NewGuid():N}.db");
        await using var factory = CreateFactory(dbFile);
        var client = factory.CreateClient();

        var createPr = new HttpRequestMessage(HttpMethod.Post, "/api/v1/purchase-requests");
        createPr.Headers.Add("X-Demo-User", "staf-purchasing");
        createPr.Content = JsonContent.Create(new CreatePrRequest("PR-01", 45_000_000m));
        Assert.Equal(HttpStatusCode.Created, (await client.SendAsync(createPr)).StatusCode);

        var selfApprove = new HttpRequestMessage(HttpMethod.Post, "/api/v1/purchase-requests/PR-01/approve?role=Supervisor");
        selfApprove.Headers.Add("X-Demo-User", "staf-purchasing");
        var selfRes = await client.SendAsync(selfApprove);
        Assert.Equal(HttpStatusCode.Forbidden, selfRes.StatusCode);
        var pd = await selfRes.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal("approval/self-approval-not-allowed", pd!.Type);

        var supApprove = new HttpRequestMessage(HttpMethod.Post, "/api/v1/purchase-requests/PR-01/approve?role=Supervisor");
        supApprove.Headers.Add("X-Demo-User", "supervisor-01");
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(supApprove)).StatusCode);

        var poEarly = await client.PostAsJsonAsync("/api/v1/purchase-orders", new CreatePoRequest("PO-01", "PR-01", 100));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, poEarly.StatusCode);

        var mgrApprove = new HttpRequestMessage(HttpMethod.Post, "/api/v1/purchase-requests/PR-01/approve?role=Manajer");
        mgrApprove.Headers.Add("X-Demo-User", "manajer-01");
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(mgrApprove)).StatusCode);

        var poOk = await client.PostAsJsonAsync("/api/v1/purchase-orders", new CreatePoRequest("PO-01", "PR-01", 100));
        Assert.Equal(HttpStatusCode.Created, poOk.StatusCode);
    }

    [Fact]
    public async Task GoodsReceipt_EnforcesTolerance5Percent_AndIdempotencyKey()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"erp_{Guid.NewGuid():N}.db");
        await using var factory = CreateFactory(dbFile);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ErpDbContext>();
            await db.Database.EnsureCreatedAsync();
            db.PurchaseOrders.Add(new PurchaseOrder { Id = "PO-100", PurchaseRequestId = "PR-X", OrderedQty = 100 });
            await db.SaveChangesAsync();
        }
        var client = factory.CreateClient();

        var gr1 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/goods-receipts");
        gr1.Headers.Add("Idempotency-Key", "gr-k1");
        gr1.Content = JsonContent.Create(new GoodsReceiptRequest("PO-100", 60));
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(gr1)).StatusCode);

        var grReplay = new HttpRequestMessage(HttpMethod.Post, "/api/v1/goods-receipts");
        grReplay.Headers.Add("Idempotency-Key", "gr-k1");
        grReplay.Content = JsonContent.Create(new GoodsReceiptRequest("PO-100", 60));
        var replayBody = await (await client.SendAsync(grReplay)).Content.ReadFromJsonAsync<PurchaseOrder>();
        Assert.Equal(60, replayBody!.ReceivedQty);

        var gr2 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/goods-receipts");
        gr2.Headers.Add("Idempotency-Key", "gr-k2");
        gr2.Content = JsonContent.Create(new GoodsReceiptRequest("PO-100", 45));
        var gr2Body = await (await client.SendAsync(gr2)).Content.ReadFromJsonAsync<PurchaseOrder>();
        Assert.Equal("Received", gr2Body!.Status);

        var gr3 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/goods-receipts");
        gr3.Headers.Add("Idempotency-Key", "gr-k3");
        gr3.Content = JsonContent.Create(new GoodsReceiptRequest("PO-100", 1));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await client.SendAsync(gr3)).StatusCode);
    }

    [Fact]
    public async Task InventoryIssue_ParallelRequests_NeverGoNegative_AndInvoicePpnMatchesBr24()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"erp_{Guid.NewGuid():N}.db");
        await using var factory = CreateFactory(dbFile);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ErpDbContext>();
            await db.Database.EnsureCreatedAsync();
            db.WarehouseStocks.Add(new WarehouseStock { Sku = "JATI-01", OnHandQty = 10, Version = 1 });
            await db.SaveChangesAsync();
        }
        var client = factory.CreateClient();

        var tasks = new[]
        {
            client.PostAsJsonAsync("/api/v1/inventory/issue", new IssueStockRequest("JATI-01", 7)),
            client.PostAsJsonAsync("/api/v1/inventory/issue", new IssueStockRequest("JATI-01", 7)),
        };
        var results = await Task.WhenAll(tasks);
        var codes = results.Select(r => r.StatusCode).OrderBy(c => c).ToArray();
        Assert.Equal(new[] { HttpStatusCode.OK, HttpStatusCode.UnprocessableEntity }, codes);

        var invRes = await client.PostAsJsonAsync("/api/v1/invoices", new CreateInvoiceRequest(13_062_500m));
        var inv = await invRes.Content.ReadFromJsonAsync<InvoiceResult>();
        Assert.Equal(1_567_500m, inv!.PpnIdr);
    }
}
