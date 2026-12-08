using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan2.Tests;

public sealed class KeyedFreightTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task KeyedServices_MenghitungTarifRegulerDanEkspresDenganBenar()
    {
        using var client = _factory.CreateClient();

        var reg = await client.GetFromJsonAsync<FreightResult>("/api/v1/freight/reguler?weightKg=4.5");
        var eks = await client.GetFromJsonAsync<FreightResult>("/api/v1/freight/ekspres?weightKg=4.5");

        Assert.Equal("reguler", reg?.Mode);
        Assert.Equal(56_250m, reg?.CostIdr);
        Assert.Equal("ekspres", eks?.Mode);
        Assert.Equal(109_500m, eks?.CostIdr);
    }

    private sealed record FreightResult(string Mode, decimal CostIdr);
}
