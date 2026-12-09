// File: solusi/latihan-3/Latihan3.Tests/MonthlyPurchaseReportTests.cs
using System.Data;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Latihan3.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Xunit.Abstractions;

namespace Latihan3.Tests;

public sealed class MonthlyPurchaseReportTests(ITestOutputHelper output) : IAsyncLifetime
{
    private readonly string _connectionString = new SqlConnectionStringBuilder(
        Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
        ?? "Server=localhost,1433;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True")
    {
        InitialCatalog = $"BelajarModul24_L3_{Guid.NewGuid():N}"[..32],
    }.ConnectionString;

    private Latihan3DbContext CreateDbContext() =>
        new(new DbContextOptionsBuilder<Latihan3DbContext>().UseSqlServer(_connectionString).Options);

    public async Task InitializeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureCreatedAsync();

        PurchaseOrder Order(string number, string supplier, int month, int day, string status, decimal total) => new()
        {
            Number = number, SupplierCode = supplier, OrderDate = new DateOnly(2026, month, day),
            Status = status, TotalAmount = total, Notes = "",
        };
        db.PurchaseOrders.AddRange(
            Order("A", "SUP-A", 10, 31, "Issued", 1),
            Order("B", "SUP-A", 11, 1, "Issued", 1000.5m),
            Order("C", "SUP-A", 11, 30, "Received", 2000.25m),
            Order("D", "SUP-A", 11, 15, "Cancelled", 9999),
            Order("E", "SUP-B", 11, 15, "Draft", 500),
            Order("F", "SUP-B", 12, 1, "Issued", 1));
        await db.SaveChangesAsync();
    }

    public async Task DisposeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureDeletedAsync();
    }

    [Fact]
    public async Task MenjumlahkanPerSupplierDalamSatuBulan()
    {
        await using var db = CreateDbContext();

        var rows = await MonthlyPurchaseReport.GetAsync(db, 2026, 11, CancellationToken.None);

        Assert.Equal([new SupplierPurchase("SUP-A", 2, 3000.75m), new SupplierPurchase("SUP-B", 1, 500m)], rows);
    }

    [Theory]
    [InlineData(1999, 1)]
    [InlineData(2101, 1)]
    [InlineData(2026, 0)]
    [InlineData(2026, 13)]
    public async Task PeriodeTidakSah_Ditolak(int year, int month)
    {
        await using var db = CreateDbContext();

        await Assert.ThrowsAsync<ArgumentOutOfRangeException>(
            () => MonthlyPurchaseReport.GetAsync(db, year, month, CancellationToken.None));
    }

    [Fact]
    public async Task CoveringIndex_MengubahScanMenjadiSeek()
    {
        await using (var db = CreateDbContext())
        {
            // 100.000 PO tersebar di 2020-2025, tidak menyentuh data uji 2026.
            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO PurchaseOrders (Number, SupplierCode, OrderDate, Status, TotalAmount, Notes)
                SELECT CONCAT('V', n), CONCAT('SUP-', n % 50), DATEADD(DAY, n % 2190, '2020-01-01'),
                       'Issued', n % 1000 + 1, REPLICATE('x', 200)
                FROM (SELECT TOP (100000) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n
                      FROM sys.all_objects AS a CROSS JOIN sys.all_objects AS b) AS numbers;
                UPDATE STATISTICS PurchaseOrders;
                """);
        }

        var after = await ExplainAsync();
        await using (var db = CreateDbContext())
        {
            await db.Database.ExecuteSqlRawAsync(
                $"DROP INDEX {Latihan3DbContext.ReportIndexName} ON PurchaseOrders");
        }

        var before = await ExplainAsync();

        output.WriteLine($"tanpa index  : {before.Reads} reads, {string.Join(" > ", before.Operators)}");
        output.WriteLine($"dengan index : {after.Reads} reads, {string.Join(" > ", after.Operators)}");
        Assert.Contains("Clustered Index Scan", before.Operators);
        Assert.Contains("Index Seek", after.Operators);
        Assert.DoesNotContain("Clustered Index Scan", after.Operators);
        Assert.False(after.KeyLookup);
        Assert.True(after.Reads * 10 < before.Reads, $"{after.Reads} vs {before.Reads}");
    }

    // Actual execution plan dan logical reads untuk SQL laporan pada November 2025.
    private async Task<(IReadOnlyList<string> Operators, int Reads, bool KeyLookup)> ExplainAsync()
    {
        var messages = new List<string>();
        await using var connection = new SqlConnection(_connectionString);
        connection.InfoMessage += (_, e) => messages.Add(e.Message);
        await connection.OpenAsync();
        await new SqlCommand("SET STATISTICS IO ON; SET STATISTICS XML ON;", connection).ExecuteNonQueryAsync();

        await using var command = new SqlCommand(MonthlyPurchaseReport.Sql, connection);
        command.Parameters.Add("@From", SqlDbType.Date).Value = new DateTime(2025, 11, 1);
        command.Parameters.Add("@ToExclusive", SqlDbType.Date).Value = new DateTime(2025, 12, 1);
        XDocument? plan = null;
        await using (var reader = await command.ExecuteReaderAsync())
        {
            do
            {
                var isPlan = reader.FieldCount == 1 && reader.GetName(0).Contains("Showplan");
                while (await reader.ReadAsync())
                {
                    if (isPlan)
                    {
                        plan = XDocument.Parse(reader.GetString(0));
                    }
                }
            }
            while (await reader.NextResultAsync());
        }

        Assert.NotNull(plan);
        var ns = plan.Root!.Name.Namespace;
        var operators = plan.Descendants(ns + "RelOp").Select(e => (string)e.Attribute("PhysicalOp")!).ToList();
        var keyLookup = plan.Descendants(ns + "IndexScan")
            .Any(e => (string?)e.Attribute("Lookup") is "true" or "1");
        var reads = messages.SelectMany(m => Regex.Matches(m, @"(?<!lob )logical reads (\d+)"))
            .Sum(m => int.Parse(m.Groups[1].Value));
        return (operators, reads, keyLookup);
    }
}
