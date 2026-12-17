var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<YarpStranglerRouter>();
builder.Services.AddSingleton<WcfWarehouseAcl>();

var app = builder.Build();

app.MapGet("/api/legacy/route/{operation}", (string operation, YarpStranglerRouter router) =>
    Results.Ok(new { operation, cluster = router.ResolveCluster(operation) }));

app.MapPost("/api/legacy/wcf/reconcile", (StockReconcileRequest req, WcfWarehouseAcl acl) =>
    Results.Ok(acl.Reconcile(req.ErpStock, req.WcfSurabayaStock)));

app.Run();

public partial class Program;

public sealed record StockReconcileRequest(Dictionary<string, int> ErpStock, Dictionary<string, int> WcfSurabayaStock);

public sealed class YarpStranglerRouter
{
    public string ResolveCluster(string operation) => operation switch
    {
        "GetBinStock" => "inventory-net10",
        "ConfirmTransfer" => "wcf-surabaya-legacy",
        _ => "wcf-surabaya-legacy",
    };
}

public sealed class WcfWarehouseAcl
{
    public object Reconcile(Dictionary<string, int> erp, Dictionary<string, int> wcf)
    {
        var discrepancies = new List<object>();
        foreach (var (sku, erpQty) in erp)
        {
            var wcfQty = wcf.GetValueOrDefault(sku, 0);
            if (erpQty != wcfQty)
            {
                discrepancies.Add(new { sku, erpQty, wcfQty, delta = erpQty - wcfQty });
            }
        }
        return new
        {
            matched = discrepancies.Count == 0,
            overwritten = false,
            discrepancies,
        };
    }
}
