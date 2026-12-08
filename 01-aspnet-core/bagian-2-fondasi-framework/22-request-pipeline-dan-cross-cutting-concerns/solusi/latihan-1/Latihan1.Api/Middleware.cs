// File: solusi/latihan-1/Latihan1.Api/Middleware.cs
namespace Latihan1.Api;

public sealed class NoSniffMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(() =>
        {
            context.Response.Headers.XContentTypeOptions = "nosniff";
            return Task.CompletedTask;
        });

        return next(context);
    }
}

public sealed class MaintenanceMiddleware(RequestDelegate next, IConfiguration configuration)
{
    public async Task InvokeAsync(HttpContext context, IProblemDetailsService problemDetails)
    {
        var enabled = configuration.GetValue<bool>("Maintenance:Enabled");

        if (!enabled || context.Request.Path.StartsWithSegments("/health"))
        {
            await next(context);
            return;
        }

        // Short-circuit: next tidak dipanggil.
        context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        context.Response.Headers.RetryAfter = "600";
        await problemDetails.WriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails =
            {
                Status = StatusCodes.Status503ServiceUnavailable,
                Title = "ERP sedang dalam pemeliharaan."
            }
        });
    }
}
