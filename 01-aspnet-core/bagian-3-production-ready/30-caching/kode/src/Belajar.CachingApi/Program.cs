using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Belajar.CachingApi;
using Microsoft.Extensions.Caching.Hybrid;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHybridCache(options =>
{
    options.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromMinutes(5),
        LocalCacheExpiration = TimeSpan.FromMinutes(5),
    };
});
builder.Services.AddSingleton<ErpCatalogCacheService>();

var app = builder.Build();

app.MapGet("/api/v1/items/{code}", async (string code, HttpRequest req, HttpResponse res, ErpCatalogCacheService svc, CancellationToken ct) =>
{
    ItemCatalog item = await svc.GetItemAsync(code, ct);
    string json = JsonSerializer.Serialize(item);
    string hash = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(json)))[..16];
    string etag = $"\"{hash}\"";

    res.Headers.ETag = etag;
    if (req.Headers.IfNoneMatch.Any(v => string.Equals(v?.Trim(), etag, StringComparison.Ordinal)))
    {
        return Results.StatusCode(StatusCodes.Status304NotModified);
    }

    return Results.Ok(item);
});

app.MapPut("/api/v1/items/{code}", async (string code, UpdatePriceRequest req, ErpCatalogCacheService svc, CancellationToken ct) =>
    Results.Ok(await svc.UpdateItemPriceAsync(code, req.UnitPrice, ct)));

app.MapGet("/api/v1/stock/{code}/live", (string code, HttpResponse res, ErpCatalogCacheService svc) =>
{
    res.Headers.CacheControl = "no-store";
    return Results.Ok(new { code, onHandQty = svc.GetLiveStock(code) });
});

app.Run();

public sealed record UpdatePriceRequest(decimal UnitPrice);
public partial class Program;
