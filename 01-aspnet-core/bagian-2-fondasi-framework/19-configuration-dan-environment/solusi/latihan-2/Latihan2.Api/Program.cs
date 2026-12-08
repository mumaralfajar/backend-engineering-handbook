using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.DependencyInjection;

namespace Latihan2.Api;

public sealed class WarehouseOptions
{
    public const string SectionName = "Warehouse";

    [Required]
    [MinLength(3)]
    public string Code { get; set; } = string.Empty;

    [Range(typeof(decimal), "0.5", "30")]
    public decimal SafetyBufferDays { get; set; }
}

public static class WarehouseSetup
{
    public static IServiceCollection AddWarehouseOptions(this IServiceCollection services)
    {
        services.AddOptions<WarehouseOptions>()
            .BindConfiguration(WarehouseOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        return services;
    }
}
