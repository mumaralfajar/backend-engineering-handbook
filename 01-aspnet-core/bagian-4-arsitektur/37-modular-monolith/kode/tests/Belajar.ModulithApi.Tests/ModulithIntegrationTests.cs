using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ErpModules.Sales;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.ModulithApi.Tests;

public sealed class ModulithIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void ArchitectureTestMemastikanNolPelanggaranInternal()
    {
        var violations = ModuleBoundaryGuard.VerifyAssembly(typeof(SalesOrderModuleService).Assembly);
        Assert.Empty(violations);
    }

    [Fact]
    public async Task KonfirmasiSalesOrderMemicuEventKeProductionDanLolosBoundaryCheck()
    {
        using var client = factory.CreateClient();

        var verifyRes = await client.GetAsync("/api/v1/modulith/verify-boundaries");
        Assert.Equal(HttpStatusCode.OK, verifyRes.StatusCode);

        var confirmRes = await client.PostAsJsonAsync("/api/v1/modulith/sales-orders/confirm", new
        {
            soNumber = "SO-2026-01",
            sku = "FG-BOLT-10",
            qty = 25m
        });
        Assert.Equal(HttpStatusCode.OK, confirmRes.StatusCode);

        using var doc = JsonDocument.Parse(await confirmRes.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("confirmed").GetBoolean());
        Assert.Equal(1, doc.RootElement.GetProperty("plannedWorkOrders").GetArrayLength());
    }
}
