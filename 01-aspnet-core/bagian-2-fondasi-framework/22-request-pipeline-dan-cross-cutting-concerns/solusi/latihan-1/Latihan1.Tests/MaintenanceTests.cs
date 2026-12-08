// File: solusi/latihan-1/Latihan1.Tests/MaintenanceTests.cs
using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan1.Tests;

public sealed class MaintenanceTests
{
    private static HttpClient Client(WebApplicationFactory<Program> factory, bool maintenance) =>
        factory.WithWebHostBuilder(b => b.UseSetting("Maintenance:Enabled", $"{maintenance}"))
            .CreateClient();

    [Theory]
    [InlineData(true, "/api/v1/work-orders", HttpStatusCode.ServiceUnavailable)]
    [InlineData(true, "/health", HttpStatusCode.OK)]
    [InlineData(false, "/api/v1/work-orders", HttpStatusCode.OK)]
    public async Task StatusSesuaiModeDanSelaluNoSniff(
        bool maintenance, string path, HttpStatusCode expected)
    {
        using var factory = new WebApplicationFactory<Program>();

        var response = await Client(factory, maintenance).GetAsync(path);

        Assert.Equal(expected, response.StatusCode);
        Assert.Equal("nosniff", Assert.Single(response.Headers.GetValues("X-Content-Type-Options")));
    }

    [Fact]
    public async Task Saat503_AdaRetryAfterDanProblemDetails()
    {
        using var factory = new WebApplicationFactory<Program>();

        var response = await Client(factory, true).GetAsync("/api/v1/work-orders");

        Assert.Equal(TimeSpan.FromSeconds(600), response.Headers.RetryAfter?.Delta);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Saat503DenganAcceptHtml_Tetap503Bukan500()
    {
        using var factory = new WebApplicationFactory<Program>();
        var client = Client(factory, true);
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/work-orders");
        request.Headers.Accept.ParseAdd("text/html");

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal(TimeSpan.FromSeconds(600), response.Headers.RetryAfter?.Delta);
        Assert.Equal("nosniff", Assert.Single(response.Headers.GetValues("X-Content-Type-Options")));
    }
}
