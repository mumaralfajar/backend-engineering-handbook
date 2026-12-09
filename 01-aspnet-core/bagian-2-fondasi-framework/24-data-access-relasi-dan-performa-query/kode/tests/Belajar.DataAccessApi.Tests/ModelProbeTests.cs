// File: tests/Belajar.DataAccessApi.Tests/ModelProbeTests.cs
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

// Model mini tanpa konfigurasi delete behavior, untuk membuktikan perilaku default EF Core.
public sealed class Category
{
    public int Id { get; set; }
    public List<Product> Products { get; } = [];
}

public sealed class Product
{
    public int Id { get; set; }
    public int CategoryId { get; set; }          // wajib
    public int? SecondCategoryId { get; set; }   // opsional
}

public sealed class DefaultRelationContext(DbContextOptions<DefaultRelationContext> options) : DbContext(options)
{
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Category>().HasMany(c => c.Products).WithOne().HasForeignKey(p => p.CategoryId);
        modelBuilder.Entity<Product>().HasOne<Category>().WithMany().HasForeignKey(p => p.SecondCategoryId);
    }
}

public sealed class Part
{
    public int Id { get; set; }
}

public sealed class Recipe
{
    public int Id { get; set; }
    public int ParentPartId { get; set; }
    public List<RecipeLine> Lines { get; } = [];
}

public sealed class RecipeLine
{
    public int Id { get; set; }
    public int RecipeId { get; set; }
    public int ComponentPartId { get; set; }
}

public sealed class CascadePathContext(DbContextOptions<CascadePathContext> options) : DbContext(options)
{
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Part>();
        modelBuilder.Entity<Recipe>().HasOne<Part>().WithMany().HasForeignKey(r => r.ParentPartId);
        modelBuilder.Entity<RecipeLine>().HasOne<Part>().WithMany().HasForeignKey(l => l.ComponentPartId);
    }
}

public sealed record Location(string City);

public sealed class OwnedCustomer
{
    public int Id { get; set; }
    public Location Billing { get; set; } = null!;
    public Location Shipping { get; set; } = null!;
}

public sealed class ComplexCustomer
{
    public int Id { get; set; }
    public Location Billing { get; set; } = null!;
    public Location Shipping { get; set; } = null!;
}

public sealed class ValueObjectContext(DbContextOptions<ValueObjectContext> options) : DbContext(options)
{
    public DbSet<OwnedCustomer> Owned => Set<OwnedCustomer>();
    public DbSet<ComplexCustomer> Complex => Set<ComplexCustomer>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<OwnedCustomer>().OwnsOne(c => c.Billing);
        modelBuilder.Entity<OwnedCustomer>().OwnsOne(c => c.Shipping);
        modelBuilder.Entity<ComplexCustomer>().ComplexProperty(c => c.Billing);
        modelBuilder.Entity<ComplexCustomer>().ComplexProperty(c => c.Shipping);
    }
}

public sealed class ModelProbeTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private DbContextOptions<TContext> Options<TContext>()
        where TContext : DbContext =>
        new DbContextOptionsBuilder<TContext>()
            .UseSqlServer(new SqlConnectionStringBuilder(fixture.ConnectionString)
            {
                InitialCatalog = $"BelajarModul24_Test_{Guid.NewGuid():N}"[..32],
            }.ConnectionString)
            .Options;

    [Fact]
    public async Task Default_RelasiWajibCascadeDanRelasiOpsionalClientSetNull()
    {
        await using var db = new DefaultRelationContext(Options<DefaultRelationContext>());
        var foreignKeys = db.Model.FindEntityType(typeof(Product))!.GetForeignKeys()
            .ToDictionary(k => k.Properties[0].Name, k => k.DeleteBehavior);

        Assert.Equal(DeleteBehavior.Cascade, foreignKeys[nameof(Product.CategoryId)]);
        Assert.Equal(DeleteBehavior.ClientSetNull, foreignKeys[nameof(Product.SecondCategoryId)]);
        var script = db.Database.GenerateCreateScript();
        Assert.Contains("REFERENCES [Category] ([Id]) ON DELETE CASCADE", script);
        // Untuk ClientSetNull, database tidak diberi aksi apa pun.
        Assert.Contains("FOREIGN KEY ([SecondCategoryId]) REFERENCES [Category] ([Id])\r\n);", script.ReplaceLineEndings("\r\n"));
    }

    [Fact]
    public async Task DuaJalurCascadeKeSatuTabel_DitolakSqlServerDenganError1785()
    {
        await using var db = new CascadePathContext(Options<CascadePathContext>());
        try
        {
            var error = await Assert.ThrowsAsync<SqlException>(() => db.Database.EnsureCreatedAsync());

            Assert.Equal(1785, error.Number);
            Assert.Contains("multiple cascade paths", error.Message);
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task OwnedDanComplexType_BerbedaPadaPerbandinganUpdateMassalDanPenugasan()
    {
        var options = Options<ValueObjectContext>();
        await using var db = new ValueObjectContext(options);
        try
        {
            await db.Database.EnsureCreatedAsync();
            db.Owned.Add(new OwnedCustomer { Billing = new Location("Jepara"), Shipping = new Location("Jepara") });
            db.Owned.Add(new OwnedCustomer { Billing = new Location("Kudus"), Shipping = new Location("Surabaya") });
            db.Complex.Add(new ComplexCustomer { Billing = new Location("Jepara"), Shipping = new Location("Jepara") });
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();

            // Perbandingan nilai: complex type membandingkan kolom, owned type membandingkan identitas.
            Assert.Equal(1, await db.Complex.CountAsync(c => c.Shipping == c.Billing));
            var ownedQuery = db.Owned.Where(c => c.Shipping == c.Billing);
            Assert.Contains("WHERE 0 = 1", ownedQuery.ToQueryString());
            Assert.Equal(0, await ownedQuery.CountAsync());

            // Update massal.
            Assert.Equal(1, await db.Complex.ExecuteUpdateAsync(
                s => s.SetProperty(c => c.Shipping, c => c.Billing)));
            await Assert.ThrowsAsync<InvalidOperationException>(() => db.Owned.ExecuteUpdateAsync(
                s => s.SetProperty(c => c.Shipping, c => c.Billing)));

            // Memakai ulang instance yang sama.
            var shared = new Location("Semarang");
            db.Complex.Add(new ComplexCustomer { Billing = shared, Shipping = shared });
            await db.SaveChangesAsync();

            var owners = await db.Owned.OrderBy(c => c.Id).ToListAsync();
            await Assert.ThrowsAsync<InvalidOperationException>(async () =>
            {
                owners[1].Billing = owners[0].Billing;
                await db.SaveChangesAsync();
            });
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }
}
