// File: tests/Belajar.DataAccessApi.Tests/QueryPlanTests.cs
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Queries;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Xunit;
using Xunit.Abstractions;

namespace Belajar.DataAccessApi.Tests;

public sealed class QueryPlanTests(TestDatabaseFixture fixture, ITestOutputHelper output)
    : IClassFixture<TestDatabaseFixture>
{
    private sealed record Plan(
        IReadOnlyList<string> Operators, IReadOnlyList<string> Indexes, bool KeyLookup, int Reads, long RowsRead);

    [Fact]
    public async Task KartuStok_CoveringIndexMenggantiScanDanSortDenganSeek()
    {
        await SeedVolumeAsync();
        await using var db = fixture.CreateDbContext();
        var migrator = db.GetService<IMigrator>();
        var (itemId, warehouseId) = await IdsAsync(db);
        var (from, to) = StockCardQueries.ToUtcRange(new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30));
        IQueryable<StockCardEntry> StockCard(ErpDbContext context) =>
            StockCardQueries.Entries(context, itemId, warehouseId, from, to, 100);

        await migrator.MigrateAsync("AddPurchasingAndInventory");
        var before = await ExplainAsync(StockCard);

        await migrator.MigrateAsync();
        var after = await ExplainAsync(StockCard);

        Assert.Contains("Clustered Index Scan", before.Operators);
        Assert.Contains("Sort", before.Operators);
        Assert.True(before.Reads > 1_000, $"reads sebelum index: {before.Reads}");

        Assert.Contains("Index Seek", after.Operators);
        Assert.Contains("[IX_StockMovements_StockCard]", after.Indexes);
        Assert.DoesNotContain("Sort", after.Operators);
        Assert.False(after.KeyLookup);
        Assert.True(after.Reads < 20, $"reads sesudah index: {after.Reads}");

        // Fungsi pada kolom tanggal: index hanya bisa menyaring item dan gudang.
        var wrapped = await ExplainAsync(context => context.StockMovements
            .Where(m => m.ItemId == itemId && m.WarehouseId == warehouseId
                && m.OccurredAtUtc.Year == 2026 && m.OccurredAtUtc.Month == 11)
            .OrderByDescending(m => m.OccurredAtUtc)
            .Select(m => new { m.OccurredAtUtc, m.Quantity })
            .Take(100));
        Assert.Equal(500, wrapped.RowsRead);
        Assert.True(after.RowsRead < 60, $"baris dibaca versi rentang: {after.RowsRead}");

        // Fungsi pada kolom kunci pertama: seek tidak mungkin, seluruh index dibaca.
        var idText = itemId.ToString();
        var converted = await ExplainAsync(context => context.StockMovements
            .Where(m => m.ItemId.ToString() == idText)
            .Select(m => m.Quantity));
        Assert.DoesNotContain("Index Seek", converted.Operators);
        Assert.Equal(200_003, converted.RowsRead);

        // Urutan yang tidak didukung index memunculkan Sort.
        var otherOrder = await ExplainAsync(context => context.StockMovements
            .Where(m => m.ItemId == itemId && m.WarehouseId == warehouseId)
            .OrderBy(m => m.Quantity)
            .Select(m => new { m.OccurredAtUtc, m.Quantity }));
        Assert.Contains("Sort", otherOrder.Operators);

        // Index dengan kunci yang sama tanpa INCLUDE: setiap baris harus diambil lagi dari tabel.
        await db.Database.ExecuteSqlAsync(
            $"""
            CREATE INDEX IX_StockMovements_StockCard ON StockMovements (ItemId, WarehouseId, OccurredAtUtc)
            WITH (DROP_EXISTING = ON)
            """);
        var withoutInclude = await ExplainAsync(StockCard);
        Assert.True(withoutInclude.KeyLookup);
        Assert.True(withoutInclude.Reads > after.Reads * 5, $"reads tanpa INCLUDE: {withoutInclude.Reads}");

        output.WriteLine($"sebelum : {before.Reads} reads, {string.Join(" > ", before.Operators)}");
        output.WriteLine($"sesudah : {after.Reads} reads, {string.Join(" > ", after.Operators)}, rows read {after.RowsRead}");
        output.WriteLine($"fungsi tanggal : {wrapped.Reads} reads, rows read {wrapped.RowsRead}");
        output.WriteLine($"fungsi kunci : {converted.Reads} reads, {string.Join(" > ", converted.Operators)}");
        output.WriteLine($"urutan lain : {string.Join(" > ", otherOrder.Operators)}");
        output.WriteLine($"tanpa INCLUDE : {withoutInclude.Reads} reads, {string.Join(" > ", withoutInclude.Operators)}");
    }

    private static async Task<(Guid ItemId, Guid WarehouseId)> IdsAsync(ErpDbContext db) => (
        await db.Items.Where(i => i.Code == "VOL-0042").Select(i => i.Id).SingleAsync(),
        await db.Warehouses.Where(w => w.Code == "JPR-BB").Select(w => w.Id).SingleAsync());

    // Script yang sama dengan yang dijalankan pembaca di bagian Praktik.
    private async Task SeedVolumeAsync()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (!File.Exists(Path.Combine(directory!.FullName, "ErpCatalog.slnx")))
        {
            directory = directory.Parent;
        }

        var script = await File.ReadAllTextAsync(Path.Combine(directory.FullName, "tools", "seed-volume.sql"));
        await using var connection = new SqlConnection(fixture.ConnectionString);
        await connection.OpenAsync();
        for (var run = 0; run < 2; run++) // aman diulang
        {
            await using var command = new SqlCommand(script, connection) { CommandTimeout = 120 };
            Assert.Equal(200_000, await command.ExecuteScalarAsync());
        }
    }

    // Menangkap SQL buatan EF Core lalu menjalankannya ulang dengan actual execution plan dan STATISTICS IO.
    private async Task<Plan> ExplainAsync<T>(Func<ErpDbContext, IQueryable<T>> query)
    {
        var sql = new SqlRecorder();
        await using (var db = fixture.CreateDbContext(sql))
        {
            await query(db).ToListAsync();
        }

        var recorded = Assert.Single(sql.Commands);
        var messages = new List<string>();
        await using var connection = new SqlConnection(fixture.ConnectionString);
        connection.InfoMessage += (_, e) => messages.Add(e.Message);
        await connection.OpenAsync();
        await new SqlCommand("SET STATISTICS IO ON; SET STATISTICS XML ON;", connection).ExecuteNonQueryAsync();

        await using var command = new SqlCommand(recorded.Text, connection);
        command.Parameters.AddRange([.. recorded.Parameters]);
        XDocument? xml = null;
        await using (var reader = await command.ExecuteReaderAsync())
        {
            do
            {
                var isPlan = reader.FieldCount == 1 && reader.GetName(0).Contains("Showplan");
                while (await reader.ReadAsync())
                {
                    if (isPlan)
                    {
                        xml = XDocument.Parse(reader.GetString(0));
                    }
                }
            }
            while (await reader.NextResultAsync());
        }

        Assert.NotNull(xml);
        var ns = xml.Root!.Name.Namespace;
        var operators = xml.Descendants(ns + "RelOp").Select(e => (string)e.Attribute("PhysicalOp")!).ToList();
        var indexes = xml.Descendants(ns + "Object").Select(e => (string?)e.Attribute("Index")).OfType<string>().ToList();
        var keyLookup = xml.Descendants(ns + "IndexScan").Any(e => (string?)e.Attribute("Lookup") is "true" or "1");
        var rowsRead = xml.Descendants(ns + "RunTimeCountersPerThread")
            .Sum(e => (long?)e.Attribute("ActualRowsRead") ?? 0);
        var reads = messages.SelectMany(m => Regex.Matches(m, @"(?<!lob )logical reads (\d+)"))
            .Sum(m => int.Parse(m.Groups[1].Value));
        return new Plan(operators, indexes, keyLookup, reads, rowsRead);
    }
}
