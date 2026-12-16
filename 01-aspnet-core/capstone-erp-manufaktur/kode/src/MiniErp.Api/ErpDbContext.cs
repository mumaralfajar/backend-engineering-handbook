using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace MiniErp.Api;

public sealed class PurchaseRequest
{
    public string Id { get; set; } = string.Empty;
    public string CreatedBy { get; set; } = string.Empty;
    public decimal TotalIdr { get; set; }
    public string Status { get; set; } = "Submitted";
    public string? SupervisorApprovedBy { get; set; }
    public string? ManagerApprovedBy { get; set; }
}

public sealed class PurchaseOrder
{
    public string Id { get; set; } = string.Empty;
    public string PurchaseRequestId { get; set; } = string.Empty;
    public int OrderedQty { get; set; }
    public int ReceivedQty { get; set; }
    public string Status { get; set; } = "Open";
}

public sealed class WarehouseStock
{
    public string Sku { get; set; } = string.Empty;
    public int OnHandQty { get; set; }

    [ConcurrencyCheck]
    public int Version { get; set; }
}

public sealed class ErpIdempotency
{
    public string Key { get; set; } = string.Empty;
    public string RequestHash { get; set; } = string.Empty;
    public string ResponseJson { get; set; } = string.Empty;
}

public sealed class ErpDbContext(DbContextOptions<ErpDbContext> options) : DbContext(options)
{
    public DbSet<PurchaseRequest> PurchaseRequests => Set<PurchaseRequest>();
    public DbSet<PurchaseOrder> PurchaseOrders => Set<PurchaseOrder>();
    public DbSet<WarehouseStock> WarehouseStocks => Set<WarehouseStock>();
    public DbSet<ErpIdempotency> Idempotencies => Set<ErpIdempotency>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<PurchaseRequest>().HasKey(x => x.Id);
        modelBuilder.Entity<PurchaseOrder>().HasKey(x => x.Id);
        modelBuilder.Entity<WarehouseStock>(b =>
        {
            b.HasKey(x => x.Sku);
            b.Property(x => x.Version).IsConcurrencyToken();
        });
        modelBuilder.Entity<ErpIdempotency>().HasKey(x => x.Key);
    }
}
