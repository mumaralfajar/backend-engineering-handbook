// File: solusi/latihan-2/Latihan2.Tests/WarehouseFilterTests.cs
using System.Net;
using System.Net.Http.Json;
using Latihan2.Api;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Latihan2.Tests;

public sealed class WarehouseFilterTests
{
    [Theory]
    [InlineData("/api/v1/stock-adjustments")] // Minimal API
    [InlineData("/api/v1/stock-counts")]      // controller MVC
    public async Task GudangTidakDikenal_DitolakSebelumHandler(string url)
    {
        using var factory = new WebApplicationFactory<Program>();
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Warehouse-Code", "XXX");

        var response = await client.PostAsJsonAsync(url, new { itemCode = "BB-001", quantity = 2.5m });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Empty(factory.Services.GetRequiredService<StockLedger>().Entries);
    }

    [Theory]
    [InlineData("/api/v1/stock-adjustments")]
    [InlineData("/api/v1/stock-counts")]
    public async Task GudangDikenal_Diproses(string url)
    {
        using var factory = new WebApplicationFactory<Program>();
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Warehouse-Code", "SBY");

        var response = await client.PostAsJsonAsync(url, new { itemCode = "BB-001", quantity = 2.5m });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var entry = Assert.Single(factory.Services.GetRequiredService<StockLedger>().Entries);
        Assert.Equal("SBY", entry.Warehouse);
        Assert.Equal(2.5m, entry.Adjustment.Quantity);
    }
}
