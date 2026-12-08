using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Latihan4.Api;

public sealed class ProductionGuardOptions
{
    public const string SectionName = "PaymentGateway";
    public string CallbackUrl { get; set; } = string.Empty;
    public string SigningSecret { get; set; } = string.Empty;
}

public sealed class ProductionGuardValidator(IHostEnvironment environment)
    : IValidateOptions<ProductionGuardOptions>
{
    public ValidateOptionsResult Validate(string? name, ProductionGuardOptions options)
    {
        if (!environment.IsProduction())
        {
            return ValidateOptionsResult.Success;
        }

        var errors = new List<string>();
        if (!options.CallbackUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            errors.Add("CallbackUrl di Production wajib HTTPS.");
        }
        if (string.IsNullOrWhiteSpace(options.SigningSecret) || options.SigningSecret.Length < 16)
        {
            errors.Add("SigningSecret di Production minimal 16 karakter.");
        }

        return errors.Count > 0
            ? ValidateOptionsResult.Fail(errors)
            : ValidateOptionsResult.Success;
    }
}

public static class GuardSetup
{
    public static IServiceCollection AddProductionGuard(this IServiceCollection services)
    {
        services.AddOptions<ProductionGuardOptions>()
            .BindConfiguration(ProductionGuardOptions.SectionName)
            .ValidateOnStart();
        services.AddSingleton<IValidateOptions<ProductionGuardOptions>, ProductionGuardValidator>();
        return services;
    }
}
