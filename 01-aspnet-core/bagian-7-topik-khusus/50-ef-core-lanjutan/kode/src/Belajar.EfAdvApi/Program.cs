using System.Collections.Concurrent;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<EfAdvancedCatalogService>();

var app = builder.Build();

app.MapPost("/api/ef-adv/items", (CreateCatalogItemRequest req, EfAdvancedCatalogService svc) =>
    Results.Ok(svc.UpsertItem(req)));

app.MapDelete("/api/ef-adv/items/{sku}", (string sku, string companyId, EfAdvancedCatalogService svc) =>
    svc.SoftDelete(sku, companyId) ? Results.NoContent() : Results.NotFound());

app.MapGet("/api/ef-adv/items", (string companyId, bool? includeDeleted, bool? auditAuthorized, EfAdvancedCatalogService svc) =>
{
    if (includeDeleted == true && auditAuthorized != true)
    {
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    }
    return Results.Ok(svc.QueryItems(companyId, includeDeleted == true));
});

app.MapGet("/api/ef-adv/items/{sku}/price-as-of", (string sku, DateTimeOffset asOfUtc, EfAdvancedCatalogService svc) =>
{
    var price = svc.GetTemporalPriceAsOf(sku, asOfUtc);
    return price is null ? Results.NotFound() : Results.Ok(new { sku, asOfUtc, priceIdr = price });
});

app.Run();

public partial class Program;

public sealed record CreateCatalogItemRequest(string Sku, string CompanyId, decimal PriceIdr, DateTimeOffset EffectiveFromUtc);

public sealed class CatalogItemEntity
{
    public required string Sku { get; init; }
    public required string CompanyId { get; init; }
    public decimal PriceIdr { get; set; }
    public bool IsDeleted { get; set; }
}

public sealed record TemporalPriceRow(string Sku, decimal PriceIdr, DateTimeOffset ValidFromUtc, DateTimeOffset? ValidToUtc);

public sealed class EfAdvancedCatalogService
{
    private readonly List<CatalogItemEntity> _items = [];
    private readonly List<TemporalPriceRow> _temporalPrices = [];
    public ConcurrentQueue<string> AuditTrail { get; } = new();

    public CatalogItemEntity UpsertItem(CreateCatalogItemRequest req)
    {
        var existing = _items.FirstOrDefault(i => i.Sku == req.Sku && i.CompanyId == req.CompanyId);
        if (existing is null)
        {
            existing = new CatalogItemEntity { Sku = req.Sku, CompanyId = req.CompanyId, PriceIdr = req.PriceIdr };
            _items.Add(existing);
            AuditTrail.Enqueue($"INSERT:{req.CompanyId}:{req.Sku}:{req.PriceIdr}");
        }
        else
        {
            AuditTrail.Enqueue($"UPDATE:{req.CompanyId}:{req.Sku}:{existing.PriceIdr}->{req.PriceIdr}");
            existing.PriceIdr = req.PriceIdr;
        }

        // Tutup rentang temporal lama & buka versi baru
        for (var i = 0; i < _temporalPrices.Count; i++)
        {
            if (_temporalPrices[i].Sku == req.Sku && _temporalPrices[i].ValidToUtc is null)
            {
                _temporalPrices[i] = _temporalPrices[i] with { ValidToUtc = req.EffectiveFromUtc };
            }
        }
        _temporalPrices.Add(new TemporalPriceRow(req.Sku, req.PriceIdr, req.EffectiveFromUtc, null));
        return existing;
    }

    public bool SoftDelete(string sku, string companyId)
    {
        var item = _items.FirstOrDefault(i => i.Sku == sku && i.CompanyId == companyId && !i.IsDeleted);
        if (item is null) return false;
        item.IsDeleted = true;
        AuditTrail.Enqueue($"SOFT_DELETE:{companyId}:{sku}");
        return true;
    }

    public List<CatalogItemEntity> QueryItems(string companyId, bool ignoreSoftDeleteFilter) =>
        _items.Where(i => i.CompanyId == companyId && (ignoreSoftDeleteFilter || !i.IsDeleted)).ToList();

    public decimal? GetTemporalPriceAsOf(string sku, DateTimeOffset asOfUtc) =>
        _temporalPrices.LastOrDefault(p =>
            p.Sku == sku && p.ValidFromUtc <= asOfUtc && (p.ValidToUtc is null || p.ValidToUtc > asOfUtc))?.PriceIdr;
}
