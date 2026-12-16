using Belajar.DddApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<DddErpStore>();

var app = builder.Build();

app.MapPost("/api/v1/ddd/stock/{sku}/reserve", (string sku, ReserveStockRequest req, DddErpStore store) =>
{
    if (!store.Stocks.TryGetValue(sku, out var aggregate))
    {
        return Results.Problem(title: "SKU Tidak Ditemukan", detail: $"SKU {sku} tidak ada.", statusCode: StatusCodes.Status404NotFound);
    }

    try
    {
        var ev = aggregate.Reserve(new Quantity(req.Quantity));
        return Results.Ok(ev);
    }
    catch (DomainInvariantException ex)
    {
        return Results.Problem(title: "Pelanggaran Invariant Domain", detail: ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
    }
});

app.MapPost("/api/v1/ddd/po/approve", (ApprovePoRequest req) =>
{
    try
    {
        var po = new PurchaseOrderAggregate(req.PoNumber, new Npwp(req.SupplierNpwp));
        foreach (var line in req.Lines)
        {
            po.AddLine(line.Sku, new Quantity(line.Quantity), new Money(line.UnitPrice));
        }
        po.Approve();
        return Results.Ok(new { po.PoNumber, po.Status, LineCount = po.Lines.Count });
    }
    catch (DomainInvariantException ex)
    {
        return Results.Problem(title: "Pelanggaran Invariant PO", detail: ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
    }
});

app.Run();

public sealed record ReserveStockRequest(decimal Quantity);
public sealed record PoLineDto(string Sku, decimal Quantity, decimal UnitPrice);
public sealed record ApprovePoRequest(string PoNumber, string SupplierNpwp, List<PoLineDto> Lines);

public partial class Program;
