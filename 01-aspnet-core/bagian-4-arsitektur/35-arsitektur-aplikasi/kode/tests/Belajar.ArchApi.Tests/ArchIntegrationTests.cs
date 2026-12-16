using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.ArchApi.Tests;

public sealed class ArchIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private sealed class FakeStockPort : IStockLedgerPort
    {
        private decimal _stock = 50m;
        public decimal GetAvailableStock(string warehouseCode, string sku) => _stock;
        public decimal DeductStock(string warehouseCode, string sku, decimal quantity) => _stock -= quantity;
    }

    [Fact]
    public void UseCaseDomainDapatDiujiTanpaWebServer()
    {
        var useCase = new IssueMaterialUseCase(new FakeStockPort());
        var result = useCase.Execute(new IssueMaterialCommand("WH01", "RM-STL-01", 15m));
        Assert.Equal(35m, result.RemainingStock);
    }

    [Fact]
    public async Task ScannerAclEndpointMengembalikan200Dan422SesuaiStok()
    {
        using var client = factory.CreateClient();

        var okResponse = await client.PostAsJsonAsync("/api/v1/arch/scanner/issue", new { rawFrame = "WH01|RM-STL-01|25" });
        Assert.Equal(HttpStatusCode.OK, okResponse.StatusCode);

        var body = await okResponse.Content.ReadFromJsonAsync<IssueMaterialResult>();
        Assert.NotNull(body);
        Assert.Equal(75m, body.RemainingStock);

        var lowStockResponse = await client.PostAsJsonAsync("/api/v1/arch/scanner/issue", new { rawFrame = "WH01|RM-ALU-02|50" });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, lowStockResponse.StatusCode);
    }
}
