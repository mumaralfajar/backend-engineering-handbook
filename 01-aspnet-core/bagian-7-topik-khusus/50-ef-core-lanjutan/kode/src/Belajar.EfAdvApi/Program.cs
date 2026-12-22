using System.Collections.Concurrent;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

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

public sealed class TemporalPriceEntity
{
    public int Id { get; set; }
    public required string Sku { get; init; }
    public decimal PriceIdr { get; init; }
    public DateTimeOffset ValidFromUtc { get; init; }
    public DateTimeOffset? ValidToUtc { get; set; }
}

public sealed class CompanyContext
{
    public string CurrentCompanyId { get; set; } = string.Empty;
}

public sealed class AuditTrailInterceptor(ConcurrentQueue<string> auditTrail) : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        RecordAudit(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    private void RecordAudit(DbContext? context)
    {
        if (context is null) return;

        foreach (var entry in context.ChangeTracker.Entries<CatalogItemEntity>())
        {
            var e = entry.Entity;
            if (entry.State == EntityState.Added)
            {
                auditTrail.Enqueue($"INSERT:{e.CompanyId}:{e.Sku}:{e.PriceIdr}");
            }
            else if (entry.State == EntityState.Modified)
            {
                var wasDeleted = entry.Property(x => x.IsDeleted).OriginalValue;
                if (!wasDeleted && e.IsDeleted)
                {
                    auditTrail.Enqueue($"SOFT_DELETE:{e.CompanyId}:{e.Sku}");
                }
                else
                {
                    var oldPrice = entry.Property(x => x.PriceIdr).OriginalValue;
                    auditTrail.Enqueue($"UPDATE:{e.CompanyId}:{e.Sku}:{oldPrice}->{e.PriceIdr}");
                }
            }
        }
    }
}

public sealed class ErpAdvancedDbContext(
    DbContextOptions<ErpAdvancedDbContext> options,
    CompanyContext companyContext) : DbContext(options)
{
    public DbSet<CatalogItemEntity> CatalogItems => Set<CatalogItemEntity>();
    public DbSet<TemporalPriceEntity> TemporalPrices => Set<TemporalPriceEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<CatalogItemEntity>(entity =>
        {
            entity.HasKey(e => new { e.CompanyId, e.Sku });
            // Global query filter: isolasi companyId + sembunyikan baris soft-deleted secara default.
            entity.HasQueryFilter(e => !e.IsDeleted && e.CompanyId == companyContext.CurrentCompanyId);
        });

        modelBuilder.Entity<TemporalPriceEntity>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.ValidFromUtc)
                .HasConversion(v => v.UtcTicks, v => new DateTimeOffset(v, TimeSpan.Zero));
            entity.Property(e => e.ValidToUtc)
                .HasConversion(
                    v => v.HasValue ? v.Value.UtcTicks : (long?)null,
                    v => v.HasValue ? new DateTimeOffset(v.Value, TimeSpan.Zero) : null);
        });
    }
}

public sealed class EfAdvancedCatalogService : IDisposable
{
    private readonly SqliteConnection _connection;
    private readonly DbContextOptions<ErpAdvancedDbContext> _options;
    private readonly object _gate = new();
    public ConcurrentQueue<string> AuditTrail { get; } = new();

    public EfAdvancedCatalogService()
    {
        // SQLite in-memory sebagai lab offline nyata EF Core 10 (interceptor, query filter, SQL conversion).
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();

        var interceptor = new AuditTrailInterceptor(AuditTrail);
        _options = new DbContextOptionsBuilder<ErpAdvancedDbContext>()
            .UseSqlite(_connection)
            .AddInterceptors(interceptor)
            .Options;

        using var db = CreateDbContext(string.Empty);
        db.Database.EnsureCreated();
    }

    private ErpAdvancedDbContext CreateDbContext(string companyId) =>
        new(_options, new CompanyContext { CurrentCompanyId = companyId });

    public CatalogItemEntity UpsertItem(CreateCatalogItemRequest req)
    {
        lock (_gate)
        {
            using var db = CreateDbContext(req.CompanyId);
            var existing = db.CatalogItems
                .IgnoreQueryFilters()
                .FirstOrDefault(i => i.Sku == req.Sku && i.CompanyId == req.CompanyId);

            if (existing is null)
            {
                existing = new CatalogItemEntity { Sku = req.Sku, CompanyId = req.CompanyId, PriceIdr = req.PriceIdr };
                db.CatalogItems.Add(existing);
            }
            else
            {
                existing.PriceIdr = req.PriceIdr;
            }

            // Tutup rentang temporal lama & buka versi baru di SQLite.
            var openRows = db.TemporalPrices
                .Where(p => p.Sku == req.Sku && p.ValidToUtc == null)
                .ToList();
            foreach (var row in openRows)
            {
                row.ValidToUtc = req.EffectiveFromUtc;
            }

            db.TemporalPrices.Add(new TemporalPriceEntity
            {
                Sku = req.Sku,
                PriceIdr = req.PriceIdr,
                ValidFromUtc = req.EffectiveFromUtc,
                ValidToUtc = null,
            });

            db.SaveChanges();
            return existing;
        }
    }

    public bool SoftDelete(string sku, string companyId)
    {
        lock (_gate)
        {
            using var db = CreateDbContext(companyId);
            var item = db.CatalogItems.FirstOrDefault(i => i.Sku == sku);
            if (item is null) return false;
            item.IsDeleted = true;
            db.SaveChanges();
            return true;
        }
    }

    public List<CatalogItemEntity> QueryItems(string companyId, bool ignoreSoftDeleteFilter)
    {
        lock (_gate)
        {
            using var db = CreateDbContext(companyId);
            IQueryable<CatalogItemEntity> query = ignoreSoftDeleteFilter
                ? db.CatalogItems.IgnoreQueryFilters().Where(i => i.CompanyId == companyId)
                : db.CatalogItems;
            return query.AsNoTracking().ToList();
        }
    }

    public decimal? GetTemporalPriceAsOf(string sku, DateTimeOffset asOfUtc)
    {
        lock (_gate)
        {
            using var db = CreateDbContext(string.Empty);
            return db.TemporalPrices
                .AsNoTracking()
                .Where(p => p.Sku == sku && p.ValidFromUtc <= asOfUtc && (p.ValidToUtc == null || p.ValidToUtc > asOfUtc))
                .OrderByDescending(p => p.Id)
                .Select(p => (decimal?)p.PriceIdr)
                .FirstOrDefault();
        }
    }

    public void Dispose() => _connection.Dispose();
}
