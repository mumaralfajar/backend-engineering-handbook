// File: solusi/latihan-2/Latihan2.Tests/BomReportTests.cs
using System.Data.Common;
using Latihan2.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace Latihan2.Tests;

public sealed class CommandCounter : DbCommandInterceptor
{
    public int Count { get; private set; }

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
        DbCommand command,
        CommandEventData eventData,
        InterceptionResult<DbDataReader> result,
        CancellationToken cancellationToken = default)
    {
        Count++;
        return ValueTask.FromResult(result);
    }
}

public sealed class BomReportTests : IAsyncLifetime
{
    private readonly string _connectionString = new SqlConnectionStringBuilder(
        Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
        ?? "Server=localhost,1433;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True")
    {
        InitialCatalog = $"BelajarModul24_L2_{Guid.NewGuid():N}"[..32],
    }.ConnectionString;

    private Latihan2DbContext CreateDbContext(CommandCounter? counter = null)
    {
        var options = new DbContextOptionsBuilder<Latihan2DbContext>().UseSqlServer(_connectionString);
        if (counter is not null)
        {
            options.AddInterceptors(counter);
        }

        return new Latihan2DbContext(options.Options);
    }

    public async Task InitializeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureCreatedAsync();
        await AddBomsAsync(db, from: 1, to: 5);
    }

    public async Task DisposeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureDeletedAsync();
    }

    private static async Task AddBomsAsync(Latihan2DbContext db, int from, int to)
    {
        var screw = new Item { Code = $"RM-SEKRUP-{from}", Name = "Sekrup" };
        var wood = new Item { Code = $"RM-KAYU-{from}", Name = "Kayu" };
        for (var i = from; i <= to; i++)
        {
            var bom = new Bom { ParentItem = new Item { Code = $"FG-{i:00}", Name = $"Produk {i}" } };
            bom.Lines.Add(new BomLine { ComponentItem = screw, QuantityPer = 12 });
            bom.Lines.Add(new BomLine { ComponentItem = wood, QuantityPer = 1.5m });
            db.Boms.Add(bom);
        }

        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task HasilKeduaVersiSama()
    {
        await using var first = CreateDbContext();
        await using var second = CreateDbContext();

        var naive = await BomReports.NaiveAsync(first, CancellationToken.None);
        var projected = await BomReports.ProjectedAsync(second, CancellationToken.None);

        Assert.Equal(naive, projected);
        Assert.Equal(new BomSummary("FG-01", 2, "RM-KAYU-1,RM-SEKRUP-1"), projected[0]);
    }

    [Fact]
    public async Task JumlahCommand_NaiveTumbuhProjectionTetapSatu()
    {
        Assert.Equal(11, await CountAsync(BomReports.NaiveAsync)); // 1 + 2 x 5
        Assert.Equal(1, await CountAsync(BomReports.ProjectedAsync));

        await using (var db = CreateDbContext())
        {
            await AddBomsAsync(db, from: 6, to: 10);
        }

        Assert.Equal(21, await CountAsync(BomReports.NaiveAsync));
        Assert.Equal(1, await CountAsync(BomReports.ProjectedAsync));
    }

    [Fact]
    public async Task Projection_TidakMentrackEntity()
    {
        await using var db = CreateDbContext();

        await BomReports.ProjectedAsync(db, CancellationToken.None);

        Assert.Empty(db.ChangeTracker.Entries());
    }

    private async Task<int> CountAsync(Func<Latihan2DbContext, CancellationToken, Task<List<BomSummary>>> report)
    {
        var counter = new CommandCounter();
        await using var db = CreateDbContext(counter);
        await report(db, CancellationToken.None);
        return counter.Count;
    }
}
