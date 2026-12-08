using System.Diagnostics;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = ctx =>
    {
        ctx.ProblemDetails.Extensions["traceId"] =
            Activity.Current?.Id ?? ctx.HttpContext.TraceIdentifier;
    };
});

builder.Services.AddExceptionHandler<BusinessRuleHandler>();
builder.Services.AddExceptionHandler<CatchAllExceptionHandler>();

var app = builder.Build();
app.UseExceptionHandler();

app.MapGet("/stock/{sku}", (string sku) =>
{
    return sku switch
    {
        "INACTIVE" => throw new BatchLockedException($"Batch '{sku}' terkunci."),
        "CRASH" => throw new InvalidOperationException("DB password=rahasia"),
        _ => TypedResults.Ok(new { sku, available = 120 })
    };
});

app.Run();

public sealed class BatchLockedException(string message) : Exception(message);

public sealed class BusinessRuleHandler(IProblemDetailsService problemService) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (exception is not BatchLockedException locked)
        {
            return false;
        }

        httpContext.Response.StatusCode = StatusCodes.Status422UnprocessableEntity;
        return await problemService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = new ProblemDetails
            {
                Status = StatusCodes.Status422UnprocessableEntity,
                Title = "Batch produksi terkunci",
                Detail = locked.Message,
                Type = "https://errors.jatirekaan.id/batch-locked"
            }
        });
    }
}

public sealed class CatchAllExceptionHandler(IProblemDetailsService problemService) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;
        return await problemService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Kesalahan internal",
                Detail = "Operasi gagal diproses. Sertakan traceId untuk investigasi.",
                Type = "https://errors.jatirekaan.id/internal"
            }
        });
    }
}

public partial class Program;
