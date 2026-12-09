// File: solusi/latihan-1/Latihan1.Data/Latihan1DbContext.cs
using Microsoft.EntityFrameworkCore;

namespace Latihan1.Data;

public sealed class Latihan1DbContext(DbContextOptions<Latihan1DbContext> options) : DbContext(options)
{
    public DbSet<Warehouse> Warehouses => Set<Warehouse>();
    public DbSet<Carrier> Carriers => Set<Carrier>();
    public DbSet<GoodsReceipt> GoodsReceipts => Set<GoodsReceipt>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Warehouse>().Property(w => w.Code).HasMaxLength(24);
        modelBuilder.Entity<Carrier>().Property(c => c.Name).HasMaxLength(100);

        modelBuilder.Entity<GoodsReceipt>(receipt =>
        {
            receipt.Property(r => r.Number).HasMaxLength(32);
            receipt.HasIndex(r => r.Number).IsUnique();

            // Master data tidak boleh menghapus dokumen.
            receipt.HasOne(r => r.Warehouse).WithMany()
                .HasForeignKey(r => r.WarehouseId)
                .OnDelete(DeleteBehavior.Restrict);

            receipt.HasOne(r => r.Carrier).WithMany()
                .HasForeignKey(r => r.CarrierId)
                .OnDelete(DeleteBehavior.ClientSetNull);

            // Baris adalah bagian dari dokumen: ikut terhapus bersama header.
            receipt.HasMany(r => r.Lines).WithOne()
                .HasForeignKey(l => l.GoodsReceiptId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<GoodsReceiptLine>(line =>
        {
            line.ToTable("GoodsReceiptLines", t => t.HasCheckConstraint(
                "CK_GoodsReceiptLines_Quantity", "[Quantity] > 0"));
            line.Property(l => l.ItemCode).HasMaxLength(32);
            line.Property(l => l.Quantity).HasPrecision(18, 4);
        });
    }
}
