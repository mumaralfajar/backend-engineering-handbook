using Belajar.ModulithApi;
using ErpModules.Inventory.Contracts;
using ErpModules.Inventory.Internal;
using ErpModules.Production;
using ErpModules.Sales;
using ErpModules.Shared;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<InProcessEventBus>();
builder.Services.AddSingleton<IInventoryModuleApi, InventoryStockStore>();
builder.Services.AddSingleton<ProductionModuleListener>();
builder.Services.AddSingleton<SalesOrderModuleService>();

var app = builder.Build();
// Inisialisasi listener Production agar tersubscribe ke InProcessEventBus
_ = app.Services.GetRequiredService<ProductionModuleListener>();

app.MapPost("/api/v1/modulith/sales-orders/confirm", (ConfirmSoRequest req, SalesOrderModuleService sales, ProductionModuleListener prod) =>
{
    bool confirmed = sales.ConfirmOrder(req.SoNumber, req.Sku, req.Qty);
    return confirmed
        ? Results.Ok(new { Confirmed = true, PlannedWorkOrders = prod.PlannedWorkOrders })
        : Results.Problem(title: "Stok Tidak Cukup", statusCode: StatusCodes.Status422UnprocessableEntity);
});

app.MapGet("/api/v1/modulith/verify-boundaries", () =>
{
    var violations = ModuleBoundaryGuard.VerifyAssembly(typeof(SalesOrderModuleService).Assembly);
    return Results.Ok(new { Valid = violations.Count == 0, Violations = violations });
});

app.Run();

public sealed record ConfirmSoRequest(string SoNumber, string Sku, decimal Qty);

public partial class Program;
