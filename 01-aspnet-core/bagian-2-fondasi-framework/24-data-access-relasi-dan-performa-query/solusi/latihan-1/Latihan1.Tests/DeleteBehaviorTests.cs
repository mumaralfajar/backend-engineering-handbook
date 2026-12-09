// File: solusi/latihan-1/Latihan1.Tests/DeleteBehaviorTests.cs
using Latihan1.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Latihan1.Tests;

public sealed class DeleteBehaviorTests : IAsyncLifetime
{
    private readonly string _connectionString = new SqlConnectionStringBuilder(
        Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb")
        ?? "Server=localhost,1433;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True")
    {
        InitialCatalog = $"BelajarModul24_L1_{Guid.NewGuid():N}"[..32],
    }.ConnectionString;

    private Latihan1DbContext CreateDbContext() =>
        new(new DbContextOptionsBuilder<Latihan1DbContext>().UseSqlServer(_connectionString).Options);

    public async Task InitializeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureCreatedAsync();
        var receipt = new GoodsReceipt
        {
            Number = "GR/1",
            Warehouse = new Warehouse { Code = "JPR-BB" },
            Carrier = new Carrier { Name = "Ekspedisi Contoh" },
        };
        receipt.AddLine("RM-JATI-PAPAN", 2.5m);
        receipt.AddLine("RM-SEKRUP-4", 1000m);
        db.GoodsReceipts.Add(receipt);
        await db.SaveChangesAsync();
    }

    public async Task DisposeAsync()
    {
        await using var db = CreateDbContext();
        await db.Database.EnsureDeletedAsync();
    }

    private async Task<int> CountLinesAsync()
    {
        await using var db = CreateDbContext();
        return await db.Database
            .SqlQuery<int>($"SELECT COUNT(*) AS [Value] FROM GoodsReceiptLines")
            .SingleAsync();
    }

    [Fact]
    public async Task HapusPenerimaan_BarisIkutTerhapusWalauTidakDimuat()
    {
        Assert.Equal(2, await CountLinesAsync());

        await using var db = CreateDbContext();
        db.GoodsReceipts.Remove(await db.GoodsReceipts.SingleAsync());
        await db.SaveChangesAsync();

        Assert.Equal(0, await CountLinesAsync());
    }

    [Fact]
    public async Task HapusGudangYangDipakai_Ditolak()
    {
        await using var db = CreateDbContext();
        db.Warehouses.Remove(await db.Warehouses.SingleAsync());

        var error = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());

        Assert.Equal(547, Assert.IsType<SqlException>(error.InnerException).Number);
    }

    [Fact]
    public async Task HapusEkspedisiTanpaMemuatPenerimaan_Ditolak()
    {
        await using var db = CreateDbContext();
        db.Carriers.Remove(await db.Carriers.SingleAsync());

        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task HapusEkspedisiSetelahPenerimaanDimuat_FkMenjadiNull()
    {
        await using (var db = CreateDbContext())
        {
            var carrier = await db.Carriers.SingleAsync();
            await db.GoodsReceipts.Where(r => r.CarrierId == carrier.Id).LoadAsync();
            db.Carriers.Remove(carrier);
            await db.SaveChangesAsync();
        }

        await using var verify = CreateDbContext();
        Assert.Null((await verify.GoodsReceipts.SingleAsync()).CarrierId);
        Assert.Equal(2, await CountLinesAsync());
    }
}
