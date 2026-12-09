// File: solusi/latihan-3/Latihan3.Data/Latihan3DbContext.cs
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Latihan3.Data;

public sealed class ProductCategory
{
    private ProductCategory() { }

    public ProductCategory(string code, string name, string? description = null)
    {
        Id = Guid.CreateVersion7();
        Code = code;
        Name = name;
        Description = description;
    }

    public Guid Id { get; private set; }
    public string Code { get; private set; } = "";
    public string Name { get; private set; } = "";
    public string? Description { get; private set; }
}

public static class CategorySeeder
{
    private static ProductCategory[] Defaults() =>
    [
        new ProductCategory("KURSI-MKN", "Kursi Makan", "Kursi makan kayu jati dan rotan."),
        new ProductCategory("MEJA-MKN", "Meja Makan", "Meja makan residensial dan proyek hotel."),
        new ProductCategory("LEMARI", "Lemari Pakaian", "Lemari dua sampai empat pintu."),
    ];

    public static void Seed(DbContext context)
    {
        var db = (Latihan3DbContext)context;
        // `database update <target>` juga memanggil seeding. Lewati bila schema belum di versi terbaru.
        if (db.Database.GetPendingMigrations().Any())
        {
            return;
        }

        var changed = false;
        foreach (var category in Defaults())
        {
            if (!db.Categories.Any(c => c.Code == category.Code))
            {
                db.Categories.Add(category);
                changed = true;
            }
        }
        if (changed)
        {
            db.SaveChanges();
        }
    }

    public static async Task SeedAsync(DbContext context, CancellationToken cancellationToken)
    {
        var db = (Latihan3DbContext)context;
        if ((await db.Database.GetPendingMigrationsAsync(cancellationToken)).Any())
        {
            return;
        }

        var changed = false;
        foreach (var category in Defaults())
        {
            if (!await db.Categories.AnyAsync(c => c.Code == category.Code, cancellationToken))
            {
                db.Categories.Add(category);
                changed = true;
            }
        }
        if (changed)
        {
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}

public sealed class Latihan3DbContext(DbContextOptions<Latihan3DbContext> options) : DbContext(options)
{
    public DbSet<ProductCategory> Categories => Set<ProductCategory>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ProductCategory>(builder =>
        {
            builder.ToTable("ProductCategories");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Id).ValueGeneratedNever();
            builder.Property(x => x.Code).HasMaxLength(24).IsRequired();
            builder.HasIndex(x => x.Code).IsUnique();
            builder.Property(x => x.Name).HasMaxLength(100).IsRequired();
            builder.Property(x => x.Description).HasMaxLength(250);
        });
    }
}

public sealed class Latihan3DbContextFactory : IDesignTimeDbContextFactory<Latihan3DbContext>
{
    public Latihan3DbContext CreateDbContext(string[] args)
    {
        var conn = Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
            ?? "Server=localhost,1433;Database=BelajarM23_L3_Design;TrustServerCertificate=True";
        return new Latihan3DbContext(
            new DbContextOptionsBuilder<Latihan3DbContext>()
                .UseSqlServer(conn)
                .UseSeeding((ctx, _) => CategorySeeder.Seed(ctx))
                .UseAsyncSeeding((ctx, _, ct) => CategorySeeder.SeedAsync(ctx, ct))
                .Options);
    }
}
