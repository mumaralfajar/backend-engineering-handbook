// File: tests/Belajar.DataAccessApi.Tests/LazyLoadingTests.cs
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

// Model kecil khusus test di atas tabel yang sama. Proxy butuh class yang bisa diwarisi
// dan navigation property virtual, sedangkan class domain aplikasi sengaja sealed.
public class LazyOrder
{
    public Guid Id { get; set; }
    public string Number { get; set; } = "";
    public virtual ICollection<LazyLine> Lines { get; set; } = [];
}

public class LazyLine
{
    public Guid Id { get; set; }
    public Guid PurchaseOrderId { get; set; }
    public int LineNumber { get; set; }
    public virtual LazyOrder Order { get; set; } = null!;
}

public sealed class LazyDbContext(DbContextOptions<LazyDbContext> options) : DbContext(options)
{
    public DbSet<LazyOrder> Orders => Set<LazyOrder>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<LazyOrder>().ToTable("PurchaseOrders");
        modelBuilder.Entity<LazyLine>().ToTable("PurchaseOrderLines")
            .HasOne(l => l.Order).WithMany(o => o.Lines).HasForeignKey(l => l.PurchaseOrderId);
    }
}

public sealed class LazyLoadingTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private LazyDbContext CreateContext(SqlRecorder sql) =>
        new(new DbContextOptionsBuilder<LazyDbContext>()
            .UseSqlServer(fixture.ConnectionString)
            .UseLazyLoadingProxies()
            .AddInterceptors(sql)
            .Options);

    [Fact]
    public async Task AksesNavigationDiLoop_MengirimSatuQueryPerOrder()
    {
        var sql = new SqlRecorder();
        await using var db = CreateContext(sql);

        var orders = await db.Orders.ToListAsync();
        var lineCount = orders.Sum(o => o.Lines.Count);

        Assert.Equal(3, orders.Count);
        Assert.Equal(5, lineCount);
        Assert.Equal(4, sql.Commands.Count);
    }

    [Fact]
    public async Task SerialisasiEntity_GagalKarenaSiklusSetelahMengirimQuery()
    {
        var sql = new SqlRecorder();
        await using var db = CreateContext(sql);
        var orders = await db.Orders.ToListAsync();

        var error = Assert.Throws<JsonException>(() => JsonSerializer.Serialize(orders));

        Assert.Contains("object cycle", error.Message);
        Assert.True(sql.Commands.Count > 1);
    }

    [Fact]
    public async Task IgnoreCycles_MenyembunyikanErrorTetapiNPlusSatuTetapTerjadi()
    {
        var sql = new SqlRecorder();
        await using var db = CreateContext(sql);
        var orders = await db.Orders.ToListAsync();
        Assert.Single(sql.Commands);

        var json = JsonSerializer.Serialize(
            orders, new JsonSerializerOptions { ReferenceHandler = ReferenceHandler.IgnoreCycles });

        Assert.Contains("\"Lines\"", json);
        // Serializer yang memicu query, bukan kode Anda.
        Assert.Equal(4, sql.Commands.Count);
    }

    [Fact]
    public async Task AksesSetelahDbContextDispose_MelemparException()
    {
        LazyOrder order;
        await using (var db = CreateContext(new SqlRecorder()))
        {
            order = await db.Orders.FirstAsync();
        }

        var error = Assert.Throws<InvalidOperationException>(() => order.Lines.Count);

        Assert.Contains("LazyLoadOnDisposedContextWarning", error.Message);
    }
}
