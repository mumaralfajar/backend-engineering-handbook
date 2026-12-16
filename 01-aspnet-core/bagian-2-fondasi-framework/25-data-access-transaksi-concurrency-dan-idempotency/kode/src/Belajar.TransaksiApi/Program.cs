using Belajar.TransaksiApi;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var dbPath = builder.Configuration["ConnectionStrings:ErpTransaksi"] ?? "Data Source=erptransaksi.db";
builder.Services.AddDbContext<InventoryDbContext>(opt => opt.UseSqlite(dbPath));
builder.Services.AddScoped<StockMutationService>();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<InventoryDbContext>();
    db.Database.EnsureCreated();
}

app.MapPost("/api/v1/stock/reserve", async (HttpRequest http, ReserveStockRequest req, StockMutationService svc) =>
{
    var key = http.Headers["Idempotency-Key"].ToString();
    var res = await svc.ReserveAsync(key, req);
    return res.Success
        ? Results.Ok(res)
        : Results.Problem(title: "Mutasi gagal", detail: res.Message, statusCode: res.StatusCode);
});

app.MapPost("/api/v1/stock/transfer", async (TransferStockRequest req, StockMutationService svc) =>
{
    var res = await svc.TransferAsync(req);
    return res.Success
        ? Results.Ok(res)
        : Results.Problem(title: "Transfer gagal", detail: res.Message, statusCode: res.StatusCode);
});

app.Run();

public partial class Program;
