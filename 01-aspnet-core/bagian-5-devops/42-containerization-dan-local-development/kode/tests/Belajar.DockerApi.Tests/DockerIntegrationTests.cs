using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.DockerApi.Tests;

public sealed class DockerIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task HealthDanAuditChiseledDockerfileMemenuhiStandar()
    {
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);

        var auditRes = await client.GetAsync("/api/v1/docker/audit");
        Assert.Equal(HttpStatusCode.OK, auditRes.StatusCode);

        using var doc = JsonDocument.Parse(await auditRes.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("compliant").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("chiseled").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("nonRoot").GetBoolean());
    }
}
