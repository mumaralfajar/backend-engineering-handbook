// File: solusi/latihan-2/Latihan2.Api/Warehouse.cs
using System.Collections.Concurrent;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Infrastructure;

namespace Latihan2.Api;

public sealed record StockAdjustment(string ItemCode, decimal Quantity);

public sealed class StockLedger
{
    public ConcurrentQueue<(string Warehouse, StockAdjustment Adjustment)> Entries { get; } = new();

    public void Add(string warehouse, StockAdjustment adjustment) =>
        Entries.Enqueue((warehouse, adjustment));
}

// Satu aturan, dipakai oleh dua jenis filter.
public static class WarehouseHeader
{
    public const string Name = "X-Warehouse-Code";

    public static string Read(HttpContext context) => context.Request.Headers[Name].ToString();

    public static bool IsKnown(string code) => code is "JPR" or "SBY";

    public static ProblemDetails Problem() => new()
    {
        Status = StatusCodes.Status400BadRequest,
        Title = "X-Warehouse-Code harus JPR atau SBY."
    };
}

public sealed class WarehouseEndpointFilter : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var code = WarehouseHeader.Read(context.HttpContext);
        if (!WarehouseHeader.IsKnown(code))
        {
            return TypedResults.Problem(WarehouseHeader.Problem());
        }

        return await next(context);
    }
}

public sealed class WarehouseActionFilter(ProblemDetailsFactory problemDetailsFactory) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(
        ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var code = WarehouseHeader.Read(context.HttpContext);
        if (!WarehouseHeader.IsKnown(code))
        {
            var problem = problemDetailsFactory.CreateProblemDetails(
                context.HttpContext,
                statusCode: StatusCodes.Status400BadRequest,
                title: "X-Warehouse-Code harus JPR atau SBY.");
            context.Result = new BadRequestObjectResult(problem);
            return;
        }

        await next();
    }
}

[ApiController]
[Route("api/v1/stock-counts")]
public sealed class StockCountsController(StockLedger ledger) : ControllerBase
{
    [HttpPost]
    [TypeFilter<WarehouseActionFilter>]
    public IActionResult Post(StockAdjustment count)
    {
        ledger.Add(WarehouseHeader.Read(HttpContext), count);
        return Accepted();
    }
}
