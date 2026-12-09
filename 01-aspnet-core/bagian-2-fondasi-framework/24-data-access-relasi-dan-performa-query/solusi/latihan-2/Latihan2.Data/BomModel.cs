// File: solusi/latihan-2/Latihan2.Data/BomModel.cs
using Microsoft.EntityFrameworkCore;

namespace Latihan2.Data;

public sealed class Item
{
    public int Id { get; set; }
    public required string Code { get; set; }
    public required string Name { get; set; }
}

public sealed class Bom
{
    public int Id { get; set; }
    public int ParentItemId { get; set; }
    public Item ParentItem { get; set; } = null!;
    public List<BomLine> Lines { get; } = [];
}

public sealed class BomLine
{
    public int Id { get; set; }
    public int BomId { get; set; }
    public int ComponentItemId { get; set; }
    public Item ComponentItem { get; set; } = null!;
    public decimal QuantityPer { get; set; }
}

public sealed class Latihan2DbContext(DbContextOptions<Latihan2DbContext> options) : DbContext(options)
{
    public DbSet<Item> Items => Set<Item>();
    public DbSet<Bom> Boms => Set<Bom>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Item>().Property(i => i.Code).HasMaxLength(32);
        modelBuilder.Entity<Item>().Property(i => i.Name).HasMaxLength(200);
        modelBuilder.Entity<Bom>().HasOne(b => b.ParentItem).WithMany()
            .HasForeignKey(b => b.ParentItemId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<BomLine>().HasOne(l => l.ComponentItem).WithMany()
            .HasForeignKey(l => l.ComponentItemId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<BomLine>().Property(l => l.QuantityPer).HasPrecision(18, 4);
    }
}
