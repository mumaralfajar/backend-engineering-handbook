using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan3.Tests;

public sealed class KestrelHardeningTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task KestrelPolicy_MematikanHeaderServerDanMembatasiUkuranBody()
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync("/api/v1/kestrel-policy");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False(response.Headers.Contains("Server"));

        var policy = await response.Content.ReadFromJsonAsync<PolicyDto>();
        Assert.NotNull(policy);
        Assert.False(policy.AddServerHeader);
        Assert.Equal(65_536, policy.MaxRequestBodySize);
    }

    private sealed record PolicyDto(bool AddServerHeader, long? MaxRequestBodySize);
}
