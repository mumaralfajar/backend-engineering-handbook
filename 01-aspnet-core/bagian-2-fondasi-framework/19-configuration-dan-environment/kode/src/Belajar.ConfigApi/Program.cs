// File: src/Belajar.ConfigApi/Program.cs
using Belajar.ConfigApi.Options;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddErpConfigurationOptions();

var app = builder.Build();

app.MapGet("/api/v1/config/summary", (
    IHostEnvironment environment,
    IOptions<ErpPricingOptions> staticPricing,
    IOptionsSnapshot<ErpPricingOptions> scopedPricing,
    IOptionsMonitor<ErpIntegrationOptions> liveIntegration) =>
{
    var integration = liveIntegration.CurrentValue;

    return Results.Ok(new
    {
        environmentName = environment.EnvironmentName,
        currency = scopedPricing.Value.Currency,
        optionsMarginPercent = staticPricing.Value.DefaultMarginPercent,
        snapshotMarginPercent = scopedPricing.Value.DefaultMarginPercent,
        maxDiscountPercent = scopedPricing.Value.MaxDiscountPercent,
        vendorPortalUrl = integration.VendorPortalUrl,
        timeoutSeconds = integration.TimeoutSeconds,
        hasSupplierApiKey = !string.IsNullOrWhiteSpace(integration.SupplierApiKey)
    });
});

app.MapGet("/api/v1/config/quote", (
    decimal baseAmountIdr,
    IOptionsSnapshot<ErpPricingOptions> pricingSnapshot,
    TimeProvider timeProvider) =>
{
    if (baseAmountIdr <= 0m)
    {
        return Results.BadRequest(new { error = "baseAmountIdr harus lebih besar dari nol." });
    }

    var pricing = pricingSnapshot.Value;
    var marginIdr = Math.Round(
        baseAmountIdr * (pricing.DefaultMarginPercent / 100m),
        2,
        MidpointRounding.AwayFromZero);
    var finalPriceIdr = baseAmountIdr + marginIdr;

    return Results.Ok(new
    {
        currency = pricing.Currency,
        baseAmountIdr,
        defaultMarginPercent = pricing.DefaultMarginPercent,
        marginIdr,
        finalPriceIdr,
        calculatedAtUtc = timeProvider.GetUtcNow()
    });
});

app.Run();

public partial class Program;
