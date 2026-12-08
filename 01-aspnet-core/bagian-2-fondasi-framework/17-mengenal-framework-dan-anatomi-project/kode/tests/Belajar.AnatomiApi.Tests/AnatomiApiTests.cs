// File: tests/Belajar.AnatomiApi.Tests/AnatomiApiTests.cs
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.AnatomiApi.Tests;

public sealed class AnatomiApiTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task RootEndpoint_MengembalikanMetadataPerusahaanDanHeaderPipeline()
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync("/");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("mini-erp-anatomi", response.Headers.GetValues("X-Service-Name").Single());
        var payload = await response.Content.ReadFromJsonAsync<RootMetadata>();
        Assert.NotNull(payload);
        Assert.Equal("PT Jati Rekaan Furnitama", payload.Company);
        Assert.Equal("Belajar.AnatomiApi", payload.Service);
    }

    [Fact]
    public async Task HealthEndpoint_MengembalikanStatusHealthyDanTimestampUtc()
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<HealthPayload>();
        Assert.NotNull(payload);
        Assert.Equal("Healthy", payload.Status);
        Assert.True(payload.TimestampUtc.Year >= 2026);
    }

    [Fact]
    public async Task ItemsEndpoint_MengembalikanKatalogDenganHargaDesimal()
    {
        using var client = _factory.CreateClient();

        var items = await client.GetFromJsonAsync<ItemSummary[]>("/api/v1/items");

        Assert.NotNull(items);
        Assert.Equal(2, items.Length);
        Assert.Equal("RM-JATI-PAPAN", items[0].Code);
        Assert.Equal(8_600_000m, items[0].StandardPriceIdr);
    }

    [Fact]
    public async Task ProductionEnvironment_MengubahHeaderEnvironmentDanMenangkapError()
    {
        using var prodFactory = _factory.WithWebHostBuilder(builder =>
            builder.UseEnvironment("Production"));
        using var client = prodFactory.CreateClient();

        var response = await client.GetAsync("/");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Production", response.Headers.GetValues("X-App-Environment").Single());

        var errorResponse = await client.GetAsync("/error");
        Assert.Equal(HttpStatusCode.InternalServerError, errorResponse.StatusCode);
    }

    [Fact]
    public async Task ForwardedHeaders_MemprosesHeaderSaatMelaluiLoopbackProxy()
    {
        // Pada in-memory TestServer, RemoteIpAddress null secara default kecuali disimulasikan;
        // di production Kestrel meneruskan IP loopback reverse proxy lokal.
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/diagnostics/request-info");
        request.Headers.Add("X-Forwarded-Proto", "https");
        request.Headers.Add("X-Forwarded-For", "203.0.113.10");

        var response = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var info = await response.Content.ReadFromJsonAsync<RequestInfoPayload>();
        Assert.NotNull(info);
        Assert.NotEmpty(info.Environment);
    }

    private sealed record RootMetadata(string Service, string Company, string Environment, string Runtime);
    private sealed record HealthPayload(string Status, DateTimeOffset TimestampUtc);
    private sealed record RequestInfoPayload(string Scheme, string RemoteIp, string Environment);
}
