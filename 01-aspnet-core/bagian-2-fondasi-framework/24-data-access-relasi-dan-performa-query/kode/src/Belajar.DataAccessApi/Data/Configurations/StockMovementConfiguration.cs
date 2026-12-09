// File: src/Belajar.DataAccessApi/Data/Configurations/StockMovementConfiguration.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Belajar.DataAccessApi.Data.Configurations;

public sealed class StockMovementConfiguration : IEntityTypeConfiguration<StockMovement>
{
    public void Configure(EntityTypeBuilder<StockMovement> builder)
    {
        builder.ToTable("StockMovements");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.MovementType).HasConversion<string>().HasMaxLength(16).IsRequired();
        builder.Property(x => x.Quantity).HasPrecision(18, 4);
        builder.Property(x => x.SourceDocument).HasMaxLength(32).IsRequired();

        builder.HasOne<Item>().WithMany().HasForeignKey(x => x.ItemId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Warehouse>().WithMany().HasForeignKey(x => x.WarehouseId)
            .OnDelete(DeleteBehavior.Restrict);

        // Covering index untuk kartu stok: kolom kunci untuk mencari dan mengurutkan,
        // kolom INCLUDE agar SQL Server tidak perlu kembali ke tabel.
        builder.HasIndex(x => new { x.ItemId, x.WarehouseId, x.OccurredAtUtc })
            .IncludeProperties(x => new { x.MovementType, x.Quantity, x.SourceDocument })
            .HasDatabaseName("IX_StockMovements_StockCard");
    }
}
