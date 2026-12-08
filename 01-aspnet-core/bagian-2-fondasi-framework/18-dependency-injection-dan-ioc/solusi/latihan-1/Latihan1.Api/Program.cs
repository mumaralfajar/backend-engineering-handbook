// File: solusi/latihan-1/Latihan1.Api/Program.cs
using Microsoft.Extensions.DependencyInjection.Extensions;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddWarehouseServices();

var app = builder.Build();
app.MapGet("/api/v1/warehouse/default", (IWarehouseLocator locator) =>
    Results.Ok(new { Code = locator.DefaultCode() }));

app.Run();

public interface IWarehouseLocator
{
    string DefaultCode();
}

public sealed class DefaultWarehouseLocator : IWarehouseLocator
{
    public string DefaultCode() => "JPR-BB";
}

public sealed class OverrideSurabayaLocator : IWarehouseLocator
{
    public string DefaultCode() => "SBY-DIST";
}

public static class WarehouseServiceExtensions
{
    public static IServiceCollection AddWarehouseServices(this IServiceCollection services)
    {
        services.TryAddScoped<IWarehouseLocator, DefaultWarehouseLocator>();
        return services;
    }
}

public partial class Program;
