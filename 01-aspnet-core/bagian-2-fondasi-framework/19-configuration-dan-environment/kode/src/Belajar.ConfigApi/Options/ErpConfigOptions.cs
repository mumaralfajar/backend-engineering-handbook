// File: src/Belajar.ConfigApi/Options/ErpConfigOptions.cs
using System.Collections.Concurrent;
using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace Belajar.ConfigApi.Options;

public sealed class ErpPricingOptions
{
    public const string SectionName = "ErpPricing";

    [Required]
    [RegularExpression("^IDR$", ErrorMessage = "Currency ERP wajib bernilai IDR.")]
    public string Currency { get; set; } = "IDR";

    [Range(typeof(decimal), "5", "80")]
    public decimal DefaultMarginPercent { get; set; } = 25m;

    [Range(typeof(decimal), "0", "40")]
    public decimal MaxDiscountPercent { get; set; } = 15m;

    [Range(5, 3600)]
    public int CatalogRefreshSeconds { get; set; } = 30;
}

public sealed class ErpIntegrationOptions
{
    public const string SectionName = "ErpIntegration";

    [Required]
    [Url]
    public string VendorPortalUrl { get; set; } = string.Empty;

    [Range(1, 120)]
    public int TimeoutSeconds { get; set; } = 10;

    [Required]
    [MinLength(8, ErrorMessage = "SupplierApiKey minimal 8 karakter dan wajib disuntikkan dari secret store/environment.")]
    public string SupplierApiKey { get; set; } = string.Empty;
}

public sealed class ErpPricingCrossValidator : IValidateOptions<ErpPricingOptions>
{
    public ValidateOptionsResult Validate(string? name, ErpPricingOptions options)
    {
        if (options.DefaultMarginPercent <= options.MaxDiscountPercent)
        {
            return ValidateOptionsResult.Fail(
                $"DefaultMarginPercent ({options.DefaultMarginPercent}) harus lebih besar dari MaxDiscountPercent ({options.MaxDiscountPercent}).");
        }

        return ValidateOptionsResult.Success;
    }
}

public sealed class ErpIntegrationValidator(IHostEnvironment environment)
    : IValidateOptions<ErpIntegrationOptions>
{
    public ValidateOptionsResult Validate(string? name, ErpIntegrationOptions options)
    {
        if (environment.IsProduction()
            && !options.VendorPortalUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            return ValidateOptionsResult.Fail(
                "VendorPortalUrl wajib menggunakan skema HTTPS saat berjalan di lingkungan Production.");
        }

        return ValidateOptionsResult.Success;
    }
}

public sealed class ReloadableMemoryConfigurationSource
    : IConfigurationSource
{
    public ReloadableMemoryConfigurationProvider Provider { get; } = new();

    public IDictionary<string, string?> InitialData { get; init; }
        = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);

    public IConfigurationProvider Build(IConfigurationBuilder builder)
    {
        foreach (var kv in InitialData)
        {
            Provider.SetInitial(kv.Key, kv.Value);
        }

        return Provider;
    }
}

public sealed class ReloadableMemoryConfigurationProvider : ConfigurationProvider
{
    private readonly ConcurrentDictionary<string, string?> _values
        = new(StringComparer.OrdinalIgnoreCase);

    public void SetInitial(string key, string? value)
    {
        _values[key] = value;
        Data[key] = value;
    }

    public void UpdateValue(string key, string? value)
    {
        _values[key] = value;
        Data = new Dictionary<string, string?>(_values, StringComparer.OrdinalIgnoreCase);
        OnReload();
    }
}

public static class ErpConfigurationExtensions
{
    public static IServiceCollection AddErpConfigurationOptions(
        this IServiceCollection services)
    {
        services.AddOptions<ErpPricingOptions>()
            .BindConfiguration(ErpPricingOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddOptions<ErpIntegrationOptions>()
            .BindConfiguration(ErpIntegrationOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddSingleton<IValidateOptions<ErpPricingOptions>, ErpPricingCrossValidator>();
        services.AddSingleton<IValidateOptions<ErpIntegrationOptions>, ErpIntegrationValidator>();
        services.TryAddSingleton(TimeProvider.System);

        return services;
    }
}
