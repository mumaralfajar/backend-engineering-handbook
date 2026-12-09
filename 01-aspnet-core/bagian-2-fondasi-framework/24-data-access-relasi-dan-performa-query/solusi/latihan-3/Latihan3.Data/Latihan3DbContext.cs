// File: solusi/latihan-3/Latihan3.Data/Latihan3DbContext.cs
using Microsoft.EntityFrameworkCore;

namespace Latihan3.Data;

public sealed class PurchaseOrder
{
    public int Id { get; set; }
    public required string Number { get; set; }
    public required string SupplierCode { get; set; }
    public DateOnly OrderDate { get; set; }
    public required string Status { get; set; }
    public decimal TotalAmount { get; set; }
    public required string Notes { get; set; }
}

public sealed class Latihan3DbContext(DbContextOptions<Latihan3DbContext> options) : DbContext(options)
{
    public const string ReportIndexName = "IX_PurchaseOrders_MonthlyReport";

    public DbSet<PurchaseOrder> PurchaseOrders => Set<PurchaseOrder>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<PurchaseOrder>(order =>
        {
            order.Property(o => o.Number).HasMaxLength(32);
            order.Property(o => o.SupplierCode).HasMaxLength(24);
            order.Property(o => o.Status).HasMaxLength(16);
            order.Property(o => o.TotalAmount).HasPrecision(19, 4);
            order.Property(o => o.Notes).HasMaxLength(500);

            // Kunci: kolom yang disaring. INCLUDE: kolom lain yang dibaca laporan.
            order.HasIndex(o => o.OrderDate)
                .IncludeProperties(o => new { o.SupplierCode, o.Status, o.TotalAmount })
                .HasDatabaseName(ReportIndexName);
        });
    }
}
