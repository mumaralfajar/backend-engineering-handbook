// File: tests/Belajar.ConfigApi.Tests/ConfigApiTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Belajar.ConfigApi.Options;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Xunit;

namespace Belajar.ConfigApi.Tests;

public sealed class ConfigApiTests
{
    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    [Fact]
    public async Task SummaryEndpoint_HidesSecretAndAppliesHigherPrecedenceOverride()
    {
        const string injectedSecret = "prod-secret-token-should-not-leak";

        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    config.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["ErpPricing:DefaultMarginPercent"] = "32",
                        ["ErpIntegration:SupplierApiKey"] = injectedSecret
                    });
                });
            });

        using var client = factory.CreateClient();
        var rawBody = await client.GetStringAsync("/api/v1/config/summary");
        Assert.DoesNotContain(injectedSecret, rawBody, StringComparison.Ordinal);

        using var doc = JsonDocument.Parse(rawBody);
        var root = doc.RootElement;
        Assert.Equal("IDR", root.GetProperty("currency").GetString());
        Assert.Equal(32m, root.GetProperty("snapshotMarginPercent").GetDecimal());
        Assert.True(root.GetProperty("hasSupplierApiKey").GetBoolean());
    }

    [Fact]
    public async Task StartupValidation_ThrowsOptionsValidationException_WhenCrossFieldOrProductionHttpsFails()
    {
        var invalidMarginBuilder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            EnvironmentName = Environments.Production
        });
        invalidMarginBuilder.Configuration.Sources.Clear();
        invalidMarginBuilder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ErpPricing:Currency"] = "IDR",
            ["ErpPricing:DefaultMarginPercent"] = "10",
            ["ErpPricing:MaxDiscountPercent"] = "20",
            ["ErpPricing:CatalogRefreshSeconds"] = "30",
            ["ErpIntegration:VendorPortalUrl"] = "http://insecure.jatirekaan.example",
            ["ErpIntegration:TimeoutSeconds"] = "10",
            ["ErpIntegration:SupplierApiKey"] = "valid-length-key"
        });
        invalidMarginBuilder.Services.AddErpConfigurationOptions();

        await using var app = invalidMarginBuilder.Build();
        var ex = await Assert.ThrowsAsync<AggregateException>(() => app.StartAsync());
        var optionErrors = ex.Flatten().InnerExceptions.OfType<OptionsValidationException>().ToList();
        Assert.Equal(2, optionErrors.Count);
        Assert.Contains(optionErrors.SelectMany(e => e.Failures), f => f.Contains("DefaultMarginPercent", StringComparison.Ordinal));
        Assert.Contains(optionErrors.SelectMany(e => e.Failures), f => f.Contains("HTTPS", StringComparison.Ordinal));
    }

    [Fact]
    public void LiveReload_DistinguishesIOptions_IOptionsSnapshot_AndIOptionsMonitor()
    {
        var reloadSource = new ReloadableMemoryConfigurationSource
        {
            InitialData = new Dictionary<string, string?>
            {
                ["ErpPricing:Currency"] = "IDR",
                ["ErpPricing:DefaultMarginPercent"] = "25",
                ["ErpPricing:MaxDiscountPercent"] = "15",
                ["ErpPricing:CatalogRefreshSeconds"] = "30",
                ["ErpIntegration:VendorPortalUrl"] = "https://vendor.jatirekaan.example",
                ["ErpIntegration:TimeoutSeconds"] = "10",
                ["ErpIntegration:SupplierApiKey"] = "test-key-12345"
            }
        };

        var builder = Host.CreateApplicationBuilder();
        builder.Configuration.Sources.Clear();
        ((IConfigurationBuilder)builder.Configuration).Add(reloadSource);
        builder.Services.AddErpConfigurationOptions();

        using var host = builder.Build();

        var rootOptions = host.Services.GetRequiredService<IOptions<ErpPricingOptions>>();
        var monitor = host.Services.GetRequiredService<IOptionsMonitor<ErpIntegrationOptions>>();
        decimal observedMargin = rootOptions.Value.DefaultMarginPercent;
        int timeoutObserved = monitor.CurrentValue.TimeoutSeconds;

        var pricingMonitor = host.Services.GetRequiredService<IOptionsMonitor<ErpPricingOptions>>();
        using var sub = pricingMonitor.OnChange(updated => observedMargin = updated.DefaultMarginPercent);

        using (var scopeBefore = host.Services.CreateScope())
        {
            var snapBefore = scopeBefore.ServiceProvider
                .GetRequiredService<IOptionsSnapshot<ErpPricingOptions>>();
            Assert.Equal(25m, snapBefore.Value.DefaultMarginPercent);
        }

        reloadSource.Provider.UpdateValue("ErpPricing:DefaultMarginPercent", "38");

        Assert.Equal(25m, rootOptions.Value.DefaultMarginPercent);
        Assert.Equal(38m, pricingMonitor.CurrentValue.DefaultMarginPercent);
        Assert.Equal(38m, observedMargin);
        Assert.Equal(10, timeoutObserved);

        using var scopeAfter = host.Services.CreateScope();
        var snapAfter = scopeAfter.ServiceProvider
            .GetRequiredService<IOptionsSnapshot<ErpPricingOptions>>();
        Assert.Equal(38m, snapAfter.Value.DefaultMarginPercent);
    }

    [Fact]
    public async Task QuoteEndpoint_ComputesDecimalPriceWithInjectedTimeProvider()
    {
        var fixedNow = new DateTimeOffset(2026, 12, 8, 9, 30, 0, TimeSpan.Zero);

        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    config.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["ErpPricing:DefaultMarginPercent"] = "25",
                        ["ErpIntegration:SupplierApiKey"] = "test-key-12345"
                    });
                });
                builder.ConfigureServices(services =>
                {
                    services.RemoveAll<TimeProvider>();
                    services.AddSingleton<TimeProvider>(new FixedTimeProvider(fixedNow));
                });
            });

        using var client = factory.CreateClient();
        var response = await client.GetAsync("/api/v1/config/quote?baseAmountIdr=2000000");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var doc = await response.Content.ReadFromJsonAsync<JsonDocument>();
        var root = doc!.RootElement;
        Assert.Equal(500000m, root.GetProperty("marginIdr").GetDecimal());
        Assert.Equal(2500000m, root.GetProperty("finalPriceIdr").GetDecimal());
        Assert.Equal(fixedNow, root.GetProperty("calculatedAtUtc").GetDateTimeOffset());
    }
}
