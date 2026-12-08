using Latihan2.Api;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Xunit;

namespace Latihan2.Tests;

public sealed class WarehouseOptionsTests
{
    [Fact]
    public async Task StartAsync_ThrowsOptionsValidationException_WhenWarehouseCodeEmpty()
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Warehouse:Code"] = "A",
            ["Warehouse:SafetyBufferDays"] = "0.1"
        });
        builder.Services.AddWarehouseOptions();

        using var host = builder.Build();
        var ex = await Assert.ThrowsAsync<OptionsValidationException>(() => host.StartAsync());
        Assert.Contains("SafetyBufferDays", string.Join(";", ex.Failures));
    }
}
