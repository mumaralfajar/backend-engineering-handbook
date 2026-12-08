using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/api/materials/{id:int:min(1)}", (
    [AsParameters] MaterialLookupRequest req) =>
{
    if (req.Id > 100)
    {
        return (Results<Ok<MaterialDto>, NotFound>)TypedResults.NotFound();
    }

    return TypedResults.Ok(new MaterialDto(
        req.Id,
        $"Kayu-Jati-{req.Id}",
        req.IncludeStock ? 42 : null,
        req.CorrelationId));
});

app.Run();

public sealed record MaterialLookupRequest(
    [FromRoute] int Id,
    [FromQuery] bool IncludeStock = false,
    [FromHeader(Name = "X-Correlation-Id")] string? CorrelationId = null
);

public sealed record MaterialDto(
    int Id,
    string Name,
    int? StockQty,
    string? CorrelationId
);

public partial class Program;
