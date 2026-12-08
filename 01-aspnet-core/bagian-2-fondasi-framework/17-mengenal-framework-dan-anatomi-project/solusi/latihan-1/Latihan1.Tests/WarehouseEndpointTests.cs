using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan1.Tests;

public sealed class WarehouseEndpointTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task DaftarGudang_MengembalikanDuaGudangResmi()
    {
        using var client = _factory.CreateClient();
        var hasil = await client.GetFromJsonAsync<WarehouseDto[]>("/api/v1/warehouses");
        Assert.NotNull(hasil);
        Assert.Equal(2, hasil.Length);
    }

    [Fact]
    public async Task DetailGudang_Mengembalikan200UntukKodeSahDan404UntukKodeAsing()
    {
        using var client = _factory.CreateClient();

        var ok = await client.GetAsync("/api/v1/warehouses/JPR-BB");
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);

        var notFound = await client.GetAsync("/api/v1/warehouses/TIDAK-ADA");
        Assert.Equal(HttpStatusCode.NotFound, notFound.StatusCode);
    }
}
