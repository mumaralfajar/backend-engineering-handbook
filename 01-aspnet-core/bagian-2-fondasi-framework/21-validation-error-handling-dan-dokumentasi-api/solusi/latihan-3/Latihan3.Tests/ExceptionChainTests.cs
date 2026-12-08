using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan3.Tests;

public sealed class ExceptionChainTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public ExceptionChainTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task ChainIExceptionHandler_Menangani422DanMenyanitasi500()
    {
        var locked = await _client.GetAsync("/stock/INACTIVE");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, locked.StatusCode);
        Assert.Equal("application/problem+json", locked.Content.Headers.ContentType?.MediaType);

        var crash = await _client.GetAsync("/stock/CRASH");
        Assert.Equal(HttpStatusCode.InternalServerError, crash.StatusCode);
        var body = await crash.Content.ReadAsStringAsync();
        Assert.DoesNotContain("password=rahasia", body);

        using var doc = JsonDocument.Parse(body);
        Assert.True(doc.RootElement.TryGetProperty("traceId", out _));
    }
}
