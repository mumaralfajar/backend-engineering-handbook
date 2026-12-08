using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan2.Tests;

public sealed class DiagnosticEnvTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task Development_MenambahkanHeaderElapsedMs()
    {
        using var devFactory = _factory.WithWebHostBuilder(b => b.UseEnvironment("Development"));
        using var client = devFactory.CreateClient();

        var res = await client.GetAsync("/ping");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.True(res.Headers.Contains("X-Debug-Elapsed-Ms"));
    }

    [Fact]
    public async Task Production_MenyembunyikanHeaderDebugDanStackTrace()
    {
        using var prodFactory = _factory.WithWebHostBuilder(b => b.UseEnvironment("Production"));
        using var client = prodFactory.CreateClient();

        var ping = await client.GetAsync("/ping");
        Assert.False(ping.Headers.Contains("X-Debug-Elapsed-Ms"));

        var boom = await client.GetAsync("/boom");
        Assert.Equal(HttpStatusCode.InternalServerError, boom.StatusCode);
        var body = await boom.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Detail sensitif internal", body);
        Assert.Contains("Terjadi kesalahan layanan", body);
    }
}
