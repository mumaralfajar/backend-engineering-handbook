using Belajar.RealtimeApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<PoGraphQlDataLoaderService>();
builder.Services.AddSingleton<WarehouseSignalRHubService>();

var app = builder.Build();

app.MapPost("/api/v1/realtime/graphql/purchase-orders", (GraphQlPoFilterRequest req, PoGraphQlDataLoaderService gql) =>
    Results.Ok(gql.QueryPurchaseOrders(req.Status)));

app.MapPost("/api/v1/realtime/alerts/reorder", (PublishReorderRequest req, WarehouseSignalRHubService hub) =>
    Results.Ok(hub.PublishReorderAlert(req.WarehouseCode, req.Sku, req.Available, req.ReorderPoint)));

app.MapGet("/api/v1/realtime/alerts/warehouse/{warehouseCode}", (
    string warehouseCode,
    HttpRequest http,
    WarehouseSignalRHubService hub) =>
{
    string allowedWarehouse = http.Headers["X-Allowed-Warehouse"].ToString();
    if (!string.Equals(allowedWarehouse, warehouseCode, StringComparison.OrdinalIgnoreCase))
    {
        return Results.Problem(title: "Akses Gudang Ditolak", detail: "Pengguna tidak memiliki akses ke gudang ini.", statusCode: StatusCodes.Status403Forbidden);
    }
    return Results.Ok(hub.ReadGroupAlerts(warehouseCode));
});

app.MapGet("/api/v1/realtime/events/sse", () =>
{
    const string ssePayload = "event: wo-status\ndata: {\"wo\":\"WO-001\",\"status\":\"IN_PROGRESS\"}\n\n";
    return Results.Text(ssePayload, "text/event-stream");
});

app.Run();

public sealed record GraphQlPoFilterRequest(string? Status);
public sealed record PublishReorderRequest(string WarehouseCode, string Sku, decimal Available, decimal ReorderPoint);

public partial class Program;
