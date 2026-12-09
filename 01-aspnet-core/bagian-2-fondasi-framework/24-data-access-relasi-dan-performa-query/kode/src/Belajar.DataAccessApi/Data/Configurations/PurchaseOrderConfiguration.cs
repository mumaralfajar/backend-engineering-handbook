// File: src/Belajar.DataAccessApi/Data/Configurations/PurchaseOrderConfiguration.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Belajar.DataAccessApi.Data.Configurations;

public sealed class PurchaseOrderConfiguration : IEntityTypeConfiguration<PurchaseOrder>
{
    public void Configure(EntityTypeBuilder<PurchaseOrder> builder)
    {
        builder.ToTable("PurchaseOrders");

        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).ValueGeneratedNever();

        builder.Property(x => x.Number).HasMaxLength(32).IsRequired();
        builder.HasIndex(x => x.Number).IsUnique();

        builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(16).IsRequired();
        builder.Property(x => x.TotalAmount).HasPrecision(19, 4);

        // Complex type: kolom ShipTo_Street, ShipTo_City, ShipTo_PostalCode di tabel yang sama.
        builder.ComplexProperty(x => x.ShipTo, shipTo =>
        {
            shipTo.Property(a => a.Street).HasMaxLength(200);
            shipTo.Property(a => a.City).HasMaxLength(80);
            shipTo.Property(a => a.PostalCode).HasMaxLength(10);
        });

        // Default relasi wajib adalah Cascade. Menghapus supplier tidak boleh menghapus riwayat PO.
        builder.HasOne(x => x.Supplier)
            .WithMany(x => x.PurchaseOrders)
            .HasForeignKey(x => x.SupplierId)
            .OnDelete(DeleteBehavior.Restrict);

        // Relasi opsional dibiarkan pada default: ClientSetNull.
        builder.HasOne(x => x.DestinationWarehouse)
            .WithMany()
            .HasForeignKey(x => x.DestinationWarehouseId);

        // Baris PO tidak punya arti tanpa header-nya, jadi ikut terhapus.
        builder.HasMany(x => x.Lines)
            .WithOne()
            .HasForeignKey(x => x.PurchaseOrderId)
            .OnDelete(DeleteBehavior.Cascade);

        // Daftar PO diurutkan dari tanggal terbaru.
        builder.HasIndex(x => new { x.OrderDate, x.Number });
    }
}
