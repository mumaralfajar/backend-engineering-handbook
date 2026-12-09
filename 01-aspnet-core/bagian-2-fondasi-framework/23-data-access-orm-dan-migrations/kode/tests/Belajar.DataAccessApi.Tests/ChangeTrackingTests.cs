// File: tests/Belajar.DataAccessApi.Tests/ChangeTrackingTests.cs
using System.Data.Common;
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class ChangeTrackingTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private sealed class SqlCommandCapture : DbCommandInterceptor
    {
        public List<string> Statements { get; } = [];

        public override InterceptionResult<DbDataReader> ReaderExecuting(
            DbCommand command,
            CommandEventData eventData,
            InterceptionResult<DbDataReader> result)
        {
            Statements.Add(command.CommandText);
            return base.ReaderExecuting(command, eventData, result);
        }

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command,
            CommandEventData eventData,
            InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            Statements.Add(command.CommandText);
            return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
        }
    }

    [Fact]
    public async Task SiklusEntityState_BaruDimodifikasiDanDihapus()
    {
        var now = new DateTimeOffset(2026, 12, 9, 3, 0, 0, TimeSpan.Zero);
        var item = new Item(
            "RM-STATE-1",
            "Pernis Kayu Doff",
            ItemType.RawMaterial,
            "LTR",
            5m,
            10m,
            85_000m,
            3,
            now);

        await using var db = fixture.CreateDbContext();
        Assert.Equal(EntityState.Detached, db.Entry(item).State);

        db.Items.Add(item);
        Assert.Equal(EntityState.Added, db.Entry(item).State);

        await db.SaveChangesAsync();
        Assert.Equal(EntityState.Unchanged, db.Entry(item).State);

        item.UpdateThresholds(8m, 16m, now.AddMinutes(5));
        Assert.Equal(EntityState.Modified, db.Entry(item).State);

        await db.SaveChangesAsync();
        Assert.Equal(EntityState.Unchanged, db.Entry(item).State);

        db.Items.Remove(item);
        Assert.Equal(EntityState.Deleted, db.Entry(item).State);

        await db.SaveChangesAsync();
        Assert.Equal(EntityState.Detached, db.Entry(item).State);
    }

    [Fact]
    public async Task AsNoTracking_TidakMenambahEntriKeChangeTracker()
    {
        await using var db = fixture.CreateDbContext();

        var items = await db.Items.AsNoTracking().ToListAsync();

        Assert.NotEmpty(items);
        Assert.Empty(db.ChangeTracker.Entries());
    }

    [Fact]
    public async Task TrackedUpdate_HanyaMengubahKolomYangBerubahDiSql()
    {
        var now = new DateTimeOffset(2026, 12, 9, 3, 10, 0, TimeSpan.Zero);
        await using (var setupDb = fixture.CreateDbContext())
        {
            setupDb.Items.Add(new Item(
                "RM-TRACK-1",
                "Baut Kuningan 2cm",
                ItemType.RawMaterial,
                "PCS",
                100m,
                200m,
                750m,
                2,
                now));
            await setupDb.SaveChangesAsync();
        }

        var capture = new SqlCommandCapture();
        await using var db = fixture.CreateDbContext(capture);
        var item = await db.Items.SingleAsync(i => i.Code == "RM-TRACK-1");

        capture.Statements.Clear();
        item.UpdateThresholds(120m, 240m, now.AddMinutes(10));
        await db.SaveChangesAsync();

        var updateSql = Assert.Single(capture.Statements, s => s.Contains("UPDATE [Items]"));
        Assert.Contains("[SafetyStock]", updateSql);
        Assert.Contains("[ReorderPoint]", updateSql);
        Assert.DoesNotContain("[StandardCostIdr]", updateSql);
        Assert.DoesNotContain("[Name] =", updateSql);
    }

    [Fact]
    public async Task DbSetUpdate_MenandaiSemuaKolomNonKeySebagaiModified()
    {
        var now = new DateTimeOffset(2026, 12, 9, 3, 20, 0, TimeSpan.Zero);
        Item detached;
        await using (var setupDb = fixture.CreateDbContext())
        {
            var created = new Item(
                "RM-DETACH-1",
                "Kain Jok Linen",
                ItemType.RawMaterial,
                "MTR",
                20m,
                40m,
                110_000m,
                6,
                now);
            setupDb.Items.Add(created);
            await setupDb.SaveChangesAsync();
            detached = await setupDb.Items.AsNoTracking().SingleAsync(i => i.Code == "RM-DETACH-1");
        }

        var capture = new SqlCommandCapture();
        await using var db = fixture.CreateDbContext(capture);
        detached.UpdateThresholds(25m, 50m, now.AddMinutes(15));

        db.Items.Update(detached);
        await db.SaveChangesAsync();

        var updateSql = Assert.Single(capture.Statements, s => s.Contains("UPDATE [Items]"));
        Assert.Contains("[StandardCostIdr]", updateSql);
        Assert.Contains("[Name] =", updateSql);
    }

    [Fact]
    public async Task ExecuteUpdateAsync_MelewatiChangeTrackerSampaiReload()
    {
        var now = new DateTimeOffset(2026, 12, 9, 3, 30, 0, TimeSpan.Zero);
        await using (var setupDb = fixture.CreateDbContext())
        {
            setupDb.Items.Add(new Item(
                "RM-BULK-1",
                "Amplas Halus 400",
                ItemType.RawMaterial,
                "PCS",
                50m,
                100m,
                4_500m,
                3,
                now));
            await setupDb.SaveChangesAsync();
        }

        await using var db = fixture.CreateDbContext();
        var tracked = await db.Items.SingleAsync(i => i.Code == "RM-BULK-1");

        await db.Items
            .Where(i => i.Code == "RM-BULK-1")
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.LeadTimeDays, 99));

        // Entity di memori masih memegang nilai lama karena ExecuteUpdateAsync langsung ke SQL.
        Assert.Equal(3, tracked.LeadTimeDays);

        await db.Entry(tracked).ReloadAsync();
        Assert.Equal(99, tracked.LeadTimeDays);
    }

    [Fact]
    public async Task SaveChangesSetelahExecuteUpdate_TidakMenimpaHasilnya()
    {
        var now = new DateTimeOffset(2026, 12, 9, 3, 40, 0, TimeSpan.Zero);
        await using (var setupDb = fixture.CreateDbContext())
        {
            setupDb.Items.Add(new Item(
                "RM-BULK-2", "Amplas Kasar 80", ItemType.RawMaterial, "PCS", 50m, 100m, 4_500m, 3, now));
            await setupDb.SaveChangesAsync();
        }

        await using var db = fixture.CreateDbContext();
        var tracked = await db.Items.SingleAsync(i => i.Code == "RM-BULK-2");
        await db.Items
            .Where(i => i.Code == "RM-BULK-2")
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.LeadTimeDays, 99));

        // Tanpa perubahan di memori, tidak ada UPDATE yang dikirim.
        Assert.Equal(0, await db.SaveChangesAsync());

        // Mengubah property lain membentur rowversion yang sudah naik.
        tracked.UpdateThresholds(60m, 120m, now.AddMinutes(5));
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => db.SaveChangesAsync());

        await using var verifyDb = fixture.CreateDbContext();
        var saved = await verifyDb.Items.AsNoTracking().SingleAsync(i => i.Code == "RM-BULK-2");
        Assert.Equal(99, saved.LeadTimeDays);
        Assert.Equal(50m, saved.SafetyStock);
    }
}
