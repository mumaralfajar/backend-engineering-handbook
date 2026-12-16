using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.CqrsApi.Tests;

public sealed class CqrsIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task CommandPenerimaanBarangMemproyeksikanReadModelDashboardPpic()
    {
        using var client = factory.CreateClient();

        var cmdRes = await client.PostAsJsonAsync("/api/v1/cqrs/goods-receipt", new
        {
            sku = "RM-STL-01",
            quantity = 45m,
            poNumber = "PO-2026-088"
        });
        Assert.Equal(HttpStatusCode.OK, cmdRes.StatusCode);

        var view = await client.GetFromJsonAsync<PpicDashboardView>("/api/v1/cqrs/dashboard/ppic/RM-STL-01");
        Assert.NotNull(view);
        Assert.Equal(145m, view.CurrentStock);
        Assert.Equal(45m, view.TotalReceivedToday);
        Assert.Equal(1, view.ReceiptCount);
        Assert.Equal("PO-2026-088", view.LastPoNumber);
    }
}
