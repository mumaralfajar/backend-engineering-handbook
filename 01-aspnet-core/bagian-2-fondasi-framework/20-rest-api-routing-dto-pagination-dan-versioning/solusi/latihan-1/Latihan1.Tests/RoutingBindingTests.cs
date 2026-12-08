using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan1.Tests;

public sealed class RoutingBindingTests
{
    [Fact]
    public async Task AsParametersDanRouteConstraint_MemisahkanRouteValidDanMenolakNol()
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var zeroRes = await client.GetAsync("/api/materials/0");
        Assert.Equal(HttpStatusCode.NotFound, zeroRes.StatusCode);

        using var req = new HttpRequestMessage(HttpMethod.Get, "/api/materials/7?includeStock=true");
        req.Headers.Add("X-Correlation-Id", "corr-jrf-77");
        var okRes = await client.SendAsync(req);

        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);
        using var doc = await okRes.Content.ReadFromJsonAsync<JsonDocument>();
        Assert.Equal(42, doc!.RootElement.GetProperty("stockQty").GetInt32());
        Assert.Equal("corr-jrf-77", doc.RootElement.GetProperty("correlationId").GetString());
    }
}
