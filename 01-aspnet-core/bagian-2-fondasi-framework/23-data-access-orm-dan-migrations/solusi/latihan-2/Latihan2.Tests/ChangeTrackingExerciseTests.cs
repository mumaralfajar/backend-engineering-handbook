// File: solusi/latihan-2/Latihan2.Tests/ChangeTrackingExerciseTests.cs
using System.Data.Common;
using Latihan2.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace Latihan2.Tests;

public sealed class StockRuleFixture : IAsyncLifetime
{
    public string ConnectionString { get; private set; } = "";

    public async Task InitializeAsync()
    {
        var baseConn = Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
            ?? "Server=localhost,1433;Database=master;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True";
        ConnectionString = new SqlConnectionStringBuilder(baseConn)
        {
            InitialCatalog = $"BelajarM23_L2_{Guid.NewGuid():N}"[..32],
        }.ConnectionString;

        await using var db = CreateDbContext();
        await db.Database.EnsureCreatedAsync();
    }

    public Latihan2DbContext CreateDbContext(params IInterceptor[] interceptors)
    {
        var builder = new DbContextOptionsBuilder<Latihan2DbContext>().UseSqlServer(ConnectionString);
        if (interceptors.Length > 0)
        {
            builder.AddInterceptors(interceptors);
        }
        return new Latihan2DbContext(builder.Options);
    }

    public async Task DisposeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureDeletedAsync();
    }
}

public sealed class ChangeTrackingExerciseTests(StockRuleFixture fixture) : IClassFixture<StockRuleFixture>
{
    private sealed class SqlCapture : DbCommandInterceptor
    {
        public List<string> Sqls { get; } = [];

        public override InterceptionResult<DbDataReader> ReaderExecuting(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result)
        {
            Sqls.Add(command.CommandText);
            return base.ReaderExecuting(command, eventData, result);
        }

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            Sqls.Add(command.CommandText);
            return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
        }
    }

    [Fact]
    public async Task AsNoTracking_TidakMenambahKeTrackerDanTidakMengirimUpdate()
    {
        var now = new DateTimeOffset(2026, 12, 9, 4, 0, 0, TimeSpan.Zero);
        await using (var setup = fixture.CreateDbContext())
        {
            setup.StockRules.Add(new StockRule("RM-01", "JPR-BB", 10m, 100m, now));
            await setup.SaveChangesAsync();
        }

        var capture = new SqlCapture();
        await using var db = fixture.CreateDbContext(capture);
        var rule = await db.StockRules.AsNoTracking().SingleAsync(r => r.ItemCode == "RM-01");
        Assert.Empty(db.ChangeTracker.Entries());

        capture.Sqls.Clear();
        rule.ChangeMinQuantity(25m, now.AddMinutes(5));
        await db.SaveChangesAsync();

        Assert.Empty(capture.Sqls);
    }

    [Fact]
    public async Task TrackedUpdate_HanyaMengubahKolomYangDiubah()
    {
        var now = new DateTimeOffset(2026, 12, 9, 4, 10, 0, TimeSpan.Zero);
        await using (var setup = fixture.CreateDbContext())
        {
            setup.StockRules.Add(new StockRule("RM-02", "JPR-BB", 10m, 100m, now));
            await setup.SaveChangesAsync();
        }

        var capture = new SqlCapture();
        await using var db = fixture.CreateDbContext(capture);
        var rule = await db.StockRules.SingleAsync(r => r.ItemCode == "RM-02");

        capture.Sqls.Clear();
        rule.ChangeMinQuantity(30m, now.AddMinutes(5));
        await db.SaveChangesAsync();

        var updateSql = Assert.Single(capture.Sqls, s => s.Contains("UPDATE [StockRules]"));
        Assert.Contains("[MinQuantity]", updateSql);
        Assert.DoesNotContain("[MaxQuantity]", updateSql);
        Assert.DoesNotContain("[ItemCode] =", updateSql);
    }

    [Fact]
    public async Task DetachedUpdate_MenulisSemuaKolomNonKeyKeSql()
    {
        var now = new DateTimeOffset(2026, 12, 9, 4, 20, 0, TimeSpan.Zero);
        StockRule detached;
        await using (var setup = fixture.CreateDbContext())
        {
            setup.StockRules.Add(new StockRule("RM-03", "SBY-DIST", 10m, 100m, now));
            await setup.SaveChangesAsync();
            detached = await setup.StockRules.AsNoTracking().SingleAsync(r => r.ItemCode == "RM-03");
        }

        var capture = new SqlCapture();
        await using var db = fixture.CreateDbContext(capture);
        detached.ChangeMinQuantity(15m, now.AddMinutes(5));

        db.StockRules.Update(detached);
        await db.SaveChangesAsync();

        var updateSql = Assert.Single(capture.Sqls, s => s.Contains("UPDATE [StockRules]"));
        foreach (var column in new[] { "ItemCode", "WarehouseCode", "MinQuantity", "MaxQuantity", "UpdatedAtUtc" })
        {
            Assert.Contains($"[{column}] = @", updateSql);
        }
    }

    [Fact]
    public async Task ExecuteUpdateAsync_MenyisakanStateLamaSampaiReload()
    {
        var now = new DateTimeOffset(2026, 12, 9, 4, 30, 0, TimeSpan.Zero);
        await using (var setup = fixture.CreateDbContext())
        {
            setup.StockRules.Add(new StockRule("RM-04", "JPR-BB", 10m, 100m, now));
            await setup.SaveChangesAsync();
        }

        await using var db = fixture.CreateDbContext();
        var rule = await db.StockRules.SingleAsync(r => r.ItemCode == "RM-04");

        await db.StockRules
            .Where(r => r.ItemCode == "RM-04")
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.MaxQuantity, 250m));

        Assert.Equal(100m, rule.MaxQuantity);

        await db.Entry(rule).ReloadAsync();
        Assert.Equal(250m, rule.MaxQuantity);
    }
}
