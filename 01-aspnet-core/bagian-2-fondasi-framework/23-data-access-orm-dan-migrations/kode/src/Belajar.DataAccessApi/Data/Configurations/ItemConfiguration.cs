// File: src/Belajar.DataAccessApi/Data/Configurations/ItemConfiguration.cs
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Belajar.DataAccessApi.Data.Configurations;

public sealed class ItemConfiguration : IEntityTypeConfiguration<Item>
{
    public void Configure(EntityTypeBuilder<Item> builder)
    {
        builder.ToTable("Items", table =>
        {
            table.HasCheckConstraint("CK_Items_SafetyStock_NonNegative", "[SafetyStock] >= 0");
            table.HasCheckConstraint("CK_Items_ReorderPoint_NonNegative", "[ReorderPoint] >= 0");
            table.HasCheckConstraint("CK_Items_StandardCostIdr_NonNegative", "[StandardCostIdr] >= 0");
            table.HasCheckConstraint("CK_Items_LeadTimeDays_NonNegative", "[LeadTimeDays] >= 0");
        });

        builder.HasKey(x => x.Id);
        // Id selalu diisi aplikasi (Guid v7), jadi EF Core tidak perlu membuatkan nilai saat Add.
        builder.Property(x => x.Id).ValueGeneratedNever();

        builder.Property(x => x.Code).HasMaxLength(32).IsRequired();
        builder.HasIndex(x => x.Code).IsUnique();

        builder.Property(x => x.Name).HasMaxLength(150).IsRequired();

        // Simpan nama enum agar migration lebih mudah dibaca dan aman saat urutan enum berubah.
        builder.Property(x => x.ItemType)
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(x => x.BaseUomCode).HasMaxLength(16).IsRequired();
        builder.Property(x => x.SafetyStock).HasPrecision(18, 4);
        builder.Property(x => x.ReorderPoint).HasPrecision(18, 4).HasDefaultValue(0m);
        builder.Property(x => x.StandardCostIdr).HasPrecision(19, 4);
        builder.Property(x => x.IsActive).HasDefaultValue(true);

        builder.HasIndex(x => new { x.ItemType, x.IsActive });

        builder.Property(x => x.RowVersion).IsRowVersion();
    }
}
