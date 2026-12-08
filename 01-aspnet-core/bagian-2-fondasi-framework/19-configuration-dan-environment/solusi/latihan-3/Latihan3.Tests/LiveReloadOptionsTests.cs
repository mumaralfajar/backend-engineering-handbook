using Latihan3.Api;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Xunit;

namespace Latihan3.Tests;

public sealed class LiveReloadOptionsTests
{
    [Fact]
    public void Reload_UpdatesSnapshotAndMonitor_WhileIOptionsRemainsStatic()
    {
        var source = new LiveQuotaSource { InitialMaxJobs = 4 };
        var builder = Host.CreateApplicationBuilder();
        builder.Configuration.Sources.Clear();
        ((IConfigurationBuilder)builder.Configuration).Add(source);
        builder.Services.AddOptions<QuotaOptions>().BindConfiguration(QuotaOptions.SectionName);

        using var host = builder.Build();
        var staticOpts = host.Services.GetRequiredService<IOptions<QuotaOptions>>();
        var monitor = host.Services.GetRequiredService<IOptionsMonitor<QuotaOptions>>();

        int onChangeCount = 0;
        int latestFromEvent = 0;
        using var handle = monitor.OnChange(opts =>
        {
            onChangeCount++;
            latestFromEvent = opts.MaxConcurrentJobs;
        });

        Assert.Equal(4, staticOpts.Value.MaxConcurrentJobs);

        source.Provider.PublishUpdate(12);

        Assert.Equal(4, staticOpts.Value.MaxConcurrentJobs);
        Assert.Equal(12, monitor.CurrentValue.MaxConcurrentJobs);
        Assert.Equal(1, onChangeCount);
        Assert.Equal(12, latestFromEvent);

        using var scope = host.Services.CreateScope();
        var snapshot = scope.ServiceProvider.GetRequiredService<IOptionsSnapshot<QuotaOptions>>();
        Assert.Equal(12, snapshot.Value.MaxConcurrentJobs);
    }
}
