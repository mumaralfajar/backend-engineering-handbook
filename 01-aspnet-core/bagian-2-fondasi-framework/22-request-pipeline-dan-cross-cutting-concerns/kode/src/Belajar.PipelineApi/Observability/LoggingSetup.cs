// File: src/Belajar.PipelineApi/Observability/LoggingSetup.cs
using Microsoft.AspNetCore.Diagnostics;
using Serilog;
using Serilog.Events;
using Serilog.Formatting.Compact;

namespace Belajar.PipelineApi.Observability;

public static class LoggingSetup
{
    public static void AddErpLogging(this WebApplicationBuilder builder)
    {
        builder.Services.AddSerilog(
            (services, logger) => logger
                .ReadFrom.Configuration(builder.Configuration)
                .ReadFrom.Services(services) // mengambil ILogEventSink dari DI (dipakai test)
                .Enrich.FromLogContext()
                .Enrich.WithProperty("Application", "jati-pipeline-api")
                .WriteTo.Console(new RenderedCompactJsonFormatter()),
            // Logger static Log.Logger tidak disentuh, sehingga tiap host test terisolasi.
            preserveStaticLogger: true);
    }

    public static void UseErpRequestLogging(this WebApplication app)
    {
        app.UseSerilogRequestLogging(options =>
        {
            // Wajib karena preserveStaticLogger: true membiarkan Log.Logger tetap SilentLogger.
            options.Logger = app.Services.GetRequiredService<Serilog.ILogger>();
            options.MessageTemplate =
                "HTTP {RequestMethod} {RoutePattern} menjawab {StatusCode} dalam {Elapsed:0.0} ms";

            // Ini hanya MENAMBAH property. Serilog sendiri sudah mencatat RequestMethod,
            // RequestPath (tanpa query string), StatusCode, dan Elapsed. Header dan body tidak.
            options.EnrichDiagnosticContext = (diagnostics, httpContext) =>
                diagnostics.Set("RoutePattern", FindRoutePattern(httpContext));

            options.GetLevel = (httpContext, _, exception) =>
                exception is not null || httpContext.Response.StatusCode >= 500
                    ? LogEventLevel.Error
                    : httpContext.Request.Path.StartsWithSegments("/health") && httpContext.Response.StatusCode < 400
                        ? LogEventLevel.Debug
                        : LogEventLevel.Information;
        });
    }

    private static string FindRoutePattern(HttpContext httpContext)
    {
        // Setelah exception handler bekerja, endpoint asli hanya tersisa di feature ini.
        var endpoint = httpContext.Features.Get<IExceptionHandlerFeature>()?.Endpoint
            ?? httpContext.GetEndpoint();

        return (endpoint as RouteEndpoint)?.RoutePattern.RawText ?? "(tanpa route)";
    }
}
