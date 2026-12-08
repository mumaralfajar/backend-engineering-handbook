// File: solusi/latihan-2/Latihan2.Api/Program.cs
using Latihan2.Api;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<StockLedger>();
builder.Services.AddControllers();

var app = builder.Build();

app.MapPost("/api/v1/stock-adjustments", (StockAdjustment adjustment, HttpContext context,
        StockLedger ledger) =>
    {
        ledger.Add(WarehouseHeader.Read(context), adjustment);
        return TypedResults.Accepted((string?)null);
    })
    .AddEndpointFilter<WarehouseEndpointFilter>();

app.MapControllers();
app.Run();

public partial class Program;
