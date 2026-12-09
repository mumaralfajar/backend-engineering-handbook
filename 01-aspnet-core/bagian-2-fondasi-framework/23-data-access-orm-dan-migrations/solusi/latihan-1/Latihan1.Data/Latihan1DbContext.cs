// File: solusi/latihan-1/Latihan1.Data/Latihan1DbContext.cs
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Latihan1.Data;

public sealed class Latihan1DbContext(DbContextOptions<Latihan1DbContext> options) : DbContext(options)
{
    public DbSet<Supplier> Suppliers => Set<Supplier>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfiguration(new SupplierConfiguration());
    }
}

public sealed class SupplierConfiguration : IEntityTypeConfiguration<Supplier>
{
    public void Configure(EntityTypeBuilder<Supplier> builder)
    {
        builder.ToTable("Suppliers", table =>
            table.HasCheckConstraint("CK_Suppliers_PaymentTermDays_NonNegative", "[PaymentTermDays] >= 0"));

        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).ValueGeneratedNever();

        builder.Property(x => x.Code).HasMaxLength(24).IsRequired();
        builder.HasIndex(x => x.Code).IsUnique();

        builder.Property(x => x.Name).HasMaxLength(150).IsRequired();
        builder.Property(x => x.Npwp).HasMaxLength(16);

        // Filtered unique index membolehkan banyak supplier non-PKP (NPWP NULL),
        // tetapi menolak NPWP non-null yang kembar. EF Core SQL Server menambahkan filter yang sama
        // secara convention; ditulis eksplisit agar niatnya terbaca.
        builder.HasIndex(x => x.Npwp)
            .IsUnique()
            .HasFilter("[Npwp] IS NOT NULL");

        // Tanpa HasSentinel, nilai 0 (tunai) dianggap "belum diisi" lalu diganti default 30.
        builder.Property(x => x.PaymentTermDays).HasDefaultValue(30).HasSentinel(-1);
    }
}
