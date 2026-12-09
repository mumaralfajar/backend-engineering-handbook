// File: src/Belajar.DataAccessApi/Data/Configurations/BomConfiguration.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Belajar.DataAccessApi.Data.Configurations;

public sealed class BomConfiguration : IEntityTypeConfiguration<Bom>
{
    public void Configure(EntityTypeBuilder<Bom> builder)
    {
        builder.ToTable("Boms");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Id).ValueGeneratedNever();
        builder.HasIndex(x => new { x.ParentItemId, x.Version }).IsUnique();

        // Restrict di dua jalur menuju Item. Dengan default Cascade, SQL Server menolak membuat tabelnya.
        builder.HasOne(x => x.ParentItem)
            .WithMany()
            .HasForeignKey(x => x.ParentItemId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(x => x.Lines)
            .WithOne()
            .HasForeignKey(x => x.BomId);
    }
}
