using Belajar.TestingApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ErpPricingService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/tax/calculate", (TaxLineRequest req, ErpPricingService svc) =>
{
    try
    {
        return Results.Ok(svc.CalculatePpnBr24(req.Qty, req.UnitPrice, req.DiscountRate));
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 400);
    }
});

app.MapPost("/api/v1/inventory/moving-average", (MovingAvgRequest req, ErpPricingService svc) =>
    Results.Ok(svc.ReceiveAndIssueBr13(req.InitQty, req.InitValue, req.InQty, req.InCost, req.OutQty)));

app.Run();

public sealed record TaxLineRequest(decimal Qty, decimal UnitPrice, decimal DiscountRate);
public sealed record MovingAvgRequest(decimal InitQty, decimal InitValue, decimal InQty, decimal InCost, decimal OutQty);
public partial class Program;
