// File: solusi/latihan-2/Latihan2.Api/Program.cs
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddKeyedSingleton<IFreightCalculator, RegularFreightCalculator>("reguler");
builder.Services.AddKeyedSingleton<IFreightCalculator, ExpressFreightCalculator>("ekspres");

var app = builder.Build();

app.MapGet("/api/v1/freight/reguler", (
    decimal weightKg,
    [FromKeyedServices("reguler")] IFreightCalculator calculator) =>
    Results.Ok(new { Mode = "reguler", CostIdr = calculator.CalculateIdr(weightKg) }));

app.MapGet("/api/v1/freight/ekspres", (
    decimal weightKg,
    [FromKeyedServices("ekspres")] IFreightCalculator calculator) =>
    Results.Ok(new { Mode = "ekspres", CostIdr = calculator.CalculateIdr(weightKg) }));

app.Run();

public interface IFreightCalculator
{
    decimal CalculateIdr(decimal weightKg);
}

public sealed class RegularFreightCalculator : IFreightCalculator
{
    public decimal CalculateIdr(decimal weightKg) =>
        Math.Round(weightKg * 12_500m, 0, MidpointRounding.AwayFromZero);
}

public sealed class ExpressFreightCalculator : IFreightCalculator
{
    public decimal CalculateIdr(decimal weightKg) =>
        Math.Round(weightKg * 21_000m + 15_000m, 0, MidpointRounding.AwayFromZero);
}

public partial class Program;
