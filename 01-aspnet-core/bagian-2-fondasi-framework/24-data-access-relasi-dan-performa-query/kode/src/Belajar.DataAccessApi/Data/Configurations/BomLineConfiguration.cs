// File: src/Belajar.DataAccessApi/Data/Configurations/BomLineConfiguration.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Belajar.DataAccessApi.Data.Configurations;

public sealed class BomLineConfiguration : IEntityTypeConfiguration<BomLine>
{
    public void Configure(EntityTypeBuilder<BomLine> builder)
    {
        builder.ToTable("BomLines", table =>
            table.HasCheckConstraint("CK_BomLines_QuantityPer_Positive", "[QuantityPer] > 0"));

        // Satu komponen muncul sekali di satu BOM.
        builder.HasKey(x => new { x.BomId, x.ComponentItemId });
        builder.Property(x => x.QuantityPer).HasPrecision(18, 4);
        builder.Property(x => x.ScrapFactor).HasPrecision(5, 4);

        builder.HasOne(x => x.ComponentItem)
            .WithMany()
            .HasForeignKey(x => x.ComponentItemId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
