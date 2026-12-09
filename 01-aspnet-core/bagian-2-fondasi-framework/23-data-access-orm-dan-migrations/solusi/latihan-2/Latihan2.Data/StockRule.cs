// File: solusi/latihan-2/Latihan2.Data/StockRule.cs
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Latihan2.Data;

public sealed class StockRule
{
    private StockRule() { }

    public StockRule(string itemCode, string warehouseCode, decimal minQuantity, decimal maxQuantity, DateTimeOffset updatedAtUtc)
    {
        Id = Guid.CreateVersion7();
        ItemCode = itemCode;
        WarehouseCode = warehouseCode;
        MinQuantity = minQuantity;
        MaxQuantity = maxQuantity;
        UpdatedAtUtc = updatedAtUtc;
    }

    public Guid Id { get; private set; }
    public string ItemCode { get; private set; } = "";
    public string WarehouseCode { get; private set; } = "";
    public decimal MinQuantity { get; private set; }
    public decimal MaxQuantity { get; private set; }
    public DateTimeOffset UpdatedAtUtc { get; private set; }

    public void ChangeMinQuantity(decimal minQuantity, DateTimeOffset updatedAtUtc)
    {
        MinQuantity = minQuantity;
        UpdatedAtUtc = updatedAtUtc;
    }
}

public sealed class Latihan2DbContext(DbContextOptions<Latihan2DbContext> options) : DbContext(options)
{
    public DbSet<StockRule> StockRules => Set<StockRule>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfiguration(new StockRuleConfiguration());
    }
}

public sealed class StockRuleConfiguration : IEntityTypeConfiguration<StockRule>
{
    public void Configure(EntityTypeBuilder<StockRule> builder)
    {
        builder.ToTable("StockRules");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).ValueGeneratedNever();
        builder.Property(x => x.ItemCode).HasMaxLength(32).IsRequired();
        builder.Property(x => x.WarehouseCode).HasMaxLength(24).IsRequired();
        builder.HasIndex(x => new { x.ItemCode, x.WarehouseCode }).IsUnique();
        builder.Property(x => x.MinQuantity).HasPrecision(18, 4);
        builder.Property(x => x.MaxQuantity).HasPrecision(18, 4);
    }
}
