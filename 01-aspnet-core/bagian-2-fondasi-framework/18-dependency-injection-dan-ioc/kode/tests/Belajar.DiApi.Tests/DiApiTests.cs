// File: tests/Belajar.DiApi.Tests/DiApiTests.cs
using System.Net;
using System.Net.Http.Json;
using Belajar.DiApi.Modules;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.DiApi.Tests;

public sealed class DiApiTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task Lifetimes_MembedakanSingletonScopedDanTransientDalamDanAntarRequest()
    {
        using var client = _factory.CreateClient();

        var first = await client.GetFromJsonAsync<LifetimeSnapshot>("/api/v1/lifetimes");
        var second = await client.GetFromJsonAsync<LifetimeSnapshot>("/api/v1/lifetimes");

        Assert.NotNull(first);
        Assert.NotNull(second);
        Assert.True(first.SingletonMatches);
        Assert.True(first.ScopedMatchesWithinRequest);
        Assert.True(first.TransientDiffersWithinRequest);

        Assert.Equal(first.SingletonId, second.SingletonId);
        Assert.NotEqual(first.ScopedId, second.ScopedId);
        Assert.NotEqual(first.DirectTransientId, second.DirectTransientId);
    }

    [Fact]
    public async Task KeyedServices_MenyuntikkanChannelEmailDanWhatsappSecaraTerpisah()
    {
        using var client = _factory.CreateClient();

        var email = await client.GetFromJsonAsync<ChannelPayload>("/api/v1/notify/email");
        var wa = await client.GetFromJsonAsync<ChannelPayload>("/api/v1/notify/whatsapp");

        Assert.Equal("email", email?.Channel);
        Assert.Equal("[EMAIL JRF] PO disetujui", email?.Preview);
        Assert.Equal("whatsapp", wa?.Channel);
        Assert.Equal("[WA JRF] PO disetujui", wa?.Preview);
    }

    [Fact]
    public async Task FactoryRegistration_MenghitungDiskonBerdasarkanKonfigurasi()
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync("/api/v1/pricing/quote?amount=1000000");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<QuotePayload>();
        Assert.NotNull(quote);
        Assert.Equal(1_000_000m, quote.GrossIdr);
        Assert.Equal(950_000m, quote.NetIdr);
    }

    [Fact]
    public void ScopeValidation_MenolakCaptiveDependencySaatBuildContainer()
    {
        var services = new ServiceCollection();
        services.AddScoped<ScopedTrace>();
        services.AddSingleton<BrokenSingletonHoldingScoped>();

        var exception = Assert.Throws<AggregateException>(() =>
            services.BuildServiceProvider(new ServiceProviderOptions
            {
                ValidateScopes = true,
                ValidateOnBuild = true
            }));

        Assert.Contains("ScopedTrace", exception.ToString());
    }

    private sealed class BrokenSingletonHoldingScoped(ScopedTrace scoped)
    {
        public Guid ScopedId => scoped.InstanceId;
    }

    private sealed record LifetimeSnapshot(
        bool SingletonMatches,
        Guid SingletonId,
        bool ScopedMatchesWithinRequest,
        Guid ScopedId,
        bool TransientDiffersWithinRequest,
        Guid DirectTransientId,
        Guid InspectorTransientId);

    private sealed record ChannelPayload(string Channel, string Preview);
    private sealed record QuotePayload(decimal GrossIdr, decimal NetIdr);
}
