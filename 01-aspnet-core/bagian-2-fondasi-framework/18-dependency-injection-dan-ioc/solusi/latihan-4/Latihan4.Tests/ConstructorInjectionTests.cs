using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan4.Tests;

public sealed class ConstructorInjectionTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public void UnitTestMurni_ApprovalServiceBerjalanTanpaContainerDi()
    {
        var svc = new ApprovalService(new ConfiguredPolicyThreshold(5_000_000m), TimeProvider.System);
        Assert.True(svc.Evaluate(4_000_000m).AutoApproved);
        Assert.False(svc.Evaluate(6_000_000m).AutoApproved);
    }

    [Fact]
    public async Task EndpointHttp_MenggunakanFactoryRegistrationDariKonfigurasi()
    {
        using var client = _factory.CreateClient();
        var keputusan = await client.GetFromJsonAsync<ApprovalDecision>("/api/v1/pr/evaluate?amount=10000000");

        Assert.NotNull(keputusan);
        Assert.True(keputusan.AutoApproved);
        Assert.Equal(10_000_000m, keputusan.ThresholdIdr);
    }
}
