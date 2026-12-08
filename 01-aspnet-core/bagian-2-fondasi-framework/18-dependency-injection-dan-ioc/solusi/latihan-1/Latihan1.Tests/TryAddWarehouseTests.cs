using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Latihan1.Tests;

public sealed class TryAddWarehouseTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory = factory;

    [Fact]
    public async Task DefaultRegistration_MengembalikanJprBb()
    {
        using var client = _factory.CreateClient();
        var res = await client.GetFromJsonAsync<WarehouseResult>("/api/v1/warehouse/default");
        Assert.Equal("JPR-BB", res?.Code);
    }

    [Fact]
    public void TryAddScoped_MenghormatiImplementasiYangSudahDidaftarkanLebihDulu()
    {
        var services = new ServiceCollection();
        services.AddScoped<IWarehouseLocator, OverrideSurabayaLocator>();
        services.AddWarehouseServices();

        using var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        var resolved = scope.ServiceProvider.GetRequiredService<IWarehouseLocator>();
        Assert.Equal("SBY-DIST", resolved.DefaultCode());
    }

    private sealed record WarehouseResult(string Code);
}
