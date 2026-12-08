using System.Net;
using System.Net.Http.Json;
using Latihan4.Api.Controllers;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan4.Tests;

public sealed class HybridControllerTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task MinimalHealthDanControllerItems_KeduanyaAktifBersamaan()
    {
        using var client = _factory.CreateClient();

        var health = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);

        var items = await client.GetFromJsonAsync<ErpItem[]>("/api/v1/items");
        Assert.NotNull(items);
        Assert.Equal(2, items.Length);

        var detail = await client.GetAsync("/api/v1/items/RM-JATI-PAPAN");
        Assert.Equal(HttpStatusCode.OK, detail.StatusCode);

        var missing = await client.GetAsync("/api/v1/items/TIDAK-ADA");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }
}
