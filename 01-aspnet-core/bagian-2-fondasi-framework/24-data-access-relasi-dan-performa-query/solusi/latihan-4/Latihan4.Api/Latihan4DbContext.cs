// File: solusi/latihan-4/Latihan4.Api/Latihan4DbContext.cs
using Microsoft.EntityFrameworkCore;

namespace Latihan4.Api;

public sealed class Item
{
    public int Id { get; set; }
    public required string Code { get; set; }
}

// Satu baris: item induk membutuhkan sejumlah item komponen.
public sealed class BomComponent
{
    public int ParentItemId { get; set; }
    public int ComponentItemId { get; set; }
    public decimal QuantityPer { get; set; }
    public decimal ScrapFactor { get; set; }
}

public sealed class Latihan4DbContext(DbContextOptions<Latihan4DbContext> options) : DbContext(options)
{
    public DbSet<Item> Items => Set<Item>();
    public DbSet<BomComponent> BomComponents => Set<BomComponent>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Item>(item =>
        {
            item.Property(i => i.Code).HasMaxLength(32);
            item.HasIndex(i => i.Code).IsUnique();
        });

        modelBuilder.Entity<BomComponent>(line =>
        {
            line.HasKey(l => new { l.ParentItemId, l.ComponentItemId });
            line.Property(l => l.QuantityPer).HasPrecision(18, 4);
            line.Property(l => l.ScrapFactor).HasPrecision(5, 4);
            line.HasOne<Item>().WithMany().HasForeignKey(l => l.ParentItemId).OnDelete(DeleteBehavior.Restrict);
            line.HasOne<Item>().WithMany().HasForeignKey(l => l.ComponentItemId).OnDelete(DeleteBehavior.Restrict);
            line.ToTable("BomComponents", t => t.HasCheckConstraint(
                "CK_BomComponents_Quantity", "[QuantityPer] > 0 AND [ScrapFactor] >= 0 AND [ScrapFactor] < 1"));
        });
    }
}
