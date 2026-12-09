// File: src/Belajar.DataAccessApi/Data/Configurations/SupplierConfiguration.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Belajar.DataAccessApi.Data.Configurations;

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

        // Unique index biasa di SQL Server hanya mengizinkan satu baris NULL. EF Core sudah menambahkan
        // filter ini sendiri untuk kolom nullable; HasFilter ditulis agar niatnya terbaca.
        builder.HasIndex(x => x.Npwp)
            .IsUnique()
            .HasFilter("[Npwp] IS NOT NULL");

        // Tanpa HasSentinel, nilai 0 (tunai) dianggap "belum diisi" lalu diganti default 30.
        builder.Property(x => x.PaymentTermDays).HasDefaultValue(30).HasSentinel(-1);
        builder.Property(x => x.IsActive).HasDefaultValue(true);

        // Owned type di tabel sendiri. Selalu ikut dimuat bersama Supplier, tanpa Include.
        builder.OwnsMany(x => x.Contacts, contacts =>
        {
            contacts.ToTable("SupplierContacts");
            contacts.WithOwner().HasForeignKey("SupplierId");
            contacts.Property(c => c.Name).HasMaxLength(100).IsRequired();
            contacts.Property(c => c.Email).HasMaxLength(254).IsRequired();
        });

        // Many-to-many tanpa class join: EF Core mengelola tabel SupplierItems sendiri.
        builder.HasMany(x => x.ApprovedItems)
            .WithMany(x => x.ApprovedSuppliers)
            .UsingEntity(join => join.ToTable("SupplierItems"));
    }
}
