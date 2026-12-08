using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan3.Tests;

public sealed class CaptiveFixTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task MonitorSingleton_MembukaScopeBaruSetiapEksekusiTanpaErrorValidasi()
    {
        using var client = _factory.CreateClient();

        var run1 = await client.GetFromJsonAsync<AuditRunDto>("/api/v1/audit/run");
        var run2 = await client.GetFromJsonAsync<AuditRunDto>("/api/v1/audit/run");

        Assert.NotNull(run1);
        Assert.NotNull(run2);
        Assert.NotEqual(Guid.Empty, run1.BatchId);
        Assert.NotEqual(run1.BatchId, run2.BatchId);
    }

    private sealed record AuditRunDto(Guid BatchId);
}
