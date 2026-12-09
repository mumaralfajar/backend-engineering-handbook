// File: src/Belajar.DataAccessApi/Data/Configurations/PurchaseOrderLineConfiguration.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Belajar.DataAccessApi.Data.Configurations;

public sealed class PurchaseOrderLineConfiguration : IEntityTypeConfiguration<PurchaseOrderLine>
{
    public void Configure(EntityTypeBuilder<PurchaseOrderLine> builder)
    {
        builder.ToTable("PurchaseOrderLines", table =>
            table.HasCheckConstraint("CK_PurchaseOrderLines_OrderedQuantity_Positive", "[OrderedQuantity] > 0"));

        builder.HasKey(x => x.Id);
        // Penting untuk graph: tanpa ini, baris baru di PO yang sudah di-track dikira baris lama.
        builder.Property(x => x.Id).ValueGeneratedNever();

        builder.Property(x => x.OrderedQuantity).HasPrecision(18, 4);
        builder.Property(x => x.UomCode).HasMaxLength(16).IsRequired();
        builder.Property(x => x.UnitPrice).HasPrecision(19, 4);
        builder.Property(x => x.Amount).HasPrecision(19, 4);

        builder.HasOne(x => x.Item)
            .WithMany()
            .HasForeignKey(x => x.ItemId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(x => new { x.PurchaseOrderId, x.LineNumber }).IsUnique();
    }
}
