using Latihan4.Api;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Xunit;

namespace Latihan4.Tests;

public sealed class ProductionGuardTests
{
    [Fact]
    public async Task DevelopmentEnvironment_AllowsHttpLocalhost_WhileProductionRejects()
    {
        var devBuilder = Host.CreateApplicationBuilder(new HostApplicationBuilderSettings
        {
            EnvironmentName = Environments.Development
        });
        devBuilder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["PaymentGateway:CallbackUrl"] = "http://localhost:5099/hook",
            ["PaymentGateway:SigningSecret"] = "dev"
        });
        devBuilder.Services.AddProductionGuard();

        using (var devHost = devBuilder.Build())
        {
            await devHost.StartAsync();
            await devHost.StopAsync();
        }

        var prodBuilder = Host.CreateApplicationBuilder(new HostApplicationBuilderSettings
        {
            EnvironmentName = Environments.Production
        });
        prodBuilder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["PaymentGateway:CallbackUrl"] = "http://localhost:5099/hook",
            ["PaymentGateway:SigningSecret"] = "short"
        });
        prodBuilder.Services.AddProductionGuard();

        using var prodHost = prodBuilder.Build();
        var ex = await Assert.ThrowsAsync<OptionsValidationException>(() => prodHost.StartAsync());
        Assert.Equal(2, ex.Failures.Count());
    }
}
