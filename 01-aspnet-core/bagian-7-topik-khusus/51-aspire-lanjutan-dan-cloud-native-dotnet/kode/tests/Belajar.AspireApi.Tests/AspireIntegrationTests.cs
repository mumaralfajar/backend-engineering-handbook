using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.AspireApi.Tests;

public sealed class AspireIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public AspireIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task AspireTopologyValidatesWaitForPolyglotAndServiceDefaults()
    {
        var res = await _client.PostAsJsonAsync("/api/aspire/validate", new
        {
            resources = new[]
            {
                new { name = "sqlserver", kind = "container", waitFor = Array.Empty<string>() },
                new { name = "pjap-sim", kind = "node-simulator", waitFor = Array.Empty<string>() },
                new { name = "minierp-api", kind = "project", waitFor = new[] { "sqlserver", "pjap-sim" } },
            },
        });
        var json = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(json.GetProperty("valid").GetBoolean());
        Assert.True(json.GetProperty("polyglotEnabled").GetBoolean());

        var def = await _client.GetFromJsonAsync<JsonElement>("/api/aspire/defaults-check?otel=true&resilience=true&health=true");
        Assert.True(def.GetProperty("productionReady").GetBoolean());
    }
}
