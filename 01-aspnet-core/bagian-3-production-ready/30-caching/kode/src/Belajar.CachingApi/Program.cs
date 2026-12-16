using Belajar.CachingApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ErpCatalogCacheService>();

var app = builder.Build();

app.MapGet("/api/v1/items/{code}", async (string code, ErpCatalogCacheService svc) =>
    Results.Ok(await svc.GetItemAsync(code)));

app.MapPut("/api/v1/items/{code}", (string code, UpdatePriceRequest req, ErpCatalogCacheService svc) =>
    Results.Ok(svc.UpdateItemPrice(code, req.UnitPrice)));

app.MapGet("/api/v1/stock/{code}/live", (string code, HttpResponse res, ErpCatalogCacheService svc) =>
{
    res.Headers.CacheControl = "no-store";
    return Results.Ok(new { code, onHandQty = svc.GetLiveStock(code) });
});

app.Run();

public sealed record UpdatePriceRequest(decimal UnitPrice);
public partial class Program;
