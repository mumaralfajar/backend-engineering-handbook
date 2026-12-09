// File: tests/Belajar.DataAccessApi.Tests/RawSqlAndDapperTests.cs
using Belajar.DataAccessApi.Domain;
using Belajar.DataAccessApi.Queries;
using Dapper;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

public sealed class RawSqlAndDapperTests(TestDatabaseFixture fixture)
    : IClassFixture<TestDatabaseFixture>
{
    private const string Attack = "x' OR 1=1 --";

    private sealed record SupplierRow(string Code, int OrderCount);

    [Fact]
    public async Task FromSql_NilaiInterpolasiMenjadiParameter()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        var found = await db.Warehouses.FromSql($"SELECT * FROM Warehouses WHERE Code = {Attack}").ToListAsync();

        Assert.Empty(found);
        var command = Assert.Single(sql.Commands);
        Assert.DoesNotContain("OR 1=1", command.Text);
        Assert.Equal(Attack, Assert.Single(command.Parameters).Value);
    }

    [Fact]
    public async Task FromSqlRawDenganPenggabunganString_BisaDiinjeksi()
    {
        await using var db = fixture.CreateDbContext();

        // Peringatan analyzer sengaja dimatikan: baris inilah yang sedang dibuktikan berbahaya.
#pragma warning disable EF1003
        var found = await db.Warehouses
            .FromSqlRaw("SELECT * FROM Warehouses WHERE Code = '" + Attack + "'")
            .ToListAsync();
#pragma warning restore EF1003

        Assert.Equal(2, found.Count);
    }

    [Fact]
    public async Task SqlQuery_MemetakanTipeDiLuarModelDanBisaDikomposisiLinq()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);
        var from = new DateOnly(2026, 11, 1);

        var rows = await db.Database
            .SqlQuery<SupplierRow>(
                $"""
                SELECT s.Code, COUNT(*) AS OrderCount
                FROM PurchaseOrders AS o
                JOIN Suppliers AS s ON s.Id = o.SupplierId
                WHERE o.OrderDate >= {from}
                GROUP BY s.Code
                """)
            .Where(r => r.OrderCount > 1)
            .ToListAsync();

        Assert.Equal(new SupplierRow("SUP-JATI-01", 2), Assert.Single(rows));
        // SQL Anda menjadi subquery, filter LINQ ditambahkan di luarnya.
        Assert.Contains(") AS [b]", Assert.Single(sql.Commands).Text);
        Assert.Contains("[b].[OrderCount] > 1", sql.Commands[0].Text);
    }

    [Fact]
    public async Task Dapper_BerbagiKoneksiDanTransaksiDenganDbContext()
    {
        await using var db = fixture.CreateDbContext();
        // EnableRetryOnFailure mewajibkan transaksi manual dibungkus execution strategy (modul 25).
        await db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            db.Warehouses.Add(new Warehouse("GDG-TRX-1", "Gudang belum di-commit", "Jepara"));
            await db.SaveChangesAsync();

            var rows = await InventoryValueReport.GetAsync(db, "GDG-TRX-1", CancellationToken.None);

            Assert.Single(rows);
            await transaction.RollbackAsync();
        });

        Assert.Empty(await InventoryValueReport.GetAsync(db, "GDG-TRX-1", CancellationToken.None));
    }

    [Fact]
    public async Task Dapper_TanpaMenyerahkanTransaksiAktif_Gagal()
    {
        await using var db = fixture.CreateDbContext();
        await db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            var connection = db.Database.GetDbConnection();

            var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                connection.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM Warehouses"));

            Assert.Contains("transaction", error.Message);
            var count = await connection.ExecuteScalarAsync<int>(
                "SELECT COUNT(*) FROM Warehouses", transaction: transaction.GetDbTransaction());
            Assert.Equal(2, count);
        });
    }

    [Fact]
    public async Task Dapper_TidakLewatInterceptorEfCore()
    {
        var sql = new SqlRecorder();
        await using var db = fixture.CreateDbContext(sql);

        var rows = await InventoryValueReport.GetAsync(db, null, CancellationToken.None);

        Assert.Equal(
            [("JPR-BB", 2, 146_250_000m), ("SBY-DIST", 1, 12_125_000m)],
            rows.Select(r => (r.WarehouseCode, r.ItemCount, r.TotalValue)));
        Assert.Empty(sql.Commands);
    }

    [Fact]
    public async Task TransaksiManualTanpaExecutionStrategy_DitolakKarenaRetryAktif()
    {
        await using var db = fixture.CreateDbContext();

        var error = await Assert.ThrowsAsync<InvalidOperationException>(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            await db.Warehouses.CountAsync();
        });

        Assert.Contains("execution strategy", error.Message);
    }
}
