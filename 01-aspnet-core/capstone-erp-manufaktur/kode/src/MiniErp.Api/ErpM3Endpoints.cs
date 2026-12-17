namespace MiniErp.Api;

public sealed record M3GoodsReceiptDto(string Sku, decimal Qty);
public sealed record M3AlertDto(string WarehouseCode, string Sku, decimal Available, decimal ReorderPoint);
public sealed record M3PerfRequestDto(int Count, string[] BomLines);

public static class ErpM3Endpoints
{
    public static void MapErpM3Endpoints(this WebApplication app)
    {
        var g = app.MapGroup("/api/v1/m3");

        g.MapGet("/modulith/verify", (ErpM3DomainService dom) =>
            Results.Ok(dom.VerifyModularMonolithBoundaries()));

        g.MapPost("/cqrs/goods-receipt", (M3GoodsReceiptDto req, ErpM3DomainService dom) =>
            Results.Ok(dom.ProjectGoodsReceipt(req.Sku, req.Qty)));

        g.MapGet("/cqrs/dashboard/ppic/{sku}", (string sku, ErpM3DomainService dom) =>
        {
            var view = dom.GetPpicDashboard(sku);
            return view is not null ? Results.Ok(view) : Results.NotFound();
        });

        g.MapPost("/micro/inventory/toggle", (bool online, ErpM3MicroRealtimePerfService svc) =>
            Results.Ok(new { Online = svc.ToggleInventory(online) }));

        g.MapPost("/micro/sales-orders/confirm", (M3SagaConfirmRequest req, ErpM3MicroRealtimePerfService svc) =>
            Results.Ok(svc.ConfirmSalesOrderSaga(req)));

        g.MapPost("/micro/outbox/flush", (ErpM3MicroRealtimePerfService svc) =>
            Results.Ok(new { FlushedCount = svc.FlushOutboxWhenOnline() }));

        g.MapPost("/micro/grpc/contract-check", (string[] clientFields, ErpM3MicroRealtimePerfService svc) =>
            Results.Ok(new { Compatible = svc.CheckGrpcProtoContract(clientFields) }));

        g.MapGet("/graphql/purchase-orders", (ErpM3MicroRealtimePerfService svc) =>
            Results.Ok(svc.QueryPoGraphQl()));

        g.MapPost("/alerts/reorder", (M3AlertDto req, ErpM3MicroRealtimePerfService svc) =>
            Results.Ok(svc.PublishWarehouseAlert(req.WarehouseCode, req.Sku, req.Available, req.ReorderPoint)));

        g.MapGet("/alerts/warehouse/{warehouseCode}", (string warehouseCode, HttpRequest http, ErpM3MicroRealtimePerfService svc) =>
        {
            string allowed = http.Headers["X-Allowed-Warehouse"].ToString();
            if (!string.Equals(allowed, warehouseCode, StringComparison.OrdinalIgnoreCase))
            {
                return Results.Problem(title: "Akses Gudang Ditolak", statusCode: StatusCodes.Status403Forbidden);
            }
            return Results.Ok(svc.GetWarehouseAlerts(warehouseCode));
        });

        g.MapPost("/perf/verify", async (M3PerfRequestDto req, ErpM3MicroRealtimePerfService svc) =>
            Results.Ok(await svc.RunPerfVerificationAsync(req.Count, req.BomLines)));
    }
}
